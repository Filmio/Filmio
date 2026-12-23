import PhotosUI
import SwiftUI

struct SettingsView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(UserDataStore.self) private var userData
    @Environment(AppSettings.self) private var settings
    @State private var photoItem: PhotosPickerItem?
    @State private var confirmClear = false

    private var statsLine: String {
        "\(library.movies.count) films · \(library.series.count) series · \(library.channels.count) zenders"
    }

    private var lastUpdated: String? {
        let date = library.snapshot.loadedAt
        guard date > .distantPast else { return nil }
        return "Bijgewerkt " + date.formatted(.relative(presentation: .named))
    }

    private var appVersion: String {
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "\(version) (\(build))"
    }

    var body: some View {
        @Bindable var settings = settings
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 16) {
                        AvatarView(size: 60)
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Profiel").font(.headline)
                            PhotosPicker("Profielfoto wijzigen", selection: $photoItem, matching: .images)
                                .font(.subheadline)
                                .foregroundStyle(Theme.accent)
                        }
                    }
                    .padding(.vertical, 4)
                }

                Section {
                    ForEach(library.playlists) { playlist in
                        Button {
                            Task { await library.select(playlist) }
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(playlist.name).foregroundStyle(.white)
                                    Text(playlist.kind.label).font(.caption).foregroundStyle(Theme.secondaryText)
                                }
                                Spacer()
                                if playlist.id == library.activePlaylist?.id {
                                    Image(systemName: "checkmark").foregroundStyle(Theme.accent)
                                }
                            }
                        }
                    }
                    .onDelete { offsets in
                        let toRemove = offsets.map { library.playlists[$0] }
                        toRemove.forEach { library.remove($0) }
                    }
                    NavigationLink {
                        AddPlaylistView()
                    } label: {
                        Label("Playlist toevoegen", systemImage: "plus.circle.fill")
                    }
                } header: {
                    Text("Playlists")
                } footer: {
                    Text(statsLine)
                }

                Section {
                    Button {
                        Task { await library.refresh() }
                    } label: {
                        HStack {
                            Label("Bibliotheek vernieuwen", systemImage: "arrow.clockwise")
                            Spacer()
                            if library.isLoading { ProgressView() }
                        }
                    }
                    .disabled(library.isLoading)
                    if let error = library.errorMessage {
                        Text(error).font(.footnote).foregroundStyle(.orange)
                    }
                } header: {
                    Text("Bibliotheek")
                } footer: {
                    if let lastUpdated { Text(lastUpdated) }
                }

                Section {
                    SecureField("TMDB API-sleutel of token", text: $settings.tmdbKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("MDBList API-sleutel (optioneel)", text: $settings.mdblistKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                } header: {
                    Text("Metadata")
                } footer: {
                    Text("TMDB levert trending titels, logo's, posters, genres en beschrijvingen (gratis via themoviedb.org → Instellingen → API). MDBList voegt IMDb-, Rotten Tomatoes- en Popcorn-scores toe.")
                }

                Section("Kijkgeschiedenis") {
                    Button("Verder kijken wissen", role: .destructive) { confirmClear = true }
                }

                Section {
                    LabeledContent("Versie", value: appVersion)
                } footer: {
                    Text("Watchtivo levert zelf geen content. Gebruik alleen playlists waarvoor je een geldig abonnement hebt.")
                }
            }
            .scrollContentBackground(.hidden)
            .background(AmbientBackground(url: nil))
            .navigationTitle("Instellingen")
            .confirmationDialog("Weet je zeker dat je je kijkgeschiedenis wilt wissen?", isPresented: $confirmClear, titleVisibility: .visible) {
                Button("Wissen", role: .destructive) { userData.clearHistory() }
            }
            .onChange(of: photoItem) { _, item in
                guard let item else { return }
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self) {
                        settings.setProfileImage(data)
                    }
                }
            }
        }
    }
}

struct AddPlaylistView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(\.dismiss) private var dismiss
    @State private var kind: PlaylistKind = .xtream
    @State private var name = ""
    @State private var server = ""
    @State private var username = ""
    @State private var password = ""
    @State private var isConnecting = false
    @State private var errorText: String?

    private var isValid: Bool {
        let hasServer = !server.trimmingCharacters(in: .whitespaces).isEmpty
        return kind == .m3u ? hasServer : hasServer && !username.isEmpty && !password.isEmpty
    }

    var body: some View {
        Form {
            Section {
                Picker("Type", selection: $kind) {
                    ForEach(PlaylistKind.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }

            Section {
                TextField("Naam (optioneel)", text: $name)
                if kind == .xtream {
                    TextField("Server-URL, bijv. http://server.tv:8080", text: $server)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    TextField("Gebruikersnaam", text: $username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .textContentType(.username)
                    SecureField("Wachtwoord", text: $password)
                        .textContentType(.password)
                } else {
                    TextField("M3U-URL", text: $server, axis: .vertical)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
            } header: {
                Text("Gegevens")
            } footer: {
                Text(kind == .xtream
                     ? "Je wachtwoord wordt veilig in de iOS-sleutelhanger bewaard."
                     : "Plak de volledige link naar je .m3u- of .m3u8-bestand.")
            }

            if let errorText {
                Section {
                    Label(errorText, systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.orange)
                }
            }

            Section {
                Button {
                    Task { await connect() }
                } label: {
                    HStack {
                        Spacer()
                        if isConnecting {
                            ProgressView()
                            Text("Verbinden en laden…").padding(.leading, 8)
                        } else {
                            Text("Verbinden").fontWeight(.bold)
                        }
                        Spacer()
                    }
                }
                .disabled(!isValid || isConnecting)
            }
        }
        .scrollContentBackground(.hidden)
        .background(AmbientBackground(url: nil))
        .navigationTitle("Playlist toevoegen")
        .navigationBarTitleDisplayMode(.inline)
        .interactiveDismissDisabled(isConnecting)
    }

    private func connect() async {
        isConnecting = true
        errorText = nil
        let trimmedName = name.trimmingCharacters(in: .whitespaces)
        let fallbackName = URL(string: server)?.host ?? (kind == .xtream ? "Xtream" : "M3U")
        let playlist = Playlist(name: trimmedName.isEmpty ? fallbackName : trimmedName, kind: kind,
                                server: server.trimmingCharacters(in: .whitespacesAndNewlines),
                                username: username.trimmingCharacters(in: .whitespaces))
        do {
            try await library.add(playlist, password: password)
            isConnecting = false
            dismiss()
        } catch {
            isConnecting = false
            errorText = error.localizedDescription
        }
    }
}
