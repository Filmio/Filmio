import SwiftUI

enum LibrarySort: String, CaseIterable, Identifiable {
    case recent, alphabetical, rating
    var id: String { rawValue }
    var label: String {
        switch self {
        case .recent: "Recent toegevoegd"
        case .alphabetical: "A–Z"
        case .rating: "Beoordeling"
        }
    }
}

/// Overzicht van alle films of series met categorieën en sortering.
struct LibraryBrowserView: View {
    let kind: MediaKind
    @Environment(LibraryStore.self) private var library
    @Environment(UserDataStore.self) private var userData
    @State private var category: String? = nil
    @State private var sort: LibrarySort = .recent
    @State private var items: [PosterItem] = []

    private var title: String { kind == .movie ? "Films" : "Series" }

    private var filterKey: String {
        let favoritesKey = category == CategoryChips.favoritesID ? userData.favorites.count : 0
        return "\(category ?? "all")|\(sort.rawValue)|\(library.snapshot.loadedAt.timeIntervalSince1970)|\(favoritesKey)"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    ScreenHeader(title: title)
                    CategoryChips(categories: library.categories(kind), selection: $category)

                    HStack {
                        Text(items.count == 1 ? "1 titel" : "\(items.count) titels")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(Theme.secondaryText)
                        Spacer()
                        Menu {
                            Picker("Sorteren", selection: $sort) {
                                ForEach(LibrarySort.allCases) { Text($0.label).tag($0) }
                            }
                        } label: {
                            Label(sort.label, systemImage: "arrow.up.arrow.down")
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(.white)
                        }
                    }
                    .padding(.horizontal, Theme.horizontalPadding)

                    if items.isEmpty {
                        emptyState
                    } else {
                        PosterGrid(items: items)
                            .padding(.horizontal, Theme.horizontalPadding)
                    }
                }
                .padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.immediately)
            .background(AmbientBackground(url: items.first?.posterURL))
            .toolbar(.hidden, for: .navigationBar)
            .watchtivoDestinations()
            .task(id: filterKey) { recompute() }
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        if library.isLoading {
            ProgressView().frame(maxWidth: .infinity).padding(.top, 60)
        } else {
            ContentUnavailableView(category == CategoryChips.favoritesID ? "Nog geen favorieten" : "Geen titels",
                                   systemImage: kind == .movie ? "film" : "play.rectangle.on.rectangle",
                                   description: Text(category == CategoryChips.favoritesID
                                                     ? "Houd een poster ingedrukt om hem aan je favorieten toe te voegen."
                                                     : "Deze categorie is leeg."))
                .padding(.top, 40)
        }
    }

    private func recompute() {
        switch kind {
        case .movie:
            var list = library.movies
            if category == CategoryChips.favoritesID {
                list = list.filter { userData.favorites.contains($0.id) }
            } else if let category {
                list = list.filter { $0.categoryID == category }
            }
            switch sort {
            case .recent: list.sort { ($0.added ?? .distantPast) > ($1.added ?? .distantPast) }
            case .alphabetical: list.sort { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
            case .rating: list.sort { ($0.rating ?? 0) > ($1.rating ?? 0) }
            }
            items = list.map { PosterItem(movie: $0) }
        case .series:
            var list = library.series
            if category == CategoryChips.favoritesID {
                list = list.filter { userData.favorites.contains($0.id) }
            } else if let category {
                list = list.filter { $0.categoryID == category }
            }
            switch sort {
            case .recent: list.sort { ($0.added ?? .distantPast) > ($1.added ?? .distantPast) }
            case .alphabetical: list.sort { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
            case .rating: list.sort { ($0.rating ?? 0) > ($1.rating ?? 0) }
            }
            items = list.map { PosterItem(series: $0) }
        case .live:
            items = []
        }
    }
}
