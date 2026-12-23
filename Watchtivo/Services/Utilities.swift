import Foundation
import Security

typealias JSONObject = [String: Any]

/// Xtream-servers zijn berucht om inconsistente types (getallen als string en omgekeerd).
/// Deze helpers lezen waarden tolerant uit.
enum JSONValue {
    static func string(_ value: Any?) -> String? {
        switch value {
        case let s as String:
            let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
            return t.isEmpty ? nil : t
        case let n as NSNumber:
            return n.stringValue
        default:
            return nil
        }
    }

    static func int(_ value: Any?) -> Int? {
        switch value {
        case let n as NSNumber:
            return n.intValue
        case let s as String:
            let t = s.trimmingCharacters(in: .whitespaces)
            if let i = Int(t) { return i }
            if let d = Double(t) { return Int(d) }
            return nil
        default:
            return nil
        }
    }

    static func double(_ value: Any?) -> Double? {
        switch value {
        case let n as NSNumber:
            return n.doubleValue
        case let s as String:
            return Double(s.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: "."))
        default:
            return nil
        }
    }

    static func url(_ value: Any?) -> URL? {
        guard let s = string(value), s.lowercased().hasPrefix("http") else { return nil }
        if let url = URL(string: s) { return url }
        return s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap(URL.init(string:))
    }

    static func date(_ value: Any?) -> Date? {
        guard let ts = int(value), ts > 0 else { return nil }
        return Date(timeIntervalSince1970: TimeInterval(ts))
    }
}

enum TitleCleaner {
    private static let prefixPattern = #"^\s*(\[[^\]]{1,12}\]\s*|(?:[A-Z]{2,3}|4K|UHD|FHD|HD)(?:\s*[-|]\s*(?:[A-Z]{2,3}|4K|UHD|FHD|HD))?\s*(?:[-|]|:(?=\s))\s*)"#
    private static let yearPattern = #"[\s\-]*[\(\[]?((?:19|20)\d{2})[\)\]]?\s*$"#

    /// "NL - Dune: Part Three (2026)" -> ("Dune: Part Three", 2026)
    static func clean(_ raw: String) -> (title: String, year: Int?) {
        var title = raw
        if let r = title.range(of: prefixPattern, options: .regularExpression) {
            title.removeSubrange(r)
        }
        var year: Int?
        if let r = title.range(of: yearPattern, options: .regularExpression) {
            let match = String(title[r])
            if let yr = match.range(of: #"(19|20)\d{2}"#, options: .regularExpression) {
                year = Int(match[yr])
            }
            let remaining = String(title[..<r.lowerBound])
            if !remaining.trimmingCharacters(in: .whitespaces).isEmpty {
                title = remaining
            } else {
                year = nil // de titel ís een jaartal, bijv. "1917"
            }
        }
        let trimSet = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: "-|:"))
        let cleaned = title.trimmingCharacters(in: trimSet)
        return (cleaned.isEmpty ? raw : cleaned, year)
    }

    static func normalize(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: nil)
            .lowercased()
            .replacingOccurrences(of: "&", with: "and")
            .filter { $0.isLetter || $0.isNumber }
    }
}

enum Keychain {
    private static let service = "com.watchtivo.app.swift.playlists"

    static func set(_ value: String, account: String) {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(base as CFDictionary)
        var attributes = base
        attributes[kSecValueData as String] = Data(value.utf8)
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(attributes as CFDictionary, nil)
    }

    static func get(_ account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func delete(_ account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}

enum SettingsKeys {
    static let tmdbKey = "watchtivo.tmdbKey"
    static let mdblistKey = "watchtivo.mdblistKey"
    static let playlists = "watchtivo.playlists"
    static let activePlaylist = "watchtivo.activePlaylist"
    static let progress = "watchtivo.progress"
    static let favorites = "watchtivo.favorites"
    static let watched = "watchtivo.watched"
}

enum HTTP {
    static let userAgent = "Watchtivo/1.0 (iOS)"

    static func data(from url: URL, timeout: TimeInterval = 60) async throws -> Data {
        var request = URLRequest(url: url)
        request.timeoutInterval = timeout
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            throw PlaylistError.badResponse(http.statusCode)
        }
        return data
    }
}
