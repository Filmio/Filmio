// swift-tools-version: 6.1
import PackageDescription

// KSPlayer 2.3.4 is de laatste GPL-versie met volledige broncode voor de iPhone; nieuwere versies missen het iPhone-deel.
// Dynamisch: zo blijft de (statische) FFmpeg van KSPlayer binnen dit framework.
let package = Package(
    name: "WatchtivoKS",
    platforms: [.iOS("17.4")],
    products: [.library(name: "WatchtivoKS", type: .dynamic, targets: ["WatchtivoKS"])],
    dependencies: [
        .package(url: "https://github.com/kingslay/KSPlayer", exact: "2.3.4"),
    ],
    targets: [
        .target(name: "WatchtivoKS", dependencies: [.product(name: "KSPlayer", package: "KSPlayer")], swiftSettings: [.swiftLanguageMode(.v5)]),
        .testTarget(name: "WatchtivoKSTests", dependencies: ["WatchtivoKS"], swiftSettings: [.swiftLanguageMode(.v5)]),
    ]
)
