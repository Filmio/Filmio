import SwiftUI

struct LiveView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(UserDataStore.self) private var userData
    @State private var category: String? = nil
    @State private var channels: [Channel] = []

    private var filterKey: String {
        let favoritesKey = category == CategoryChips.favoritesID ? userData.favorites.count : 0
        return "\(category ?? "all")|\(library.snapshot.loadedAt.timeIntervalSince1970)|\(favoritesKey)"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    ScreenHeader(title: "Live")
                    CategoryChips(categories: library.categories(.live), selection: $category)

                    if channels.isEmpty {
                        ContentUnavailableView(category == CategoryChips.favoritesID ? "Nog geen favoriete zenders" : "Geen zenders",
                                               systemImage: "tv",
                                               description: Text(category == CategoryChips.favoritesID
                                                                 ? "Houd een zender ingedrukt om hem als favoriet te bewaren."
                                                                 : "Er zijn geen zenders in deze categorie."))
                            .padding(.top, 40)
                    } else {
                        LazyVStack(spacing: 8) {
                            ForEach(channels) { channel in
                                ChannelRow(channel: channel)
                            }
                        }
                        .padding(.horizontal, Theme.horizontalPadding)
                    }
                }
                .padding(.bottom, 24)
            }
            .background(AmbientBackground(url: nil))
            .toolbar(.hidden, for: .navigationBar)
            .watchtivoDestinations()
            .task(id: filterKey) { recompute() }
        }
    }

    private func recompute() {
        var list = library.channels
        if category == CategoryChips.favoritesID {
            list = list.filter { userData.favorites.contains($0.id) }
        } else if let category {
            list = list.filter { $0.categoryID == category }
        }
        channels = list
    }
}

struct ChannelRow: View {
    let channel: Channel
    @Environment(UserDataStore.self) private var userData

    var body: some View {
        let isFavorite = userData.isFavorite(channel.id)
        Button {
            guard let url = channel.streamURL else { return }
            PlayerPresenter.play(PlaybackRequest(itemID: channel.id, kind: .live, url: url, title: channel.name,
                                                 imageURL: channel.logoURL), userData: userData)
        } label: {
            HStack(spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(Color.white.opacity(0.07))
                    CachedImage(url: channel.logoURL, contentMode: .fit) {
                        Image(systemName: "tv")
                            .font(.system(size: 18))
                            .foregroundStyle(Theme.secondaryText)
                    }
                    .padding(6)
                }
                .frame(width: 70, height: 46)

                VStack(alignment: .leading, spacing: 2) {
                    Text(channel.name)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    if let number = channel.number {
                        Text("Kanaal \(number)")
                            .font(.system(size: 13))
                            .foregroundStyle(Theme.secondaryText)
                    }
                }
                Spacer(minLength: 0)
                if isFavorite {
                    Image(systemName: "heart.fill")
                        .font(.system(size: 14))
                        .foregroundStyle(.white)
                }
                Image(systemName: "play.fill")
                    .font(.system(size: 14))
                    .foregroundStyle(Theme.secondaryText)
            }
            .padding(10)
            .background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button {
                userData.toggleFavorite(channel.id)
            } label: {
                Label(isFavorite ? "Verwijder uit favorieten" : "Voeg toe aan favorieten",
                      systemImage: isFavorite ? "heart.slash" : "heart")
            }
        }
    }
}
