import AetherEngine
import UIKit

/// Vraag van de app om een beeld uit de film: "nummer|seconden|1 als er een tweede verbinding open mag"
struct StillQuestion {
    let id: String
    let seconds: Double
    let extra: Bool

    init?(_ text: String) {
        let parts = text.split(separator: "|").map(String.init)
        guard parts.count == 3, let seconds = Double(parts[1]) else { return nil }
        id = parts[0]
        self.seconds = seconds
        extra = parts[2] == "1"
    }

    /// Zonder beeld is het antwoord leeg; de app toont dan alleen de tijd
    func answer(_ image: CGImage?) -> [String: Any] {
        let data = image.flatMap { UIImage(cgImage: $0).jpegData(compressionQuality: 0.7) }
        return ["type": "still", "id": id, "image": data.map { "data:image/jpeg;base64," + $0.base64EncodedString() } ?? ""]
    }
}

/// Beelden uit een film terwijl een andere speler hem afspeelt. KSPlayer vindt deze klasse op naam.
/// Het antwoord gaat als melding van die speler naar de app.
@objc(WatchtivoStills)
@MainActor
public final class Stills: NSObject {
    private var frames: FrameExtractor?

    @objc public override init() { super.init() }

    /// url, question en sender (de brug die het vraagt)
    @objc(ask:)
    public func ask(_ info: NSDictionary) {
        guard let text = info["question"] as? String, let ask = StillQuestion(text), let sender = info["sender"] as? NSObject else { return }
        if frames == nil, let address = info["url"] as? String, let url = URL(string: address) { frames = FrameExtractor(url: url) }
        let frames = self.frames
        Task {
            let image = await frames?.thumbnail(at: ask.seconds, maxWidth: 400)
            NotificationCenter.default.post(name: Notification.Name("WatchtivoEngineEvent"), object: sender, userInfo: ask.answer(image))
        }
    }

    @objc public func stop() {
        if let frames { Task { await frames.shutdown() } }
        frames = nil
    }
}
