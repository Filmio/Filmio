// swift-tools-version: 6.1
import PackageDescription

// Dynamisch: zo houdt AetherEngine zijn eigen FFmpeg, los van die van KSPlayer.
let package = Package(
    name: "WatchtivoAether",
    platforms: [.iOS("17.4")],
    products: [.library(name: "WatchtivoAether", type: .dynamic, targets: ["WatchtivoAether"])],
    dependencies: [.package(url: "https://github.com/superuser404notfound/AetherEngine", exact: "7.85.0")],
    targets: [
        .target(name: "WatchtivoAether", dependencies: [.product(name: "AetherEngine", package: "AetherEngine")], swiftSettings: [.swiftLanguageMode(.v5)]),
        .testTarget(name: "WatchtivoAetherTests", dependencies: ["WatchtivoAether"], swiftSettings: [.swiftLanguageMode(.v5)]),
    ]
)
