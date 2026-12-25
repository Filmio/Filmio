import UIKit

/// Ondertitels die als plaatje in het bestand staan (Blu-ray en dvd, vaak bij grote 4K-bestanden). Een plaatje is gemaakt
/// voor een vast doek, meestal 1920 bij 1080; dat doek ligt even breed en in het midden over het beeld.
final class SubtitlePictures: UIView {
    struct Item {
        let image: CGImage
        /// Plek op het doek, van 0 tot 1
        let place: CGRect
        let canvas: CGSize
    }

    var video = CGSize.zero { didSet { if video != oldValue { setNeedsLayout() } } }
    var gravity = UIView.ContentMode.scaleAspectFit { didSet { if gravity != oldValue { setNeedsLayout() } } }
    var items: [Item] = [] {
        didSet {
            if items.isEmpty, oldValue.isEmpty { return }
            subviews.forEach { $0.removeFromSuperview() }
            for item in items { addSubview(UIImageView(image: UIImage(cgImage: item.image))) }
            setNeedsLayout()
        }
    }

    /// Over het beeld heen, zonder aanrakingen tegen te houden
    func cover(_ container: UIView) {
        frame = container.bounds
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        isUserInteractionEnabled = false
        container.addSubview(self)
    }

    /// Waar het beeld zelf staat
    private var picture: CGRect {
        guard video.width > 0, video.height > 0, gravity != .scaleToFill else { return bounds }
        let wide = bounds.width / video.width, high = bounds.height / video.height
        let scale = gravity == .scaleAspectFill ? max(wide, high) : min(wide, high)
        let size = CGSize(width: video.width * scale, height: video.height * scale)
        return CGRect(x: bounds.midX - size.width / 2, y: bounds.midY - size.height / 2, width: size.width, height: size.height)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        guard bounds.width > 0, bounds.height > 0 else { return }
        let picture = self.picture
        for (item, view) in zip(items, subviews) {
            let known = item.canvas.width > 0 && item.canvas.height > 0
            let height = known ? picture.width * item.canvas.height / item.canvas.width : picture.height
            var frame = CGRect(x: picture.minX + item.place.minX * picture.width, y: picture.midY - height / 2 + item.place.minY * height,
                               width: item.place.width * picture.width, height: item.place.height * height)
            // Valt de regel buiten het scherm (film breder dan het doek, of ingezoomd beeld), dan schuift hij erin
            if frame.maxY > bounds.maxY - 6 { frame.origin.y = bounds.maxY - 6 - frame.height }
            if frame.minY < 6 { frame.origin.y = 6 }
            if frame.width > bounds.width { frame.origin.x = bounds.midX - frame.width / 2 }
            else { frame.origin.x = min(max(frame.minX, 0), bounds.width - frame.width) }
            view.frame = frame
        }
    }
}
