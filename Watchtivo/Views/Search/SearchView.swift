import SwiftUI

struct SearchView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var results = LibrarySearchResults()

    var body: some View {
        NavigationStack {
            ScrollView {
                if query.trimmingCharacters(in: .whitespaces).isEmpty {
                    ContentUnavailableView("Zoek in je bibliotheek", systemImage: "magnifyingglass",
                                           description: Text("Films, series en live zenders"))
                        .padding(.top, 80)
                } else if results.isEmpty {
                    ContentUnavailableView.search(text: query)
                        .padding(.top, 80)
                } else {
                    VStack(alignment: .leading, spacing: 28) {
                        PosterRow(title: "Films", items: results.movies.map { PosterItem(movie: $0) })
                        PosterRow(title: "Series", items: results.series.map { PosterItem(series: $0) })
                        if !results.channels.isEmpty {
                            VStack(alignment: .leading, spacing: 12) {
                                SectionHeader(title: "Live zenders")
                                LazyVStack(spacing: 8) {
                                    ForEach(results.channels) { ChannelRow(channel: $0) }
                                }
                                .padding(.horizontal, Theme.horizontalPadding)
                            }
                        }
                    }
                    .padding(.vertical, 16)
                }
            }
            .scrollDismissesKeyboard(.immediately)
            .background(AmbientBackground(url: nil))
            .navigationTitle("Zoeken")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Titels en zenders")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Sluit") { dismiss() }
                }
            }
            .watchtivoDestinations()
            .task(id: query) {
                try? await Task.sleep(for: .milliseconds(250))
                guard !Task.isCancelled else { return }
                results = library.search(query)
            }
        }
    }
}
