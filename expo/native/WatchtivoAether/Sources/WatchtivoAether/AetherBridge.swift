import AetherEngine
import AVKit
import Combine
import UIKit

/// Brug tussen de app en AetherEngine. De app vindt deze klasse op naam en praat via Objective-C,
/// meldingen gaan terug via NotificationCenter ("WatchtivoEngineEvent").
@objc(WatchtivoAetherBridge)
@MainActor
public final class AetherBridge: NSObject {
    /// AetherEngine is gemaakt om één keer te bestaan en steeds opnieuw te laden.
    private static var shared: AetherEngine?
    /// Bij zappen start de nieuwe speler voordat de oude weg is: alleen de laatste mag de engine stoppen.
    private static weak var owner: AetherBridge?

    private var engine: AetherEngine?
    private let surface = AetherPlayerView(frame: .zero)
    private var subscriptions = Set<AnyCancellable>()
    private var loadTask: Task<Void, Never>?
    private var isLive = false
    private var lastCue = ""
    /// Ondertitels die als plaatje in het bestand staan
    let pictures = SubtitlePictures()
    private var shownPictures: [Int] = []
    /// Gekozen ondertitel. Kiest de app die terwijl een groot bestand nog opent, dan bij het eerste beeld nog eens
    private var earlySubtitle: Int?
    private var started = false
    /// Klein venster buiten de app
    private var pip: AVPictureInPictureController?
    private weak var pipLayer: AVPlayerLayer?
    private var livePip: LivePipAnswers?
    /// Beelden voor boven de tijdbalk, via een tweede verbinding; alleen als de app dat goedvindt
    private var frames: FrameExtractor?

    @objc public override init() { super.init() }

    @objc(attach:options:)
    public func attach(_ container: UIView, options: NSDictionary) {
        guard let text = options["url"] as? String, let url = URL(string: text) else {
            send(["type": "status", "status": "error", "message": "Het adres van de stream is ongeldig."])
            return
        }
        surface.frame = container.bounds
        surface.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(surface)
        pictures.cover(container)
        do {
            let engine = try Self.shared ?? AetherEngine()
            Self.shared = engine
            Self.owner = self
            self.engine = engine
            engine.nativeAudioSessionActivationEnabled = true
            engine.bind(view: surface)
            isLive = options["live"] as? Bool ?? false
            let start = options["startAt"] as? Double ?? 0
            var load = LoadOptions()
            load.isLive = isLive
            // Zelf gekozen netwerkbuffer: zoveel verder achter het live-moment blijven
            if isLive, let buffer = options["buffer"] as? Double, buffer > 0 { load.liveEdgeCushionSeconds = buffer }
            // Meteen het geluid in de gekozen taal: later wisselen laat de zender opnieuw laden
            if let language = options["audioLang"] as? String, !language.isEmpty { load.preferredAudioLanguages = [language] }
            // Terugspoelen bij live tv, zo ver als ingesteld
            if isLive, let rewind = options["rewind"] as? Double, rewind > 0 { load.dvrWindowSeconds = rewind }
            send(["type": "status", "status": "loading"])
            loadTask = Task { [weak self] in
                do {
                    try await engine.load(url: url, startPosition: start > 5 && self?.isLive == false ? start : nil, options: load)
                } catch is CancellationError {
                    return
                } catch {
                    guard let self, Self.owner === self else { return }
                    self.send(["type": "status", "status": "error", "message": error.localizedDescription])
                }
            }
            observe(engine)
        } catch {
            send(["type": "status", "status": "error", "message": error.localizedDescription])
        }
    }

    /// Wanneer de zender al eens is weggevallen
    private var losses: [Date] = []

    /// De engine geeft de verbinding op en meldt verder niets: zonder antwoord blijft het beeld voor altijd stilstaan.
    /// Eerst op dezelfde plek verder proberen (terugspoelen blijft dan werken), anders opent de app de zender opnieuw.
    private func sourceLost() {
        guard isLive, Self.owner === self else { return }
        send(["type": "status", "status": "loading"])
        losses = losses.filter { Date().timeIntervalSince($0) < 120 }
        let tries = losses.count
        losses.append(Date())
        DispatchQueue.main.asyncAfter(deadline: .now() + Double(1 + tries * 2)) { [weak self] in
            guard let self, Self.owner === self, let engine = self.engine else { return }
            if tries < 2, engine.retryLiveSourceRecovery() { return }
            self.send(["type": "status", "status": "error", "message": "De verbinding met de zender is weggevallen."])
        }
    }

    /// De verbinding met de server wordt hersteld, maar zolang er nog voorraad is speelt het beeld gewoon door.
    /// Alleen als die op is, staat het echt stil.
    private func reportStall() {
        guard let engine else { return }
        if engine.isBuffering || (engine.state != .playing && engine.state != .paused) {
            send(["type": "status", "status": "loading"])
        } else {
            send(["type": "status", "status": "ready"])
            send(["type": "playing", "playing": engine.state == .playing])
        }
    }

    private func observe(_ engine: AetherEngine) {
        engine.liveSourceReset.receive(on: DispatchQueue.main).sink { [weak self] in self?.sourceLost() }.store(in: &subscriptions)
        // Waarden van de vorige zender overslaan: dropFirst waar de eerste waarde nog van de oude stream kan zijn
        engine.$playbackPhase.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] phase in
            guard let self, Self.owner === self else { return }
            switch phase {
            case .playing:
                if !self.started {
                    self.started = true
                    if let track = self.earlySubtitle { self.engine?.selectSubtitleTrack(index: track) }
                }
                if self.pip == nil || self.engine?.softwarePiPSource == nil { self.preparePip(software: self.engine?.softwarePiPSource) }
                self.send(["type": "status", "status": "ready"])
                self.send(["type": "playing", "playing": true])
                self.sendTracks()
                self.refreshLivePip()
            case .paused:
                self.send(["type": "status", "status": "ready"])
                self.send(["type": "playing", "playing": false])
                self.refreshLivePip()
            case .loading, .rebuffering:
                self.send(["type": "status", "status": "loading"])
            case .stalled:
                self.reportStall()
            case .ended:
                self.send(["type": "end"])
            case .error:
                self.send(["type": "status", "status": "error", "message": self.errorText])
            default:
                break
            }
        }.store(in: &subscriptions)
        engine.$isBuffering.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] _ in
            guard let self, Self.owner === self, case .stalled? = self.engine?.playbackPhase else { return }
            self.reportStall()
        }.store(in: &subscriptions)
        // Hoofdstukken uit het bestand: daar staat vaak in waar de intro zit
        engine.$mediaChapters.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] list in
            guard let self, Self.owner === self, !list.isEmpty else { return }
            self.send(["type": "chapters", "chapters": list.map { ["title": $0.name, "start": $0.startSeconds, "end": $0.startSeconds + $0.durationSeconds] as [String: Any] }])
        }.store(in: &subscriptions)
        // Elke keer dat het beeld opnieuw wordt opgebouwd, hoort er een nieuw venster bij
        engine.$softwarePiPSource.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] source in self?.preparePip(software: source) }.store(in: &subscriptions)
        engine.clock.$currentTime.dropFirst().throttle(for: .milliseconds(500), scheduler: DispatchQueue.main, latest: true).sink { [weak self] time in
            guard let self, Self.owner === self, let engine = self.engine else { return }
            self.send(["type": "time", "position": time, "duration": self.isLive ? 0 : engine.duration])
        }.store(in: &subscriptions)
        // Loop je achter, dan verdwijnt het teken LIVE uit het venster van de iPhone en staat er een tijdbalk
        engine.clock.$isAtLiveEdge.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.refreshLivePip() }.store(in: &subscriptions)
        engine.clock.$currentTime.dropFirst().throttle(for: .seconds(3), scheduler: DispatchQueue.main, latest: true).sink { [weak self] _ in
            if self?.engine?.isAtLiveEdge == false { self?.refreshLivePip() }
        }.store(in: &subscriptions)
        engine.clock.$sourceTime.dropFirst().throttle(for: .milliseconds(100), scheduler: DispatchQueue.main, latest: true).sink { [weak self] time in
            self?.updateCue(at: time)
        }.store(in: &subscriptions)
        engine.$audioTracks.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.sendTracks() }.store(in: &subscriptions)
        engine.$subtitleTracks.dropFirst().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.sendTracks() }.store(in: &subscriptions)
    }

    /// Ga je naar je beginscherm, dan speelt het vanzelf in het venster van de iPhone verder.
    /// AetherEngine toont beeld op twee manieren (via de speler van Apple of zelf getekend), elk met een eigen venster.
    private func preparePip(software source: SoftwarePiPSource?) {
        guard Self.owner === self, let engine, AVPictureInPictureController.isPictureInPictureSupported() else { return }
        if let source {
            pipLayer = nil
            if isLive {
                let answers = LivePipAnswers(source: source, engine: engine)
                livePip = answers
                pip = AVPictureInPictureController(contentSource: .init(sampleBufferDisplayLayer: source.layer, playbackDelegate: answers))
            } else {
                pip = source.makePictureInPictureController()
            }
        } else if let layer = engine.nativePlayerLayer {
            guard pip == nil || pipLayer !== layer else { return }
            pipLayer = layer
            pip = AVPictureInPictureController(playerLayer: layer)
        } else {
            pipLayer = nil
            pip = nil
        }
        pip?.delegate = self
        pip?.canStartPictureInPictureAutomaticallyFromInline = true
    }

    private func refreshLivePip() {
        guard isLive, Self.owner === self, let livePip else { return }
        livePip.refresh()
        pip?.invalidatePlaybackState()
    }

    private var errorText: String {
        if case .error(let message)? = engine?.state { return message }
        return "AetherEngine kan deze stream niet afspelen."
    }

    private func label(_ track: TrackInfo) -> String {
        let language = track.language.flatMap { Locale(identifier: "nl").localizedString(forLanguageCode: $0) }?.capitalized
        let name = track.name.trimmingCharacters(in: .whitespaces)
        if let language { return name.isEmpty || name.caseInsensitiveCompare(language) == .orderedSame ? language : "\(language) (\(name))" }
        return name.isEmpty ? "Spoor \(track.id)" : name
    }

    /// Blu-ray (pgs), dvd en dvb bewaren ondertitels als plaatje
    private func isPicture(_ track: TrackInfo) -> Bool {
        ["pgs", "dvd_sub", "dvb_sub", "xsub"].contains { track.codec.lowercased().contains($0) }
    }

    private func sendTracks() {
        guard Self.owner === self, let engine else { return }
        send([
            "type": "tracks",
            "audio": engine.audioTracks.map { ["id": String($0.id), "label": label($0), "language": $0.language ?? "", "codec": $0.codec, "channels": String($0.channels), "extra": $0.isAtmos ? "atmos" : $0.isDTSX ? "dtsx" : ""] },
            "subtitles": engine.subtitleTracks.map { ["id": String($0.id), "label": label($0), "language": $0.language ?? "", "picture": isPicture($0) ? "1" : ""] },
            "audioID": engine.activeAudioTrackIndex.map(String.init) ?? "",
            "subtitleID": engine.isSubtitleActive ? engine.activeSubtitleTrackIndex.map(String.init) ?? "" : "",
        ])
    }

    private func updateCue(at time: Double) {
        guard Self.owner === self, let engine else { return }
        var lines: [String] = []
        var ids: [Int] = []
        var images: [SubtitlePictures.Item] = []
        if engine.isSubtitleActive {
            for cue in engine.subtitleCues where cue.startTime <= time && cue.endTime > time {
                switch cue.body {
                case .text(let text): lines.append(text)
                case .richText(let runs): lines.append(runs.map(\.text).joined())
                case .image(let image):
                    ids.append(cue.id)
                    images.append(.init(image: image.cgImage, place: image.position, canvas: image.canvasSize))
                }
            }
        }
        if ids != shownPictures {
            shownPictures = ids
            pictures.video = CGSize(width: Double(engine.sourceVideoWidth), height: Double(engine.sourceVideoHeight))
            pictures.items = images
        }
        let text = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        guard text != lastCue else { return }
        lastCue = text
        send(["type": "cue", "text": text])
    }

    @objc(command:value:)
    public func command(_ name: NSString, value: NSString) {
        guard Self.owner === self, let engine else { return }
        switch name as String {
        case "play": engine.play()
        case "pause": engine.pause()
        case "seek": let target = value.doubleValue; Task { await engine.seek(to: target) }
        case "rate": engine.setRate(value.floatValue)
        case "volume": engine.volume = value.floatValue
        case "audio": if engine.activeAudioTrackIndex != value.integerValue { engine.selectAudioTrack(index: value.integerValue) }
        case "subtitle":
            earlySubtitle = value.length == 0 || started ? nil : value.integerValue
            // De regel die er nog staat, hoort bij de vorige keuze
            shownPictures = []
            pictures.items = []
            if value.length == 0 { engine.clearSubtitle() } else { engine.selectSubtitleTrack(index: value.integerValue) }
        case "still": still(value as String)
        case "stillsDone": Task { await engine.releaseScrubPreviewDecoders() }
        case "aspect":
            engine.videoGravity = value == "cover" ? .resizeAspectFill : value == "fill" ? .resize : .resizeAspect
            pictures.gravity = value == "cover" ? .scaleAspectFill : value == "fill" ? .scaleToFill : .scaleAspectFit
        default: break
        }
    }

    /// "nummer|seconden|1 als er een tweede verbinding open mag". Eerst wat de speler al binnen heeft.
    private func still(_ question: String) {
        guard let ask = StillQuestion(question), let engine else { return }
        Task { [weak self] in
            // Ook de losse beelden die de speler tijdens het kijken door de hele film heen verzamelt
            let known = await engine.scrubPreviewFrame(atSeconds: ask.seconds, refined: false, maxWidth: 400, isCancelled: { false })
            var image = known?.image
            if ask.extra, abs((known?.actualSeconds ?? -.infinity) - ask.seconds) > 15, let self, Self.owner === self {
                if self.frames == nil { self.frames = engine.makeFrameExtractor() }
                image = await self.frames?.thumbnail(at: ask.seconds, maxWidth: 400) ?? image
            }
            guard let self, Self.owner === self else { return }
            self.send(ask.answer(image))
        }
    }

    @objc public func streamInfo() -> NSDictionary {
        guard Self.owner === self, let engine else { return [:] }
        var info: [String: Any] = [:]
        if engine.sourceVideoWidth > 0 { info["width"] = Int(engine.sourceVideoWidth); info["height"] = Int(engine.sourceVideoHeight) }
        if let fps = engine.sourceVideoFrameRate, fps > 0 { info["fps"] = fps }
        if let codec = engine.sourceVideoCodecName { info["codec"] = codec }
        switch engine.sourceVideoFormat {
        case .sdr: info["range"] = "SDR"
        case .hdr10: info["range"] = "HDR10"
        case .hdr10Plus: info["range"] = "HDR10+"
        case .dolbyVision: info["range"] = "Dolby Vision"
        case .hlg: info["range"] = "HLG"
        }
        if engine.sourceVideoBitrate > 0 { info["bitrate"] = Double(engine.sourceVideoBitrate) }
        else if let average = engine.liveTelemetry?.averageBitrateMbps { info["bitrate"] = average * 1_000_000 }
        if let dropped = engine.liveTelemetry?.droppedFrameCount { info["dropped"] = dropped }
        return info as NSDictionary
    }

    @objc public func stop() {
        subscriptions.removeAll()
        loadTask?.cancel()
        if let pip {
            pip.delegate = nil
            if pip.isPictureInPictureActive { pip.stopPictureInPicture() }
            if Self.owner === self { engine?.pictureInPictureActive = false }
        }
        pip = nil
        livePip = nil
        if let frames { Task { await frames.shutdown() } }
        frames = nil
        if let engine {
            engine.unbind(view: surface)
            if Self.owner === self { engine.stop(); Self.owner = nil }
        }
        engine = nil
        surface.removeFromSuperview()
        pictures.removeFromSuperview()
    }

    private func send(_ event: [String: Any]) {
        NotificationCenter.default.post(name: Notification.Name("WatchtivoEngineEvent"), object: self, userInfo: event)
    }
}

extension AetherBridge: @preconcurrency AVPictureInPictureControllerDelegate {
    private func pipActive(_ active: Bool) { if Self.owner === self { engine?.pictureInPictureActive = active } }

    public func pictureInPictureControllerWillStartPictureInPicture(_: AVPictureInPictureController) { pipActive(true) }
    public func pictureInPictureControllerDidStopPictureInPicture(_: AVPictureInPictureController) { pipActive(false) }
    public func pictureInPictureController(_: AVPictureInPictureController, failedToStartPictureInPictureWithError _: Error) { pipActive(false) }
    public func pictureInPictureController(_: AVPictureInPictureController, restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void) {
        completionHandler(true)
    }
}

/// Antwoorden voor het venster van de iPhone bij live tv. AetherEngine meldt altijd "live"; kijk je later dan live
/// (na een pauze of terugspoelen), dan geven wij het stuk door dat bewaard is, en toont iOS een tijdbalk zonder LIVE.
private final class LivePipAnswers: NSObject, AVPictureInPictureSampleBufferPlaybackDelegate, @unchecked Sendable {
    private let base: SoftwarePiPPlaybackDelegate
    private weak var engine: AetherEngine?
    private let lock = NSLock()
    /// Leeg = je kijkt live
    private var kept: CMTimeRange?

    @MainActor init(source: SoftwarePiPSource, engine: AetherEngine) {
        base = source.playbackDelegate
        self.engine = engine
    }

    @MainActor func refresh() {
        var range: CMTimeRange?
        if let engine, !engine.isAtLiveEdge, let window = engine.seekableLiveRange, window.upperBound - window.lowerBound > 1 {
            // Het venster rekent met de tijd van de beelden zelf
            let shift = engine.sourceTime - engine.currentTime
            let start = min(window.lowerBound, engine.currentTime)
            let end = max(window.upperBound, engine.currentTime + 1)
            range = CMTimeRange(start: CMTime(seconds: start + shift, preferredTimescale: 600), end: CMTime(seconds: end + shift, preferredTimescale: 600))
        }
        lock.lock()
        kept = range
        lock.unlock()
    }

    func pictureInPictureController(_ controller: AVPictureInPictureController, setPlaying playing: Bool) {
        base.pictureInPictureController(controller, setPlaying: playing)
    }

    func pictureInPictureControllerTimeRangeForPlayback(_ controller: AVPictureInPictureController) -> CMTimeRange {
        lock.lock()
        let range = kept
        lock.unlock()
        return range ?? base.pictureInPictureControllerTimeRangeForPlayback(controller)
    }

    func pictureInPictureControllerIsPlaybackPaused(_ controller: AVPictureInPictureController) -> Bool {
        base.pictureInPictureControllerIsPlaybackPaused(controller)
    }

    func pictureInPictureController(_ controller: AVPictureInPictureController, didTransitionToRenderSize newRenderSize: CMVideoDimensions) {
        base.pictureInPictureController(controller, didTransitionToRenderSize: newRenderSize)
    }

    func pictureInPictureController(_ controller: AVPictureInPictureController, skipByInterval skipInterval: CMTime, completion completionHandler: @escaping @Sendable () -> Void) {
        base.pictureInPictureController(controller, skipByInterval: skipInterval, completion: completionHandler)
    }
}
