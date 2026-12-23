import AVFoundation
import SwiftUI

@main
struct WatchtivoApp: App {
    @State private var library = LibraryStore()
    @State private var userData = UserDataStore()
    @State private var settings = AppSettings()

    init() {
        URLCache.shared = URLCache(memoryCapacity: 64 * 1024 * 1024, diskCapacity: 512 * 1024 * 1024)
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(library)
                .environment(userData)
                .environment(settings)
                .preferredColorScheme(.dark)
                .tint(.white)
        }
    }
}

enum AppTab: String, CaseIterable, Identifiable {
    case home, movies, series, live, settings

    var id: String { rawValue }

    var title: String {
        switch self {
        case .home: "Start"
        case .movies: "Films"
        case .series: "Series"
        case .live: "Live"
        case .settings: "Instellingen"
        }
    }

    var icon: String {
        switch self {
        case .home: "house.fill"
        case .movies: "film"
        case .series: "play.rectangle.on.rectangle.fill"
        case .live: "tv.fill"
        case .settings: "gearshape.fill"
        }
    }
}

@MainActor
@Observable
final class AppRouter {
    var tab: AppTab = .home
    var showSearch = false
}

struct RootView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(UserDataStore.self) private var userData
    @Environment(AppSettings.self) private var settings
    @State private var router = AppRouter()

    var body: some View {
        Group {
            if library.hasPlaylist {
                ZStack {
                    ForEach(AppTab.allCases) { tab in
                        content(for: tab)
                            .opacity(router.tab == tab ? 1 : 0)
                            .allowsHitTesting(router.tab == tab)
                            .accessibilityHidden(router.tab != tab)
                    }
                }
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    FloatingTabBar(selection: $router.tab)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 2)
                }
                .ignoresSafeArea(.keyboard, edges: .bottom)
                .sheet(isPresented: $router.showSearch) {
                    SearchView()
                        .environment(library)
                        .environment(userData)
                        .environment(settings)
                        .environment(router)
                }
            } else {
                WelcomeView()
            }
        }
        .environment(router)
        .background(Theme.background.ignoresSafeArea())
    }

    @ViewBuilder
    private func content(for tab: AppTab) -> some View {
        switch tab {
        case .home: HomeView()
        case .movies: LibraryBrowserView(kind: .movie)
        case .series: LibraryBrowserView(kind: .series)
        case .live: LiveView()
        case .settings: SettingsView()
        }
    }
}

/// Zwevende glazen tabbalk zoals in het ontwerp.
struct FloatingTabBar: View {
    @Binding var selection: AppTab
    @Namespace private var namespace

    var body: some View {
        HStack(spacing: 0) {
            ForEach(AppTab.allCases) { tab in
                Button {
                    withAnimation(.snappy(duration: 0.3)) { selection = tab }
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: tab.icon)
                            .font(.system(size: 21, weight: .semibold))
                            .frame(height: 26)
                        Text(tab.title)
                            .font(.system(size: 12, weight: .medium))
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                    }
                    .foregroundStyle(.white.opacity(selection == tab ? 1 : 0.85))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .background {
                        if selection == tab {
                            Capsule()
                                .fill(Color.black.opacity(0.32))
                                .matchedGeometryEffect(id: "selection", in: namespace)
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selection == tab ? .isSelected : [])
            }
        }
        .padding(6)
        .glassCapsule()
        .shadow(color: .black.opacity(0.35), radius: 20, y: 8)
    }
}

struct WelcomeView: View {
    @State private var showAdd = false

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            RadialGradient(colors: [Theme.accent.opacity(0.28), .clear], center: .top, startRadius: 0, endRadius: 520)
                .ignoresSafeArea()
            VStack(spacing: 18) {
                Spacer()
                WatchtivoLogo(size: 92)
                Text("Watchtivo")
                    .font(.system(size: 46, weight: .heavy))
                Text("Al je films, series en live tv op één plek.\nVerbind je Xtream- of M3U-playlist om te beginnen.")
                    .font(.system(size: 17))
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Theme.secondaryText)
                    .padding(.horizontal, 32)
                Spacer()
                Button {
                    showAdd = true
                } label: {
                    Text("Playlist toevoegen")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.black)
                        .frame(maxWidth: .infinity)
                        .frame(height: 54)
                        .background(Color.white, in: Capsule())
                }
                .padding(.horizontal, 24)
                Text("Watchtivo levert zelf geen content; je gebruikt je eigen playlist.")
                    .font(.footnote)
                    .foregroundStyle(Theme.secondaryText)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
                    .padding(.bottom, 12)
            }
        }
        .sheet(isPresented: $showAdd) {
            NavigationStack { AddPlaylistView() }
        }
    }
}
