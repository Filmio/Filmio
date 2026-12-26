import MaskedViewBase from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { type ComponentType, type ReactElement, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated, Platform, type StyleProp, type ViewStyle, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, useWindowDimensions, View,
} from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { play, requestFromProgress } from '@/lib/player';
import { resumeURL } from '@/lib/sources';
import * as TMDB from '@/lib/tmdb';
import {
  type DetailSubject, type HeroEntry, type Movie, type PosterItem, progressFraction, remainingMinutes, type Series, type TMDBItem, type WatchProgress,
} from '@/lib/types';
import {
  getAmbientURL, metaLine, posterFromMovie, posterFromSeries, setAmbientURL, stash, subscribeAmbient, tmdbBackdrop, tmdbYear, uniqueBy,
} from '@/lib/utils';
import { useLibrary, useSettings, useUserData } from '@/state/AppState';
import { GENRE_ROWS, resolveCollections, resolveGenreRow, resolveShort, resolveTopRated, runLimited } from '@/lib/discover';
import { FIXED_ROWS, type FixedRowID, inOrder, rowOn, usePageLayout } from '@/lib/layout';
import { isPad, useRoom } from '@/lib/pad';
import { usePrefs } from '@/lib/prefs';
import { learnGenres } from '@/lib/genres';
import { cachedHome, type Extras, type Opening, saveHome, type TopRow } from '@/lib/homeCache';
import { useDownloads } from '@/lib/downloads';
import { loadBecause, loadNewEpisodes } from '@/lib/homeExtras';
import { useServiceDay } from '@/lib/serviceDay';
import { type ServicePage, useServices } from '@/lib/services';
import { posterNow } from '@/lib/posters';
import { sortTitles } from '@/lib/sortTitles';
import { spreadRows } from '@/lib/spreadRows';
import { artKey, getCustomBackdrop, useCustomArtVersion } from '@/lib/customArt';
import { type FixedFolder, FolderDrawerHost } from './FolderDrawer';
import { downloadLine, DownloadsRow, episodeLine, NewEpisodesRow, SurpriseCard, WideFace } from './HomeExtras';
import { whenStill } from '@/lib/calm';
import { asideFor, panelWidth } from './FolderPanel';
import { useHoldMenu } from './HoldMenu';
import { PosterMenu } from './PosterMenu';
import { useTabActive, useTabAgain, useTabsOnTop } from '@/lib/activeTab';
import { Bouncy } from './motion';
import { Rise, TabEnter } from './TabEnter';
import { Theme } from './theme';
import { Card, Glass, openDetail, openList, LeadHeader, PageDots, PosterFace, PosterRow, RatingChips, SectionHeader, TitleLogo } from './ui';
import { profileArriving } from './ProfileIntro';
import { ServiceFace, ServiceRow } from './ServiceRow';
import { useUntitledServices } from '@/lib/serviceArt';
import { TopActionsBar } from './TopActionsBar';

// De typings van masked-view passen niet bij React 19; runtime werkt het gewoon.
const MaskedView = MaskedViewBase as unknown as ComponentType<{ style?: StyleProp<ViewStyle>; maskElement: ReactElement; children?: ReactNode }>;

export type HomeKind = 'all' | 'movie' | 'series';
const outsideSubject = (s: DetailSubject) => !!(s.movie ?? s.series)?.outside;
const inPlaylist = <T extends { id: string }>(list: T[]) => list.filter((x) => !('subject' in x) || !outsideSubject(x.subject as DetailSubject));
/** De extra rijen met alleen wat er volgens keep mag blijven staan */
const onlyIn = (e: Extras, keep: <T extends { id: string }>(list: T[]) => T[]): Extras => ({
  topRated: keep(e.topRated ?? []), short: keep(e.short ?? []), newEpisodes: keep(e.newEpisodes ?? []),
  because: e.because && { ...e.because, items: keep(e.because.items) }, collections: e.collections?.map((c) => ({ ...c, items: keep(c.items) })).filter((c) => c.items.length > 1),
});
const TAB_OF = { all: 'index', movie: 'films', series: 'series' } as const;
/** Van deze pagina loopt de slide door op de achtergrond van Live en Instellingen */
let leader: HomeKind = 'movie';
/** Zoveel rijen staan er meteen; de rest volgt zodra de pagina is binnengekomen */
const FIRST_ROWS = 3;

/** Startpagina-opbouw: hero-slide + rijen. Gebruikt voor Start, Films en Series. */
export function MediaHome({ kind }: { kind: HomeKind }) {
  return <TabEnter tab={TAB_OF[kind]}><MediaPage kind={kind} /></TabEnter>;
}

function MediaPage({ kind }: { kind: HomeKind }) {
  const active = useTabActive(TAB_OF[kind]);
  const onTop = useTabsOnTop();
  // Alle tabbladen bestaan meteen bij het openen. Wat je nog niet hebt bekeken, bouwt alleen het bovenste stuk op.
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!active || full) return;
    let alive = true;
    const t = setTimeout(() => whenStill().then(() => { if (alive) setFull(true); }), 700);
    return () => { alive = false; clearTimeout(t); };
  }, [active, full]);
  const library = useLibrary();
  const settings = useSettings();
  const userData = useUserData();
  const prefs = usePrefs();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // Begin met wat er de vorige keer stond; alleen titels die nog in je playlist zitten
  const [saved] = useState(() => {
    const page = cachedHome(kind);
    if (!page) return undefined;
    const own = <T extends { id: string }>(list: T[]) => list.filter((x) => { const mine = library.movieByID(x.id) ?? library.seriesByID(x.id); return (mine && !mine.outside) || (library.showOutside && 'subject' in x && outsideSubject(x.subject as DetailSubject)); });
    return { hero: own(page.hero), trending: own(page.trending), rows: page.rows.filter((r) => r.id.startsWith('genre-')).map((r) => ({ ...r, items: own(r.items) })).filter((r) => r.items.length), extras: page.extras ? onlyIn(page.extras, own) : {} };
  });
  const [hero, setHero] = useState<HeroEntry[]>(saved?.hero ?? []);
  const heroRef = useRef(hero);
  heroRef.current = hero;
  const [heroIndex, setHeroIndex] = useState(0);
  const [trendingMovies, setTrendingMovies] = useState<PosterItem[]>(kind === 'movie' ? saved?.trending ?? [] : []);
  const [trendingSeries, setTrendingSeries] = useState<PosterItem[]>(kind === 'series' ? saved?.trending ?? [] : []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const heroList = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const page = useRef<any>(null);
  useTabAgain(TAB_OF[kind], () => page.current?.scrollTo({ y: 0, animated: true }));
  const scrollY = useRef(new Animated.Value(0)).current;
  const heroX = useRef(new Animated.Value(0)).current;

  const heroHeight = heroHeightOf(width, height);
  const [arriving] = useState(profileArriving);
  const wantMovies = kind !== 'series';
  const wantSeries = kind !== 'movie';

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const [movies, shows] = await Promise.all([
        wantMovies ? TMDB.trendingOrEmpty('movie') : Promise.resolve([] as TMDBItem[]),
        wantSeries ? TMDB.trendingOrEmpty('series') : Promise.resolve([] as TMDBItem[]),
      ]);
      await whenStill();
      if (cancelled) return;

      if (!movies.length && !shows.length) {
        // TMDB niet bereikbaar: laten staan wat er al was
        if (library.snapshot.loadedAt) library.setHomeReady(true);
        return;
      }

      const toPosters = (items: TMDBItem[]) => {
        const matched: PosterItem[] = [];
        for (const item of items) {
          if (item.mediaType === 'movie') { const m = library.matchMovie(item); if (m) matched.push(posterFromMovie(m, item)); }
          else { const s = library.matchSeries(item); if (s) matched.push(posterFromSeries(s, item)); }
        }
        const list = uniqueBy(matched, (p) => p.id);
        return list.slice(0, 20).map((p, i) => ({ ...p, rank: i + 1 }));
      };
      const newMovies = toPosters(movies);
      const newShows = toPosters(shows);
      setTrendingMovies(newMovies);
      setTrendingSeries(newShows);
      if (kind !== 'all' && library.snapshot.loadedAt) saveHome(kind, { trending: kind === 'movie' ? newMovies : newShows });

      // Hero: eerst titels die in de playlist staan.
      const ordered: TMDBItem[] = [];
      for (let i = 0; i < Math.max(movies.length, shows.length); i++) {
        if (movies[i]) ordered.push(movies[i]);
        if (shows[i]) ordered.push(shows[i]);
      }
      const available: HeroEntry[] = [];
      for (const item of ordered) {
        if (!item.backdropPath) continue;
        const movie = item.mediaType === 'movie' ? library.matchMovie(item) : undefined;
        const series = item.mediaType === 'series' ? library.matchSeries(item) : undefined;
        if (!movie && !series) continue; // niet in de playlist: niet tonen
        available.push({
          id: movie?.id ?? series!.id, title: item.title, imageURL: tmdbBackdrop(item), year: tmdbYear(item), kind: item.mediaType,
          meta: metaLine(tmdbYear(item), undefined, item.mediaType), ratings: { tmdb: item.voteAverage || undefined },
          overview: item.overview, subject: { movie, series, tmdb: item },
        });
      }
      // Te weinig trending-titels in de playlist? Vul aan met recent toegevoegde titels.
      if (available.length < 10) {
        const recent = [
          ...(wantMovies ? library.recentMovies.map((m) => ({ subject: { movie: m }, title: m.title, year: m.year, kind: 'movie' as const, tmdbID: m.tmdbID, id: m.id })) : []),
          ...(wantSeries ? library.recentSeries.map((x) => ({ subject: { series: x }, title: x.title, year: x.year, kind: 'series' as const, tmdbID: x.tmdbID, id: x.id })) : []),
        ].filter((r) => !available.some((a) => a.id === r.id)).slice(0, 10 - available.length);
        const resolved = await Promise.all(recent.map(async (r) => ({ r, tmdb: await TMDB.resolve(r.tmdbID, r.title, r.year, r.kind) })));
        for (const { r, tmdb } of resolved) {
          if (!tmdb?.backdropPath) continue;
          available.push({
            id: r.id, title: tmdb.title, imageURL: tmdbBackdrop(tmdb), year: tmdbYear(tmdb) ?? r.year, kind: r.kind,
            meta: metaLine(tmdbYear(tmdb) ?? r.year, undefined, r.kind), ratings: { tmdb: tmdb.voteAverage || undefined },
            overview: tmdb.overview, subject: { ...r.subject, tmdb },
          });
        }
      }
      if (cancelled) return;
      // Alleen volledige slides: met beeld én beschrijving
      const complete = (e: HeroEntry) => !!e.imageURL && !!e.overview?.trim();
      const picked = available.filter((e) => !!e.imageURL).slice(0, 16);
      // Staan er al slides, dan pas wisselen als de nieuwe helemaal compleet zijn (met logo en scores)
      setHero((prev) => (prev.length ? prev : picked.filter(complete).slice(0, 10)));

      const known = new Map(heroRef.current.map((e) => [e.id, e.logoURL]));
      const enriched = await Promise.all(picked.map(async (entry) => {
        const tmdb = entry.subject.tmdb!;
        const [details, extra] = await Promise.all([TMDB.detailsOrUndefined(tmdb), TMDB.extraRatings(tmdb.id, tmdb.mediaType)]);
        return {
          ...entry,
          // Kon het logo nu niet worden opgehaald, dan blijft dat van de vorige keer staan
          logoURL: details?.logoURL ?? known.get(entry.id),
          meta: metaLine(entry.year, details, entry.kind),
          overview: entry.overview || details?.overview || '',
          ratings: TMDB.mergeRatings(entry.ratings, extra),
        };
      }));
      await whenStill();
      if (!cancelled) {
        const next = enriched.filter(complete).slice(0, 10);
        if (library.snapshot.loadedAt) {
          setHero(next);
          if (kind !== 'all' && next.length) saveHome(kind, { hero: next });
        }
        if (library.snapshot.loadedAt) library.setHomeReady(true);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.snapshot.movies, library.showOutside, settings.mdblistKey, kind, prefs.metaLang]);

  useEffect(() => { if (heroIndex >= hero.length && heroIndex > 0) setHeroIndex(Math.max(0, hero.length - 1)); }, [hero.length, heroIndex]);

  // Automatisch doorbladeren van de slide
  useEffect(() => {
    // Doorbladeren zolang je de pagina ziet, of de slide als achtergrond van Live of Instellingen
    if (hero.length < 2 || !onTop || (!active && leader !== kind)) return;
    const t = setTimeout(() => {
      if (!active && leader !== kind) return;
      const next = (heroIndex + 1) % hero.length;
      heroList.current?.scrollToIndex({ index: next, animated: true });
      setHeroIndex(next);
    }, 9000);
    return () => clearTimeout(t);
  }, [heroIndex, hero.length, onTop, active, kind]);

  // Gekanteld: dezelfde slide weer precies in beeld zetten
  const wasWidth = useRef(width);
  useEffect(() => {
    if (wasWidth.current === width) return;
    wasWidth.current = width;
    const at = Math.min(heroIndex, heroRef.current.length - 1);
    if (at < 0) return;
    heroX.setValue(at * width);
    const t = setTimeout(() => heroList.current?.scrollToOffset({ offset: at * width, animated: false }), 60);
    return () => clearTimeout(t);
  }, [width, heroIndex, heroX]);

  const onHeroScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== heroIndex) setHeroIndex(i);
  };

  const continueWatching = useMemo(
    () => {
      // Alleen titels die nog in een actieve playlist staan (anders kun je ze niet afspelen)
      return userData.continueWatching.filter((p) => {
        if (kind !== 'all' && (kind === 'movie' ? p.kind !== 'movie' : p.kind !== 'series')) return false;
        if (p.kind === 'movie') return !!library.movieByID(p.id);
        if (p.kind === 'live') return library.snapshot.channels.some((c) => c.id === p.id);
        if (p.seriesID) return !!library.seriesByID(p.seriesID);
        return library.snapshot.series.length > 0;
      });
    },
    [userData.continueWatching, kind, library],
  );

  const favorites = useMemo(() => {
    // Volgorde uit Instellingen → Inhoud; standaard zoals in de playlist
    const at = [...userData.favorites];
    const sorted = <T extends { id: string; title: string; year?: number }>(list: T[], find: (id: string) => T | undefined) => {
      const own = list.filter((x) => userData.favorites.has(x.id));
      // Favorieten van buiten je playlists komen erachteraan
      const listed = new Set(own.map((x) => x.id));
      for (const id of at) if (!listed.has(id)) { const x = find(id); if (x && 'outside' in x && x.outside) own.push(x); }
      if (prefs.titleFavSort === 'az') own.sort((a, b) => a.title.localeCompare(b.title, 'nl', { numeric: true }));
      else if (prefs.titleFavSort === 'added') own.sort((a, b) => at.indexOf(b.id) - at.indexOf(a.id));
      else if (prefs.titleFavSort === 'year') own.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
      return own;
    };
    return {
      movies: kind === 'series' ? [] : sorted(library.movies, library.movieByID).map((m) => posterFromMovie(m)),
      series: kind === 'movie' ? [] : sorted(library.series, library.seriesByID).map((x) => posterFromSeries(x)),
    };
    // Niet bij elke kleine verandering in de bibliotheek opnieuw: dit loopt je hele playlist door
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, library.movies, library.series, library.playlists, library.showOutside, userData.favorites, prefs.titleFavSort]);
  const allFavorites = useMemo(() => [...favorites.movies, ...favorites.series], [favorites]);
  const favoriteRow = useMemo(() => allFavorites.slice(0, 30), [allFavorites]);
  const recentMovies = useMemo(() => library.recentMovies.map((m) => posterFromMovie(m)), [library.recentMovies]);
  const recentSeries = useMemo(() => library.recentSeries.map((x) => posterFromSeries(x)), [library.recentSeries]);

  // Eigen genre-rijen (Actie, Misdaad, ...) met alleen titels uit de playlist
  // Eén Trending-rij: op Start films en series om en om, anders alleen films of alleen series
  const trendingAll = useMemo(() => {
    if (kind === 'movie') return trendingMovies;
    if (kind === 'series') return trendingSeries;
    const out: PosterItem[] = [];
    for (let i = 0; i < Math.max(trendingMovies.length, trendingSeries.length); i++) {
      if (trendingMovies[i]) out.push(trendingMovies[i]);
      if (trendingSeries[i]) out.push(trendingSeries[i]);
    }
    // Doorlopend nummeren (anders staan er twee keer 1, 2, …)
    return out.map((p, i) => ({ ...p, rank: i + 1 }));
  }, [kind, trendingMovies, trendingSeries]);
  // Zelf gekozen achtergronden (Metadata aanpassen) toepassen op de slideshow
  const artVersion = useCustomArtVersion();
  const heroArt = useMemo(() => hero.map((e) => {
    const custom = getCustomBackdrop(artKey(e.kind, e.subject.tmdb?.id, e.subject.movie?.id ?? e.subject.series?.id));
    return custom ? { ...e, imageURL: custom } : e;
  }), [hero, artVersion]);
  const layout = usePageLayout(kind);
  const ambient = useSyncExternalStore(subscribeAmbient, getAmbientURL);
  const show = (id: string) => rowOn(layout, id);
  /** De hele rij voor "alles bekijken"; op de pagina zelf staan de eerste dertig */
  const wholeRows = useRef(new Map<string, PosterItem[]>());
  // Van de nieuwste titels uitzoeken bij welk genre ze horen, rustig nadat de pagina staat
  const [genreVersion, setGenreVersion] = useState(0);
  useEffect(() => {
    if (!library.homeReady || kind === 'all') return;
    const list = kind === 'movie' ? library.movies : library.series;
    const timer = setTimeout(() => learnGenres(kind, sortTitles<Movie | Series>(list, 'recent', list), () => setGenreVersion((v) => v + 1)), 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.homeReady, library.contentKey, kind]);
  const [genreRows, setGenreRows] = useState<{ id: string; title: string; items: PosterItem[] }[]>(saved?.rows ?? []);
  const services = useServices(kind, library.homeReady && show('services'));
  const serviceDay = useServiceDay(services.list, library.homeReady && show('services'));
  useEffect(() => {
    let cancelled = false;
    const matcher = {
      matchMovie: library.matchMovie, matchSeries: library.matchSeries, movies: library.movies, series: library.series,
      categories: library.snapshot.categories, outside: library.showOutside,
    };
    if (!layout) return;
    // Op Start komen films en series door elkaar in één rij
    const both = async (load: (k: 'movie' | 'series') => Promise<PosterItem[]>): Promise<PosterItem[]> => {
      if (kind !== 'all') return load(kind);
      const [m, t] = await Promise.all([load('movie'), load('series')]);
      const out: PosterItem[] = [];
      for (let i = 0; i < Math.max(m.length, t.length); i++) { if (m[i]) out.push(m[i]); if (t[i]) out.push(t[i]); }
      return out;
    };
    const libraryKey = library.contentKey;
    // Gekozen categorieën, in de volgorde van Bewerken
    const rows = inOrder(GENRE_ROWS, (r) => r.title, layout.order?.genres).filter((r) => (kind === 'all' || (kind === 'movie' ? r.movieGenre : r.tvGenre)) && layout.genres[r.title])
        .map((r) => ({ id: `genre-${r.title}`, title: r.title, load: () => both((k) => resolveGenreRow(k, r, matcher, libraryKey, genreVersion)) }));
    const found: Record<number, PosterItem[]> = {};
    // Rijen die nog laden, houden zolang hun vorige titels
    const merge = (prev: { id: string; items: PosterItem[] }[]) =>
      rows.map((r, j) => ({ id: r.id, title: r.title, items: found[j] ?? prev.find((p) => p.id === r.id)?.items ?? [] })).filter((r) => r.items.length);
    setGenreRows(merge);
    whenStill().then(() => runLimited(cancelled ? [] : rows.map((r) => r.load), 4, (i, items) => {
      if (items.length) { found[i] = items; wholeRows.current.set(rows[i].id, items); } // niets gevonden kan ook "geen verbinding" zijn
      if (!cancelled) setGenreRows(merge);
    }));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, library.snapshot.movies, library.showOutside, layout, prefs.metaLang, genreVersion]);

  // Rijen die je zelf aanzet bij Bewerken → Algemeen; ze laden pas als de rest van de pagina staat
  const [extras, setExtras] = useState<Extras>(saved?.extras ?? {});
  // Je mediaserver is net weg of uitgezet: alles van buiten je playlists meteen weg, ook als het opnieuw ophalen niet lukt
  const wasOutside = useRef(library.showOutside);
  useEffect(() => {
    const before = wasOutside.current;
    wasOutside.current = library.showOutside;
    if (library.showOutside || !before) return;
    setHero(inPlaylist); setTrendingMovies(inPlaylist); setTrendingSeries(inPlaylist);
    setGenreRows((prev) => prev.map((r) => ({ ...r, items: inPlaylist(r.items) })).filter((r) => r.items.length));
    setExtras((e) => onlyIn(e, inPlaylist));
  }, [library.showOutside]);
  const downloads = useDownloads();
  const untitled = useUntitledServices();
  const keep = useCallback((patch: Extras) => setExtras((prev) => {
    const next = { ...prev, ...patch };
    if (kind !== 'all' && library.snapshot.loadedAt) saveHome(kind, { extras: next });
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [kind, library.snapshot.loadedAt]);
  const wanted = ['topRated', 'short', 'collections'].filter(show).join();
  useEffect(() => {
    if (!library.homeReady || !wanted) return;
    let cancelled = false;
    const matcher = { matchMovie: library.matchMovie, matchSeries: library.matchSeries, movies: library.movies, series: library.series, categories: library.snapshot.categories };
    const store = (patch: Extras) => { if (!cancelled && Object.values(patch).some((x) => x.length)) keep(patch); };
    const timer = setTimeout(async () => {
      if (wanted.includes('topRated')) {
        const [m, t] = await Promise.all([wantMovies ? resolveTopRated('movie', matcher) : [], wantSeries ? resolveTopRated('series', matcher) : []]);
        store({ topRated: [...m, ...t].sort((a, b) => (b.subject.tmdb?.voteAverage ?? 0) - (a.subject.tmdb?.voteAverage ?? 0)) });
      }
      if (wanted.includes('short') && !cancelled) store({ short: await resolveShort(matcher) });
      if (wanted.includes('collections') && !cancelled) store({ collections: await resolveCollections(matcher, library.contentKey) });
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.homeReady, library.contentKey, wanted, keep]);
  // Deze hangen af van wat je kijkt, dus opnieuw zodra dat verandert
  const lastWatched = continueWatching[0]?.id;
  const personal = ['because', 'newEpisodes'].filter(show).join();
  useEffect(() => {
    if (!library.homeReady || !personal || !active) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (personal.includes('because')) { const because = await loadBecause(kind, library, userData).catch(() => undefined); if (because && !cancelled) keep({ because }); }
      if (personal.includes('newEpisodes') && !cancelled) { const newEpisodes = await loadNewEpisodes(library, userData).catch(() => undefined); if (newEpisodes && !cancelled) keep({ newEpisodes }); }
    }, 1500);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.homeReady, library.contentKey, personal, lastWatched, active, userData.favorites.size, userData.watched.size, keep]);

  const backdrop = heroArt[heroIndex]?.imageURL ?? heroArt[0]?.imageURL;
  // De slide van de pagina waar je het laatst was, bepaalt de achtergrond van Live, Instellingen en andere schermen
  const backdropRef = useRef(backdrop);
  backdropRef.current = backdrop;
  useFocusEffect(useCallback(() => { leader = kind; setAmbientURL(backdropRef.current); }, [kind]));
  useEffect(() => { if (leader === kind) setAmbientURL(backdrop); }, [backdrop, kind]);

  // Paneel met alle mappen uit de playlist (de drie streepjes linksboven)
  const drawer = useRef(new Animated.Value(0)).current;
  const drawerWidth = panelWidth(width);
  const aside = useMemo(() => asideFor(drawer), [drawer]);
  const openFixedRef = useRef((_: FixedFolder) => {});
  openFixedRef.current = (id: FixedFolder) => {
    if (id === 'all') router.push({ pathname: '/browse', params: { kind: kind === 'series' ? 'series' : 'movie' } });
    else if (id === 'trending') openList('Trending', trendingAll, true);
    else if (id === 'favorites') {
      openList('Favorieten', allFavorites, true);
    } else {
      const items = continueWatching.flatMap((p) => {
        if (kind === 'movie') { const m = library.movieByID(p.id); return m ? [posterFromMovie(m)] : []; }
        const x = library.seriesByID(p.seriesID ?? '');
        return x ? [posterFromSeries(x)] : [];
      });
      openList('Verder Kijken', items, true);
    }
  };
  const openFixed = useCallback((id: FixedFolder) => openFixedRef.current(id), []);

  const topRatedRow = useMemo(() => (extras.topRated ?? []).slice(0, 30), [extras.topRated]);
  const shortRow = useMemo(() => (extras.short ?? []).slice(0, 30), [extras.short]);

  // Elke titel maar één keer op de pagina, ook als hij bij meer categorieën hoort
  const above = [show('trending') && trendingAll, wantMovies && show('recentMovies') && recentMovies, wantSeries && show('recentSeries') && recentSeries, show('topRated') && topRatedRow, wantMovies && show('short') && shortRow];
  const before = useRef<typeof genreRows>([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shownRows = useMemo(() => (before.current = spreadRows(genreRows, above.filter((x) => !!x), before.current)), [genreRows, ...above]);
  useEffect(() => {
    if (kind === 'all' || !library.homeReady || !shownRows.length) return;
    const timer = setTimeout(() => saveHome(kind, { rows: shownRows }), 1200);
    return () => clearTimeout(timer);
  }, [kind, library.homeReady, shownRows]);

  // Alle rijen onder de slide, in de volgorde van Bewerken; ze komen na elkaar binnen
  const sections: { key: string; node: ReactNode }[] = [];
  /** Dezelfde rijen in het kort, voor als je straks een profiel kiest */
  const inShort: (() => TopRow | undefined)[] = [];
  const row = (key: string, title: string, items: PosterItem[], all: () => PosterItem[], listTitle = title, lead?: string) => {
    if (!items.length) return;
    inShort.push(() => ({ title, lead, items: items.slice(0, 5).map((p) => ({ id: p.id, image: posterNow(p), rank: p.rank, name: settings.showPosterTitles ? p.title : undefined })) }));
    sections.push({ key, node: <PosterRow still title={title} lead={lead} items={items} onSeeAll={() => openList(listTitle, all())} /> });
  };
  const fixedRows: Record<FixedRowID, () => void> = {
    continue: () => {
      if (!continueWatching.length) return;
      inShort.push(() => ({ title: 'Verder kijken', wide: true, items: continueWatching.slice(0, 3).map((p) => ({ id: p.id, image: p.imageURL, logo: p.logoURL, name: p.title, line: continueLine(p), done: progressFraction(p) })) }));
      sections.push({ key: 'continue', node: (
        <View style={{ gap: 12 }}>
          <SectionHeader title="Verder kijken" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Theme.pad, gap: 14 }}>
            {continueWatching.map((p) => <ContinueWatchingCard key={p.id} progress={p} />)}
          </ScrollView>
        </View>
      ) });
    },
    services: () => {
      const list = inOrder(services.list, (s) => s.id, layout?.order?.providers).filter((s) => layout?.providers[s.id] !== false).map((s) => ({ ...s, images: serviceDay[s.id] ? [serviceDay[s.id]] : s.images.slice(0, 1) }));
      if (!list.length) return;
      inShort.push(() => ({ title: 'Streamingdiensten', services: true, items: list.slice(0, 3).map((s) => ({ id: s.id, image: s.images[0], name: untitled.has(s.id) ? undefined : s.title })) }));
      sections.push({ key: 'services', node: <ServiceRow heading="Streamingdiensten" services={list} live={active && onTop} onOpen={(s) => router.push({ pathname: '/service', params: { key: stash({ id: s.id, title: s.title, kind } satisfies ServicePage) } })} /> });
    },
    trending: () => row('trending', 'Trending', trendingAll, () => trendingAll),
    recentMovies: () => { if (wantMovies) row('recentMovies', 'Recent toegevoegd · Films', recentMovies, () => recentMovies, 'Recent toegevoegd'); },
    recentSeries: () => { if (wantSeries) row('recentSeries', 'Recent toegevoegd · Series', recentSeries, () => recentSeries, 'Recent toegevoegd'); },
    favorites: () => row('favorites', 'Favorieten', favoriteRow, () => allFavorites),
    newEpisodes: () => {
      const list = wantSeries ? extras.newEpisodes ?? [] : [];
      if (!list.length) return;
      inShort.push(() => ({ title: 'Nieuwe afleveringen', wide: true, items: list.slice(0, 3).map((e) => ({ id: e.id, image: e.imageURL, logo: e.logoURL, name: e.title, line: episodeLine(e) })) }));
      sections.push({ key: 'newEpisodes', node: <NewEpisodesRow list={list} /> });
    },
    because: () => { const b = extras.because; if (b) row('because', b.title, b.items, () => b.items, `Omdat je ${b.title} keek`, b.poster); },
    surprise: () => {
      inShort.push(() => undefined);
      sections.push({ key: 'surprise', node: <SurpriseCard kind={kind} posters={trendingAll.slice(3, 6).map((p) => posterNow(p)).filter((x): x is string => !!x)} /> });
    },
    topRated: () => row('topRated', 'Hoogst gewaardeerd', topRatedRow, () => extras.topRated ?? []),
    short: () => { if (wantMovies) row('short', 'Korte films', shortRow, () => extras.short ?? []); },
    collections: () => {
      const list = wantMovies ? (extras.collections ?? []).filter((c) => c.items.length > 1) : [];
      if (!list.length) return;
      inShort.push(() => ({ title: 'Filmreeksen', services: true, items: list.slice(0, 3).map((c) => ({ id: c.id, image: c.images[0], name: c.title })) }));
      sections.push({ key: 'collections', node: <ServiceRow heading="Filmreeksen" services={list} live={active && onTop} onOpen={(c) => openList(c.title, list.find((x) => x.id === c.id)!.items)} /> });
    },
    downloads: () => {
      const list = downloads.filter((d) => d.state === 'done' && !d.request.archive && (kind === 'all' || d.request.kind === kind)).slice(0, 20);
      if (!list.length) return;
      inShort.push(() => ({ title: 'Downloads', wide: true, items: list.slice(0, 3).map((d) => ({ id: d.id, image: d.request.imageURL, logo: d.request.logoURL, name: d.request.title, line: downloadLine(d) })) }));
      sections.push({ key: 'downloads', node: <DownloadsRow list={list} /> });
    },
  };
  for (const r of inOrder(FIXED_ROWS, (x) => x.id, layout?.order?.fixed)) if (show(r.id)) fixedRows[r.id]();
  for (const r of shownRows) row(r.id, r.title, r.items, () => wholeRows.current.get(r.id) ?? r.items);
  // Onthouden hoe de bovenkant eruitziet: die staat er dan meteen bij het kiezen van dit profiel
  const shortRef = useRef(inShort);
  shortRef.current = inShort;
  useEffect(() => {
    if (kind === 'all' || !library.homeReady) return;
    const timer = setTimeout(() => {
      const top = shortRef.current.slice(0, 2).map((make) => make());
      // Een rij die je alvast niet kunt tonen: dan stopt het voorproefje daar
      const end = top.indexOf(undefined);
      saveHome(kind, { top: (end < 0 ? top : top.slice(0, end)) as TopRow[] });
    }, 1500);
    return () => clearTimeout(timer);
  }, [kind, library.homeReady, trendingAll, continueWatching, recentMovies, recentSeries, favoriteRow, genreRows, services.list, serviceDay, extras, layout, settings.showPosterTitles]);

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      {/* Buiten beeld de sfeer van de open pagina; bij het openen vloeit die over in die van de eigen slide */}
      <BlurredBackdrop url={active ? backdrop ?? ambient : ambient ?? backdrop} heroHeight={heroHeight} instant={arriving && !heroIndex} />
      <Animated.ScrollView
        ref={page}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: Theme.tabBarSpace, gap: 30 }}
      >
        {hero.length ? (
          <Rise mode="fade" style={{ gap: 22 }}>
            <View style={{ height: heroHeight }}>
              <HeroBackdrop entries={heroArt} index={heroIndex} width={width} height={heroHeight} scrollY={scrollY} heroX={heroX} />
              <Animated.FlatList
                ref={heroList}
                data={hero}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                keyExtractor={(e: HeroEntry) => e.id}
                scrollEventThrottle={16}
                onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: heroX } } }], { useNativeDriver: true })}
                onMomentumScrollEnd={onHeroScroll}
                getItemLayout={(_: unknown, index: number) => ({ length: width, offset: width * index, index })}
                renderItem={({ item }: { item: HeroEntry }) => <HeroText entry={item} width={width} height={heroHeight} />}
              />
            </View>
            {hero.length > 1 ? <HeroDots count={hero.length} index={heroIndex} /> : null}
          </Rise>
        ) : (
          <View style={{ height: insets.top + 70 }} />
        )}

        {library.error && !library.snapshot.loadedAt ? (
          <Card style={{ marginHorizontal: Theme.pad, gap: 10 }}>
            <Text style={{ color: '#FFA94D', fontSize: 17, fontWeight: '600' }}>Kon de playlist niet laden</Text>
            <Text style={{ color: Theme.secondaryText }}>{library.error}</Text>
            <Pressable onPress={() => library.refresh()}><Text style={{ color: '#fff', fontWeight: '600' }}>Opnieuw proberen</Text></Pressable>
          </Card>
        ) : null}

        {(full ? sections : sections.slice(0, FIRST_ROWS)).map((x, i) => <Rise key={x.key} mode="row" index={i}>{x.node}</Rise>)}

        {(
          <View style={{ alignItems: 'center', marginTop: 4 }}>
            <Pressable onPress={() => router.push({ pathname: '/edit-layout', params: { kind } })} accessibilityLabel="Pagina bewerken">
              <Glass style={{ paddingHorizontal: 24, height: 40, justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '500' }}>Bewerken</Text>
              </Glass>
            </Pressable>
          </View>
        )}
      </Animated.ScrollView>

      {kind !== 'all' ? <FolderDrawerHost kind={kind} width={drawerWidth} progress={drawer} onFixed={openFixed} /> : null}
      <Animated.View style={{ position: 'absolute', top: insets.top + 4, right: Theme.pad, transform: [{ translateX: aside }] }}>
        <TopActionsBar />
      </Animated.View>
    </View>
  );
}

/**
 * Voor een wazige achtergrond is een kleine versie van het beeld genoeg: dat scheelt de iPhone veel rekenwerk.
 * iOS vervaagt in beeldpunten van het plaatje zelf, dus de sterkte krimpt mee.
 */
function softImage(url: string): { url: string; radius: number } {
  const m = Platform.OS === 'ios' ? /^(https:\/\/image\.tmdb\.org\/t\/p\/)(w1280|w780|original)(\/.*)$/.exec(url) : null;
  return m ? { url: `${m[1]}w300${m[3]}`, radius: 80 * (300 / (m[2] === 'w780' ? 780 : 1280)) } : { url, radius: 80 };
}

/** De slide-afbeelding loopt wazig door achter de hele pagina, zoals in het ontwerp. */
export function BlurredBackdrop({ url, heroHeight, instant }: { url?: string; heroHeight: number; /** Meteen tonen, zonder invloeien */ instant?: boolean }) {
  const soft = url ? softImage(url) : undefined;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {soft ? (
        <Image source={soft.url} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: heroHeight * 1.35 }} contentFit="cover" blurRadius={soft.radius} transition={instant ? 0 : 800} />
      ) : null}
      <LinearGradient
        colors={['rgba(19,20,18,0.15)', 'rgba(19,20,18,0.35)', 'rgba(19,20,18,0.75)', Theme.background]}
        locations={[0, 0.45, 0.75, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: heroHeight * 1.35 }}
      />
      <View style={{ position: 'absolute', top: heroHeight * 1.35 - 1, left: 0, right: 0, bottom: 0, backgroundColor: Theme.background }} />
    </View>
  );
}

function HeroImage({ url, instant, onReady }: { url: string; instant?: boolean; onReady?(): void }) {
  const { roomy } = useRoom();
  return (
    <MaskedView
      style={StyleSheet.absoluteFill}
      maskElement={<LinearGradient colors={['#000', '#000', 'rgba(0,0,0,0.5)', 'transparent']} locations={[0, 0.45, 0.72, 0.95]} style={StyleSheet.absoluteFill} />}
    >
      <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={roomy ? { left: '50%', top: '22%' } : 'center'} transition={instant ? 0 : 300} cachePolicy="memory-disk" onLoad={onReady} onError={onReady} />
      {/* De tekst staat op een iPad links: daar iets donkerder */}
      {roomy ? <LinearGradient colors={['rgba(10,11,10,0.62)', 'rgba(10,11,10,0.3)', 'rgba(10,11,10,0)']} locations={[0, 0.38, 0.68]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
    </MaskedView>
  );
}
const HeroShade = () => (
  <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)']} locations={[0, 0.2, 0.45, 0.8, 1]} style={StyleSheet.absoluteFill} />
);
const heroHeightOf = (width: number, height: number) => (isPad && width >= 700 ? Math.max(430, height * (width > height ? 0.56 : 0.46)) : Math.max(460, height * (width > height ? 0.78 : 0.6)));

/** Films of Series, precies zoals die straks opent, maar zonder dat er iets te bedienen is; staat er al terwijl de app nog laadt. */
export function OpeningPage({ page: { hero, slides, rows }, onReady }: { page: Opening; onReady(): void }) {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const tall = heroHeightOf(width, height);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <BlurredBackdrop url={hero.imageURL} heroHeight={tall} instant />
      <View style={{ flex: 1, overflow: 'hidden', gap: 30 }}>
        <View style={{ gap: 22 }}>
          <View style={{ height: tall }}><HeroImage url={hero.imageURL!} instant onReady={onReady} /><HeroShade /><HeroInfo entry={hero} width={width} height={tall} /></View>
          {slides > 1 ? <HeroDots count={slides} index={0} /> : null}
        </View>
        {rows.map((r) => (
          <View key={r.title} style={{ gap: 12 }}>
            {r.lead ? <LeadHeader title={r.title} poster={r.lead} /> : <SectionHeader title={r.title} arrow={!r.wide && !r.services} />}
            <View style={{ flexDirection: 'row', paddingHorizontal: Theme.pad, gap: r.wide ? 14 : 12 }}>
              {r.items.map((x) => (r.services ? <ServiceFace key={x.id} title={x.name ?? ''} image={x.image} /> : r.wide ? <WideFace key={x.id} image={x.image} logo={x.logo} title={x.name ?? ''} line={x.line ?? ''} done={x.done} /> : <PosterFace key={x.id} image={x.image} rank={x.rank} title={x.name} />))}
            </View>
          </View>
        ))}
      </View>
      {/* Geen echt glas: dat wordt op een iPhone niet getekend zolang het nog opkomt */}
      <View style={[styles.pill, { top: top + 5, left: Theme.pad, width: 46, height: 44, alignItems: 'center' }]}><Ionicons name="menu" size={26} color="#fff" /></View>
      <View style={[styles.pill, { top: top + 4, right: Theme.pad, width: 106, height: 46, paddingLeft: 18.5 }]}><Ionicons name="search" size={25} color="#fff" /></View>
    </View>
  );
}
const styles = StyleSheet.create({ pill: { position: 'absolute', borderRadius: 23, justifyContent: 'center', backgroundColor: 'rgba(62,66,57,0.6)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' } });

/** Alle beelden van die pagina alvast ophalen, zodat ze er meteen staan als je het profiel kiest. */
export const prefetchPage = ({ hero, rows }: Opening) => {
  const urls = [hero.imageURL, hero.imageURL && softImage(hero.imageURL).url, hero.logoURL, ...rows.flatMap((r) => r.items.flatMap((x) => [x.image, x.logo]))].filter((x): x is string => !!x);
  Image.prefetch(urls, 'memory-disk').catch(() => false);
};

/**
 * Afbeeldingslaag van de slide, los van de lijst: schuift mee met swipen en rekt
 * op bij omlaag trekken, zodat de bovenkant altijd gevuld blijft.
 */
function HeroBackdrop({ entries, index, width, height, scrollY, heroX }: {
  entries: HeroEntry[]; /** De slide die nu in beeld is */ index: number; width: number; height: number; scrollY: Animated.Value; heroX: Animated.Value;
}) {
  // Eerst alleen deze slide en zijn buren laden; wat geladen is blijft staan, zodat terugbladeren niet flitst
  const seen = useRef(new Set<string>()).current;
  // Net een profiel gekozen: hetzelfde beeld staat al voor, dus niet nog eens invloeien
  const [instant] = useState(profileArriving);
  entries.forEach((e, i) => { if (Math.abs(i - index) <= 1) seen.add(e.id); });
  const stretch = {
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-height, 0, 1], outputRange: [-height / 2, 0, 0], extrapolateRight: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-height, 0, 1], outputRange: [2, 1, 1], extrapolateRight: 'clamp' }) },
    ],
  };
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, width, height }, stretch]}>
      <Animated.View style={{ flexDirection: 'row', width: width * entries.length, height, transform: [{ translateX: Animated.multiply(heroX, -1) }] }}>
        {entries.map((entry) => (
          <View key={entry.id} style={{ width, height }}>
            {entry.imageURL && seen.has(entry.id) ? (
              <HeroImage url={entry.imageURL} instant={instant} />
            ) : null}
            <HeroShade />
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

const HeroText = ({ entry, width, height }: { entry: HeroEntry; width: number; height: number }) => (
  <Pressable onPress={() => openDetail(entry)}><HeroInfo entry={entry} width={width} height={height} /></Pressable>
);
/** De bolletjes: onder de slide, en op een iPad rechtsonder in beeld */
function HeroDots(props: { count: number; index: number }) {
  const { roomy } = useRoom();
  return roomy ? <View pointerEvents="none" style={{ position: 'absolute', right: Theme.pad, bottom: 26 }}><PageDots {...props} /></View> : <PageDots {...props} />;
}

function HeroInfo({ entry, width, height }: { entry: HeroEntry; width: number; height: number }) {
  const { roomy } = useRoom();
  if (roomy) {
    return (
      <View style={{ width, height, justifyContent: 'flex-end', alignItems: 'flex-start', gap: 13, paddingHorizontal: Theme.pad, paddingBottom: 6 }}>
        <TitleLogo logoURL={entry.logoURL} title={entry.title} maxWidth={360} maxHeight={120} align="left" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <RatingChips ratings={entry.ratings} />
          {entry.meta ? <Text numberOfLines={1} style={{ flexShrink: 1, color: 'rgba(255,255,255,0.92)', fontSize: 16, fontWeight: '500' }}>{entry.meta}</Text> : null}
        </View>
        {entry.overview ? <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 16.5, lineHeight: 23, maxWidth: 580 }}>{entry.overview}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 11, marginTop: 5 }}>
          <Bouncy to={0.95} onPress={() => router.push({ pathname: '/detail', params: { key: stash(entry.subject), autoplay: '1' } })} accessibilityRole="button" accessibilityLabel={`${entry.title} afspelen`} style={[heroButton, { backgroundColor: '#fff' }]}>
            <Ionicons name="play" size={19} color="#000" /><Text style={{ color: '#000', fontSize: 17, fontWeight: '700' }}>Afspelen</Text>
          </Bouncy>
          <Bouncy to={0.95} onPress={() => openDetail(entry)} accessibilityRole="button" accessibilityLabel={`Meer info over ${entry.title}`} style={[heroButton, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
            <Ionicons name="information-circle-outline" size={21} color="#fff" /><Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>Meer info</Text>
          </Bouncy>
        </View>
      </View>
    );
  }
  return (
    <View style={{ width, height, justifyContent: 'flex-end' }}>
      <View style={{ alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingBottom: 4 }}>
        <TitleLogo logoURL={entry.logoURL} title={entry.title} maxWidth={Math.min(320, width - 60)} maxHeight={130} />
        {entry.meta ? <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 17, fontWeight: '500', textAlign: 'center' }}>{entry.meta}</Text> : null}
        <RatingChips ratings={entry.ratings} />
        {entry.overview ? (
          <Text numberOfLines={3} style={{ color: 'rgba(255,255,255,0.72)', fontSize: 16, textAlign: 'center', maxWidth: 640 }}>{entry.overview}</Text>
        ) : null}
      </View>
    </View>
  );
}

const heroButton = { height: 50, borderRadius: 25, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 9 } as const;

const continueLine = (p: WatchProgress) => { const left = remainingMinutes(p); return [p.subtitle, left > 0 ? `nog ${left} min` : undefined].filter(Boolean).join(' · '); };
function ContinueWatchingCard({ progress }: { progress: WatchProgress }) {
  const frame = useRef<any>(null);
  const menu = useHoldMenu(frame);
  const library = useLibrary();
  const find = () => ({
    movie: progress.kind === 'movie' ? library.movieByID(progress.id) : undefined,
    series: progress.seriesID ? library.seriesByID(progress.seriesID) : undefined,
  });
  // Van een ander apparaat of je server: daar zit geen logo bij
  const { fillArt } = useUserData();
  const bare = progress.kind !== 'live' && (!progress.logoURL || !progress.imageURL);
  useEffect(() => {
    if (!bare) return;
    let alive = true;
    const { movie, series } = find();
    const own = movie ?? series;
    TMDB.resolve(own?.tmdbID, own?.title ?? progress.title, own?.year, progress.kind).then(async (item) => {
      const logoURL = item && (await TMDB.detailsOrUndefined(item))?.logoURL;
      const imageURL = tmdbBackdrop(item);
      if (alive && ((logoURL && !progress.logoURL) || (imageURL && !progress.imageURL))) fillArt(progress.id, { logoURL, imageURL });
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress.id, bare]);
  const open = () => {
    // Meteen door met de bron van de vorige keer
    if (resumeURL(progress)) { play(requestFromProgress(progress)); return; }
    // Hier nog nooit een bron gekozen (bijvoorbeeld verder van een ander apparaat), of "Laatste bron hervatten" staat uit
    const { movie, series } = find();
    if (movie || series) router.push({ pathname: '/detail', params: { key: stash(movie ? { movie } : { series }), autoplay: '1' } });
    else play(requestFromProgress(progress));
  };
  const card = <WideFace image={progress.imageURL} logo={progress.logoURL} title={progress.title} line={continueLine(progress)} done={progressFraction(progress)} />;
  // Pas opzoeken als het menu opengaat
  const subject = menu.anchor ? find() : undefined;
  return (
    <Bouncy onPress={open} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" to={0.96} style={{ width: 274 }}>
      <View ref={frame} collapsable={false} style={{ opacity: menu.anchor ? 0 : 1 }}>{card}</View>
      {menu.anchor && subject ? (
        <PosterMenu anchor={menu.anchor} resume={progress} poster={card} onClose={menu.close}
          item={{ id: progress.seriesID ?? progress.id, title: progress.title, subject }} />
      ) : null}
    </Bouncy>
  );
}

