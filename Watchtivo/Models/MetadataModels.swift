import Foundation

enum TMDB {
    static func image(_ path: String?, size: String) -> URL? {
        guard let path, !path.isEmpty else { return nil }
        return URL(string: "https://image.tmdb.org/t/p/\(size)\(path)")
    }
}

struct TMDBItem: Identifiable, Hashable, Codable {
    let id: Int
    let mediaType: MediaKind
    let title: String
    let originalTitle: String
    let overview: String
    let posterPath: String?
    let backdropPath: String?
    let voteAverage: Double
    let releaseDate: String?

    var year: Int? {
        guard let releaseDate, releaseDate.count >= 4 else { return nil }
        return Int(releaseDate.prefix(4))
    }
    var posterURL: URL? { TMDB.image(posterPath, size: "w342") }
    var backdropURL: URL? { TMDB.image(backdropPath, size: "w1280") }
    var stableID: String { "tmdb-\(mediaType.rawValue)-\(id)" }

    init?(json: JSONObject, kind: MediaKind?) {
        guard let id = JSONValue.int(json["id"]) else { return nil }
        let type: MediaKind
        if let kind {
            type = kind
        } else {
            switch JSONValue.string(json["media_type"]) {
            case "movie": type = .movie
            case "tv": type = .series
            default: return nil
            }
        }
        guard let title = JSONValue.string(json["title"]) ?? JSONValue.string(json["name"]) else { return nil }
        self.id = id
        self.mediaType = type
        self.title = title
        self.originalTitle = JSONValue.string(json["original_title"]) ?? JSONValue.string(json["original_name"]) ?? title
        self.overview = JSONValue.string(json["overview"]) ?? ""
        self.posterPath = JSONValue.string(json["poster_path"])
        self.backdropPath = JSONValue.string(json["backdrop_path"])
        self.voteAverage = JSONValue.double(json["vote_average"]) ?? 0
        self.releaseDate = JSONValue.string(json["release_date"]) ?? JSONValue.string(json["first_air_date"])
    }
}

struct TMDBDetails: Hashable {
    var runtime: Int?
    var genres: [String] = []
    var certification: String?
    var logoURL: URL?
    var imdbID: String?
    var tagline: String?
    var overview: String?
    var cast: [String] = []
    var seasonCount: Int?
}

struct WatchProvider: Identifiable, Hashable {
    let id: Int
    let name: String
    let logoURL: URL?
}

struct Ratings: Hashable {
    var imdb: Double?
    var tmdb: Double?
    var rottenTomatoes: Int?
    var popcorn: Int?

    var isEmpty: Bool { imdb == nil && tmdb == nil && rottenTomatoes == nil && popcorn == nil }

    func merged(with other: Ratings?) -> Ratings {
        guard let other else { return self }
        return Ratings(imdb: other.imdb ?? imdb,
                       tmdb: tmdb ?? other.tmdb,
                       rottenTomatoes: other.rottenTomatoes ?? rottenTomatoes,
                       popcorn: other.popcorn ?? popcorn)
    }
}

enum MetaFormatter {
    static func line(year: Int?, details: TMDBDetails?, kind: MediaKind) -> String {
        var parts: [String] = []
        if let year { parts.append(String(year)) }
        if let genres = details?.genres, !genres.isEmpty { parts.append(genres.prefix(3).joined(separator: ", ")) }
        if kind == .series, let seasons = details?.seasonCount {
            parts.append(seasons == 1 ? "1 seizoen" : "\(seasons) seizoenen")
        } else if let runtime = details?.runtime {
            parts.append("\(runtime) min")
        }
        if let cert = details?.certification, !cert.isEmpty { parts.append(cert) }
        return parts.joined(separator: "  ·  ")
    }
}

// MARK: - Navigatie

struct DetailSubject: Hashable {
    var movie: Movie?
    var series: Series?
    var tmdb: TMDBItem?

    var kind: MediaKind {
        if movie != nil { return .movie }
        if series != nil { return .series }
        return tmdb?.mediaType ?? .movie
    }
    var itemID: String { movie?.id ?? series?.id ?? tmdb?.stableID ?? "unknown" }
    var title: String { tmdb?.title ?? movie?.title ?? series?.title ?? "" }
    var isAvailable: Bool { movie != nil || series != nil }
}

enum Route: Hashable {
    case detail(DetailSubject)
    case list(title: String, items: [PosterItem])
    case provider(WatchProvider)
}

struct PosterItem: Identifiable, Hashable {
    let id: String
    let title: String
    let posterURL: URL?
    var rank: Int?
    let subject: DetailSubject

    var route: Route { .detail(subject) }
    var isAvailable: Bool { subject.isAvailable }

    init(movie: Movie, tmdb: TMDBItem? = nil) {
        id = movie.id
        title = movie.title
        posterURL = tmdb?.posterURL ?? movie.posterURL
        subject = DetailSubject(movie: movie, tmdb: tmdb)
    }

    init(series: Series, tmdb: TMDBItem? = nil) {
        id = series.id
        title = series.title
        posterURL = tmdb?.posterURL ?? series.posterURL
        subject = DetailSubject(series: series, tmdb: tmdb)
    }

    init(tmdb: TMDBItem) {
        id = tmdb.stableID
        title = tmdb.title
        posterURL = tmdb.posterURL
        subject = DetailSubject(tmdb: tmdb)
    }
}

struct HeroEntry: Identifiable, Hashable {
    let id: String
    let title: String
    let imageURL: URL?
    let year: Int?
    let kind: MediaKind
    var logoURL: URL?
    var meta: String
    var ratings: Ratings
    var overview: String
    let subject: DetailSubject

    var route: Route { .detail(subject) }

    init(tmdb: TMDBItem, subject: DetailSubject) {
        id = tmdb.stableID
        title = tmdb.title
        imageURL = tmdb.backdropURL
        year = tmdb.year
        kind = tmdb.mediaType
        logoURL = nil
        meta = MetaFormatter.line(year: tmdb.year, details: nil, kind: tmdb.mediaType)
        ratings = Ratings(tmdb: tmdb.voteAverage > 0 ? tmdb.voteAverage : nil)
        overview = tmdb.overview
        self.subject = subject
    }

    init(movie: Movie) {
        id = movie.id
        title = movie.title
        imageURL = movie.posterURL
        year = movie.year
        kind = .movie
        logoURL = nil
        meta = movie.year.map { String($0) } ?? ""
        ratings = Ratings()
        overview = ""
        subject = DetailSubject(movie: movie)
    }

    mutating func apply(details: TMDBDetails?, ratings extra: Ratings?) {
        if let details {
            logoURL = details.logoURL
            meta = MetaFormatter.line(year: year, details: details, kind: kind)
            if overview.isEmpty, let o = details.overview { overview = o }
        }
        ratings = ratings.merged(with: extra)
    }
}

struct ProviderEntry: Identifiable, Hashable {
    let provider: WatchProvider
    var backdropURL: URL?
    var id: Int { provider.id }
}

extension Array where Element: Identifiable {
    func uniqued() -> [Element] {
        var seen = Set<Element.ID>()
        return filter { seen.insert($0.id).inserted }
    }
}
