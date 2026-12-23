import Ionicons from '@expo/vector-icons/Ionicons';
import MaskedViewBase from '@react-native-masked-view/masked-view';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentType, type ReactElement, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS, ActivityIndicator, Animated, Alert, Linking, Modal, Platform, Pressable, ScrollView, Share, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle,
} from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Bouncy, Pop, PopIn } from '@/components/motion';
import { DownloadButton, tapDownload } from '@/components/DownloadButton';
import { Theme } from '@/components/theme';
import { fullParam, Glass, GlassMenu, type MenuAnchor, PosterCard, ProgressBar, RatingChips, TitleLogo } from '@/components/ui';
import { episodeKey, toggleEpisodeReminder, useReminders } from '@/lib/reminders';
import { artKey, useCustomBackdrop } from '@/lib/customArt';
import { chooseAndPlay, type SourceOption } from '@/lib/sources';
import { play } from '@/lib/player';
import * as TMDB from '@/lib/tmdb';
import {
  type DetailSubject, type Episode, isFinished, type PlaybackRequest, type PosterItem, progressFraction, type Ratings, remainingMinutes, type TMDBDetails, type TMDBItem,
} from '@/lib/types';
import {
  episodeDisplayTitle, metaLine, qualityLabel, posterFromMovie, posterFromSeries, subjectID, subjectKind, subjectTitle, tmdbBackdrop, tmdbPoster, tmdbYear,
  stash, uniqueBy, unstash,
} from '@/lib/utils';
import type { EpisodeDownloads } from './download-picker';
import { useLibrary, useUserData } from '@/state/AppState';

const MaskedView = MaskedViewBase as unknown as ComponentType<{ style?: StyleProp<ViewStyle>; maskElement: ReactElement; children?: ReactNode }>;
const PAD = 20;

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
          <View style={{ position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="notifications" size={16} color="#000" />
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.6)', fontSize: 17, fontWeight: '600', marginTop: 4 }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15 }}>Binnenkort beschikbaar{date ? ` · ${date}` : ''}</Text>
    </Bouncy>
  );
}

export default function DetailScreen() {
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
  const [seriesSourceID, setSeriesSourceID] = useState<string>();
  const [seasonMeta, setSeasonMeta] = useState<Record<string, TMDB.SeasonEpisode[]>>({});

  const kind = subjectKind(subject);
  const title = subjectTitle(subject);
  const year = tmdbYear(subject.tmdb) ?? subject.movie?.year ?? subject.series?.year;
  const autoBackdrop = tmdbBackdrop(subject.tmdb) ?? subject.series?.backdropURL ?? tmdbPoster(subject.tmdb) ?? subject.movie?.posterURL ?? subject.series?.posterURL;
  const customKey = artKey(kind, subject.tmdb?.id, subject.movie?.id ?? subject.series?.id);
  const customBackdrop = useCustomBackdrop(customKey);
  const backdrop = customBackdrop ?? autoBackdrop;
  const [menuOpen, setMenuOpen] = useState(false);
  const [metaOpen, setMetaOpen] = useState(false);
  const overview = subject.tmdb?.overview || details?.overview || subject.series?.plot || '';
  const heroHeight = Math.max(560, height * 0.72);
  const scrollY = useRef(new Animated.Value(0)).current;
  const stretch = {
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-heroHeight, 0, 1], outputRange: [-heroHeight / 2, 0, 0], extrapolateRight: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-heroHeight, 0, 1], outputRange: [2, 1, 1], extrapolateRight: 'clamp' }) },
    ],
  };

  const loadEpisodes = async (s: DetailSubject, sourceID?: string) => {
    if (!s.series) return;
    const source = (sourceID && library.seriesVariants(s.series.id).find((v) => v.id === sourceID)) || s.series;
    setEpisodesLoading(true);
    setEpisodesError(undefined);
    try {
      const list = await library.episodes(source);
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
      loadEpisodes(next);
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
      Alert.alert('Meldingen staan uit', 'Sta meldingen toe in de instellingen van je iPhone om een herinnering te krijgen.', [
        { text: 'Annuleren', style: 'cancel' }, { text: 'Instellingen', onPress: () => { Linking.openSettings().catch(() => {}); } },
      ]);
    } else if (result === 'disabled') Alert.alert('Herinneringen staan uit', 'Zet ze aan bij Instellingen → Meldingen.');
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
    if (isFinished(latest) && index + 1 < episodes.length) return { episode: episodes[index + 1], resuming: false };
    return { episode: episodes[index], resuming: !isFinished(latest) };
  })();

  const isWatched = userData.watched.has(itemID);
  const primaryTitle = (() => {
    if (isWatched && !(kind === 'series' ? resume?.resuming : movieResumable)) return 'Opnieuw kijken';
    if (kind === 'series') {
      if (resume) return `${resume.resuming ? 'Hervat' : 'Afspelen'} S${resume.episode.season}: E${resume.episode.number}`;
      if (episodes[0]) return 'Afspelen';
      return episodesLoading ? 'Laden…' : 'Afspelen';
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

  const canPlay = subject.movie ? !!subject.movie.streamURL : subject.series ? episodes.length > 0 : false;

  const episodeRequest = (episode: Episode): PlaybackRequest => ({
    itemID: episode.id, kind: 'series', url: episode.streamURL ?? '', title, subtitle: `S${episode.season} · E${episode.number}`,
    imageURL: episode.imageURL ?? backdrop, logoURL: details?.logoURL, seriesID: subject.series?.id,
  });
  const playEpisode = (episode: Episode) => {
    if (!subject.series || !episode.streamURL) return;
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

  /** Bronnen van een film (alle versies uit je playlists). */
  const movieOptions = (): SourceOption[] => {
    const list = movieVariants.length ? movieVariants : subject.movie ? [subject.movie] : [];
    return list.filter((v) => v.streamURL).map((v) => ({
      id: v.id,
      url: v.streamURL,
      playlistName: library.playlistName(v.playlistID),
      rawName: v.name,
      detail: library.categoryName(v.categoryID) ?? v.container?.toUpperCase(),
      loadTech: () => library.movieTech(v),
      play: () => playMovieSource(v),
    }));
  };

  /** Bronnen van een aflevering: dezelfde aflevering in alle versies van de serie. */
  const playEpisodeWithSources = async (ep: Episode) => {
    if (!subject.series) return;
    const variants = seriesVariants.length ? seriesVariants : [subject.series];
    const lists = await Promise.all(variants.map(async (v) => ({ v, eps: await library.episodes(v).catch(() => [] as Episode[]) })));
    const options: SourceOption[] = lists.flatMap(({ v, eps }) => {
      const e = eps.find((x) => x.season === ep.season && x.number === ep.number);
      return e?.streamURL ? [{
        id: `${v.id}|${e.id}`,
        url: e.streamURL,
        playlistName: library.playlistName(v.playlistID),
        rawName: v.name,
        episode: `S${e.season}: E${e.number}`,
        detail: library.categoryName(v.categoryID) ?? e.container?.toUpperCase(),
        tech: e.tech,
        play: () => playEpisode(e),
      }] : [];
    });
    const p = userData.progress[ep.id];
    if (!options.length) { playEpisode(ep); return; }
    chooseAndPlay({ key: subject.series.id, title, logoURL: details?.logoURL, backdropURL: backdrop, options, resuming: !!p && !isFinished(p) && p.position > 20 });
  };

  const playPrimary = () => {
    const movie = subject.movie;
    if (movie?.streamURL) {
      chooseAndPlay({ key: movie.id, title, year, logoURL: details?.logoURL, backdropURL: backdrop, options: movieOptions(), resuming: !!movieResumable });
    } else if (subject.series) {
      // Hele serie gezien: weer bij de eerste aflevering beginnen, zonder vinkjes
      const again = isWatched && !resume?.resuming;
      if (again) userData.startAgain([itemID, ...episodes.map((e) => e.id)]);
      const ep = again ? episodes[0] : resume?.episode ?? episodes[0];
      if (ep) playEpisodeWithSources(ep);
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

  const share = () => {
    Share.share({ message: full?.tmdbURL ? `${title}\n${full.tmdbURL}` : title }).catch(() => {});
  };

  const chooseSource = () => {
    const opts = [...seriesVariants.map((v) => `${qualityLabel(v.name)} — ${v.name}`), 'Annuleren'];
    const pick = (i: number) => { const v = seriesVariants[i]; if (v) { setSeriesSourceID(v.id); loadEpisodes(subject, v.id); } };
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ title: 'Kies een bron', options: opts, cancelButtonIndex: opts.length - 1, userInterfaceStyle: 'dark' }, pick);
    else Alert.alert('Kies een bron', undefined, opts.map((o, i) => ({ text: o, style: i === opts.length - 1 ? 'cancel' : 'default', onPress: () => pick(i) })));
  };
  const currentSource = seriesVariants.find((v) => v.id === seriesSourceID) ?? seriesVariants[0];
  const more = () => { setMetaOpen(false); setMenuOpen(true); };
  const closeMenu = () => { setMenuOpen(false); setMetaOpen(false); };
  const pickBackdrop = () => {
    closeMenu();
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
            </MaskedView>
            </Animated.View>
          ) : null}
          <LinearGradient
            colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)']}
            locations={[0, 0.2, 0.5, 0.82, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: PAD }}>
            <TitleLogo logoURL={details?.logoURL} title={title} maxWidth={Math.min(320, width - 60)} maxHeight={130} />
            {metaLine(year, details, kind) ? (
              <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 17, fontWeight: '500', textAlign: 'center' }}>{metaLine(year, details, kind)}</Text>
            ) : null}
            <RatingChips ratings={ratings} />
            {overview ? (
              <Pressable onPress={() => setExpanded((e) => !e)} style={{ alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={expanded ? undefined : 4} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 17, lineHeight: 22, textAlign: 'center' }}>{overview}</Text>
                {!expanded && overview.length > 160 ? <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>meer</Text> : null}
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={{ paddingTop: 22, gap: 34, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
          {/* Knoppen */}
          <View style={{ paddingHorizontal: PAD, gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Pressable onPress={playPrimary} disabled={!canPlay}
                style={{ flex: 1, height: 52, borderRadius: 26, overflow: 'hidden', backgroundColor: primaryProgress > 0 ? '#D6D6D6' : '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: canPlay ? 1 : 0.45 }}>
                {primaryProgress > 0 ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(8, primaryProgress * 100)}%`, backgroundColor: '#fff' }} /> : null}
                <Ionicons name="play" size={20} color="#000" />
                <Text numberOfLines={1} style={{ color: '#000', fontSize: 19, fontWeight: '700' }}>{primaryTitle}</Text>
              </Pressable>
              <CircleButton icon={isFavorite ? 'heart' : 'heart-outline'} color={isFavorite ? '#F0524C' : '#fff'} label={isFavorite ? 'Verwijder uit favorieten' : 'Voeg toe aan favorieten'} onPress={() => userData.toggleFavorite(itemID)} />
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
              {episodesLoading ? <ActivityIndicator color="#fff" style={{ marginVertical: 20 }} /> : null}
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
                    <Pressable key={ep.id} onPress={() => playEpisodeWithSources(ep)} onLongPress={() => userData.toggleWatched(ep.id)} style={{ width: 274, gap: 6 }}>
                      <View style={{ width: 274, height: 154, borderRadius: 18, overflow: 'hidden', backgroundColor: Theme.card }}>
                        {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                        {p && p.position > 20 ? (
                          <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}><ProgressBar value={progressFraction(p)} height={5} /></View>
                        ) : null}
                        {done ? (
                          <View style={{ position: 'absolute', right: 8, top: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                            <Ionicons name="checkmark" size={16} color="#fff" />
                          </View>
                        ) : null}
                      </View>
                      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '600', marginTop: 4 }}>
                        S{ep.season}: E{ep.number} · {name}
                      </Text>
                      {plot ? <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 15, lineHeight: 19 }}>{plot}</Text> : null}
                      {line ? <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 15 }}>{line}</Text> : null}
                    </Pressable>
                  );
                })}
                {upcoming.map((ep) => (
                  <SoonCard key={`soon-${ep.number}`} logoURL={details?.logoURL} title={title} label={`S${season}: E${ep.number}${ep.name ? ` · ${ep.name}` : ''}`} date={TMDB.formatDate(ep.airDate)}
                    reminded={!!tvID && !!reminders[episodeKey(tvID, season, ep.number)]} onHold={(anchor) => setSoonMenu({ anchor, episode: ep })} />
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Video's */}
          {full?.videos.length ? (
            <View style={{ gap: 14 }}>
              <Text style={styles.sectionTitle}>Video's</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: PAD }}>
                {full.videos.map((v) => (
                  <Pressable key={v.key} onPress={() => Linking.openURL(v.url)} style={{ width: 274, gap: 8 }}>
                    <View style={{ width: 274, height: 154, borderRadius: 18, overflow: 'hidden', backgroundColor: Theme.card, alignItems: 'center', justifyContent: 'center' }}>
                      <Image source={v.thumbnailURL} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <PlayBadge />
                    </View>
                    <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 16 }}>{v.type || v.name}</Text>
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
              <View style={{ flexDirection: 'row', gap: 20 }}>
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
      <View style={{ position: 'absolute', top: insets.top + 4, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <Pressable onPress={() => router.back()} accessibilityLabel="Terug">
          <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={26} color="#fff" style={{ marginLeft: -2 }} />
          </Glass>
        </Pressable>
        <Glass style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Pressable onPress={share} accessibilityLabel="Delen" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="share-outline" size={22} color="#fff" />
          </Pressable>
          <Pressable onPress={more} accessibilityLabel="Meer" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="ellipsis-horizontal" size={22} color="#fff" />
          </Pressable>
        </Glass>
      </View>

      {/* Menu achter de drie puntjes */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={closeMenu}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} accessibilityLabel="Sluiten" />
        <PopIn origin="100% 0%" style={{ position: 'absolute', top: insets.top + 4, right: 16, width: 240, borderRadius: 24, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' }}>
          <Glass style={{ paddingVertical: 8, borderRadius: 24 }}>
            <MenuRow icon={isWatched ? 'close-circle-outline' : 'checkmark-circle-outline'} label={isWatched ? 'Als niet bekeken markeren' : 'Als bekeken markeren'}
              onPress={() => { userData.toggleWatched(itemID); closeMenu(); }} />
            {seriesVariants.length > 1 && currentSource ? (
              <MenuRow icon="layers-outline" label={`Bron wijzigen (${qualityLabel(currentSource.name)})`} onPress={() => { closeMenu(); setTimeout(chooseSource, 300); }} />
            ) : null}
            <MenuRow icon="pencil-outline" label="Metadata aanpassen" chevron={metaOpen ? 'chevron-down' : 'chevron-forward'} onPress={() => setMetaOpen((v) => !v)} />
            {metaOpen ? (
              <View style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
                <MenuRow icon="image-outline" label="Achtergrond kiezen" onPress={pickBackdrop} />
              </View>
            ) : null}
          </Glass>
        </PopIn>
      </Modal>
    </View>
  );
}

function MenuRow({ icon, label, onPress, chevron }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress(): void; chevron?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, height: 36, paddingHorizontal: 16, backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
      <Ionicons name={icon} size={16} color="#fff" />
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 14.5, flex: 1 }}>{label}</Text>
      {chevron ? <Ionicons name={chevron} size={14} color="rgba(255,255,255,0.6)" /> : null}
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
        {items.map((item) => <PosterCard key={item.id} item={item} width={116} />)}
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

const styles = StyleSheet.create({
  sectionTitle: { color: '#fff', fontSize: 22, fontWeight: '600', paddingHorizontal: PAD },
});
