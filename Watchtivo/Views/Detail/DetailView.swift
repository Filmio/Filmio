import SwiftUI

@MainActor
@Observable
final class DetailModel {
    var subject: DetailSubject
    var details: TMDBDetails? = nil
    var ratings = Ratings()
    var episodes: [Episode] = []
    var selectedSeason = 1
    var episodesLoading = false
    var episodesError: String? = nil
    private var didLoad = false

    init(subject: DetailSubject) {
        self.subject = subject
        if let vote = subject.tmdb?.voteAverage, vote > 0 { ratings.tmdb = vote }
    }

    var seasons: [Int] { Array(Set(episodes.map(\.season))).sorted() }
    var visibleEpisodes: [Episode] { episodes.filter { $0.season == selectedSeason } }

    var backdropURL: URL? {
        subject.tmdb?.backdropURL ?? subject.series?.backdropURL ?? subject.tmdb?.posterURL
            ?? subject.movie?.posterURL ?? subject.series?.posterURL
    }

    var overview: String {
        if let o = subject.tmdb?.overview, !o.isEmpty { return o }
        if let o = details?.overview, !o.isEmpty { return o }
        return subject.series?.plot ?? ""
    }

    var year: Int? { subject.tmdb?.year ?? subject.movie?.year ?? subject.series?.year }
    var metaLine: String { MetaFormatter.line(year: year, details: details, kind: subject.kind) }

    func load(library: LibraryStore) async {
        guard !didLoad else { return }
        didLoad = true

        if let tmdb = subject.tmdb {
            if subject.movie == nil, tmdb.mediaType == .movie { subject.movie = library.matchMovie(tmdb) }
            if subject.series == nil, tmdb.mediaType == .series { subject.series = library.matchSeries(tmdb) }
        } else {
            let title = subject.movie?.title ?? subject.series?.title ?? ""
            let id = subject.movie?.tmdbID ?? subject.series?.tmdbID
            subject.tmdb = await TMDBService.shared.resolve(id: id, title: title, year: year, kind: subject.kind)
        }

        if let tmdb = subject.tmdb {
            if ratings.tmdb == nil, tmdb.voteAverage > 0 { ratings.tmdb = tmdb.voteAverage }
            async let detailsTask = TMDBService.shared.detailsOrNil(tmdb)
            async let ratingsTask = RatingsService.shared.ratings(tmdbID: tmdb.id, kind: tmdb.mediaType)
            let loadedDetails = await detailsTask
            let extraRatings = await ratingsTask
            details = loadedDetails
            ratings = ratings.merged(with: extraRatings)
        }

        await loadEpisodes(library: library)
    }

    func loadEpisodes(library: LibraryStore) async {
        guard let series = subject.series else { return }
        episodesLoading = true
        episodesError = nil
        do {
            episodes = try await library.episodes(for: series)
            selectedSeason = seasons.first ?? 1
        } catch {
            episodesError = error.localizedDescription
        }
        episodesLoading = false
    }
}

struct DetailView: View {
    @Environment(LibraryStore.self) private var library
    @Environment(UserDataStore.self) private var userData
    @State private var model: DetailModel

    init(subject: DetailSubject) {
        _model = State(initialValue: DetailModel(subject: subject))
    }

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 0) {
                header
                VStack(alignment: .leading, spacing: 22) {
                    actions
                    if !model.overview.isEmpty {
                        Text(model.overview)
                            .font(.system(size: 16))
                            .foregroundStyle(.white.opacity(0.8))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let cast = model.details?.cast, !cast.isEmpty {
                        (Text("Met: ").foregroundStyle(.white.opacity(0.9)) + Text(cast.joined(separator: ", ")))
                            .font(.system(size: 14))
                            .foregroundStyle(Theme.secondaryText)
                    }
                    if !model.subject.isAvailable {
                        unavailableNotice
                    }
                    if model.subject.series != nil {
                        episodesSection
                    }
                }
                .padding(.horizontal, Theme.horizontalPadding)
                .padding(.top, 20)
                .padding(.bottom, 40)
            }
        }
        .ignoresSafeArea(edges: .top)
        .background(AmbientBackground(url: model.backdropURL))
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(.hidden, for: .navigationBar)
        .task {
            await model.load(library: library)
            if let series = model.subject.series,
               let latest = userData.latestEpisode(forSeries: series.id),
               let episode = model.episodes.first(where: { $0.id == latest.id }) {
                model.selectedSeason = episode.season
            }
        }
    }

    // MARK: Header

    private var header: some View {
        ZStack(alignment: .bottom) {
            FillImage(url: model.backdropURL)
                .mask(
                    LinearGradient(stops: [
                        .init(color: .black, location: 0),
                        .init(color: .black, location: 0.5),
                        .init(color: .clear, location: 1),
                    ], startPoint: .top, endPoint: .bottom)
                )
            LinearGradient(stops: [
                .init(color: .black.opacity(0.45), location: 0),
                .init(color: .clear, location: 0.25),
                .init(color: .clear, location: 0.45),
                .init(color: .black.opacity(0.45), location: 1),
            ], startPoint: .top, endPoint: .bottom)
            VStack(spacing: 14) {
                TitleLogo(logoURL: model.details?.logoURL, title: model.subject.title, maxWidth: 300, maxHeight: 120)
                if !model.metaLine.isEmpty {
                    Text(model.metaLine)
                        .font(.system(size: 16, weight: .medium))
                        .foregroundStyle(.white.opacity(0.92))
                        .multilineTextAlignment(.center)
                }
                RatingChips(ratings: model.ratings)
            }
            .padding(.horizontal, 20)
        }
        .frame(height: 520)
        .frame(maxWidth: .infinity)
    }

    // MARK: Acties

    private var actions: some View {
        let favoriteID = model.subject.itemID
        let isFavorite = userData.isFavorite(favoriteID)
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Button(action: playPrimary) {
                    Label(primaryTitle, systemImage: "play.fill")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.black)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(Color.white, in: Capsule())
                }
                .disabled(!canPlay)
                .opacity(canPlay ? 1 : 0.4)

                Button {
                    userData.toggleFavorite(favoriteID)
                } label: {
                    Image(systemName: isFavorite ? "heart.fill" : "heart")
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(width: 52, height: 52)
                        .glassCircle()
                }
                .accessibilityLabel(isFavorite ? "Verwijder uit favorieten" : "Voeg toe aan favorieten")
            }
            .buttonStyle(.plain)

            if let movie = model.subject.movie, let progress = userData.entry(for: movie.id), !progress.isFinished, progress.position > 20 {
                HStack(spacing: 10) {
                    ProgressBar(value: progress.fraction, height: 4)
                    Text("nog \(progress.remainingMinutes) min")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(Theme.secondaryText)
                        .fixedSize()
                }
            }
        }
    }

    private var resumeEpisode: (Episode, WatchProgress)? {
        guard let series = model.subject.series,
              let latest = userData.latestEpisode(forSeries: series.id),
              let index = model.episodes.firstIndex(where: { $0.id == latest.id }) else { return nil }
        if latest.isFinished, index + 1 < model.episodes.count {
            return (model.episodes[index + 1], latest)
        }
        return (model.episodes[index], latest)
    }

    private var primaryTitle: String {
        switch model.subject.kind {
        case .series:
            if let resume = resumeEpisode {
                let (episode, progress) = resume
                let label = "S\(episode.season) · E\(episode.number)"
                return progress.id == episode.id && !progress.isFinished ? "Verder kijken \(label)" : "Afspelen \(label)"
            }
            if let first = model.episodes.first { return "Afspelen S\(first.season) · E\(first.number)" }
            return model.episodesLoading ? "Laden…" : "Afspelen"
        default:
            if let movie = model.subject.movie, let progress = userData.entry(for: movie.id), !progress.isFinished, progress.position > 20 {
                return "Verder kijken"
            }
            return "Afspelen"
        }
    }

    private var canPlay: Bool {
        if let movie = model.subject.movie { return movie.streamURL != nil }
        if model.subject.series != nil { return !model.episodes.isEmpty }
        return false
    }

    private func playPrimary() {
        if let movie = model.subject.movie, let url = movie.streamURL {
            let progress = userData.entry(for: movie.id)
            let start = (progress?.isFinished ?? true) ? 0 : (progress?.position ?? 0)
            let request = PlaybackRequest(itemID: movie.id, kind: .movie, url: url, title: model.subject.title,
                                          imageURL: model.subject.tmdb?.backdropURL ?? movie.posterURL,
                                          logoURL: model.details?.logoURL, startAt: start)
            PlayerPresenter.play(request, userData: userData)
        } else if model.subject.series != nil {
            if let resume = resumeEpisode {
                play(resume.0)
            } else if let first = model.episodes.first {
                play(first)
            }
        }
    }

    private func play(_ episode: Episode) {
        guard let series = model.subject.series, let url = episode.streamURL else { return }
        let progress = userData.entry(for: episode.id)
        let start = (progress?.isFinished ?? true) ? 0 : (progress?.position ?? 0)
        let request = PlaybackRequest(itemID: episode.id, kind: .series, url: url, title: model.subject.title,
                                      subtitle: "S\(episode.season) · E\(episode.number)",
                                      imageURL: episode.imageURL ?? model.backdropURL,
                                      logoURL: model.details?.logoURL, seriesID: series.id, startAt: start)
        PlayerPresenter.play(request, userData: userData)
    }

    // MARK: Afleveringen

    private var episodesSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            if model.seasons.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(model.seasons, id: \.self) { season in
                            let selected = season == model.selectedSeason
                            Button {
                                withAnimation(.snappy) { model.selectedSeason = season }
                            } label: {
                                Text("Seizoen \(season)")
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(selected ? Color.black : Color.white)
                                    .padding(.horizontal, 14)
                                    .frame(height: 34)
                                    .background(selected ? Color.white : Theme.chipBackground, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            } else if let season = model.seasons.first {
                Text("Seizoen \(season)")
                    .font(.system(size: 21, weight: .semibold))
            }

            if model.episodesLoading {
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 20)
            } else if let error = model.episodesError {
                VStack(alignment: .leading, spacing: 8) {
                    Text(error).font(.subheadline).foregroundStyle(.orange)
                    Button("Opnieuw proberen") { Task { await model.loadEpisodes(library: library) } }
                        .font(.subheadline.weight(.semibold))
                }
            } else if model.episodes.isEmpty {
                Text("Geen afleveringen gevonden.")
                    .font(.subheadline)
                    .foregroundStyle(Theme.secondaryText)
            }

            LazyVStack(alignment: .leading, spacing: 14) {
                ForEach(model.visibleEpisodes) { episode in
                    Button {
                        play(episode)
                    } label: {
                        EpisodeRow(episode: episode, progress: userData.entry(for: episode.id),
                                   isWatched: userData.isWatched(episode.id), fallbackImage: model.backdropURL)
                    }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button {
                            userData.toggleWatched(episode.id)
                        } label: {
                            Label(userData.isWatched(episode.id) ? "Markeer als niet bekeken" : "Markeer als bekeken",
                                  systemImage: "checkmark.circle")
                        }
                    }
                }
            }
        }
    }

    private var unavailableNotice: some View {
        HStack(spacing: 12) {
            Image(systemName: "info.circle.fill")
                .font(.title3)
                .foregroundStyle(Theme.secondaryText)
            Text("Deze titel staat (nog) niet in je playlist.")
                .font(.subheadline)
                .foregroundStyle(Theme.secondaryText)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

struct EpisodeRow: View {
    let episode: Episode
    let progress: WatchProgress?
    let isWatched: Bool
    let fallbackImage: URL?

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            ZStack(alignment: .bottom) {
                FillImage(url: episode.imageURL ?? fallbackImage)
                Image(systemName: "play.fill")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 32, height: 32)
                    .background(Color.black.opacity(0.45), in: Circle())
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                if let progress, progress.position > 20 {
                    ProgressBar(value: progress.fraction, height: 3)
                        .padding(.horizontal, 8)
                        .padding(.bottom, 6)
                }
            }
            .frame(width: 150, height: 85)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(episode.number). \(episode.displayTitle)")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(.white)
                        .lineLimit(2)
                    if isWatched || progress?.isFinished == true {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 13))
                            .foregroundStyle(Theme.accent)
                    }
                }
                if let duration = episode.duration {
                    Text("\(Int((duration / 60).rounded())) min")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.secondaryText)
                }
                if let plot = episode.plot {
                    Text(plot)
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.secondaryText)
                        .lineLimit(2)
                }
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
    }
}
