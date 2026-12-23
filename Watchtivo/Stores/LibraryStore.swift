import Foundation
import Observation

/// Beheert de playlists en de ingeladen bibliotheek (films, series, zenders).
@MainActor
@Observable
final class LibraryStore {
    private(set) var playlists: [Playlist] = []
    private(set) var activePlaylistID: UUID? = nil
    private(set) var snapshot = LibrarySnapshot()
    private(set) var recentMovies: [Movie] = []
    private(set) var recentSeries: [Series] = []
    private(set) var isLoading = false
    var errorMessage: String? = nil

    @ObservationIgnored private var categoriesByKind: [MediaKind: [MediaCategory]] = [:]
    @ObservationIgnored private var movieByTMDB: [Int: Movie] = [:]
    @ObservationIgnored private var seriesByTMDB: [Int: Series] = [:]
    @ObservationIgnored private var movieByTitle: [String: [Movie]] = [:]
    @ObservationIgnored private var seriesByTitle: [String: [Series]] = [:]
    @ObservationIgnored private var movieKeys: [String] = []
    @ObservationIgnored private var seriesKeys: [String] = []
    @ObservationIgnored private var channelKeys: [String] = []
    @ObservationIgnored private var episodeCache: [String: [Episode]] = [:]

    var activePlaylist: Playlist? { playlists.first { $0.id == activePlaylistID } ?? playlists.first }
    var hasPlaylist: Bool { !playlists.isEmpty }
    var movies: [Movie] { snapshot.movies }
    var series: [Series] { snapshot.series }
    var channels: [Channel] { snapshot.channels }

    init() {
        loadPlaylists()
        Task { await restore() }
    }

    func categories(_ kind: MediaKind) -> [MediaCategory] {
        _ = snapshot.loadedAt // registreert observatie
        return categoriesByKind[kind] ?? []
    }

    // MARK: Playlists

    func add(_ playlist: Playlist, password: String) async throws {
        let snap = try await Self.fetch(playlist, password: password)
        if playlist.kind == .xtream { Keychain.set(password, account: playlist.id.uuidString) }
        playlists.append(playlist)
        activePlaylistID = playlist.id
        savePlaylists()
        apply(snap)
        await Self.writeCache(snap, for: playlist.id)
    }

    func select(_ playlist: Playlist) async {
        guard playlist.id != activePlaylistID else { return }
        activePlaylistID = playlist.id
        savePlaylists()
        apply(LibrarySnapshot())
        await restore()
    }

    func remove(_ playlist: Playlist) {
        playlists.removeAll { $0.id == playlist.id }
        Keychain.delete(playlist.id.uuidString)
        try? FileManager.default.removeItem(at: Self.cacheURL(for: playlist.id))
        if activePlaylistID == playlist.id {
            activePlaylistID = playlists.first?.id
            apply(LibrarySnapshot())
            Task { await restore() }
        }
        savePlaylists()
    }

    func refresh() async {
        guard let playlist = activePlaylist, !isLoading else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let snap = try await Self.fetch(playlist, password: Keychain.get(playlist.id.uuidString) ?? "")
            apply(snap)
            await Self.writeCache(snap, for: playlist.id)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func restore() async {
        guard let playlist = activePlaylist else { return }
        let url = Self.cacheURL(for: playlist.id)
        let cached = await Task.detached(priority: .userInitiated) { () -> LibrarySnapshot? in
            guard let data = try? Data(contentsOf: url) else { return nil }
            return try? JSONDecoder().decode(LibrarySnapshot.self, from: data)
        }.value
        if let cached { apply(cached) }
        let isStale = cached.map { Date().timeIntervalSince($0.loadedAt) > 6 * 3600 } ?? true
        if isStale { await refresh() }
    }

    func episodes(for series: Series) async throws -> [Episode] {
        if !series.episodes.isEmpty { return series.episodes }
        if let cached = episodeCache[series.id] { return cached }
        guard let playlist = activePlaylist, playlist.kind == .xtream else { return [] }
        let client = try XtreamClient(server: playlist.server, username: playlist.username,
                                      password: Keychain.get(playlist.id.uuidString) ?? "")
        let episodes = try await client.episodes(seriesID: series.sourceID)
        episodeCache[series.id] = episodes
        return episodes
    }

    // MARK: Koppelen & zoeken

    func matchMovie(_ item: TMDBItem) -> Movie? {
        if let movie = movieByTMDB[item.id] { return movie }
        return bestMatch(in: movieByTitle, item: item, year: \.year)
    }

    func matchSeries(_ item: TMDBItem) -> Series? {
        if let series = seriesByTMDB[item.id] { return series }
        return bestMatch(in: seriesByTitle, item: item, year: \.year)
    }

    private func bestMatch<T>(in index: [String: [T]], item: TMDBItem, year: KeyPath<T, Int?>) -> T? {
        for title in [item.title, item.originalTitle] {
            guard let candidates = index[TitleCleaner.normalize(title)], !candidates.isEmpty else { continue }
            guard let wanted = item.year else { return candidates.first }
            if let exact = candidates.first(where: { $0[keyPath: year] == wanted }) { return exact }
            if let close = candidates.first(where: { c in c[keyPath: year].map { abs($0 - wanted) <= 1 } ?? true }) { return close }
        }
        return nil
    }

    func search(_ query: String) -> LibrarySearchResults {
        let q = TitleCleaner.normalize(query)
        var results = LibrarySearchResults()
        guard !q.isEmpty else { return results }
        for (i, key) in movieKeys.enumerated() where key.contains(q) {
            results.movies.append(snapshot.movies[i])
            if results.movies.count >= 60 { break }
        }
        for (i, key) in seriesKeys.enumerated() where key.contains(q) {
            results.series.append(snapshot.series[i])
            if results.series.count >= 60 { break }
        }
        for (i, key) in channelKeys.enumerated() where key.contains(q) {
            results.channels.append(snapshot.channels[i])
            if results.channels.count >= 40 { break }
        }
        return results
    }

    // MARK: Intern

    private func apply(_ snap: LibrarySnapshot) {
        snapshot = snap
        recentMovies = Array(snap.movies.filter { $0.added != nil }.sorted { $0.added! > $1.added! }.prefix(20))
        recentSeries = Array(snap.series.filter { $0.added != nil }.sorted { $0.added! > $1.added! }.prefix(20))
        if recentMovies.isEmpty { recentMovies = Array(snap.movies.suffix(20).reversed()) }
        if recentSeries.isEmpty { recentSeries = Array(snap.series.suffix(20).reversed()) }
        episodeCache = [:]
        rebuildIndex()
    }

    private func rebuildIndex() {
        categoriesByKind = Dictionary(grouping: snapshot.categories, by: \.kind)
        movieByTMDB = [:]
        seriesByTMDB = [:]
        movieByTitle = [:]
        seriesByTitle = [:]
        movieKeys = snapshot.movies.map { TitleCleaner.normalize($0.title) }
        seriesKeys = snapshot.series.map { TitleCleaner.normalize($0.title) }
        channelKeys = snapshot.channels.map { TitleCleaner.normalize($0.name) }
        for (i, movie) in snapshot.movies.enumerated() {
            if let id = movie.tmdbID, movieByTMDB[id] == nil { movieByTMDB[id] = movie }
            movieByTitle[movieKeys[i], default: []].append(movie)
        }
        for (i, series) in snapshot.series.enumerated() {
            if let id = series.tmdbID, seriesByTMDB[id] == nil { seriesByTMDB[id] = series }
            seriesByTitle[seriesKeys[i], default: []].append(series)
        }
    }

    private func loadPlaylists() {
        let defaults = UserDefaults.standard
        if let data = defaults.data(forKey: SettingsKeys.playlists),
           let list = try? JSONDecoder().decode([Playlist].self, from: data) {
            playlists = list
        }
        if let id = defaults.string(forKey: SettingsKeys.activePlaylist).flatMap(UUID.init(uuidString:)) {
            activePlaylistID = id
        }
    }

    private func savePlaylists() {
        let defaults = UserDefaults.standard
        if let data = try? JSONEncoder().encode(playlists) { defaults.set(data, forKey: SettingsKeys.playlists) }
        defaults.set(activePlaylistID?.uuidString, forKey: SettingsKeys.activePlaylist)
    }

    nonisolated private static func fetch(_ playlist: Playlist, password: String) async throws -> LibrarySnapshot {
        switch playlist.kind {
        case .xtream:
            return try await XtreamClient(server: playlist.server, username: playlist.username, password: password).loadLibrary()
        case .m3u:
            return try await M3UParser.load(from: playlist.server)
        }
    }

    nonisolated private static func cacheURL(for id: UUID) -> URL {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Library", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("\(id.uuidString).json")
    }

    nonisolated private static func writeCache(_ snapshot: LibrarySnapshot, for id: UUID) async {
        guard let data = try? JSONEncoder().encode(snapshot) else { return }
        try? data.write(to: cacheURL(for: id), options: .atomic)
    }
}
