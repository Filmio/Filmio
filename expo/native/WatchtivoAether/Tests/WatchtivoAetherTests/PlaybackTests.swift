import UIKit
import XCTest
@testable import WatchtivoAether

/// Speelt echt een filmpje af (mkv met ac3-geluid en ondertitels) en een zender, zoals de app dat doet.
/// De bestanden uit native/test-media staan tijdens de test op http://127.0.0.1:8099.
@MainActor
final class PlaybackTests: XCTestCase {
    private var events: [[AnyHashable: Any]] = []

    private func start(_ path: String, live: Bool) -> AetherBridge {
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 220))
        let view = UIView(frame: window.bounds)
        window.addSubview(view)
        window.isHidden = false
        let bridge = AetherBridge()
        NotificationCenter.default.addObserver(forName: Notification.Name("WatchtivoEngineEvent"), object: bridge, queue: .main) { [weak self] note in
            MainActor.assumeIsolated {
                self?.events.append(note.userInfo ?? [:])
                if note.userInfo?["type"] as? String != "time" { print("MELDING", note.userInfo ?? [:]) }
            }
        }
        bridge.attach(view, options: ["url": "http://127.0.0.1:8099/\(path)", "startAt": 0.0, "title": "Test", "subtitle": "", "live": live, "buffer": 0.0, "hardware": true, "deinterlace": true])
        return bridge
    }
    private func wait(_ what: String, _ seconds: Double = 240, _ check: () -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds)
        while !check() {
            if Date() > end { XCTFail("Te lang gewacht op: \(what) (stand: \(position) s, \(events.count) meldingen)"); throw CancellationError() }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        print("GELUKT", what, "op", position)
    }
    private var position: Double { events.last { $0["type"] as? String == "time" }?["position"] as? Double ?? 0 }
    private func last(_ type: String) -> [AnyHashable: Any]? { events.last { $0["type"] as? String == type } }

    func testFilm() async throws {
        let bridge = start("film.mkv", live: false)
        try await wait("beeld loopt") { position > 1.5 }
        let duration = last("time")?["duration"] as? Double ?? 0
        XCTAssertEqual(duration, 60, accuracy: 1.5)
        let tracks = last("tracks")
        XCTAssertEqual((tracks?["audio"] as? [Any])?.count, 2)
        XCTAssertEqual((tracks?["audio"] as? [[String: String]])?.first?["codec"], "ac3")
        print("INFO geluid", tracks?["audio"] ?? "")
        let subtitles = tracks?["subtitles"] as? [[String: String]] ?? []
        XCTAssertEqual(subtitles.count, 1)
        print("INFO", bridge.streamInfo())
        XCTAssertEqual((bridge.streamInfo()["width"] as? NSNumber)?.intValue, 640)
        bridge.command("seek", value: "15")
        try await wait("springen") { position > 15.5 && position < 25 }
        if let id = subtitles.first?["id"] {
            bridge.command("subtitle", value: id as NSString)
            try await wait("ondertitel") { last("cue")?["text"] as? String == "Watchtivo ondertitel" }
        }
        // Beeld voor boven de tijdbalk
        for n in 1...40 where (last("still")?["image"] as? String ?? "").isEmpty {
            bridge.command("still", value: "\(n)|30|1" as NSString)
            try await Task.sleep(nanoseconds: 1_000_000_000)
        }
        XCTAssertTrue((last("still")?["image"] as? String ?? "").hasPrefix("data:image/jpeg"))
        bridge.command("pause", value: "")
        try await wait("pauze") { last("playing")?["playing"] as? Bool == false }
        bridge.command("play", value: "")
        try await wait("verder spelen") { last("playing")?["playing"] as? Bool == true }
        bridge.stop()
    }

    /// Ondertitels als plaatje, zoals bij grote 4K-bestanden: om de vier seconden een wit blok onderin
    func testPlaatjes() async throws {
        let bridge = start("plaatjes.mkv", live: false)
        try await wait("sporen") { !((last("tracks")?["subtitles"] as? [[String: String]] ?? []).isEmpty) }
        let track = (last("tracks")?["subtitles"] as? [[String: String]])?.first
        XCTAssertEqual(track?["picture"], "1")
        bridge.command("subtitle", value: (track?["id"] ?? "") as NSString)
        try await wait("plaatje in beeld") { !bridge.pictures.subviews.isEmpty }
        bridge.pictures.layoutIfNeeded()
        let frame = bridge.pictures.subviews[0].frame
        print("INFO plaatje", frame)
        // Beeld van 390 bij 219: het blok staat op een derde van links, is een derde breed en staat onderin
        XCTAssertEqual(frame.minX, 130, accuracy: 3)
        XCTAssertEqual(frame.width, 130, accuracy: 3)
        XCTAssertGreaterThan(frame.minY, 170)
        bridge.command("subtitle", value: "")
        try await wait("uit") { bridge.pictures.subviews.isEmpty }
        bridge.stop()
    }

    func testZender() async throws {
        let bridge = start("zender.ts", live: true)
        try await wait("zender loopt") { position > 1.5 }
        bridge.stop()
    }

    func testFout() async throws {
        let bridge = start("bestaat-niet.mkv", live: false)
        try await wait("foutmelding", 150) { last("status")?["status"] as? String == "error" }
        bridge.stop()
    }
}
