import Foundation

enum MediaKind: String, Codable, Hashable, Sendable {
    case movie, series, live
}

struct MediaCategory: Identifiable, Codable, Hashable {
    let id: String
    let name: String
    let kind: MediaKind
}

struct Movie: Identifiable, Codable, Hashable {
    let id: String
    let name: String
    let title: String
    let year: Int?
    let posterURL: URL?
    let categoryID: String?
    let streamURL: URL?
    let added: Date?
    let rating: Double?
    let tmdbID: Int?
}

struct Series: Identifiable, Codable, Hashable {
    let id: String
    /// Het ID zoals de playlist-server het kent (voor `get_series_info`).
    let sourceID: String
    let name: String
    let title: String
    let year: Int?
    let posterURL: URL?
    let backdropURL: URL?
    let plot: String?
    let categoryID: String?
    let added: Date?
    let rating: Double?
    let tmdbID: Int?
    /// Alleen gevuld bij M3U-playlists; Xtream-afleveringen worden op aanvraag geladen.
    var episodes: [Episode]
}

struct Episode: Identifiable, Codable, Hashable {
    let id: String
    let title: String
    let season: Int
    let number: Int
    let streamURL: URL?
    let imageURL: URL?
    let plot: String?
    let duration: TimeInterval?

    var displayTitle: String {
        // "Frisco King - S01E01 - Pilot" -> "Pilot"
        var t = title
        if let r = t.range(of: #"(?i)^.*?S\d{1,2}\s*E\d{1,3}\s*[-–:|]*\s*"#, options: .regularExpression) {
            let rest = String(t[r.upperBound...]).trimmingCharacters(in: .whitespaces)
            t = rest
        }
        return t.isEmpty ? "Aflevering \(number)" : t
    }
}

struct Channel: Identifiable, Codable, Hashable {
    let id: String
    let name: String
    let number: Int?
    let logoURL: URL?
    let categoryID: String?
    let streamURL: URL?
    let epgID: String?
}

struct LibrarySnapshot: Codable {
    var movies: [Movie] = []
    var series: [Series] = []
    var channels: [Channel] = []
    var categories: [MediaCategory] = []
    var loadedAt: Date = .distantPast

    var isEmpty: Bool { movies.isEmpty && series.isEmpty && channels.isEmpty }
}

struct LibrarySearchResults {
    var movies: [Movie] = []
    var series: [Series] = []
    var channels: [Channel] = []
    var isEmpty: Bool { movies.isEmpty && series.isEmpty && channels.isEmpty }
}

// MARK: - Playlist

enum PlaylistKind: String, Codable, CaseIterable, Identifiable {
    case xtream, m3u
    var id: String { rawValue }
    var label: String {
        switch self {
        case .xtream: "Xtream Codes"
        case .m3u: "M3U-playlist"
        }
    }
}

struct Playlist: Identifiable, Codable, Hashable {
    var id: UUID = UUID()
    var name: String
    var kind: PlaylistKind
    /// Xtream: server-URL. M3U: volledige playlist-URL.
    var server: String
    var username: String = ""
}

enum PlaylistError: LocalizedError {
    case invalidURL
    case authFailed
    case badResponse(Int)
    case emptyPlaylist

    var errorDescription: String? {
        switch self {
        case .invalidURL: "De URL is ongeldig. Controleer het adres en probeer het opnieuw."
        case .authFailed: "Inloggen mislukt. Controleer je gebruikersnaam en wachtwoord."
        case .badResponse(let code): "De server gaf een foutmelding (HTTP \(code))."
        case .emptyPlaylist: "De playlist bevat geen films, series of zenders."
        }
    }
}

// MARK: - Watch progress

struct WatchProgress: Codable, Identifiable, Hashable {
    let id: String
    let kind: MediaKind
    let title: String
    let subtitle: String?
    let imageURL: URL?
    let logoURL: URL?
    let streamURL: URL
    let seriesID: String?
    var position: Double
    var duration: Double
    var updatedAt: Date

    var fraction: Double { duration > 0 ? min(max(position / duration, 0), 1) : 0 }
    var remainingMinutes: Int { max(0, Int(((duration - position) / 60).rounded())) }
    var isFinished: Bool { duration > 0 && position / duration > 0.93 }
}

struct PlaybackRequest: Identifiable, Hashable {
    let itemID: String
    let kind: MediaKind
    let url: URL
    let title: String
    var subtitle: String? = nil
    var imageURL: URL? = nil
    var logoURL: URL? = nil
    var seriesID: String? = nil
    var startAt: Double = 0
    var id: String { itemID }

    init(itemID: String, kind: MediaKind, url: URL, title: String, subtitle: String? = nil,
         imageURL: URL? = nil, logoURL: URL? = nil, seriesID: String? = nil, startAt: Double = 0) {
        self.itemID = itemID
        self.kind = kind
        self.url = url
        self.title = title
        self.subtitle = subtitle
        self.imageURL = imageURL
        self.logoURL = logoURL
        self.seriesID = seriesID
        self.startAt = startAt
    }

    init(progress: WatchProgress) {
        self.init(itemID: progress.id, kind: progress.kind, url: progress.streamURL, title: progress.title,
                  subtitle: progress.subtitle, imageURL: progress.imageURL, logoURL: progress.logoURL,
                  seriesID: progress.seriesID, startAt: progress.position)
    }
}
