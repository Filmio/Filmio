import Foundation

enum TMDBError: LocalizedError {
    case missingKey
    case http(Int)

    var errorDescription: String? {
        switch self {
        case .missingKey: "Er is geen TMDB API-sleutel ingesteld."
        case .http(401): "De TMDB API-sleutel is ongeldig."
        case .http(let code): "TMDB gaf een foutmelding (HTTP \(code))."
        }
    }
}

/// Metadata van The Movie Database: trending, logo's, genres, leeftijdsclassificatie, streamingdiensten.
actor TMDBService {
    static let shared = TMDBService()

    /// Netflix, Prime Video, Disney+, Apple TV+, HBO Max, Videoland, SkyShowtime
    static let featuredProviderIDs = [8, 119, 337, 350, 1899, 72, 1773]

    let language = "nl-NL"
    let region = "NL"

    private var detailCache: [String: TMDBDetails] = [:]
    private var trendingCache: [MediaKind: (date: Date, items: [TMDBItem])] = [:]
    private var cachedKey = ""

    private var apiKey: String {
        (UserDefaults.standard.string(forKey: SettingsKeys.tmdbKey) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var hasKey: Bool { !apiKey.isEmpty }

    private func get(_ path: String, _ params: [String: String] = [:]) async throws -> JSONObject {
        let key = apiKey
        guard !key.isEmpty else { throw TMDBError.missingKey }
        if key != cachedKey {
            cachedKey = key
            trendingCache = [:]
        }
        guard var comps = URLComponents(string: "https://api.themoviedb.org/3\(path)") else { throw PlaylistError.invalidURL }
        // Een v4 "Read Access Token" (JWT) is veel langer dan een v3 API-sleutel.
        let isBearer = key.count > 60
        var items = params.map { URLQueryItem(name: $0.key, value: $0.value) }
        if !isBearer { items.append(URLQueryItem(name: "api_key", value: key)) }
        comps.queryItems = items
        guard let url = comps.url else { throw PlaylistError.invalidURL }
        var request = URLRequest(url: url)
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if isBearer { request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization") }
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, http.statusCode != 200 { throw TMDBError.http(http.statusCode) }
        return (try JSONSerialization.jsonObject(with: data) as? JSONObject) ?? [:]
    }

    private func results(_ json: JSONObject, kind: MediaKind?) -> [TMDBItem] {
        ((json["results"] as? [JSONObject]) ?? []).compactMap { TMDBItem(json: $0, kind: kind) }
    }

    // MARK: Trending

    func trending(_ kind: MediaKind) async throws -> [TMDBItem] {
        if let cached = trendingCache[kind], Date().timeIntervalSince(cached.date) < 3600, apiKey == cachedKey {
            return cached.items
        }
        let path = kind == .movie ? "/trending/movie/week" : "/trending/tv/week"
        var all: [TMDBItem] = []
        for page in 1...2 {
            let json = try await get(path, ["language": language, "page": String(page)])
            all += results(json, kind: kind)
        }
        trendingCache[kind] = (Date(), all)
        return all
    }

    func trendingOrEmpty(_ kind: MediaKind) async -> [TMDBItem] {
        (try? await trending(kind)) ?? []
    }

    // MARK: Details

    func details(for item: TMDBItem) async throws -> TMDBDetails {
        let cacheKey = "\(item.mediaType.rawValue)-\(item.id)"
        if let cached = detailCache[cacheKey] { return cached }

        var details = TMDBDetails()
        let json: JSONObject
        if item.mediaType == .movie {
            json = try await get("/movie/\(item.id)", [
                "language": language,
                "append_to_response": "release_dates,images,credits",
                "include_image_language": "nl,en,null",
            ])
            details.runtime = JSONValue.int(json["runtime"]).flatMap { $0 > 0 ? $0 : nil }
            details.imdbID = JSONValue.string(json["imdb_id"])
            details.certification = movieCertification(json["release_dates"] as? JSONObject)
        } else {
            json = try await get("/tv/\(item.id)", [
                "language": language,
                "append_to_response": "content_ratings,images,credits,external_ids",
                "include_image_language": "nl,en,null",
            ])
            details.runtime = (json["episode_run_time"] as? [Any])?.first.flatMap { JSONValue.int($0) }
            details.imdbID = JSONValue.string((json["external_ids"] as? JSONObject)?["imdb_id"])
            details.certification = tvCertification(json["content_ratings"] as? JSONObject)
            details.seasonCount = JSONValue.int(json["number_of_seasons"])
        }

        details.genres = ((json["genres"] as? [JSONObject]) ?? []).compactMap { JSONValue.string($0["name"]) }
        details.tagline = JSONValue.string(json["tagline"])
        details.overview = JSONValue.string(json["overview"])
        details.logoURL = bestLogo((json["images"] as? JSONObject)?["logos"] as? [JSONObject])
        details.cast = Array((((json["credits"] as? JSONObject)?["cast"] as? [JSONObject]) ?? [])
            .compactMap { JSONValue.string($0["name"]) }
            .prefix(8))

        detailCache[cacheKey] = details
        return details
    }

    func detailsOrNil(_ item: TMDBItem) async -> TMDBDetails? {
        try? await details(for: item)
    }

    private func bestLogo(_ logos: [JSONObject]?) -> URL? {
        guard let logos else { return nil }
        let usable = logos.filter { !(JSONValue.string($0["file_path"]) ?? ".svg").hasSuffix(".svg") }
        let preferred = usable.first { JSONValue.string($0["iso_639_1"]) == "nl" }
            ?? usable.first { JSONValue.string($0["iso_639_1"]) == "en" }
            ?? usable.first
        return TMDB.image(JSONValue.string(preferred?["file_path"]), size: "w500")
    }

    private func movieCertification(_ json: JSONObject?) -> String? {
        let results = (json?["results"] as? [JSONObject]) ?? []
        for country in [region, "US"] {
            guard let entry = results.first(where: { JSONValue.string($0["iso_3166_1"]) == country }) else { continue }
            let dates = (entry["release_dates"] as? [JSONObject]) ?? []
            if let cert = dates.compactMap({ JSONValue.string($0["certification"]) }).first { return cert }
        }
        return nil
    }

    private func tvCertification(_ json: JSONObject?) -> String? {
        let results = (json?["results"] as? [JSONObject]) ?? []
        for country in [region, "US"] {
            if let entry = results.first(where: { JSONValue.string($0["iso_3166_1"]) == country }),
               let rating = JSONValue.string(entry["rating"]) {
                return rating
            }
        }
        return nil
    }

    // MARK: Koppelen aan playlist-items

    func resolve(id: Int?, title: String, year: Int?, kind: MediaKind) async -> TMDBItem? {
        guard hasKey, kind != .live else { return nil }
        let type = kind == .movie ? "movie" : "tv"
        if let id, let json = try? await get("/\(type)/\(id)", ["language": language]),
           let item = TMDBItem(json: json, kind: kind) {
            return item
        }
        guard !title.isEmpty else { return nil }
        var params = ["language": language, "query": title]
        if let year { params[kind == .movie ? "primary_release_year" : "first_air_date_year"] = String(year) }
        if let json = try? await get("/search/\(type)", params), let first = results(json, kind: kind).first {
            return first
        }
        if year != nil { return await resolve(id: nil, title: title, year: nil, kind: kind) }
        return nil
    }

    // MARK: Streamingdiensten

    func providers() async throws -> [WatchProvider] {
        let json = try await get("/watch/providers/movie", ["language": language, "watch_region": region])
        var byID: [Int: WatchProvider] = [:]
        for p in (json["results"] as? [JSONObject]) ?? [] {
            guard let id = JSONValue.int(p["provider_id"]), let name = JSONValue.string(p["provider_name"]) else { continue }
            byID[id] = WatchProvider(id: id, name: name, logoURL: TMDB.image(JSONValue.string(p["logo_path"]), size: "w154"))
        }
        return Self.featuredProviderIDs.compactMap { byID[$0] }
    }

    func providersOrEmpty() async -> [WatchProvider] {
        (try? await providers()) ?? []
    }

    func discover(provider: Int, kind: MediaKind, page: Int = 1) async throws -> [TMDBItem] {
        let path = kind == .movie ? "/discover/movie" : "/discover/tv"
        let json = try await get(path, [
            "language": language,
            "watch_region": region,
            "with_watch_providers": String(provider),
            "sort_by": "popularity.desc",
            "page": String(page),
        ])
        return results(json, kind: kind)
    }
}

/// Extra beoordelingen (IMDb, Rotten Tomatoes, Popcorn) via MDBList.
actor RatingsService {
    static let shared = RatingsService()
    private var cache: [String: Ratings] = [:]

    func ratings(tmdbID: Int, kind: MediaKind) async -> Ratings? {
        let key = (UserDefaults.standard.string(forKey: SettingsKeys.mdblistKey) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty, kind != .live else { return nil }
        let cacheKey = "\(kind.rawValue)-\(tmdbID)"
        if let cached = cache[cacheKey] { return cached }

        let type = kind == .movie ? "movie" : "show"
        guard var comps = URLComponents(string: "https://api.mdblist.com/tmdb/\(type)/\(tmdbID)") else { return nil }
        comps.queryItems = [URLQueryItem(name: "apikey", value: key)]
        guard let url = comps.url,
              let response = try? await URLSession.shared.data(from: url),
              (response.1 as? HTTPURLResponse)?.statusCode == 200,
              let json = (try? JSONSerialization.jsonObject(with: response.0)) as? JSONObject else { return nil }

        var ratings = Ratings()
        for entry in (json["ratings"] as? [JSONObject]) ?? [] {
            guard let value = JSONValue.double(entry["value"]), value > 0 else { continue }
            switch JSONValue.string(entry["source"]) {
            case "imdb": ratings.imdb = value
            case "tomatoes": ratings.rottenTomatoes = Int(value.rounded())
            case "popcorn": ratings.popcorn = Int(value.rounded())
            default: break
            }
        }
        cache[cacheKey] = ratings
        return ratings
    }
}
