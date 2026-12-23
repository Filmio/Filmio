import SwiftUI

// MARK: - Beoordelingen

struct RatingChips: View {
    let ratings: Ratings

    var body: some View {
        if !ratings.isEmpty {
            HStack(spacing: 8) {
                if let v = ratings.imdb { RatingChip(label: "IMDb", color: Theme.imdb, value: String(format: "%.1f", v)) }
                if let v = ratings.tmdb { RatingChip(label: "TMDB", color: Theme.tmdb, value: String(format: "%.1f", v)) }
                if let v = ratings.rottenTomatoes { RatingChip(label: "RT", color: Theme.rottenTomatoes, value: "\(v)%") }
                if let v = ratings.popcorn { RatingChip(icon: "popcorn.fill", color: Theme.popcorn, value: "\(v)%") }
            }
            .lineLimit(1)
            .minimumScaleFactor(0.75)
        }
    }
}

struct RatingChip: View {
    var label: String? = nil
    var icon: String? = nil
    let color: Color
    let value: String

    var body: some View {
        HStack(spacing: 7) {
            if let icon {
                Image(systemName: icon)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(color)
            } else if let label {
                Text(label)
                    .font(.system(size: 13, weight: .heavy))
                    .foregroundStyle(color)
            }
            Text(value)
                .font(.system(size: 16, weight: .semibold))
                .monospacedDigit()
                .foregroundStyle(.white)
        }
        .padding(.horizontal, 11)
        .padding(.vertical, 6)
        .background(Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
    }
}

// MARK: - Pagina-indicator

struct PageDots: View {
    let count: Int
    let index: Int

    var body: some View {
        HStack(spacing: 6) {
            ForEach(0..<count, id: \.self) { i in
                Capsule()
                    .fill(Color.white.opacity(i == index ? 1 : 0.32))
                    .frame(width: i == index ? 18 : 6, height: 6)
            }
        }
        .animation(.snappy, value: index)
    }
}

// MARK: - Koppen

struct SectionHeader: View {
    let title: String
    var showsChevron = false

    var body: some View {
        HStack(spacing: 6) {
            Text(title)
                .font(.system(size: 21, weight: .semibold))
            if showsChevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 17, weight: .bold))
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, Theme.horizontalPadding)
    }
}

struct ScreenHeader: View {
    let title: String

    var body: some View {
        HStack(alignment: .center) {
            Text(title)
                .font(.system(size: 34, weight: .bold))
                .foregroundStyle(.white)
            Spacer()
            TopActionsBar()
        }
        .padding(.horizontal, Theme.horizontalPadding)
        .padding(.top, 6)
    }
}

/// Zwevende glazen capsule met zoeken en profielfoto (rechtsboven in het ontwerp).
struct TopActionsBar: View {
    @Environment(AppRouter.self) private var router

    var body: some View {
        HStack(spacing: 12) {
            Button {
                router.showSearch = true
            } label: {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 21, weight: .semibold))
                    .frame(width: 40, height: 40)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Zoeken")
            Button {
                router.tab = .settings
            } label: {
                AvatarView(size: 38)
            }
            .accessibilityLabel("Profiel")
        }
        .buttonStyle(.plain)
        .foregroundStyle(.white)
        .padding(.leading, 12)
        .padding(.trailing, 5)
        .padding(.vertical, 5)
        .glassCapsule()
    }
}

// MARK: - Posters

struct PosterCard: View {
    let item: PosterItem
    var width: CGFloat? = Theme.posterWidth
    var dimsUnavailable = false
    @Environment(UserDataStore.self) private var userData

    var body: some View {
        let isFavorite = userData.isFavorite(item.id)
        let isWatched = userData.isWatched(item.id)

        Color.clear
            .aspectRatio(2.0 / 3.0, contentMode: .fit)
            .frame(width: width)
            .overlay {
                CachedImage(url: item.posterURL) { PosterPlaceholder(title: item.title) }
            }
            .clipShape(RoundedRectangle(cornerRadius: Theme.posterRadius, style: .continuous))
            .overlay(alignment: .topLeading) {
                VStack(alignment: .leading, spacing: 4) {
                    if let rank = item.rank {
                        Text("\(rank)")
                            .font(.system(size: 30, weight: .heavy))
                            .foregroundStyle(.white)
                            .shadow(color: .black.opacity(0.65), radius: 6)
                    }
                    if isFavorite {
                        Image(systemName: "heart.fill")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(.white)
                            .shadow(color: .black.opacity(0.5), radius: 4)
                    }
                }
                .padding(.leading, 9)
                .padding(.top, 5)
            }
            .overlay(alignment: .bottomTrailing) {
                if isWatched {
                    Image(systemName: "checkmark")
                        .font(.system(size: 12, weight: .heavy))
                        .foregroundStyle(.white)
                        .frame(width: 24, height: 24)
                        .background(Color.black.opacity(0.55), in: Circle())
                        .padding(8)
                }
            }
            .opacity(dimsUnavailable && !item.isAvailable ? 0.55 : 1)
            .contentShape(RoundedRectangle(cornerRadius: Theme.posterRadius))
            .contextMenu {
                Button {
                    userData.toggleFavorite(item.id)
                } label: {
                    Label(isFavorite ? "Verwijder uit favorieten" : "Voeg toe aan favorieten",
                          systemImage: isFavorite ? "heart.slash" : "heart")
                }
                Button {
                    userData.toggleWatched(item.id)
                } label: {
                    Label(isWatched ? "Markeer als niet bekeken" : "Markeer als bekeken",
                          systemImage: isWatched ? "eye.slash" : "checkmark.circle")
                }
            }
    }
}

struct PosterPlaceholder: View {
    let title: String
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color.white.opacity(0.1), Color.white.opacity(0.03)], startPoint: .top, endPoint: .bottom)
            Text(title)
                .font(.system(size: 13, weight: .semibold))
                .multilineTextAlignment(.center)
                .foregroundStyle(.white.opacity(0.6))
                .padding(10)
        }
    }
}

struct PosterRow: View {
    let title: String
    let items: [PosterItem]
    var seeAll: Route? = nil
    var dimsUnavailable = false

    var body: some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                if let seeAll {
                    NavigationLink(value: seeAll) {
                        SectionHeader(title: title, showsChevron: true)
                    }
                    .buttonStyle(.plain)
                } else {
                    SectionHeader(title: title)
                }
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 12) {
                        ForEach(items) { item in
                            NavigationLink(value: item.route) {
                                PosterCard(item: item, dimsUnavailable: dimsUnavailable)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, Theme.horizontalPadding)
                }
            }
        }
    }
}

struct PosterGrid: View {
    let items: [PosterItem]
    var showsTitles = true
    var dimsUnavailable = false

    private let columns = [GridItem(.adaptive(minimum: 104, maximum: 160), spacing: 12)]

    var body: some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 18) {
            ForEach(items) { item in
                NavigationLink(value: item.route) {
                    VStack(alignment: .leading, spacing: 6) {
                        PosterCard(item: item, width: nil, dimsUnavailable: dimsUnavailable)
                        if showsTitles {
                            Text(item.title)
                                .font(.system(size: 12, weight: .medium))
                                .foregroundStyle(Theme.secondaryText)
                                .lineLimit(1)
                        }
                    }
                }
                .buttonStyle(.plain)
            }
        }
    }
}

struct PosterGridScreen: View {
    let title: String
    let items: [PosterItem]

    var body: some View {
        ScrollView {
            PosterGrid(items: items, dimsUnavailable: true)
                .padding(.horizontal, Theme.horizontalPadding)
                .padding(.vertical, 12)
        }
        .background(AmbientBackground(url: items.first?.subject.tmdb?.backdropURL))
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.large)
    }
}

// MARK: - Categorieën

struct CategoryChips: View {
    static let favoritesID = "__favorites__"

    let categories: [MediaCategory]
    @Binding var selection: String?
    var includeFavorites = true

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(spacing: 8) {
                chip("Alles", id: nil)
                if includeFavorites { chip("Favorieten", id: Self.favoritesID, icon: "heart.fill") }
                ForEach(categories) { category in
                    chip(category.name, id: category.id)
                }
            }
            .padding(.horizontal, Theme.horizontalPadding)
        }
        .frame(height: 36)
    }

    private func chip(_ title: String, id: String?, icon: String? = nil) -> some View {
        let isSelected = selection == id
        return Button {
            withAnimation(.snappy) { selection = id }
        } label: {
            HStack(spacing: 5) {
                if let icon { Image(systemName: icon).font(.system(size: 11, weight: .bold)) }
                Text(title).lineLimit(1)
            }
            .font(.system(size: 14, weight: .semibold))
            .foregroundStyle(isSelected ? Color.black : Color.white)
            .padding(.horizontal, 14)
            .frame(height: 34)
            .background(isSelected ? Color.white : Theme.chipBackground, in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Voortgang

struct ProgressBar: View {
    let value: Double
    var height: CGFloat = 5

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.28))
                Capsule().fill(Color.white).frame(width: max(height, geo.size.width * value))
            }
        }
        .frame(height: height)
    }
}

// MARK: - Navigatie

extension View {
    func watchtivoDestinations() -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .detail(let subject):
                DetailView(subject: subject)
            case .list(let title, let items):
                PosterGridScreen(title: title, items: items)
            case .provider(let provider):
                ProviderScreen(provider: provider)
            }
        }
    }
}
