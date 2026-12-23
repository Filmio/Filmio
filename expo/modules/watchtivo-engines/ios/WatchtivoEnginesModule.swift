import ExpoModulesCore
import UIKit

/// De engines zitten in losse frameworks (map native/). We zoeken ze op naam, zodat de app ook
/// zonder die frameworks bouwt en dan gewoon meldt dat ze er niet zijn.
enum EngineKind: String, CaseIterable {
  case aether, ksplayer
  var bridge: NSObject.Type? { NSClassFromString(self == .aether ? "WatchtivoAetherBridge" : "WatchtivoKSBridge") as? NSObject.Type }
}

struct EngineSource: Record, Equatable {
  @Field var engine: String = ""
  @Field var url: String = ""
  @Field var startAt: Double = 0
  @Field var title: String = ""
  @Field var subtitle: String = ""
  @Field var live: Bool = false
  @Field var buffer: Double = 0
  @Field var hardware: Bool = true
  @Field var deinterlace: Bool = true
  @Field var asyncDecode: Bool = true
  @Field var rewind: Double = 0
  @Field var audioLang: String = ""
  @Field var audioPattern: String = ""

  static func == (a: EngineSource, b: EngineSource) -> Bool { a.engine == b.engine && a.url == b.url }

  var options: NSDictionary {
    ["url": url, "startAt": startAt, "title": title, "subtitle": subtitle, "live": live, "buffer": buffer, "hardware": hardware, "deinterlace": deinterlace, "asyncDecode": asyncDecode, "rewind": rewind, "audioLang": audioLang, "audioPattern": audioPattern]
  }
}

public final class WatchtivoEnginesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WatchtivoEngines")

    Constant("engines") { () -> [String] in
      EngineKind.allCases.filter { $0.bridge != nil }.map(\.rawValue)
    }

    View(EngineView.self) {
      Events("onEngineEvent")

      Prop("source") { (view: EngineView, source: EngineSource) in view.load(source) }
      Prop("aspect") { (view: EngineView, aspect: String) in view.aspect = aspect }

      AsyncFunction("command") { (view: EngineView, name: String, value: String) in view.command(name, value) }
      AsyncFunction("info") { (view: EngineView) -> [String: Any] in view.info() }
    }
  }
}

final class EngineView: ExpoView {
  let onEngineEvent = EventDispatcher()
  private var bridge: NSObject?
  private var source: EngineSource?
  private var observer: NSObjectProtocol?
  /// Het beeld dat nu speelt. Veel aanbieders staan maar één verbinding toe: de vorige zender moet dicht zijn voor de nieuwe begint.
  private static weak var active: EngineView?
  var aspect = "contain" { didSet { if aspect != oldValue { command("aspect", aspect) } } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
  }

  func load(_ next: EngineSource) {
    guard next != source else { return }
    close()
    // AetherEngine wisselt zelf van zender binnen dezelfde speler, daar hoeft de oude niet apart te stoppen
    if let old = Self.active, old !== self, !(old.source?.engine == "aether" && next.engine == "aether") { old.close() }
    Self.active = self
    source = next
    guard let type = EngineKind(rawValue: next.engine)?.bridge else {
      onEngineEvent(["type": "status", "status": "error", "message": "Deze speler zit niet in de app."])
      return
    }
    let bridge = type.init()
    self.bridge = bridge
    observer = NotificationCenter.default.addObserver(forName: Notification.Name("WatchtivoEngineEvent"), object: bridge, queue: .main) { [weak self] note in
      var body: [String: Any] = [:]
      for (key, value) in note.userInfo ?? [:] { if let key = key as? String { body[key] = value } }
      self?.onEngineEvent(body)
    }
    _ = bridge.perform(NSSelectorFromString("attach:options:"), with: self, with: next.options)
    if aspect != "contain" { command("aspect", aspect) }
  }

  func command(_ name: String, _ value: String) {
    _ = bridge?.perform(NSSelectorFromString("command:value:"), with: name as NSString, with: value as NSString)
  }

  func info() -> [String: Any] {
    (bridge?.perform(NSSelectorFromString("streamInfo"))?.takeUnretainedValue() as? [String: Any]) ?? [:]
  }

  private func close() {
    if let observer { NotificationCenter.default.removeObserver(observer) }
    observer = nil
    _ = bridge?.perform(NSSelectorFromString("stop"))
    bridge = nil
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    // Uit beeld gehaald (gesloten of andere zender): stoppen. Even wachten, want draaien haalt het beeld ook kort weg.
    guard window == nil else { return }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
      guard let self, self.window == nil else { return }
      self.close()
      self.source = nil
    }
  }

  deinit {
    if let observer { NotificationCenter.default.removeObserver(observer) }
    if let bridge { DispatchQueue.main.async { _ = bridge.perform(NSSelectorFromString("stop")) } }
  }
}
