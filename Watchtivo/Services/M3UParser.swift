import Foundation

/// Leest een (extended) M3U-playlist en deelt de items in als films, series of live zenders.
enum M3UParser {
    private static let attributeRegex = try! NSRegularExpression(pattern: #"([A-Za-z0-9_-]+)="([^"]*)""#)
    private static let episodeRegex = try! NSRegularExpression(pattern: #"(?i)^(.*?)[\s._\-]*S(\d{1,2})\s*[._\-]?\s*E(\d{1,3})"#)
    private static let videoExtensions: Set<String> = ["mp4", "mkv", "avi", "mov", "m4v", "wmv", "flv", "webm"]

    static func load(from urlString: String) async throws -> LibrarySnapshot {
        let trimmed = urlString.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed), url.scheme?.hasPrefix("http") == true else { throw PlaylistError.invalidURL }
        let data = try await HTTP.data(from: url, timeout: 180)
        let text = String(decoding: data, as: UTF8.self)
        var snapshot = parse(text)
        snapshot.loadedAt = Date()
        if snapshot.isEmpty { throw PlaylistError.emptyPlaylist }
        return snapshot
    }

    private struct Entry {
        var name: String
        var attributes: [String: String]
    }

    static func parse(_ text: String) -> LibrarySnapshot {
        var snapshot = LibrarySnapshot()
        var categories: [String: MediaCategory] = [:]
        var seriesBuckets: [String: (name: String, poster: URL?, category: String?, episodes: [Episode])] = [:]
        var seriesOrder: [String] = []
        var pending: Entry?
        var channelNumber = 0

        func categoryID(_ group: String?, kind: MediaKind) -> String? {
            guard let group, !group.isEmpty else { return nil }
            let id = "\(kind.rawValue)-\(TitleCleaner.normalize(group))"
            if categories[id] == nil { categories[id] = MediaCategory(id: id, name: group, kind: kind) }
            return id
        }

        for rawLine in text.split(whereSeparator: \.isNewline) {
            let line = rawLine.trimmingCharacters(in: .whitespaces)
            if line.isEmpty { continue }
            if line.hasPrefix("#EXTINF") {
                pending = parseInfo(line)
                continue
            }
            if line.hasPrefix("#") { continue }
            guard let url = URL(string: line) ?? line.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap(URL.init(string:)) else {
                pending = nil
                continue
            }
            let entry = pending ?? Entry(name: url.lastPathComponent, attributes: [:])
            pending = nil

            let name = entry.attributes["tvg-name"].flatMap { $0.isEmpty ? nil : $0 } ?? entry.name
            let displayName = entry.name.isEmpty ? name : entry.name
            let logo = entry.attributes["tvg-logo"].flatMap { JSONValue.url($0) }
            let group = entry.attributes["group-title"]
            let path = url.path.lowercased()
            let ext = url.pathExtension.lowercased()
            let episodeMatch = matchEpisode(displayName)

            let isSeries = path.contains("/series/") || (videoExtensions.contains(ext) && episodeMatch != nil)
            let isMovie = !isSeries && (path.contains("/movie/") || videoExtensions.contains(ext))

            if isSeries, let match = episodeMatch {
                let key = TitleCleaner.normalize(match.show)
                if seriesBuckets[key] == nil {
                    seriesBuckets[key] = (match.show, logo, categoryID(group, kind: .series), [])
                    seriesOrder.append(key)
                }
                let episode = Episode(id: "ep-\(url.absoluteString)", title: displayName, season: match.season,
                                      number: match.episode, streamURL: url, imageURL: logo, plot: nil, duration: nil)
                seriesBuckets[key]?.episodes.append(episode)
            } else if isMovie || isSeries {
                let cleaned = TitleCleaner.clean(displayName)
                snapshot.movies.append(Movie(id: "movie-\(url.absoluteString)", name: displayName, title: cleaned.title,
                                             year: cleaned.year, posterURL: logo, categoryID: categoryID(group, kind: .movie),
                                             streamURL: url, added: nil, rating: nil, tmdbID: nil))
            } else {
                channelNumber += 1
                snapshot.channels.append(Channel(id: "live-\(url.absoluteString)", name: displayName,
                                                 number: Int(entry.attributes["tvg-chno"] ?? "") ?? channelNumber,
                                                 logoURL: logo, categoryID: categoryID(group, kind: .live),
                                                 streamURL: url, epgID: entry.attributes["tvg-id"]))
            }
        }

        snapshot.series = seriesOrder.compactMap { key in
            guard let bucket = seriesBuckets[key] else { return nil }
            let cleaned = TitleCleaner.clean(bucket.name)
            return Series(id: "series-m3u-\(key)", sourceID: key, name: bucket.name, title: cleaned.title, year: cleaned.year,
                          posterURL: bucket.poster, backdropURL: nil, plot: nil, categoryID: bucket.category,
                          added: nil, rating: nil, tmdbID: nil,
                          episodes: bucket.episodes.sorted { ($0.season, $0.number) < ($1.season, $1.number) })
        }
        let kindOrder: [MediaKind: Int] = [.movie: 0, .series: 1, .live: 2]
        snapshot.categories = categories.values.sorted {
            (kindOrder[$0.kind] ?? 0, $0.name.lowercased()) < (kindOrder[$1.kind] ?? 0, $1.name.lowercased())
        }
        return snapshot
    }

    private static func parseInfo(_ line: String) -> Entry {
        let ns = line as NSString
        var attributes: [String: String] = [:]
        for match in attributeRegex.matches(in: line, range: NSRange(location: 0, length: ns.length)) {
            attributes[ns.substring(with: match.range(at: 1)).lowercased()] = ns.substring(with: match.range(at: 2))
        }
        // De weergavenaam staat na de eerste komma ná het laatste attribuut.
        let searchStart = line.lastIndex(of: "\"") ?? line.startIndex
        var name = ""
        if let comma = line[searchStart...].firstIndex(of: ",") {
            name = String(line[line.index(after: comma)...]).trimmingCharacters(in: .whitespaces)
        }
        return Entry(name: name, attributes: attributes)
    }

    private static func matchEpisode(_ name: String) -> (show: String, season: Int, episode: Int)? {
        let ns = name as NSString
        guard let match = episodeRegex.firstMatch(in: name, range: NSRange(location: 0, length: ns.length)) else { return nil }
        let show = ns.substring(with: match.range(at: 1)).trimmingCharacters(in: .whitespaces)
        guard !show.isEmpty,
              let season = Int(ns.substring(with: match.range(at: 2))),
              let episode = Int(ns.substring(with: match.range(at: 3))) else { return nil }
        return (show, season, episode)
    }
}
