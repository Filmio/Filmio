import Foundation
import Observation
import UIKit

/// Kijkvoortgang, favorieten en bekeken-status (lokaal opgeslagen).
@MainActor
@Observable
final class UserDataStore {
    private(set) var progress: [String: WatchProgress] = [:]
    private(set) var favorites: Set<String> = []
    private(set) var watched: Set<String> = []

    init() {
        let defaults = UserDefaults.standard
        if let data = defaults.data(forKey: SettingsKeys.progress),
           let decoded = try? JSONDecoder().decode([String: WatchProgress].self, from: data) {
            progress = decoded
        }
        favorites = Set(defaults.stringArray(forKey: SettingsKeys.favorites) ?? [])
        watched = Set(defaults.stringArray(forKey: SettingsKeys.watched) ?? [])
    }

    /// Eén kaart per film of serie, meest recent bekeken eerst.
    var continueWatching: [WatchProgress] {
        var seen = Set<String>()
        var result: [WatchProgress] = []
        for entry in progress.values.sorted(by: { $0.updatedAt > $1.updatedAt }) {
            guard entry.kind != .live, !entry.isFinished, entry.position > 20 else { continue }
            if seen.insert(entry.seriesID ?? entry.id).inserted { result.append(entry) }
            if result.count >= 20 { break }
        }
        return result
    }

    func entry(for id: String) -> WatchProgress? { progress[id] }

    func latestEpisode(forSeries seriesID: String) -> WatchProgress? {
        progress.values.filter { $0.seriesID == seriesID }.max { $0.updatedAt < $1.updatedAt }
    }

    func record(_ request: PlaybackRequest, position: Double, duration: Double) {
        guard request.kind != .live, position.isFinite, duration.isFinite, duration > 0 else { return }
        let entry = WatchProgress(id: request.itemID, kind: request.kind, title: request.title, subtitle: request.subtitle,
                                  imageURL: request.imageURL, logoURL: request.logoURL, streamURL: request.url,
                                  seriesID: request.seriesID, position: position, duration: duration, updatedAt: Date())
        progress[request.itemID] = entry
        if entry.isFinished { watched.insert(request.itemID) }
        saveProgress()
        if entry.isFinished { saveSets() }
    }

    func removeFromContinueWatching(_ entry: WatchProgress) {
        if let seriesID = entry.seriesID {
            progress = progress.filter { $0.value.seriesID != seriesID }
        } else {
            progress[entry.id] = nil
        }
        saveProgress()
    }

    func clearHistory() {
        progress = [:]
        watched = []
        saveProgress()
        saveSets()
    }

    func isFavorite(_ id: String) -> Bool { favorites.contains(id) }
    func isWatched(_ id: String) -> Bool { watched.contains(id) }

    func toggleFavorite(_ id: String) {
        if favorites.contains(id) { favorites.remove(id) } else { favorites.insert(id) }
        UISelectionFeedbackGenerator().selectionChanged()
        saveSets()
    }

    func toggleWatched(_ id: String) {
        if watched.contains(id) { watched.remove(id) } else { watched.insert(id) }
        saveSets()
    }

    private func saveProgress() {
        if let data = try? JSONEncoder().encode(progress) {
            UserDefaults.standard.set(data, forKey: SettingsKeys.progress)
        }
    }

    private func saveSets() {
        UserDefaults.standard.set(Array(favorites), forKey: SettingsKeys.favorites)
        UserDefaults.standard.set(Array(watched), forKey: SettingsKeys.watched)
    }
}

/// App-instellingen: API-sleutels en profielfoto.
@MainActor
@Observable
final class AppSettings {
    private var tmdbKeyStorage: String
    private var mdblistKeyStorage: String
    private(set) var profileImage: UIImage? = nil

    var tmdbKey: String {
        get { tmdbKeyStorage }
        set {
            tmdbKeyStorage = newValue
            UserDefaults.standard.set(newValue, forKey: SettingsKeys.tmdbKey)
        }
    }

    var mdblistKey: String {
        get { mdblistKeyStorage }
        set {
            mdblistKeyStorage = newValue
            UserDefaults.standard.set(newValue, forKey: SettingsKeys.mdblistKey)
        }
    }

    init() {
        tmdbKeyStorage = UserDefaults.standard.string(forKey: SettingsKeys.tmdbKey) ?? ""
        mdblistKeyStorage = UserDefaults.standard.string(forKey: SettingsKeys.mdblistKey) ?? ""
        if let data = try? Data(contentsOf: Self.profileURL) { profileImage = UIImage(data: data) }
    }

    func setProfileImage(_ data: Data) {
        guard let image = UIImage(data: data) else { return }
        let side: CGFloat = 300
        let scale = side / min(image.size.width, image.size.height)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { _ in
            image.draw(in: CGRect(x: (side - size.width) / 2, y: (side - size.height) / 2, width: size.width, height: size.height))
        }
        profileImage = resized
        try? resized.jpegData(compressionQuality: 0.85)?.write(to: Self.profileURL, options: .atomic)
    }

    private static var profileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("profile.jpg")
    }
}
