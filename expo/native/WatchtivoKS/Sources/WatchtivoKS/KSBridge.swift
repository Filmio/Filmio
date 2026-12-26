import AVFoundation
import AVKit
import KSPlayer
import UIKit

/// KSPlayer 2.3.4 telt bij "beeld ontvlechten" met getallen die niet onder nul mogen komen, en stopt dan de hele app
/// (KSOptions.swift regel 283). Hier dezelfde telling met gewone getallen.
private final class SafeOptions: KSOptions {
    /// Schakelaar Deinterlacing: uit = beeld nooit ontvlechten
    var deinterlace = true

    override func process(assetTrack: some MediaPlayerTrack) {
        if deinterlace { super.process(assetTrack: assetTrack) }
    }

    /// Buffer op automatisch: snel beginnen, en na een hapering steeds wat meer voorraad opbouwen
    var adaptive = false
    private var running = false

    override func playable(capacitys: [CapacityProtocol], isFirst: Bool, isSeek: Bool) -> LoadingState {
        if adaptive, running, !isFirst, !isSeek, !capacitys.isEmpty,
           !capacitys.allSatisfy({ $0.isEndOfFile }), capacitys.map({ $0.frameCount }).min() == 0, capacitys.map({ $0.packetCount }).min() == 0 {
            // Voorraad op: het beeld staat stil. Elke keer iets meer, zodat het niet blijft haperen
            running = false
            preferredForwardBufferDuration = min(12, max(4, preferredForwardBufferDuration * 1.6))
        }
        let state = super.playable(capacitys: capacitys, isFirst: isFirst, isSeek: isSeek)
        if state.isPlayable { running = true }
        return state
    }

    /// Gewenste taal van het geluid. Meteen goed kiezen, want later wisselen laat KSPlayer springen, en dat kan een zender niet
    var audioPattern = ""

    override func wantedAudio(tracks: [MediaPlayerTrack]) -> Int? {
        guard !audioPattern.isEmpty else { return nil }
        return tracks.firstIndex { track in
            [track.languageCode, track.name].compactMap { $0 }.contains { $0.range(of: audioPattern, options: [.regularExpression, .caseInsensitive]) != nil }
        }
    }

    private var counts = [VideoInterlacingType: Int]()

    override func filter(log: String) {
        guard autoDeInterlace, log.hasPrefix("Repeated Field:") else { return }
        for part in log.split(separator: ",") {
            let pair = part.split(separator: ":")
            guard pair.count >= 2, pair[0].trimmingCharacters(in: .whitespaces) == "Multi frame",
                  let type = VideoInterlacingType(rawValue: pair[1].trimmingCharacters(in: .whitespacesAndNewlines)) else { continue }
            counts[type, default: 0] += 1
            let tff = counts[.tff] ?? 0, bff = counts[.bff] ?? 0
            let progressive = counts[.progressive] ?? 0, undetermined = counts[.undetermined] ?? 0
            let found: VideoInterlacingType? = progressive - tff - bff > 100 ? .progressive
                : bff - progressive > 100 ? .bff
                : tff - progressive > 100 ? .tff
                : undetermined - progressive - tff - bff > 100 ? .undetermined : nil
            if let found {
                videoInterlacingType = found
                autoDeInterlace = false
            }
        }
    }
}

/// Brug tussen de app en KSPlayer. Zelfde afspraken als de brug voor AetherEngine.
@objc(WatchtivoKSBridge)
@MainActor
public final class KSBridge: NSObject, KSPlayerLayerDelegate {
    private var layer: KSPlayerLayer?
    private let subtitles = SubtitleModel()
    private weak var container: UIView?
    private var isLive = false
    private var startAt = 0.0
    private var address = ""
    /// Haalt beelden uit de film voor boven de tijdbalk. Zit bij AetherEngine; ontbreekt die, dan alleen de tijd
    private var stills: NSObject?
    private var gravity = UIView.ContentMode.scaleAspectFit
    private var lastSent = 0.0
    private var lastCue = ""
    /// Ondertitels die als plaatje in het bestand staan
    let pictures = SubtitlePictures()

    @objc public override init() { super.init() }

    @objc(attach:options:)
    public func attach(_ container: UIView, options: NSDictionary) {
        guard let text = options["url"] as? String, let url = URL(string: text) else {
            send(["type": "status", "status": "error", "message": "Het adres van de stream is ongeldig."])
            return
        }
        self.container = container
        address = text
        isLive = options["live"] as? Bool ?? false
        startAt = isLive ? 0 : options["startAt"] as? Double ?? 0

        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
        try? AVAudioSession.sharedInstance().setActive(true)
        // Altijd de FFmpeg-speler van KSPlayer zelf gebruiken
        KSOptions.firstPlayerType = KSMEPlayer.self
        KSOptions.secondPlayerType = nil
        KSOptions.canBackgroundPlay = true
        let ks = SafeOptions()
        ks.hardwareDecode = options["hardware"] as? Bool ?? true
        ks.deinterlace = options["deinterlace"] as? Bool ?? true
        // Bewust uit: dit meet alleen (ontvlechten gebeurt in process) en kan niet overweg met beeld van de videochip.
        // De eerste keer mislukt het filter netjes, bij het tweede beeldje stopt dan de hele app. Alleen op een echte iPhone.
        ks.autoDeInterlace = false
        ks.asynchronousDecompression = options["asyncDecode"] as? Bool ?? true
        ks.autoSelectEmbedSubtitle = false
        if let buffer = options["buffer"] as? Double, buffer > 0 {
            ks.preferredForwardBufferDuration = buffer
            ks.maxBufferDuration = max(buffer * 2, 30)
        } else {
            // Ook films en series: beginnen zodra er een seconde binnen is. De voorraad groeit daarna vanzelf door tot het maximum
            ks.adaptive = true
            ks.preferredForwardBufferDuration = 1
            ks.maxBufferDuration = 45
        }
        ks.audioPattern = options["audioPattern"] as? String ?? ""
        if isLive {
            // Geen gegevens meer? Na 10 seconden (in miljoensten) opnieuw verbinden in plaats van eindeloos wachten
            ks.formatContextOptions["rw_timeout"] = 10_000_000
            // Zelf snel opnieuw proberen; lukt dat niet, dan opent de app de zender opnieuw
            ks.formatContextOptions["reconnect_delay_max"] = 4
            // Mislukt een stukje van de uitzending, dan eerst datzelfde stukje nog eens in plaats van een gat
            ks.formatContextOptions["seg_max_retry"] = 3
        }
        if startAt > 5 { ks.startPlayTime = startAt }
        // Ga je naar je beginscherm, dan speelt het vanzelf in het venster van de iPhone verder
        ks.canStartPictureInPictureAutomaticallyFromInline = true
        send(["type": "status", "status": "loading"])
        let layer = KSPlayerLayer(url: url, isAutoPlay: true, options: ks, delegate: self)
        self.layer = layer
        mount()
        pictures.cover(container)
    }

    /// Het beeld van de speler in het scherm zetten.
    private func mount() {
        guard let container, let view = layer?.player.view, view.superview !== container else { return }
        view.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(view)
        NSLayoutConstraint.activate([
            view.topAnchor.constraint(equalTo: container.topAnchor), view.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            view.leadingAnchor.constraint(equalTo: container.leadingAnchor), view.trailingAnchor.constraint(equalTo: container.trailingAnchor),
        ])
        // Komt het beeld later, dan toch onder de ondertitels
        if pictures.superview === container { container.bringSubviewToFront(pictures) }
    }

    // MARK: Meldingen van KSPlayer

    public func player(layer: KSPlayerLayer, state: KSPlayerState) {
        guard layer === self.layer else { return }
        switch state {
        case .readyToPlay:
            mount()
            layer.player.contentMode = gravity
            if let source = layer.player.subtitleDataSouce { subtitles.addSubtitle(dataSouce: source) }
            sendTracks()
            // Hoofdstukken uit het bestand: daar staat vaak in waar de intro zit
            let chapters = layer.player.chapters
            if !chapters.isEmpty { send(["type": "chapters", "chapters": chapters.map { ["title": $0.title, "start": $0.start, "end": $0.end] as [String: Any] }]) }
        case .bufferFinished:
            // KSPlayer kan het venster tussendoor opnieuw aanmaken, en dan is deze keuze weg
            layer.player.pipController?.canStartPictureInPictureAutomaticallyFromInline = true
            send(["type": "status", "status": "ready"])
            send(["type": "playing", "playing": true])
        case .paused:
            send(["type": "status", "status": "ready"])
            send(["type": "playing", "playing": false])
        case .preparing, .buffering:
            send(["type": "status", "status": "loading"])
        default:
            break
        }
    }

    public func player(layer: KSPlayerLayer, currentTime: TimeInterval, totalTime: TimeInterval) {
        guard layer === self.layer else { return }
        if subtitles.subtitle(currentTime: currentTime) { sendCue() }
        let now = CACurrentMediaTime()
        guard now - lastSent >= 0.5 else { return }
        lastSent = now
        send(["type": "time", "position": currentTime, "duration": isLive || !totalTime.isFinite ? 0 : totalTime])
    }

    public func player(layer: KSPlayerLayer, finish error: Error?) {
        guard layer === self.layer else { return }
        if let error {
            send(["type": "status", "status": "error", "message": error.localizedDescription])
        } else {
            send(["type": "end"])
        }
    }

    public func player(layer _: KSPlayerLayer, bufferedCount _: Int, consumeTime _: TimeInterval) {}

    /// KSPlayer geeft alleen de plek in beeldpunten; het doek is bijna altijd 1920 breed, bij een dvd 720.
    private func picture(_ part: SubtitlePart, video: CGSize) -> SubtitlePictures.Item? {
        guard let image = part.image?.cgImage else { return nil }
        let size = CGSize(width: image.width, height: image.height)
        let right = part.origin.x + size.width
        let canvas = video.width <= 1024 && right <= 720 ? CGSize(width: 720, height: video.height > 480 ? 576 : 480)
            : right <= 1920 ? CGSize(width: 1920, height: 1080) : CGSize(width: 3840, height: 2160)
        let place = CGRect(x: part.origin.x / canvas.width, y: part.origin.y / canvas.height, width: size.width / canvas.width, height: size.height / canvas.height)
        return .init(image: image, place: place, canvas: canvas)
    }

    private func sendCue() {
        let video = layer?.player.naturalSize ?? .zero
        pictures.video = video
        pictures.items = subtitles.parts.compactMap { picture($0, video: video) }
        let text = subtitles.parts.compactMap { $0.text?.string }.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        guard text != lastCue else { return }
        lastCue = text
        send(["type": "cue", "text": text])
    }

    private func label(_ track: any MediaPlayerTrack) -> String {
        let language = track.languageCode.flatMap { Locale(identifier: "nl").localizedString(forLanguageCode: $0) }?.capitalized
        let name = track.name.trimmingCharacters(in: .whitespaces)
        if let language { return name.isEmpty || name.caseInsensitiveCompare(language) == .orderedSame || name == track.languageCode ? language : "\(language) (\(name))" }
        return name.isEmpty ? "Spoor \(track.trackID)" : name
    }

    /// "eac3 (…), 48000Hz, …" wordt "eac3"
    private func codec(_ track: any MediaPlayerTrack) -> String {
        String(track.description.prefix { $0.isLetter || $0.isNumber || $0 == "_" })
    }
    private func channels(_ track: any MediaPlayerTrack) -> String {
        guard let format = track.formatDescription, let basic = CMAudioFormatDescriptionGetStreamBasicDescription(format) else { return "" }
        return String(basic.pointee.mChannelsPerFrame)
    }

    private func sendTracks() {
        guard let layer else { return }
        let audio = layer.player.tracks(mediaType: .audio)
        send([
            "type": "tracks",
            "audio": audio.map { ["id": String($0.trackID), "label": label($0), "language": $0.languageCode ?? "", "codec": codec($0), "channels": channels($0)] },
            "subtitles": subtitles.subtitleInfos.map { info in ["id": info.subtitleID, "label": (info as? any MediaPlayerTrack).map(label) ?? info.name, "language": (info as? any MediaPlayerTrack)?.languageCode ?? "", "picture": (info as? any MediaPlayerTrack)?.isImageSubtitle == true ? "1" : ""] },
            "audioID": audio.first { $0.isEnabled }.map { String($0.trackID) } ?? "",
            "subtitleID": subtitles.selectedSubtitleInfo?.subtitleID ?? "",
        ])
    }

    // MARK: Opdrachten van de app

    @objc(command:value:)
    public func command(_ name: NSString, value: NSString) {
        guard let layer else { return }
        switch name as String {
        case "play": layer.play()
        case "pause": layer.pause()
        case "seek": layer.seek(time: value.doubleValue, autoPlay: layer.state != .paused) { _ in }
        case "rate": layer.player.playbackRate = value.floatValue
        case "volume": layer.player.playbackVolume = value.floatValue
        case "audio":
            if let track = layer.player.tracks(mediaType: .audio).first(where: { String($0.trackID) == value as String }) { layer.player.select(track: track) }
            sendTracks()
        case "subtitle":
            subtitles.selectedSubtitleInfo = value.length == 0 ? nil : subtitles.subtitleInfos.first { $0.subtitleID == value as String }
            // Plaatjes die al voor deze keuze waren ingelezen, heeft KSPlayer weggegooid: vanaf hier opnieuw inlezen
            if !isLive, (subtitles.selectedSubtitleInfo as? any MediaPlayerTrack)?.isImageSubtitle == true {
                let now = layer.player.currentPlaybackTime
                layer.seek(time: now < 1 && startAt > 5 ? startAt : now, autoPlay: layer.state != .paused) { _ in }
            }
            pictures.items = []
            if value.length == 0 { lastCue = ""; send(["type": "cue", "text": ""]) }
            sendTracks()
        case "still": still(value as String)
        case "aspect":
            gravity = value == "cover" ? .scaleAspectFill : value == "fill" ? .scaleToFill : .scaleAspectFit
            layer.player.contentMode = gravity
            pictures.gravity = gravity
        default: break
        }
    }

    /// "nummer|seconden|1 als er een tweede verbinding open mag". KSPlayer zelf kan dit niet zonder die verbinding.
    private func still(_ question: String) {
        if question.hasSuffix("|1"), stills == nil { stills = (NSClassFromString("WatchtivoStills") as? NSObject.Type)?.init() }
        guard question.hasSuffix("|1"), let stills else {
            send(["type": "still", "id": String(question.prefix { $0 != "|" }), "image": ""])
            return
        }
        _ = stills.perform(NSSelectorFromString("ask:"), with: ["url": address, "question": question, "sender": self] as NSDictionary)
    }

    @objc public func streamInfo() -> NSDictionary {
        guard let player = layer?.player else { return [:] }
        var info: [String: Any] = [:]
        let size = player.naturalSize
        if size.width > 0 { info["width"] = Double(size.width); info["height"] = Double(size.height) }
        if let video = player.tracks(mediaType: .video).first(where: { $0.isEnabled }) ?? player.tracks(mediaType: .video).first {
            if video.nominalFrameRate > 0 { info["fps"] = Double(video.nominalFrameRate) }
            if video.bitRate > 0 { info["bitrate"] = Double(video.bitRate) }
            info["range"] = video.dynamicRange?.description ?? "SDR"
            let code = video.codecType
            let bytes = [24, 16, 8, 0].map { UInt8((code >> $0) & 255) }
            let name = String(bytes: bytes, encoding: .ascii)?.trimmingCharacters(in: .whitespaces) ?? ""
            info["codec"] = ["avc1": "h264", "hvc1": "hevc", "hev1": "hevc", "av01": "av1"][name] ?? name
        }
        if let live = player.dynamicInfo {
            info["dropped"] = Int(live.droppedVideoFrameCount)
            info["sync"] = live.audioVideoSyncDiff
        }
        return info as NSDictionary
    }

    @objc public func stop() {
        guard let layer else { return }
        self.layer = nil
        _ = stills?.perform(NSSelectorFromString("stop"))
        stills = nil
        layer.delegate = nil
        layer.pause()
        layer.stop()
        layer.player.view?.removeFromSuperview()
        pictures.removeFromSuperview()
    }

    private func send(_ event: [String: Any]) {
        NotificationCenter.default.post(name: Notification.Name("WatchtivoEngineEvent"), object: self, userInfo: event)
    }
}
