import Ionicons from '@expo/vector-icons/Ionicons';
import MaskedViewBase from '@react-native-masked-view/masked-view';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentType, type ReactElement, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Alert, Easing, Linking, Pressable, ScrollView, Share, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle,
} from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Bouncy, Pop, reduceMotion } from '@/components/motion';
import { DownloadButton, tapDownload } from '@/components/DownloadButton';
import { EpisodeCard } from '@/components/EpisodeCard';
import { MENU_ROW, MorphBar, MorphRow } from '@/components/MorphBar';
import { Theme } from '@/components/theme';
import { fullParam, Glass, GlassMenu, type MenuAnchor, PosterCard, RatingChips, TitleLogo } from '@/components/ui';
import { episodeKey, toggleEpisodeReminder, useReminders } from '@/lib/reminders';
import { artKey, useCustomBackdrop } from '@/lib/customArt';
import { chooseAndPlay, lastSource, resumeURL, type SourceOption, type SourceRequest, useSourcePrefs } from '@/lib/sources';
import type { ServerTitle } from '@/lib/jellyfin';
import { play } from '@/lib/player';
import { DEVICE, isPad, useRoom } from '@/lib/pad';
import { languageName, usePref } from '@/lib/prefs';
import * as TMDB from '@/lib/tmdb';
import { tvdbReady } from '@/lib/tvdb';
import {
  type DetailSubject, type Episode, isFinished, type PlaybackRequest, type PosterItem, progressFraction, type Ratings, remainingMinutes, type Series, type TMDBDetails, type TMDBItem,
} from '@/lib/types';
import {
  episodeDisplayTitle, metaLine, posterFromMovie, posterFromSeries, subjectID, subjectKind, subjectTitle, tmdbBackdrop, tmdbPoster, tmdbYear,
  stash, uniqueBy, unstash,
} from '@/lib/utils';
import type { EpisodeDownloads } from './download-picker';
import { useLibrary, useUserData } from '@/state/AppState';

const MaskedView = MaskedViewBase as unknown as ComponentType<{ style?: StyleProp<ViewStyle>; maskElement: ReactElement; children?: ReactNode }>;
const PAD = isPad ? Theme.pad : 20;
/** Niet langer wachten dan dit; daarna gaat het verder met wat er wel is */
const inTime = <T,>(work: Promise<T>, ms: number, otherwise: T) => Promise.race([work, new Promise<T>((done) => setTimeout(() => done(otherwise), ms))]);

/** Aflevering die nog moet uitkomen: het logo van de serie, gedimd. Ingedrukt houden voor een herinnering. */
function SoonCard({ logoURL, title, label, date, reminded, onHold }: { logoURL?: string; title: string; label: string; date?: string; reminded: boolean; onHold(anchor: MenuAnchor): void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const card = useRef<any>(null);
  const hold = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    card.current?.measureInWindow((x: number, y: number, width: number, height: number) => onHold({ x: Math.max(16, x), y, width, height }));
  };
  return (
    <Bouncy to={0.96} onLongPress={hold} delayLongPress={300} accessibilityLabel={`${label}, binnenkort beschikbaar${date ? ` op ${date}` : ''}${reminded ? ', herinnering ingesteld' : ''}`} accessibilityHint="Houd ingedrukt om een herinnering in te stellen" style={{ width: 274, gap: 6 }}>
      <View ref={card} collapsable={false} style={{ width: 274, height: 154, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' }}>
        <View style={{ opacity: 0.55 }}><TitleLogo logoURL={logoURL} title={title} maxWidth={246} maxHeight={96} /></View>
        {reminded ? (
          <Ionicons name="notifications" size={20} color="#fff" style={{ position: 'absolute', right: 12, top: 12 }} />
        ) : null}
      </View>
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.6)', fontSize: 17, fontWeight: '600', marginTop: 4 }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15 }}>Binnenkort beschikbaar{date ? ` · ${date}` : ''}</Text>
    </Bouncy>
  );
}

export default function DetailScreen() {
  const episodeSource = usePref('episodeSource');
  const { key, autoplay } = useLocalSearchParams<{ key: string; autoplay?: string }>();
  const initial = unstash<DetailSubject>(key) ?? {};
  const library = useLibrary();
  const userData = useUserData();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [subject, setSubject] = useState<DetailSubject>(initial);
  const [details, setDetails] = useState<TMDBDetails>();
  const [full, setFull] = useState<TMDB.FullDetails>();
  const [ratings, setRatings] = useState<Ratings>({ tmdb: initial.tmdb?.voteAverage || undefined });
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [season, setSeason] = useState(1);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [episodesError, setEpisodesError] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  /** Dezelfde titel op je Jellyfin-servers; undefined = nog aan het zoeken */
  const [servers, setServers] = useState<ServerTitle[]>();
  const locating = useRef<Promise<ServerTitle[]>>(Promise.resolve([]));
  const [preparing, setPreparing] = useState(false);
  /** Op de afspeelknop gedrukt voordat alles was opgezocht */
  const [asked, setAsked] = useState(false);
  const [seasonMeta, setSeasonMeta] = useState<Record<string, TMDB.SeasonEpisode[]>>({});

  const kind = subjectKind(subject);
  const title = subjectTitle(subject);
  const year = tmdbYear(subject.tmdb) ?? subject.movie?.year ?? subject.series?.year;
  const autoBackdrop = tmdbBackdrop(subject.tmdb) ?? subject.series?.backdropURL ?? tmdbPoster(subject.tmdb) ?? subject.movie?.posterURL ?? subject.series?.posterURL;
  const poster = tmdbPoster(subject.tmdb) ?? subject.movie?.posterURL;
  const customKey = artKey(kind, subject.tmdb?.id, subject.movie?.id ?? subject.series?.id);
  const customBackdrop = useCustomBackdrop(customKey);
  const backdrop = customBackdrop ?? autoBackdrop;
  const [metaOpen, setMetaOpen] = useState(false);
  const overview = subject.tmdb?.overview || details?.overview || subject.series?.plot || '';
  /** De pagina is al gesloten: dan niet alsnog iets openen */
  const left = useRef(false);
  useEffect(() => { left.current = false; return () => { left.current = true; }; }, []);
  const { roomy } = useRoom();
  const heroHeight = roomy ? Math.max(500, height * (width > height ? 0.66 : 0.5)) : Math.max(560, height * 0.72);
  const scrollY = useRef(new Animated.Value(0)).current;
  const stretch = {
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-heroHeight, 0, 1], outputRange: [-heroHeight / 2, 0, 0], extrapolateRight: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-heroHeight, 0, 1], outputRange: [2, 1, 1], extrapolateRight: 'clamp' }) },
    ],
  };

  const loadEpisodes = async (s: DetailSubject) => {
    if (!s.series) return;
    setEpisodesLoading(true);
    setEpisodesError(undefined);
    try {
      const list = await library.episodes(s.series);
      setEpisodes(list);
      const latest = userData.latestEpisode(s.series.id);
      const latestEp = latest ? list.find((e) => e.id === latest.id) : undefined;
      setSeason(latestEp?.season ?? list[0]?.season ?? 1);
    } catch (e) {
      setEpisodesError(e instanceof Error ? e.message : String(e));
    } finally {
      setEpisodesLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: DetailSubject = { ...initial };
      if (next.tmdb) {
        if (!next.movie && next.tmdb.mediaType === 'movie') next.movie = library.matchMovie(next.tmdb);
        if (!next.series && next.tmdb.mediaType === 'series') next.series = library.matchSeries(next.tmdb);
      } else {
        next.tmdb = await TMDB.resolve(next.movie?.tmdbID ?? next.series?.tmdbID, next.movie?.title ?? next.series?.title ?? '',
          next.movie?.year ?? next.series?.year, subjectKind(next));
      }
      if (cancelled) return;
      setSubject(next);
      const found = next.tmdb && library.hasServer ? library.locate(next.tmdb).catch(() => []) : Promise.resolve([]);
      locating.current = found;
      found.then((list) => {
        if (cancelled) return;
        setServers(list);
        // Staat hij alleen op de server, dan komt het afspelen daarvandaan
        const from = list.find((x) => (next.series ? x.series : x.movie));
        if (!from || !(next.movie ?? next.series)?.outside) return;
        const own = (o: { id: string; title: string; posterURL?: string }) => ({ id: o.id, title: o.title, posterURL: o.posterURL, tmdbID: next.tmdb!.id, categoryID: undefined, outside: true });
        const known: DetailSubject = { tmdb: next.tmdb, ...(next.series ? { series: { ...from.series!, ...own(next.series) } } : { movie: { ...from.movie!, ...own(next.movie!) } }) };
        library.remember(known);
        setSubject(known);
        if (known.series) loadEpisodes(known);
      });
      if (!next.series?.outside || next.series.sourceID) loadEpisodes(next);
      if (next.tmdb) {
        const [d, extra, f] = await Promise.all([
          TMDB.detailsOrUndefined(next.tmdb), TMDB.extraRatings(next.tmdb.id, next.tmdb.mediaType), TMDB.fullDetails(next.tmdb),
        ]);
        if (cancelled) return;
        setDetails(d);
        setFull(f);
        setRatings((r) => TMDB.mergeRatings({ ...r, tmdb: r.tmdb ?? (next.tmdb!.voteAverage || undefined) }, extra));
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Alleen titels die in de playlist staan
  const toPlaylist = (items: TMDBItem[]): PosterItem[] => uniqueBy(items.map((item) => {
    if (item.mediaType === 'movie') { const m = library.matchMovie(item); return m ? posterFromMovie(m, item) : undefined; }
    const s = library.matchSeries(item); return s ? posterFromSeries(s, item) : undefined;
  }).filter((x): x is PosterItem => !!x && x.id !== subjectID(subject)), (p) => p.id);

  const collection = useMemo(() => (full?.collection ? toPlaylist(full.collection.parts) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [full, library.snapshot, subject]);
  const similar = useMemo(() => {
    let list = full ? toPlaylist(full.related) : [];
    if (list.length < 6) {
      const cat = subject.movie?.categoryID ?? subject.series?.categoryID;
      if (cat) {
        const extra = subject.movie
          ? library.movies.filter((m) => m.categoryID === cat && m.id !== subject.movie!.id).slice(0, 15).map((m) => posterFromMovie(m))
          : library.series.filter((x) => x.categoryID === cat && x.id !== subject.series?.id).slice(0, 15).map((x) => posterFromSeries(x));
        list = uniqueBy([...list, ...extra], (p) => p.id);
      }
    }
    return list.slice(0, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, library.snapshot, subject]);

  useEffect(() => {
    const tvID = subject.tmdb?.mediaType === 'series' ? subject.tmdb.id : undefined;
    if (!tvID || seasonMeta[`${tvID}-${season}`]) return;
    TMDB.seasonEpisodes(tvID, season).then((list) => setSeasonMeta((m) => ({ ...m, [`${tvID}-${season}`]: list })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject.tmdb, season]);
  const metaFor = (ep: Episode) => {
    const tvID = subject.tmdb?.mediaType === 'series' ? subject.tmdb.id : undefined;
    return tvID ? seasonMeta[`${tvID}-${ep.season}`]?.find((m) => m.number === ep.number) : undefined;
  };

  const seasons = useMemo(() => [...new Set(episodes.map((e) => e.season))].sort((a, b) => a - b), [episodes]);
  const visible = episodes.filter((e) => e.season === season);
  // Afleveringen van dit seizoen die nog moeten uitkomen
  const tvID = subject.tmdb?.mediaType === 'series' ? subject.tmdb.id : undefined;
  const upcoming = useMemo(() => {
    if (!tvID || !visible.length) return [];
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const latest = Math.max(...visible.map((e) => e.number));
    return (seasonMeta[`${tvID}-${season}`] ?? []).filter((m) => m.number > latest && !!m.airDate && m.airDate >= today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tvID, seasonMeta, season, episodes]);
  const reminders = useReminders();
  const [soonMenu, setSoonMenu] = useState<{ anchor: MenuAnchor; episode: TMDB.SeasonEpisode }>();
  const remind = async (ep: TMDB.SeasonEpisode) => {
    if (!tvID || !ep.airDate) return;
    const result = await toggleEpisodeReminder(episodeKey(tvID, season, ep.number), { series: title, season, number: ep.number, airDate: ep.airDate, art: backdrop });
    if (result === 'on') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else if (result === 'denied') {
      Alert.alert('Meldingen staan uit', `Sta meldingen toe in de instellingen van je ${DEVICE} om een herinnering te krijgen.`, [
        { text: 'Annuleren', style: 'cancel' }, { text: 'Instellingen', onPress: () => { Linking.openSettings().catch(() => {}); } },
      ]);
    } else if (result === 'disabled') Alert.alert('Herinneringen staan uit', 'Zet ze aan bij Instellingen → Notifications.');
    else if (result === 'failed') Alert.alert('Herinnering niet gelukt', 'Probeer het nog een keer.');
  };
  const itemID = subjectID(subject);
  const isFavorite = userData.favorites.has(itemID);

  const movieProgress = subject.movie ? userData.progress[subject.movie.id] : undefined;
  const movieResumable = movieProgress && !isFinished(movieProgress) && movieProgress.position > 20;

  const resume = (() => {
    if (!subject.series) return undefined;
    const latest = userData.latestEpisode(subject.series.id);
    const index = latest ? episodes.findIndex((e) => e.id === latest.id) : -1;
    if (!latest || index < 0) return undefined;
    // Zelf op bekeken gezet voor het einde: dan ben je er ook klaar mee
    const over = isFinished(latest) || (!!latest.dismissed && userData.watched.has(latest.id));
    if (over && index + 1 < episodes.length) return { episode: episodes[index + 1], resuming: false };
    return { episode: episodes[index], resuming: !over && latest.position > 20 };
  })();

  const isWatched = userData.watched.has(itemID);
  // Alle afleveringen gezien, ook als je ze los hebt aangevinkt of als ze van Trakt of je server komen: dan krijgt de serie zelf ook een vinkje
  const allSeen = kind === 'series' && episodes.length > 0 && episodes.every((e) => userData.watched.has(e.id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (allSeen && !isWatched) userData.markWatched(itemID); }, [allSeen, isWatched, itemID]);
  /** Van buiten je playlists: eerst kijken of je server hem heeft */
  const outside = !!(subject.movie ?? subject.series)?.outside;
  const searching = outside && library.hasServer && !servers;
  const canPlay = subject.movie ? !!subject.movie.streamURL : subject.series ? episodes.length > 0 : false;
  /** Nog aan het zoeken */
  const seeking = preparing || searching || (episodesLoading && !episodes.length);
  const primaryTitle = (() => {
    if (outside && !canPlay && !episodesLoading && !searching) return 'Niet beschikbaar';
    if (isWatched && !(kind === 'series' ? resume?.resuming : movieResumable)) return 'Opnieuw kijken';
    if (kind === 'series') {
      if (resume) return `${resume.resuming ? 'Hervat' : 'Afspelen'} S${resume.episode.season}: E${resume.episode.number}`;
      if (episodes[0]) return 'Afspelen';
      return 'Afspelen';
    }
    return movieResumable ? 'Hervat' : 'Afspelen';
  })();

  const primaryProgress = (() => {
    if (kind === 'series') {
      if (!resume?.resuming) return 0;
      const p = userData.progress[resume.episode.id];
      return p ? progressFraction(p) : 0;
    }
    return movieResumable && movieProgress ? progressFraction(movieProgress) : 0;
  })();


  const episodeRequest = (episode: Episode): PlaybackRequest => ({
    itemID: episode.id, kind: 'series', url: episode.streamURL ?? '', title, subtitle: `S${episode.season} · E${episode.number}`,
    imageURL: episode.imageURL ?? backdrop, logoURL: details?.logoURL, seriesID: subject.series?.id,
  });
  const playEpisode = (episode: Episode) => {
    if (!subject.series || !episode.streamURL) return;
    // Een serie die alleen op je server staat, kan daar later uit de lijst verdwijnen: onthouden, anders valt hij uit Verder kijken
    if (library.onServer(subject.series.playlistID)) library.remember({ series: { ...subject.series, tmdbID: subject.series.tmdbID ?? subject.tmdb?.id } });
    const p = userData.progress[episode.id];
    play({ ...episodeRequest(episode), startAt: p && !isFinished(p) ? p.position : 0 });
  };

  const movieVariants = subject.movie ? library.movieVariants(subject.movie.id) : [];
  const seriesVariants = subject.series ? library.seriesVariants(subject.series.id) : [];

  const playMovieSource = (source: NonNullable<DetailSubject['movie']>) => {
    if (!subject.movie || !source.streamURL) return;
    play({
      itemID: subject.movie.id, kind: 'movie', url: source.streamURL, title, imageURL: tmdbBackdrop(subject.tmdb) ?? source.posterURL,
      logoURL: details?.logoURL, startAt: movieResumable ? movieProgress!.position : 0,
    });
  };

  const movieDownload = subject.movie?.streamURL
    ? { itemID: subject.movie.id, kind: 'movie' as const, url: subject.movie.streamURL, title, imageURL: tmdbBackdrop(subject.tmdb) ?? subject.movie.posterURL, logoURL: details?.logoURL }
    : undefined;
  const download = () => {
    if (movieDownload) { tapDownload(movieDownload); return; }
    if (!subject.series || !episodes.length) return;
    const request: EpisodeDownloads = {
      title, logoURL: details?.logoURL, backdropURL: backdrop, episodes, season,
      tvID: subject.tmdb?.mediaType === 'series' ? subject.tmdb.id : undefined, request: episodeRequest,
    };
    router.push({ pathname: '/download-picker', params: { key: stash(request) } });
  };

  const sourcePrefs = useSourcePrefs();
  /** Bronnen van één server of versie. again: laat de server opnieuw naar links zoeken */
  interface Finder { from: string; find(again: boolean): Promise<SourceOption[]> }
  /** De versies van een film of aflevering op een Jellyfin-server */
  const onServer = (playlistID: string | undefined, serverID: string, standard: string | undefined, start: (url: string) => void, episode?: string): Finder => ({
    from: `${playlistID}|${serverID}`,
    async find(again) {
      const name = library.playlistName(playlistID);
      // Reageert de server niet, dan gewoon proberen wat hij zelf als eerste geeft
      const list = await library.versions(playlistID, serverID, again).catch(() => undefined);
      if (!list) return standard && !again ? [{ id: serverID, playlistName: name, rawName: title, episode, play: () => start(standard) }] : [];
      return list.map((x) => ({ id: x.id, playlistName: name, rawName: x.name, episode, detail: name, tech: x.tech, known: !!x.tech?.resolution, url: x.tech?.sure?.audio && x.tech.sure.subtitles ? undefined : x.url, play: () => start(x.url) }));
    },
  });
  const nothing = () => Alert.alert('Geen bron gevonden', 'Er is op dit moment niets om af te spelen voor deze titel.');

  /**
   * Opent zo snel mogelijk: wat er al bekend is staat er meteen, en wat een server nog moet opzoeken komt erbij terwijl je kijkt.
   * Start de film zonder keuze (automatisch, of verder met de vorige bron), dan wacht hij op genoeg om goed te kiezen.
   */
  const open = async (request: Omit<SourceRequest, 'options' | 'later'>, own: SourceOption[], finders: Promise<Finder[]>, otherwise: () => void) => {
    const go = async (options: SourceOption[], later?: SourceRequest['later'], none?: () => void) => { if (!left.current) await chooseAndPlay({ ...request, options, later, none }); };
    if (request.resuming && lastSource(request.key, own)) { await go(own); return; }
    const manual = sourcePrefs.mode === 'manual';
    // De pagina zocht je servers al af bij het openen; meestal is dit er dus meteen
    const known = await inTime(finders, own.length ? 1200 : manual ? 300 : 25_000, undefined);
    if (known && !known.length) { if (own.length) await go(own); else if (!left.current) otherwise(); return; }
    const all = async (list: Finder[], ms: number) => (await Promise.all(list.map((f) => inTime(f.find(false), ms, [])))).flat();
    if (!manual) {
      const theirs = await all(known ?? [], own.length ? 5000 : 60_000);
      if (own.length || theirs.length) await go([...own, ...theirs]); else if (!left.current) otherwise();
      return;
    }
    // Zelf kiezen: de pagina met bronnen meteen openen. Wat een server nog moet opzoeken, komt er daar bij
    await go(own, async (put) => {
      const list = known ?? await finders;
      await Promise.all(list.map(async (f) => {
        const first = await f.find(false);
        if (first.length) put(f.from, first);
        // Daarna nog eens opnieuw laten zoeken: er kunnen nieuwe links bij zijn gekomen
        const newest = await f.find(true).catch(() => []);
        if (newest.length) put(f.from, newest);
      }));
    }, otherwise);
  };

  /** Bronnen van een film (alle versies uit je playlists), en die van je servers. */
  const movieSources = () => {
    const list = movieVariants.length ? movieVariants : subject.movie ? [subject.movie] : [];
    const own = list.filter((v) => v.streamURL && !library.onServer(v.playlistID)).map((v): SourceOption => ({
      id: v.id,
      url: v.streamURL,
      playlistName: library.playlistName(v.playlistID),
      rawName: v.name,
      detail: library.categoryName(v.categoryID) ?? v.container?.toUpperCase(),
      loadTech: () => library.movieTech(v),
      play: () => playMovieSource(v),
    }));
    const finders = locating.current.then((located) => {
      const ids = new Map([...list.filter((v) => library.onServer(v.playlistID) && v.streamID).map((v) => [`${v.playlistID}|${v.streamID}`, v] as const), ...located.flatMap((x) => (x.movie ? [[`${x.playlistID}|${x.serverID}`, x.movie] as const] : []))]);
      return [...ids.values()].map((v) => onServer(v.playlistID, v.streamID!, v.streamURL, (url) => playMovieSource({ ...v, streamURL: url })));
    });
    return { own, finders };
  };

  /** Bronnen van een aflevering: dezelfde aflevering in alle versies van de serie. */
  const playEpisodeWithSources = async (ep: Episode) => {
    const series = subject.series;
    if (!series) return;
    // Al eens begonnen: meteen door met de bron die je toen koos
    const begun = userData.progress[ep.id];
    const before = begun && !isFinished(begun) ? resumeURL(begun) : undefined;
    if (before) { playEpisode({ ...ep, streamURL: before }); return; }
    setPreparing(true);
    const number = `S${ep.season}: E${ep.number}`;
    const same = (list: Episode[]) => list.find((x) => x.season === ep.season && x.number === ep.number);
    const fromPlaylist = (v: Series, e?: Episode): SourceOption[] => (e?.streamURL ? [{
      id: `${v.id}|${e.id}`,
      url: e.streamURL,
      playlistName: library.playlistName(v.playlistID),
      rawName: v.name,
      episode: number,
      detail: library.categoryName(v.categoryID) ?? e.container?.toUpperCase(),
      tech: e.tech,
      // Voortgang en vinkjes horen bij de aflevering, welke versie je ook kiest
      play: () => playEpisode({ ...ep, streamURL: e.streamURL }),
    }] : []);
    const listOf = (v: Series) => library.episodes(v).catch(() => [] as Episode[]);
    const variants = seriesVariants.length ? seriesVariants : [series];
    const playlists = variants.filter((v) => !library.onServer(v.playlistID));
    // Afleveringen van andere versies zijn de eerste keer nog niet opgehaald; dat mag het openen niet ophouden
    const quick = await Promise.all(playlists.map(async (v) => ({ v, list: await inTime(listOf(v), playlists.length > 1 ? 700 : 6000, undefined) })));
    const own = quick.flatMap(({ v, list }) => fromPlaylist(v, list && same(list)));
    const finders = locating.current.then(async (located) => {
      const theirs = variants.filter((v) => library.onServer(v.playlistID));
      for (const x of located) if (x.series && !variants.some((v) => v.playlistID === x.playlistID && v.sourceID === x.serverID)) theirs.push(x.series);
      const found = await Promise.all(theirs.map(async (v) => { const e = same(await listOf(v)); return e ? [onServer(v.playlistID, e.id.replace(/^ep-/, ''), e.streamURL, (url) => playEpisode({ ...ep, streamURL: url }), number)] : []; }));
      return [...found.flat(), ...quick.filter((q) => !q.list).map(({ v }): Finder => ({ from: v.id, find: async (again) => (again ? [] : fromPlaylist(v, same(await listOf(v)))) }))];
    });
    const p = userData.progress[ep.id];
    const tvID = subject.tmdb?.mediaType === 'series' ? subject.tmdb.id : undefined;
    await open({
      key: series.id, title, logoURL: details?.logoURL, wide: true, imageURL: metaFor(ep)?.stillURL ?? ep.imageURL ?? customBackdrop ?? details?.cleanBackdrop ?? backdrop,
      // Dit seizoen nog niet bekeken op de pagina: het beeld van de aflevering dan alsnog opzoeken
      loadImage: tvID && !metaFor(ep)?.stillURL ? async () => (await TMDB.seasonEpisodes(tvID, ep.season)).find((m) => m.number === ep.number)?.stillURL : undefined,
      resuming: !!p && !isFinished(p) && p.position > 20, episode: number,
    }, own, finders, () => { if (library.onServer(series.playlistID)) nothing(); else playEpisode(ep); }).finally(() => setPreparing(false));
  };

  const playPrimary = async () => {
    if (preparing) return;
    const movie = subject.movie;
    const same = movieResumable ? resumeURL(movieProgress) : undefined;
    if (movie && same) playMovieSource({ ...movie, streamURL: same });
    else if (movie?.streamURL) {
      // Met een logo hoort er een beeld zonder tekst bij, anders staat de titel er dubbel
      const scene = customBackdrop ?? details?.cleanBackdrop ?? tmdbBackdrop(subject.tmdb);
      const clean = details?.logoURL ? details.cleanPoster ?? scene : undefined;
      setPreparing(true);
      const { own, finders } = movieSources();
      await open({ key: movie.id, title, year, logoURL: clean ? details?.logoURL : undefined, wide: !!clean && !details?.cleanPoster, imageURL: clean ?? poster ?? backdrop, resuming: !!movieResumable }, own, finders, nothing).catch(nothing).finally(() => setPreparing(false));
    } else if (subject.series) {
      // Hele serie gezien: weer bij de eerste aflevering beginnen, zonder vinkjes
      const again = isWatched && !resume?.resuming;
      if (again) userData.startAgain([itemID, ...episodes.map((e) => e.id)]);
      const ep = again ? episodes[0] : resume?.episode ?? episodes[0];
      if (ep) playEpisodeWithSources(ep).catch(() => setPreparing(false));
    }
  };

  // Gekozen in het menu van een poster: meteen afspelen zodra alles er is
  const started = useRef(false);
  const playNow = useRef(playPrimary);
  playNow.current = playPrimary;
  const ready = !!autoplay && canPlay && !episodesLoading;
  useEffect(() => {
    if (!ready || started.current) return;
    const timer = setTimeout(() => { started.current = true; playNow.current(); }, 450);
    return () => clearTimeout(timer);
  }, [ready]);
  // Al gedrukt terwijl de pagina nog zocht: afspelen zodra het kan
  useEffect(() => {
    if (!asked || seeking) return;
    setAsked(false);
    if (canPlay) playNow.current();
  }, [asked, seeking, canPlay]);

  const share = () => {
    Share.share({ message: full?.tmdbURL ? `${title}\n${full.tmdbURL}` : title }).catch(() => {});
  };

  const pickBackdrop = () => {
    router.push({ pathname: '/backdrop-picker', params: { key: customKey, kind: kind === 'series' ? 'series' : 'movie', ...(subject.tmdb ? { tmdb: String(subject.tmdb.id) } : {}), ...(autoBackdrop ? { auto: autoBackdrop } : {}) } });
  };

  const infoLeft = full?.info.filter((r) => r.column === 0) ?? [];
  const infoRight = full?.info.filter((r) => r.column === 1) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={backdrop} heroHeight={heroHeight} />
      <Animated.ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
        {/* Kop met afbeelding, logo, info en beoordelingen */}
        <View style={{ height: heroHeight, justifyContent: 'flex-end' }}>
          {backdrop ? (
            <Animated.View style={[StyleSheet.absoluteFill, stretch]}>
            <MaskedView
              style={StyleSheet.absoluteFill}
              maskElement={<LinearGradient colors={['#000', '#000', 'rgba(0,0,0,0.5)', 'transparent']} locations={[0, 0.5, 0.75, 0.97]} style={StyleSheet.absoluteFill} />}
            >
              <Image source={backdrop} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={300} />
              {roomy ? <LinearGradient colors={['rgba(10,11,10,0.66)', 'rgba(10,11,10,0.32)', 'rgba(10,11,10,0)']} locations={[0, 0.4, 0.7]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
            </MaskedView>
            </Animated.View>
          ) : null}
          <LinearGradient
            colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)']}
            locations={[0, 0.2, 0.5, 0.82, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={{ alignItems: roomy ? 'flex-start' : 'center', gap: 16, paddingHorizontal: PAD }}>
            <TitleLogo logoURL={details?.logoURL} title={title} maxWidth={roomy ? 400 : Math.min(320, width - 60)} maxHeight={130} align={roomy ? 'left' : 'center'} />
            {metaLine(year, details, kind) ? (
              <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 17, fontWeight: '500', textAlign: 'center' }}>{metaLine(year, details, kind)}</Text>
            ) : null}
            <RatingChips ratings={ratings} />
            {overview ? (
              <Pressable onPress={() => setExpanded((e) => !e)} style={{ alignItems: roomy ? 'flex-start' : 'center', gap: 6, maxWidth: roomy ? 640 : undefined }}>
                <Text numberOfLines={expanded ? undefined : 4} style={{ color: `rgba(255,255,255,${roomy ? 0.85 : 0.75})`, fontSize: 17, lineHeight: roomy ? 24 : 22, textAlign: roomy ? 'left' : 'center' }}>{overview}</Text>
                {!expanded && overview.length > 160 ? <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>meer</Text> : null}
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={{ paddingTop: 22, gap: 34, maxWidth: roomy ? undefined : 900, width: '100%', alignSelf: 'center' }}>
          {/* Knoppen */}
          <View style={{ paddingHorizontal: PAD, gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', maxWidth: roomy ? 400 : undefined }}>
              <PlayButton title={primaryTitle} progress={primaryProgress} busy={preparing || asked} dots={asked || (preparing && sourcePrefs.mode === 'auto')} disabled={!canPlay && !seeking} onPress={() => { if (seeking) setAsked(true); else playPrimary(); }} />
              <CircleButton icon={isFavorite ? 'heart' : 'heart-outline'} color={isFavorite ? '#F0524C' : '#fff'} label={isFavorite ? 'Verwijder uit favorieten' : 'Voeg toe aan favorieten'} onPress={() => { if (outside) library.remember(subject); userData.toggleFavorite(itemID); }} />
              {canPlay ? <DownloadButton id={movieDownload?.itemID} seriesID={subject.series?.id} onPress={download} /> : null}
            </View>
          </View>

          {/* Afleveringen (series) */}
          {subject.series ? (
            <View style={{ gap: 14 }}>
              <Text style={styles.sectionTitle}>Seizoen {season}</Text>
              {seasons.length > 1 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: PAD }}>
                  {seasons.map((s) => (
                    <Pressable key={s} onPress={() => setSeason(s)}
                      style={{ paddingHorizontal: 16, height: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: s === season ? '#fff' : 'rgba(255,255,255,0.14)' }}>
                      <Text style={{ color: s === season ? '#000' : '#fff', fontSize: 15, fontWeight: '600' }}>Seizoen {s}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
              {episodesLoading ? <Loader style={{ marginVertical: 20 }} /> : null}
              {episodesError ? (
                <Pressable onPress={() => loadEpisodes(subject)} style={{ paddingHorizontal: PAD }}>
                  <Text style={{ color: '#FFA94D' }}>{episodesError}</Text>
                  <Text style={{ color: '#fff', fontWeight: '600', marginTop: 6 }}>Opnieuw proberen</Text>
                </Pressable>
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: PAD }}>
                {visible.map((ep) => {
                  const p = userData.progress[ep.id];
                  const done = userData.watched.has(ep.id) || (p && isFinished(p));
                  const meta = metaFor(ep);
                  const name = meta?.name ?? episodeDisplayTitle(ep.title, ep.number);
                  const plot = meta?.overview ?? ep.plot;
                  const image = meta?.stillURL ?? ep.imageURL ?? backdrop;
                  const date = TMDB.formatDate(meta?.airDate ?? ep.airDate);
                  const minutes = p && p.position > 20 && !isFinished(p)
                    ? `nog ${remainingMinutes(p)} min`
                    : ep.duration ? `${Math.round(ep.duration / 60)} min` : meta?.runtime ? `${meta.runtime} min` : undefined;
                  const line = [date, minutes].filter(Boolean).join(' · ');
                  return (
                    <EpisodeCard key={ep.id} label={`S${ep.season}: E${ep.number} · ${name}`} plot={plot} line={line || undefined} image={image} done={!!done} progress={p && p.position > 20 ? progressFraction(p) : undefined}
                      seriesID={subject.series?.id} request={episodeRequest(ep)} onPress={() => { if (!preparing) playEpisodeWithSources(ep).catch(() => setPreparing(false)); }} />
                  );
                })}
                {upcoming.map((ep) => (
                  <SoonCard key={`soon-${ep.number}`} logoURL={details?.logoURL} title={title} label={`S${season}: E${ep.number}${ep.name ? ` · ${ep.name}` : ''}`} date={TMDB.formatDate(ep.airDate)}
                    reminded={!!tvID && !!reminders[episodeKey(tvID, season, ep.number)]} onHold={(anchor) => setSoonMenu({ anchor, episode: ep })} />
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Trailers */}
          {full?.trailers.length ? (
            <View style={{ gap: 14 }}>
              <Text style={styles.sectionTitle}>Trailers</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: PAD }}>
                {full.trailers.map((v) => (
                  <Pressable key={v.key} onPress={() => { Linking.openURL(v.url).catch(() => {}); }} accessibilityRole="link" accessibilityLabel={`${v.label}, ${v.name}`} style={{ width: 274, gap: 8 }}>
                    <View style={{ width: 274, height: 154, borderRadius: 18, overflow: 'hidden', backgroundColor: Theme.card, alignItems: 'center', justifyContent: 'center' }}>
                      <Image source={v.thumbnailURL} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <PlayBadge />
                    </View>
                    <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 16 }}>{[v.label, languageName(v.language ?? '')].filter(Boolean).join(' · ')}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Collectie */}
          {full?.collection && collection.length ? <PosterSection title={full.collection.name} items={collection} /> : null}

          {/* Cast */}
          {full?.cast.length ? (
            <View style={{ gap: 14 }}>
              <Text style={styles.sectionTitle}>Cast</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: PAD }}>
                {full.cast.map((c) => (
                  <Pressable key={`${c.id}-${c.name}`} onPress={() => router.push({ pathname: '/person', params: { id: String(c.id), name: c.name, ...(c.photoURL ? { photo: c.photoURL } : {}), ...fullParam() } })}
                    accessibilityLabel={`${c.name}, meer info`} style={{ width: 98, alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 84, height: 84, borderRadius: 42, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
                      {c.photoURL ? <Image source={c.photoURL} style={{ width: 84, height: 84 }} contentFit="cover" /> : <Ionicons name="person" size={36} color={Theme.secondaryText} />}
                    </View>
                    <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.9)', fontSize: 14, textAlign: 'center' }}>{c.name}</Text>
                    {c.character ? <Text numberOfLines={2} style={{ color: Theme.secondaryText, fontSize: 13, textAlign: 'center' }}>{c.character}</Text> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Soortgelijk */}
          {similar.length ? <PosterSection title="Soortgelijk" items={similar} /> : null}

          {/* Recensies */}
          {full?.reviews.length ? (
            <View style={{ gap: 14 }}>
              <Text style={styles.sectionTitle}>Recensies</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: PAD }}>
                {full.reviews.map((r) => (
                  <Pressable key={r.id} onPress={() => Alert.alert(r.author, r.content)}
                    style={{ width: 290, minHeight: 168, borderRadius: 22, padding: 16, gap: 8, backgroundColor: 'rgba(255,255,255,0.12)' }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '700', flexShrink: 1 }}>{r.author}</Text>
                      {r.date ? <Text style={{ color: Theme.secondaryText, fontSize: 13 }}>{r.date}</Text> : null}
                    </View>
                    {r.rating !== undefined ? <Stars rating={r.rating} /> : null}
                    <Text numberOfLines={4} style={{ color: 'rgba(255,255,255,0.72)', fontSize: 15, lineHeight: 20 }}>{r.content}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Informatie */}
          {full?.info.length ? (
            <View style={{ gap: 14, paddingHorizontal: PAD }}>
              <Text style={[styles.sectionTitle, { paddingHorizontal: 0 }]}>Informatie</Text>
              <View style={{ flexDirection: 'row', gap: 20, maxWidth: roomy ? 820 : undefined }}>
                {[infoLeft, infoRight].map((col, ci) => (
                  <View key={ci} style={{ flex: 1, gap: 16 }}>
                    {col.map((row) => (
                      <View key={row.label} style={{ gap: 3 }}>
                        <Text style={{ color: Theme.secondaryText, fontSize: 14, fontWeight: '600' }}>{row.label}</Text>
                        <Text numberOfLines={3} style={{ color: '#fff', fontSize: 17 }}>{row.value}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
              {/* TheTVDB is gratis zolang deze vermelding met link erbij staat */}
              {tvdbReady && subject.series && episodeSource === 'tvdb' ? (
                <Text onPress={() => Linking.openURL('https://thetvdb.com')} accessibilityRole="link" style={{ color: Theme.secondaryText, fontSize: 13, textDecorationLine: 'underline' }}>Afleveringsgegevens van TheTVDB</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </Animated.ScrollView>
      <GlassMenu anchor={soonMenu?.anchor} width={250} onClose={() => setSoonMenu(undefined)} onSelect={() => { if (soonMenu) remind(soonMenu.episode); }} options={[
        soonMenu && tvID && reminders[episodeKey(tvID, season, soonMenu.episode.number)]
          ? { value: 'remind', label: 'Herinnering verwijderen', destructive: true, icon: <Ionicons name="notifications-off-outline" size={18} color="#FF6B5E" /> }
          : { value: 'remind', label: 'Herinnering instellen', icon: <Ionicons name="notifications-outline" size={18} color="#fff" /> },
      ]} />

      {/* Zwevende glazen knoppen bovenaan */}
      <View style={{ position: 'absolute', top: insets.top + 4, left: Theme.pad, right: Theme.pad, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <Pressable onPress={() => router.back()} accessibilityLabel="Terug">
          <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={26} color="#fff" style={{ marginLeft: -2 }} />
          </Glass>
        </Pressable>
        {/* De drie puntjes groeien uit tot een menu; delen opent gewoon het deelvenster van iOS */}
        <MorphBar width={100} height={44} onClosed={() => setMetaOpen(false)}
          face={<View style={styles.bar}><View style={styles.barButton}>{shareIcon}</View><View style={styles.barButton}>{moreIcon}</View></View>}
          rows={(close) => ({
            height: MENU_ROW * (metaOpen ? 3 : 2),
            content: (
              <>
                <MorphRow icon={<Ionicons name={isWatched ? 'close-circle-outline' : 'checkmark-circle-outline'} size={20} color="#fff" />} label={isWatched ? 'Als niet bekeken markeren' : 'Als bekeken markeren'}
                  onPress={() => {
                    // Bij een serie gaan alle afleveringen mee
                    const all = [itemID, ...episodes.map((e) => e.id)];
                    if (kind !== 'series') userData.toggleWatched(itemID); else if (isWatched) userData.startAgain(all); else userData.markWatchedAll(all);
                    close();
                  }} />
                <MorphRow icon={<Ionicons name="pencil-outline" size={18} color="#fff" />} label="Metadata aanpassen" chevron={metaOpen ? 'chevron-down' : 'chevron-forward'} onPress={() => setMetaOpen((v) => !v)} />
                {metaOpen ? <MorphRow indent icon={<Ionicons name="image-outline" size={18} color="#fff" />} label="Achtergrond kiezen" onPress={() => close(pickBackdrop)} /> : null}
              </>
            ),
          })}>
          {(open) => (
            <View style={styles.bar}>
              <Pressable onPress={share} accessibilityLabel="Delen" style={styles.barButton}>{shareIcon}</Pressable>
              <Pressable onPress={open} accessibilityLabel="Meer" style={styles.barButton}>{moreIcon}</Pressable>
            </View>
          )}
        </MorphBar>
      </View>
    </View>
  );
}

const DOTS = [0, 1, 2];
/** Afspeelknop: wit, met hoe ver je was. Zolang de app zelf een bron kiest, springen er drie stippen in de knop. */
function PlayButton({ title, progress, busy, dots, disabled, onPress }: { title: string; /** Hoe ver je was, 0 tot 1 */ progress: number; busy: boolean; dots: boolean; disabled: boolean; onPress(): void }) {
  const lit = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Bij het starten nog even blijven staan, tot de speler over de pagina ligt
    const move = Animated.timing(lit, { toValue: dots ? 1 : 0, duration: 180, delay: dots ? 0 : 350, useNativeDriver: true });
    move.start();
    return () => move.stop();
  }, [dots, lit]);
  useEffect(() => {
    if (!busy) return;
    const loop = Animated.loop(Animated.timing(beat, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }));
    beat.setValue(0);
    loop.start();
    return () => loop.stop();
  }, [busy, beat]);
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy, disabled }}
      style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: 26, overflow: 'hidden', backgroundColor: progress > 0 ? '#D6D6D6' : '#fff', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : pressed && !busy ? 0.7 : 1 })}>
      {progress > 0 ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(8, progress * 100)}%`, backgroundColor: '#fff' }} /> : null}
      <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: lit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        <Ionicons name="play" size={20} color="#000" />
        <Text numberOfLines={1} style={{ color: '#000', fontSize: 19, fontWeight: '700' }}>{title}</Text>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, opacity: lit }]}>
        {DOTS.map((i) => {
          // Na elkaar omhoog, als een golf
          const inputRange = [0, 0.02 + i * 0.15, 0.25 + i * 0.15, 0.5 + i * 0.15, 1];
          return <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#000', opacity: beat.interpolate({ inputRange, outputRange: [0.35, 0.35, 1, 0.35, 0.35] }), transform: reduceMotion() ? [] : [{ translateY: beat.interpolate({ inputRange, outputRange: [0, 0, -8, 0, 0] }) }] }} />;
        })}
      </Animated.View>
    </Pressable>
  );
}

function CircleButton({ icon, label, color = '#fff', onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; color?: string; onPress(): void }) {
  return (
    <Bouncy onPress={onPress} accessibilityLabel={label} to={0.88}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <Pop on={!icon.endsWith('outline')}><Ionicons name={icon} size={23} color={color} /></Pop>
      </View>
    </Bouncy>
  );
}

function PlayBadge() {
  return (
    <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="play" size={26} color="#000" style={{ marginLeft: 4 }} />
    </View>
  );
}

function PosterSection({ title, items }: { title: string; items: PosterItem[] }) {
  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: PAD }}>
        {items.map((item) => <PosterCard key={item.id} item={item} width={isPad ? Theme.posterWidth : 116} />)}
      </ScrollView>
    </View>
  );
}

/** Beoordeling 0–10 als 5 sterren met halve sterren. */
function Stars({ rating }: { rating: number }) {
  const value = Math.max(0, Math.min(10, rating)) / 2;
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const name = value >= i + 1 ? 'star' : value >= i + 0.5 ? 'star-half' : 'star-outline';
        return <Ionicons key={i} name={name} size={20} color="#fff" />;
      })}
    </View>
  );
}

const shareIcon = <Ionicons name="share-outline" size={22} color="#fff" />;
const moreIcon = <Ionicons name="ellipsis-horizontal" size={22} color="#fff" />;

const styles = StyleSheet.create({
  bar: { width: 100, height: 44, flexDirection: 'row', paddingHorizontal: 6 },
  barButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: '#fff', fontSize: 22, fontWeight: '600', paddingHorizontal: PAD },
});
