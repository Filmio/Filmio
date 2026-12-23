import SwiftUI

enum Theme {
    static let background = Color(red: 0.075, green: 0.078, blue: 0.072)
    static let accent = Color(red: 0.56, green: 0.82, blue: 0.38)
    static let secondaryText = Color.white.opacity(0.58)
    static let chipBackground = Color.white.opacity(0.1)

    static let imdb = Color(red: 0.96, green: 0.77, blue: 0.09)
    static let tmdb = Color(red: 0.0, green: 0.71, blue: 0.89)
    static let rottenTomatoes = Color(red: 0.36, green: 0.76, blue: 0.33)
    static let popcorn = Color(red: 0.93, green: 0.27, blue: 0.22)

    static let posterRadius: CGFloat = 14
    static let posterWidth: CGFloat = 112
    static let horizontalPadding: CGFloat = 16
}

extension View {
    /// Liquid Glass op iOS 26, anders een materiaal-achtergrond.
    @ViewBuilder
    func glassCapsule() -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular, in: Capsule())
        } else {
            self.background(.ultraThinMaterial, in: Capsule())
                .overlay(Capsule().strokeBorder(Color.white.opacity(0.12), lineWidth: 0.5))
        }
    }

    @ViewBuilder
    func glassCircle() -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular, in: Circle())
        } else {
            self.background(.ultraThinMaterial, in: Circle())
        }
    }
}

// MARK: - Afbeeldingen

struct CachedImage<Placeholder: View>: View {
    private let url: URL?
    private let contentMode: ContentMode
    private let placeholder: () -> Placeholder
    @State private var image: UIImage?

    init(url: URL?, contentMode: ContentMode = .fill, @ViewBuilder placeholder: @escaping () -> Placeholder) {
        self.url = url
        self.contentMode = contentMode
        self.placeholder = placeholder
        _image = State(initialValue: url.flatMap { ImagePipeline.shared.cached($0) })
    }

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .aspectRatio(contentMode: contentMode)
                    .transition(.opacity)
            } else {
                placeholder()
            }
        }
        .task(id: url) {
            guard let url else {
                image = nil
                return
            }
            if let cached = ImagePipeline.shared.cached(url) {
                image = cached
                return
            }
            image = nil
            let loaded = await ImagePipeline.shared.image(for: url)
            withAnimation(.easeOut(duration: 0.25)) { image = loaded }
        }
    }
}

extension CachedImage where Placeholder == Color {
    init(url: URL?, contentMode: ContentMode = .fill) {
        self.init(url: url, contentMode: contentMode) { Color.white.opacity(0.05) }
    }
}

/// Afbeelding die zijn frame vult en bijsnijdt.
struct FillImage: View {
    let url: URL?
    var body: some View {
        Color.clear
            .overlay { CachedImage(url: url) }
            .clipped()
    }
}

/// Wazige, getinte achtergrond op basis van de huidige artwork (zoals in het ontwerp).
struct AmbientBackground: View {
    let url: URL?

    var body: some View {
        ZStack {
            Theme.background
            if let url {
                Color.clear
                    .overlay { CachedImage(url: url) { Color.clear } }
                    .clipped()
                    .blur(radius: 70, opaque: true)
                    .opacity(0.5)
                    .mask(LinearGradient(colors: [.black, .black.opacity(0.55), .clear], startPoint: .top, endPoint: .bottom))
                    .id(url)
                    .transition(.opacity)
            }
            LinearGradient(colors: [.black.opacity(0.1), Theme.background.opacity(0.4)], startPoint: .top, endPoint: .bottom)
        }
        .animation(.easeInOut(duration: 0.7), value: url)
        .ignoresSafeArea()
    }
}

struct TitleLogo: View {
    let logoURL: URL?
    let title: String
    var maxWidth: CGFloat = 300
    var maxHeight: CGFloat = 110
    var alignment: Alignment = .center

    var body: some View {
        if let logoURL {
            CachedImage(url: logoURL, contentMode: .fit) { titleText }
                .frame(maxWidth: maxWidth, maxHeight: maxHeight, alignment: alignment)
                .shadow(color: .black.opacity(0.45), radius: 14, y: 4)
        } else {
            titleText
        }
    }

    private var titleText: some View {
        Text(title)
            .font(.system(size: 36, weight: .heavy))
            .fontWidth(.condensed)
            .multilineTextAlignment(alignment == .leading ? .leading : .center)
            .lineLimit(2)
            .minimumScaleFactor(0.6)
            .foregroundStyle(.white)
            .shadow(color: .black.opacity(0.5), radius: 10)
            .frame(maxWidth: maxWidth, alignment: alignment)
    }
}

struct AvatarView: View {
    @Environment(AppSettings.self) private var settings
    var size: CGFloat = 38

    var body: some View {
        Group {
            if let image = settings.profileImage {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                ZStack {
                    LinearGradient(colors: [Color(red: 0.36, green: 0.42, blue: 0.3), Color(red: 0.14, green: 0.16, blue: 0.13)],
                                   startPoint: .topLeading, endPoint: .bottomTrailing)
                    Image(systemName: "person.fill")
                        .font(.system(size: size * 0.45, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.85))
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
    }
}

struct WatchtivoLogo: View {
    var size: CGFloat = 80
    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.24, style: .continuous)
            .fill(LinearGradient(colors: [Color(red: 0.2, green: 0.26, blue: 0.16), Color(red: 0.05, green: 0.06, blue: 0.05)],
                                 startPoint: .topLeading, endPoint: .bottomTrailing))
            .overlay {
                Image(systemName: "play.fill")
                    .font(.system(size: size * 0.42, weight: .black))
                    .foregroundStyle(LinearGradient(colors: [.white, Theme.accent], startPoint: .top, endPoint: .bottom))
                    .offset(x: size * 0.03)
            }
            .frame(width: size, height: size)
            .shadow(color: Theme.accent.opacity(0.35), radius: 24)
    }
}
