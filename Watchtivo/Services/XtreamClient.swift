import Foundation

/// Client voor de Xtream Codes `player_api.php`.
struct XtreamClient {
    let baseURL: URL
    let username: String
    let password: String

    init(server: String, username: String, password: String) throws {
        var s = server.trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.lowercased().hasPrefix("http://") && !s.lowercased().hasPrefix("https://") {
            s = "http://" + s
        }
        for marker in ["/player_api.php", "/get.php", "/xmltv.php"] {
            if let r = s.range(of: marker, options: .caseInsensitive) { s = String(s[..<r.lowerBound]) }
        }
        while s.hasSuffix("/") { s.removeLast() }
        guard let url = URL(string: s), url.host != nil else { throw PlaylistError.invalidURL }
        self.baseURL = url
        self.username = username.trimmingCharacters(in: .whitespacesAndNewlines)
        self.password = password
    }

    // MARK: Stream-URL's

    private var root: String { baseURL.absoluteString }
    private func enc(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))) ?? s
    }

    func movieURL(id: String, ext: String?) -> URL? {
        URL(string: "\(root)/movie/\(enc(username))/\(enc(password))/\(id).\(ext ?? "mp4")")
    }

    func episodeURL(id: String, ext: String?) -> URL? {
        URL(string: "\(root)/series/\(enc(username))/\(enc(password))/\(id).\(ext ?? "mp4")")
    }

    func liveURL(id: String) -> URL? {
        URL(string: "\(root)/live/\(enc(username))/\(enc(password))/\(id).m3u8")
    }

    // MARK: API

    private func request(action: String?, extra: [URLQueryItem] = []) async throws -> Any {
        guard var comps = URLComponents(url: baseURL.appendingPathComponent("player_api.php"), resolvingAgainstBaseURL: false) else {
            throw PlaylistError.invalidURL
        }
        var items = [URLQueryItem(name: "username", value: username), URLQueryItem(name: "password", value: password)]
        if let action { items.append(URLQueryItem(name: "action", value: action)) }
        comps.queryItems = items + extra
        guard let url = comps.url else { throw PlaylistError.invalidURL }
        let data = try await HTTP.data(from: url, timeout: 90)
        return try JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])
    }

    private func list(_ action: String) async throws -> [JSONObject] {
        let result = try await request(action: action)
        if let array = result as? [JSONObject] { return array }
        // Sommige servers sturen een dictionary met ID's als sleutels.
        if let dict = result as? JSONObject { return dict.values.compactMap { $0 as? JSONObject } }
        return []
    }

    func authenticate() async throws {
        let result = try await request(action: nil)
        guard let obj = result as? JSONObject,
              let info = obj["user_info"] as? JSONObject,
              JSONValue.int(info["auth"]) == 1 else {
            throw PlaylistError.authFailed
        }
    }

    func loadLibrary() async throws -> LibrarySnapshot {
        try await authenticate()

        async let vodCategories = list("get_vod_categories")
        async let vodStreams = list("get_vod_streams")
        async let seriesCategories = list("get_series_categories")
        async let seriesList = list("get_series")
        async let liveCategories = list("get_live_categories")
        async let liveStreams = list("get_live_streams")

        let vc = try await vodCategories
        let vs = try await vodStreams
        let sc = try await seriesCategories
        let sl = try await seriesList
        let lc = try await liveCategories
        let ls = try await liveStreams

        var snapshot = LibrarySnapshot()
        snapshot.categories = categories(vc, kind: .movie) + categories(sc, kind: .series) + categories(lc, kind: .live)
        snapshot.movies = vs.compactMap(parseMovie)
        snapshot.series = sl.compactMap(parseSeries)
        snapshot.channels = ls.compactMap(parseChannel)
        snapshot.loadedAt = Date()
        if snapshot.isEmpty { throw PlaylistError.emptyPlaylist }
        return snapshot
    }

    func episodes(seriesID: String) async throws -> [Episode] {
        let result = try await request(action: "get_series_info", extra: [URLQueryItem(name: "series_id", value: seriesID)])
        guard let obj = result as? JSONObject else { return [] }
        var groups: [Any] = []
        if let dict = obj["episodes"] as? JSONObject {
            groups = Array(dict.values)
        } else if let array = obj["episodes"] as? [Any] {
            groups = array
        }
        var episodes: [Episode] = []
        for group in groups {
            let entries: [JSONObject]
            if let array = group as? [JSONObject] {
                entries = array
            } else if let single = group as? JSONObject {
                entries = [single]
            } else {
                entries = []
            }
            episodes.append(contentsOf: entries.compactMap(parseEpisode))
        }
        return episodes.sorted { ($0.season, $0.number) < ($1.season, $1.number) }
    }

    // MARK: Parsing

    private func categories(_ list: [JSONObject], kind: MediaKind) -> [MediaCategory] {
        list.compactMap { o in
            guard let id = JSONValue.string(o["category_id"]), let name = JSONValue.string(o["category_name"]) else { return nil }
            return MediaCategory(id: "\(kind.rawValue)-\(id)", name: name, kind: kind)
        }
    }

    private func parseMovie(_ o: JSONObject) -> Movie? {
        guard let id = JSONValue.string(o["stream_id"]), let name = JSONValue.string(o["name"]) else { return nil }
        let cleaned = TitleCleaner.clean(name)
        return Movie(
            id: "movie-\(id)",
            name: name,
            title: cleaned.title,
            year: cleaned.year ?? JSONValue.int(o["year"]),
            posterURL: JSONValue.url(o["stream_icon"]),
            categoryID: JSONValue.string(o["category_id"]).map { "movie-\($0)" },
            streamURL: movieURL(id: id, ext: JSONValue.string(o["container_extension"])),
            added: JSONValue.date(o["added"]),
            rating: JSONValue.double(o["rating"]).flatMap { $0 > 0 ? $0 : nil },
            tmdbID: JSONValue.int(o["tmdb"]) ?? JSONValue.int(o["tmdb_id"])
        )
    }

    private func parseSeries(_ o: JSONObject) -> Series? {
        guard let id = JSONValue.string(o["series_id"]), let name = JSONValue.string(o["name"]) else { return nil }
        let cleaned = TitleCleaner.clean(name)
        let releaseYear = JSONValue.string(o["releaseDate"] ?? o["release_date"]).flatMap { Int($0.prefix(4)) }
        let backdrop = (o["backdrop_path"] as? [Any])?.first.flatMap { JSONValue.url($0) } ?? JSONValue.url(o["backdrop_path"])
        return Series(
            id: "series-\(id)",
            sourceID: id,
            name: name,
            title: cleaned.title,
            year: cleaned.year ?? releaseYear,
            posterURL: JSONValue.url(o["cover"]),
            backdropURL: backdrop,
            plot: JSONValue.string(o["plot"]),
            categoryID: JSONValue.string(o["category_id"]).map { "series-\($0)" },
            added: JSONValue.date(o["last_modified"]),
            rating: JSONValue.double(o["rating"]).flatMap { $0 > 0 ? $0 : nil },
            tmdbID: JSONValue.int(o["tmdb"]) ?? JSONValue.int(o["tmdb_id"]),
            episodes: []
        )
    }

    private func parseChannel(_ o: JSONObject) -> Channel? {
        guard let id = JSONValue.string(o["stream_id"]), let name = JSONValue.string(o["name"]) else { return nil }
        return Channel(
            id: "live-\(id)",
            name: name,
            number: JSONValue.int(o["num"]),
            logoURL: JSONValue.url(o["stream_icon"]),
            categoryID: JSONValue.string(o["category_id"]).map { "live-\($0)" },
            streamURL: liveURL(id: id),
            epgID: JSONValue.string(o["epg_channel_id"])
        )
    }

    private func parseEpisode(_ e: JSONObject) -> Episode? {
        guard let id = JSONValue.string(e["id"]) else { return nil }
        let info = e["info"] as? JSONObject
        let number = JSONValue.int(e["episode_num"]) ?? 0
        return Episode(
            id: "ep-\(id)",
            title: JSONValue.string(e["title"]) ?? "Aflevering \(number)",
            season: JSONValue.int(e["season"]) ?? 1,
            number: number,
            streamURL: episodeURL(id: id, ext: JSONValue.string(e["container_extension"])),
            imageURL: JSONValue.url(info?["movie_image"]) ?? JSONValue.url(info?["cover_big"]),
            plot: JSONValue.string(info?["plot"]),
            duration: JSONValue.double(info?["duration_secs"]).flatMap { $0 > 0 ? $0 : nil }
        )
    }
}
