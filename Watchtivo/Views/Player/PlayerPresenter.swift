import AVKit
import UIKit

/// Toont de systeemspeler (AVPlayerViewController) schermvullend, met hervatten,
/// Picture-in-Picture en het bijhouden van kijkvoortgang.
@MainActor
enum PlayerPresenter {
    private static var active: WatchtivoPlayerController?

    static func play(_ request: PlaybackRequest, userData: UserDataStore) {
        let controller = WatchtivoPlayerController(request: request) { position, duration in
            userData.record(request, position: position, duration: duration)
        } onFinish: {
            active = nil
        }
        controller.modalPresentationStyle = .fullScreen
        active = controller
        topViewController()?.present(controller, animated: true)
    }

    static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
        let window = scene?.windows.first { $0.isKeyWindow } ?? scene?.windows.first
        var controller = window?.rootViewController
        while let presented = controller?.presentedViewController, !presented.isBeingDismissed {
            controller = presented
        }
        return controller
    }
}

final class WatchtivoPlayerController: AVPlayerViewController, AVPlayerViewControllerDelegate {
    private let request: PlaybackRequest
    private let onProgress: (Double, Double) -> Void
    private let onFinish: () -> Void
    private var timeObserver: Any?
    private var statusObservation: NSKeyValueObservation?
    private var didSeek = false
    private var isPictureInPictureActive = false
    private var didCleanUp = false

    init(request: PlaybackRequest, onProgress: @escaping (Double, Double) -> Void, onFinish: @escaping () -> Void) {
        self.request = request
        self.onProgress = onProgress
        self.onFinish = onFinish
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is niet beschikbaar") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        delegate = self
        allowsPictureInPicturePlayback = true
        canStartPictureInPictureAutomaticallyFromInline = true
        updatesNowPlayingInfoCenter = true

        let item = AVPlayerItem(url: request.url)
        if request.kind == .live { item.preferredForwardBufferDuration = 4 }
        var metadata: [AVMetadataItem] = [makeMetadata(.commonIdentifierTitle, request.title)]
        if let subtitle = request.subtitle { metadata.append(makeMetadata(.iTunesMetadataTrackSubTitle, subtitle)) }
        item.externalMetadata = metadata

        let player = AVPlayer(playerItem: item)
        self.player = player

        statusObservation = item.observe(\.status, options: [.new]) { [weak self] observedItem, _ in
            let status = observedItem.status
            let error = observedItem.error
            Task { @MainActor [weak self] in
                self?.handle(status: status, error: error)
            }
        }
        timeObserver = player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 10, preferredTimescale: 1), queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.reportProgress() }
        }
        player.play()
    }

    private func makeMetadata(_ identifier: AVMetadataIdentifier, _ value: String) -> AVMetadataItem {
        let item = AVMutableMetadataItem()
        item.identifier = identifier
        item.value = value as NSString
        item.extendedLanguageTag = "und"
        return item
    }

    private func handle(status: AVPlayerItem.Status, error: Error?) {
        switch status {
        case .readyToPlay:
            if !didSeek, request.startAt > 5 {
                didSeek = true
                player?.seek(to: CMTime(seconds: request.startAt, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
            }
        case .failed:
            showError(error)
        default:
            break
        }
    }

    private func reportProgress() {
        guard request.kind != .live, let item = player?.currentItem else { return }
        let position = item.currentTime().seconds
        let duration = item.duration.seconds
        guard position.isFinite, duration.isFinite, duration > 0, position > 0 else { return }
        onProgress(position, duration)
    }

    private func showError(_ error: Error?) {
        let ext = request.url.pathExtension.lowercased()
        var message = "Deze stream kan niet worden afgespeeld."
        if ["mkv", "avi", "wmv", "flv"].contains(ext) {
            message += " Het formaat .\(ext) wordt niet ondersteund door de ingebouwde iOS-speler."
        } else if let error {
            message += "\n\n\(error.localizedDescription)"
        }
        let alert = UIAlertController(title: "Afspelen mislukt", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Sluiten", style: .default) { [weak self] _ in
            self?.dismiss(animated: true)
        })
        present(alert, animated: true)
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        reportProgress()
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        if presentingViewController == nil && !isPictureInPictureActive {
            cleanUp()
        }
    }

    private func cleanUp() {
        guard !didCleanUp else { return }
        didCleanUp = true
        reportProgress()
        player?.pause()
        if let timeObserver { player?.removeTimeObserver(timeObserver) }
        timeObserver = nil
        statusObservation = nil
        onFinish()
    }

    // MARK: Picture-in-Picture

    func playerViewControllerWillStartPictureInPicture(_ playerViewController: AVPlayerViewController) {
        isPictureInPictureActive = true
    }

    func playerViewControllerDidStopPictureInPicture(_ playerViewController: AVPlayerViewController) {
        isPictureInPictureActive = false
        if presentingViewController == nil { cleanUp() }
    }

    func playerViewController(_ playerViewController: AVPlayerViewController,
                              restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void) {
        guard presentingViewController == nil, let top = PlayerPresenter.topViewController() else {
            completionHandler(true)
            return
        }
        top.present(self, animated: true) { completionHandler(true) }
    }
}
