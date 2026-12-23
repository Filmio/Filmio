import ExpoModulesCore
import GoogleCast

struct CastMedia: Record {
  @Field var url: String = ""
  @Field var contentType: String = ""
  @Field var title: String = ""
  @Field var subtitle: String = ""
  @Field var image: String?
  @Field var live: Bool = false
  @Field var startAt: Double = 0
}

public final class WatchtivoCastModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WatchtivoCast")
    Events("onCast")

    OnCreate {
      CastController.shared.send = { [weak self] body in self?.sendEvent("onCast", body) }
    }

    // Pas zoeken als je op de knop tikt: dan vraagt iOS ook pas om toegang tot je netwerk
    AsyncFunction("discover") { CastController.shared.discover() }.runOnQueue(.main)
    AsyncFunction("connect") { (id: String) in CastController.shared.connect(id) }.runOnQueue(.main)
    AsyncFunction("disconnect") { CastController.shared.disconnect() }.runOnQueue(.main)
    AsyncFunction("load") { (media: CastMedia) in CastController.shared.load(media) }.runOnQueue(.main)
    AsyncFunction("command") { (name: String, value: Double) in CastController.shared.command(name, value) }.runOnQueue(.main)
    AsyncFunction("setTracks") { (ids: [Int]) in CastController.shared.setTracks(ids) }.runOnQueue(.main)
  }
}

/// Eén verbinding met de tv voor de hele app. Alles hier draait op de hoofdthread.
final class CastController: NSObject, GCKDiscoveryManagerListener, GCKSessionManagerListener, GCKRemoteMediaClientListener, GCKRequestDelegate {
  static let shared = CastController()
  var send: (([String: Any]) -> Void)?
  private var ready = false
  private var timer: Timer?
  private var loadRequest: GCKRequest?
  /// Meldingen van de vorige film overslaan tot de tv de nieuwe heeft aangenomen
  private var isLoading = false

  private var context: GCKCastContext { GCKCastContext.sharedInstance() }
  private var client: GCKRemoteMediaClient? { ready ? context.sessionManager.currentCastSession?.remoteMediaClient : nil }

  func discover() {
    if !ready {
      let criteria = GCKDiscoveryCriteria(applicationID: kGCKDefaultMediaReceiverApplicationID)
      let options = GCKCastOptions(discoveryCriteria: criteria)
      options.physicalVolumeButtonsWillControlDeviceVolume = true
      options.startDiscoveryAfterFirstTapOnCastButton = false
      // Je mag je telefoon wegleggen: de tv speelt door en de verbinding wordt weer opgepakt
      options.suspendSessionsWhenBackgrounded = true
      GCKCastContext.setSharedInstanceWith(options)
      ready = true
      context.sessionManager.add(self)
      context.discoveryManager.add(self)
    }
    context.discoveryManager.startDiscovery()
    sendDevices()
  }

  private func sendDevices() {
    let manager = context.discoveryManager
    let devices = (0..<manager.deviceCount).map { manager.device(at: $0) }
    send?(["type": "devices", "devices": devices.map { ["id": $0.deviceID, "name": $0.friendlyName ?? $0.modelName ?? "Chromecast"] }])
  }
  func didUpdateDeviceList() { sendDevices() }

  func connect(_ id: String) {
    guard ready else { return }
    let manager = context.discoveryManager
    guard let device = (0..<manager.deviceCount).map({ manager.device(at: $0) }).first(where: { $0.deviceID == id }) else {
      send?(["type": "failed", "message": "Deze tv is niet meer te vinden."])
      return
    }
    if !context.sessionManager.startSession(with: device) {
      send?(["type": "failed", "message": "Verbinden met de tv is mislukt."])
    }
  }

  func disconnect() {
    guard ready else { return }
    context.sessionManager.endSessionAndStopCasting(true)
  }

  // MARK: Verbinding

  private func connected(_ session: GCKCastSession) {
    session.remoteMediaClient?.add(self)
    send?(["type": "connected", "id": session.device.deviceID, "name": session.device.friendlyName ?? "Chromecast"])
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.sendTime() }
    sendStatus()
  }

  func sessionManager(_ sessionManager: GCKSessionManager, didStart session: GCKCastSession) { connected(session) }
  func sessionManager(_ sessionManager: GCKSessionManager, didResumeCastSession session: GCKCastSession) { connected(session) }
  func sessionManager(_ sessionManager: GCKSessionManager, didFailToStart session: GCKCastSession, withError error: Error) {
    send?(["type": "failed", "message": "Verbinden met de tv is mislukt."])
  }
  func sessionManager(_ sessionManager: GCKSessionManager, didEnd session: GCKCastSession, withError error: Error?) {
    session.remoteMediaClient?.remove(self)
    timer?.invalidate()
    timer = nil
    isLoading = false
    send?(["type": "disconnected"])
  }

  // MARK: Afspelen

  func load(_ media: CastMedia) {
    guard let client, let url = URL(string: media.url) else {
      send?(["type": "media", "state": "error"])
      return
    }
    let metadata = GCKMediaMetadata(metadataType: media.live ? .generic : .movie)
    metadata.setString(media.title, forKey: kGCKMetadataKeyTitle)
    if !media.subtitle.isEmpty { metadata.setString(media.subtitle, forKey: kGCKMetadataKeySubtitle) }
    if let image = media.image, let imageURL = URL(string: image) { metadata.addImage(GCKImage(url: imageURL, width: 480, height: 720)) }
    let info = GCKMediaInformationBuilder(contentURL: url)
    info.contentType = media.contentType
    info.streamType = media.live ? .live : .buffered
    info.metadata = metadata
    let request = GCKMediaLoadRequestDataBuilder()
    request.mediaInformation = info.build()
    request.autoplay = true
    if !media.live, media.startAt > 5 { request.startTime = media.startAt }
    isLoading = true
    loadRequest = client.loadMedia(with: request.build())
    loadRequest?.delegate = self
  }

  func requestDidComplete(_ request: GCKRequest) {
    guard request === loadRequest else { return }
    loadRequest = nil
    isLoading = false
    sendStatus()
  }
  func request(_ request: GCKRequest, didFailWithError error: GCKError) {
    guard request === loadRequest else { return }
    loadRequest = nil
    isLoading = false
    send?(["type": "media", "state": "error"])
  }

  func command(_ name: String, _ value: Double) {
    guard let client else { return }
    switch name {
    case "play": client.play()
    case "pause": client.pause()
    case "rate": client.setPlaybackRate(Float(value))
    case "seek":
      let options = GCKMediaSeekOptions()
      options.interval = value
      client.seek(with: options)
    default: break
    }
  }

  func setTracks(_ ids: [Int]) { client?.setActiveTrackIDs(ids.map { NSNumber(value: $0) }) }

  // MARK: Meldingen van de tv

  func remoteMediaClient(_ client: GCKRemoteMediaClient, didUpdate mediaStatus: GCKMediaStatus?) { sendStatus() }

  private func sendStatus() {
    guard !isLoading, let status = client?.mediaStatus else { return }
    var state = "loading"
    switch status.playerState {
    case .playing: state = "playing"
    case .paused: state = "paused"
    case .idle:
      switch status.idleReason {
      case .finished: state = "ended"
      case .error: state = "error"
      default: state = "idle"
      }
    default: break
    }
    let tracks = status.mediaInformation?.mediaTracks ?? []
    let list = { (type: GCKMediaTrackType) -> [[String: Any]] in
      tracks.filter { $0.type == type }.map { ["id": $0.identifier, "name": $0.name ?? "", "language": $0.languageCode ?? ""] }
    }
    send?(["type": "media", "state": state, "audio": list(.audio), "subtitles": list(.text), "active": (status.activeTrackIDs ?? []).map(\.intValue)])
    sendTime()
  }

  private func sendTime() {
    guard !isLoading, let client, let status = client.mediaStatus, status.playerState == .playing || status.playerState == .paused else { return }
    let duration = status.mediaInformation?.streamDuration ?? 0
    send?(["type": "time", "position": client.approximateStreamPosition(), "duration": duration.isFinite ? duration : 0])
  }
}
