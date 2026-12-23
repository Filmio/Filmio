import Foundation
import Observation

@MainActor
@Observable
final class HomeModel {
    var hero: [HeroEntry] = []
    var trendingMovies: [PosterItem] = []
    var trendingSeries: [PosterItem] = []
    var providers: [ProviderEntry] = []
    var tmdbEnabled = true
    var trendingIsPreview = false

    func load(library: LibraryStore, tmdbEnabled: Bool) async {
        self.tmdbEnabled = tmdbEnabled
        guard tmdbEnabled else {
            useLibraryFallback(library)
            return
        }

        let service = TMDBService.shared
        async let movieTask = service.trendingOrEmpty(.movie)
        async let showTask = service.trendingOrEmpty(.series)
        let movies = await movieTask
        let shows = await showTask
        guard !Task.isCancelled else { return }

        if movies.isEmpty && shows.isEmpty {
            useLibraryFallback(library)
            return
        }

        let movieItems = posterItems(movies, library: library)
        let showItems = posterItems(shows, library: library)
        trendingMovies = movieItems.items
        trendingSeries = showItems.items
        trendingIsPreview = movieItems.isPreview && showItems.isPreview

        await loadHero(movies: movies, shows: shows, library: library)
        await loadProviders()
    }

    private func useLibraryFallback(_ library: LibraryStore) {
        hero = library.recentMovies.prefix(10).map { HeroEntry(movie: $0) }
        trendingMovies = []
        trendingSeries = []
        providers = []
    }

    /// Trending-titels die in de playlist staan. Staat er niets in, dan tonen we de TMDB-lijst als voorbeeld.
    private func posterItems(_ items: [TMDBItem], library: LibraryStore) -> (items: [PosterItem], isPreview: Bool) {
        var matched: [PosterItem] = []
        for item in items {
            if item.mediaType == .movie, let movie = library.matchMovie(item) {
                matched.append(PosterItem(movie: movie, tmdb: item))
            } else if item.mediaType == .series, let series = library.matchSeries(item) {
                matched.append(PosterItem(series: series, tmdb: item))
            }
        }
        let isPreview = matched.isEmpty
        let list = (isPreview ? items.map { PosterItem(tmdb: $0) } : matched).uniqued()
        let ranked = list.prefix(20).enumerated().map { (index, item) -> PosterItem in
            var copy = item
            copy.rank = index + 1
            return copy
        }
        return (ranked, isPreview)
    }

    private func loadHero(movies: [TMDBItem], shows: [TMDBItem], library: LibraryStore) async {
        var available: [(TMDBItem, DetailSubject)] = []
        var others: [(TMDBItem, DetailSubject)] = []

        var interleaved: [TMDBItem] = []
        for i in 0..<max(movies.count, shows.count) {
            if i < movies.count { interleaved.append(movies[i]) }
            if i < shows.count { interleaved.append(shows[i]) }
        }

        for item in interleaved where item.backdropPath != nil {
            if item.mediaType == .movie, let movie = library.matchMovie(item) {
                available.append((item, DetailSubject(movie: movie, tmdb: item)))
            } else if item.mediaType == .series, let series = library.matchSeries(item) {
                available.append((item, DetailSubject(series: series, tmdb: item)))
            } else {
                others.append((item, DetailSubject(tmdb: item)))
            }
        }

        let picked = Array((available + others).prefix(10))
        hero = picked.map { HeroEntry(tmdb: $0.0, subject: $0.1) }

        let items = picked.map(\.0)
        let results = await withTaskGroup(of: (Int, TMDBDetails?, Ratings?).self,
                                          returning: [(Int, TMDBDetails?, Ratings?)].self) { group in
            for (index, item) in items.enumerated() {
                group.addTask {
                    async let details = TMDBService.shared.detailsOrNil(item)
                    async let ratings = RatingsService.shared.ratings(tmdbID: item.id, kind: item.mediaType)
                    return (index, await details, await ratings)
                }
            }
            var collected: [(Int, TMDBDetails?, Ratings?)] = []
            for await result in group { collected.append(result) }
            return collected
        }
        guard !Task.isCancelled else { return }
        var updated = hero
        for (index, details, ratings) in results where index < updated.count {
            updated[index].apply(details: details, ratings: ratings)
        }
        hero = updated
    }

    private func loadProviders() async {
        let list = await TMDBService.shared.providersOrEmpty()
        guard !list.isEmpty else {
            providers = []
            return
        }
        providers = list.map { ProviderEntry(provider: $0, backdropURL: nil) }

        let backdrops = await withTaskGroup(of: (Int, URL?).self, returning: [Int: URL].self) { group in
            for provider in list {
                group.addTask {
                    let items = (try? await TMDBService.shared.discover(provider: provider.id, kind: .movie)) ?? []
                    return (provider.id, items.first(where: { $0.backdropPath != nil })?.backdropURL)
                }
            }
            var map: [Int: URL] = [:]
            for await (id, url) in group { if let url { map[id] = url } }
            return map
        }
        guard !Task.isCancelled else { return }
        providers = list.map { ProviderEntry(provider: $0, backdropURL: backdrops[$0.id]) }
    }
}
