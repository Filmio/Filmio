import SwiftUI

struct HomeView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(UserDataStore.self) private var userData
    @Environment(AppSettings.self) private var settings
    @Environment(AppRouter.self) private var router
    @State private var model = HomeModel()
    @State private var heroIndex = 0

    private var reloadKey: String {
        "\(library.snapshot.loadedAt.timeIntervalSince1970)|\(settings.tmdbKey)|\(settings.mdblistKey)"
    }

    private var currentBackdrop: URL? {
        guard model.hero.indices.contains(heroIndex) else { return model.hero.first?.imageURL }
        return model.hero[heroIndex].imageURL
    }

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
                ScrollView(showsIndicators: false) {
                    VStack(alignment: .leading, spacing: 30) {
                        if !model.hero.isEmpty {
                            HeroCarousel(entries: model.hero, index: $heroIndex,
                                         height: max(440, (geo.size.height + geo.safeAreaInsets.top) * 0.56))
                        } else {
                            Color.clear.frame(height: geo.safeAreaInsets.top + 70)
                        }

                        if library.isLoading && library.snapshot.isEmpty {
                            loadingCard
                        } else if let error = library.errorMessage, library.snapshot.isEmpty {
                            errorCard(error)
                        }

                        continueWatching

                        if !model.providers.isEmpty {
                            StreamingServicesRow(providers: model.providers)
                        }

                        if !model.tmdbEnabled {
                            tmdbHint
                        }

                        PosterRow(title: "Trending Films", items: model.trendingMovies,
                                  seeAll: .list(title: "Trending Films", items: model.trendingMovies),
                                  dimsUnavailable: model.trendingIsPreview == false)
                        PosterRow(title: "Trending Series", items: model.trendingSeries,
                                  seeAll: .list(title: "Trending Series", items: model.trendingSeries),
                                  dimsUnavailable: model.trendingIsPreview == false)
                        PosterRow(title: "Recent toegevoegd · Films",
                                  items: library.recentMovies.map { PosterItem(movie: $0) })
                        PosterRow(title: "Recent toegevoegd · Series",
                                  items: library.recentSeries.map { PosterItem(series: $0) })
                    }
                    .padding(.bottom, 28)
                }
                .ignoresSafeArea(edges: .top)
            }
            .background(AmbientBackground(url: currentBackdrop))
            .overlay(alignment: .topTrailing) {
                TopActionsBar()
                    .padding(.trailing, Theme.horizontalPadding)
                    .padding(.top, 4)
            }
            .toolbar(.hidden, for: .navigationBar)
            .watchtivoDestinations()
        }
        .task(id: reloadKey) {
            // Even wachten zodat typen in Instellingen niet bij elke toets herlaadt.
            try? await Task.sleep(for: .milliseconds(400))
            guard !Task.isCancelled else { return }
            await model.load(library: library, tmdbEnabled: !settings.tmdbKey.trimmingCharacters(in: .whitespaces).isEmpty)
            if heroIndex >= model.hero.count { heroIndex = 0 }
        }
        .task(id: heroIndex) {
            // Automatisch doorbladeren van de hero.
            try? await Task.sleep(for: .seconds(9))
            guard !Task.isCancelled, router.tab == .home, model.hero.count > 1 else { return }
            withAnimation(.easeInOut(duration: 0.6)) { heroIndex = (heroIndex + 1) % model.hero.count }
        }
    }

    @ViewBuilder
    private var continueWatching: some View {
        let entries = userData.continueWatching
        if !entries.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeader(title: "Verder kijken")
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: 14) {
                        ForEach(entries) { entry in
                            ContinueWatchingCard(progress: entry)
                        }
                    }
                    .padding(.horizontal, Theme.horizontalPadding)
                }
            }
        }
    }

    private var loadingCard: some View {
        HStack(spacing: 12) {
            ProgressView()
            Text("Bibliotheek laden…")
                .foregroundStyle(Theme.secondaryText)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 24)
    }

    private func errorCard(_ message: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("Kon de playlist niet laden", systemImage: "exclamationmark.triangle.fill")
                .font(.headline)
                .foregroundStyle(.orange)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(Theme.secondaryText)
            Button("Opnieuw proberen") { Task { await library.refresh() } }
                .font(.subheadline.weight(.semibold))
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .padding(.horizontal, Theme.horizontalPadding)
    }

    private var tmdbHint: some View {
        Button {
            router.tab = .settings
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "sparkles.tv.fill")
                    .font(.system(size: 26))
                    .foregroundStyle(Theme.tmdb)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Voeg een TMDB-sleutel toe")
                        .font(.system(size: 16, weight: .semibold))
                    Text("Voor trending titels, logo's, beschrijvingen en beoordelingen.")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.secondaryText)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .foregroundStyle(Theme.secondaryText)
            }
            .padding(16)
            .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .padding(.horizontal, Theme.horizontalPadding)
    }
}

// MARK: - Hero

struct HeroCarousel: View {
    let entries: [HeroEntry]
    @Binding var index: Int
    let height: CGFloat

    var body: some View {
        VStack(spacing: 22) {
            TabView(selection: $index) {
                ForEach(Array(entries.enumerated()), id: \.element.id) { offset, entry in
                    NavigationLink(value: entry.route) {
                        HeroPage(entry: entry)
                    }
                    .buttonStyle(.plain)
                    .tag(offset)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .frame(height: height)

            if entries.count > 1 {
                PageDots(count: entries.count, index: index)
                    .frame(maxWidth: .infinity)
            }
        }
    }
}

struct HeroPage: View {
    let entry: HeroEntry

    var body: some View {
        ZStack(alignment: .bottom) {
            FillImage(url: entry.imageURL)
                .mask(
                    LinearGradient(stops: [
                        .init(color: .black, location: 0),
                        .init(color: .black, location: 0.55),
                        .init(color: .clear, location: 1),
                    ], startPoint: .top, endPoint: .bottom)
                )
            LinearGradient(stops: [
                .init(color: .black.opacity(0.35), location: 0),
                .init(color: .clear, location: 0.22),
                .init(color: .clear, location: 0.42),
                .init(color: .black.opacity(0.45), location: 1),
            ], startPoint: .top, endPoint: .bottom)

            VStack(spacing: 14) {
                TitleLogo(logoURL: entry.logoURL, title: entry.title, maxWidth: 300, maxHeight: 120)
                if !entry.meta.isEmpty {
                    Text(entry.meta)
                        .font(.system(size: 17, weight: .medium))
                        .foregroundStyle(.white.opacity(0.92))
                        .multilineTextAlignment(.center)
                }
                RatingChips(ratings: entry.ratings)
                if !entry.overview.isEmpty {
                    Text(entry.overview)
                        .font(.system(size: 16))
                        .foregroundStyle(.white.opacity(0.72))
                        .multilineTextAlignment(.center)
                        .lineLimit(3)
                }
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 4)
        }
        .contentShape(Rectangle())
    }
}

// MARK: - Verder kijken

struct ContinueWatchingCard: View {
    let progress: WatchProgress
    @Environment(UserDataStore.self) private var userData

    private var subtitle: String {
        [progress.subtitle, progress.remainingMinutes > 0 ? "nog \(progress.remainingMinutes) min" : nil]
            .compactMap { $0 }
            .joined(separator: " · ")
    }

    var body: some View {
        Button {
            PlayerPresenter.play(PlaybackRequest(progress: progress), userData: userData)
        } label: {
            VStack(alignment: .leading, spacing: 10) {
                ZStack(alignment: .bottomLeading) {
                    FillImage(url: progress.imageURL)
                    LinearGradient(colors: [.clear, .black.opacity(0.75)], startPoint: .center, endPoint: .bottom)
                    VStack(alignment: .leading, spacing: 12) {
                        if let logo = progress.logoURL {
                            CachedImage(url: logo, contentMode: .fit) { fallbackTitle }
                                .frame(maxWidth: 180, maxHeight: 56, alignment: .leading)
                        } else {
                            fallbackTitle
                        }
                        ProgressBar(value: progress.fraction)
                    }
                    .padding(.horizontal, 12)
                    .padding(.bottom, 12)
                }
                .frame(width: 274, height: 154)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))

                VStack(alignment: .leading, spacing: 3) {
                    Text(progress.title)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text(subtitle)
                        .font(.system(size: 15))
                        .foregroundStyle(Theme.secondaryText)
                        .lineLimit(1)
                }
                .frame(width: 274, alignment: .leading)
            }
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button(role: .destructive) {
                userData.removeFromContinueWatching(progress)
            } label: {
                Label("Verwijderen uit Verder kijken", systemImage: "xmark.circle")
            }
        }
    }

    private var fallbackTitle: some View {
        Text(progress.title.uppercased())
            .font(.system(size: 30, weight: .black))
            .fontWidth(.compressed)
            .foregroundStyle(.white)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .shadow(color: .black.opacity(0.5), radius: 6)
    }
}

// MARK: - Streamingdiensten

struct StreamingServicesRow: View {
    let providers: [ProviderEntry]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Streamingdiensten")
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 12) {
                    ForEach(providers) { entry in
                        NavigationLink(value: Route.provider(entry.provider)) {
                            ProviderCard(entry: entry)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, Theme.horizontalPadding)
            }
        }
    }
}

struct ProviderCard: View {
    let entry: ProviderEntry

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            FillImage(url: entry.backdropURL)
            LinearGradient(colors: [.black.opacity(0.1), .black.opacity(0.8)], startPoint: .top, endPoint: .bottom)
            HStack(spacing: 10) {
                CachedImage(url: entry.provider.logoURL)
                    .frame(width: 34, height: 34)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                Text(entry.provider.name)
                    .font(.system(size: 19, weight: .heavy))
                    .fontWidth(.condensed)
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .padding(12)
        }
        .frame(width: 180, height: 108)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
    }
}

struct ProviderScreen: View {
    let provider: WatchProvider
    @Environment(LibraryStore.self) private var library
    @State private var kind: MediaKind = .movie
    @State private var items: [PosterItem] = []
    @State private var isLoading = true

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Picker("Type", selection: $kind) {
                    Text("Films").tag(MediaKind.movie)
                    Text("Series").tag(MediaKind.series)
                }
                .pickerStyle(.segmented)

                if isLoading {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                } else if items.isEmpty {
                    ContentUnavailableView("Geen titels gevonden", systemImage: "film.stack")
                } else {
                    PosterGrid(items: items, dimsUnavailable: true)
                }
            }
            .padding(Theme.horizontalPadding)
        }
        .background(AmbientBackground(url: items.first?.subject.tmdb?.backdropURL))
        .navigationTitle(provider.name)
        .task(id: kind) { await load() }
    }

    private func load() async {
        isLoading = true
        var all: [TMDBItem] = []
        for page in 1...3 {
            all += (try? await TMDBService.shared.discover(provider: provider.id, kind: kind, page: page)) ?? []
        }
        let mapped: [PosterItem] = all.map { item in
            if item.mediaType == .movie, let movie = library.matchMovie(item) { return PosterItem(movie: movie, tmdb: item) }
            if item.mediaType == .series, let series = library.matchSeries(item) { return PosterItem(series: series, tmdb: item) }
            return PosterItem(tmdb: item)
        }
        let unique = mapped.uniqued()
        items = unique.filter(\.isAvailable) + unique.filter { !$0.isAvailable }
        isLoading = false
    }
}
