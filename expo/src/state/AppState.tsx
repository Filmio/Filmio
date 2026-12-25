import AsyncStorage from '@/lib/store';
import * as Haptics from 'expo-haptics';
import { setPlayerProfile } from '@/lib/playerSession';
import { setSourceProfile } from '@/lib/sources';
import { channelCleaner, cleanCategories } from '@/lib/cleanNames';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { type EPG, loadEPG, tidy } from '@/lib/epg';
import { forgetJellyfin, jellyfin, type ServerTitle, type SourceVersion } from '@/lib/jellyfin';
import { engineAvailable } from '@/components/player/engines';
import { whenStill } from '@/lib/calm';
import { loadM3U, XtreamClient } from '@/lib/playlist';
import { detailsOrUndefined, setMdblistMetadataKey } from '@/lib/tmdb';
import { simklLink } from '@/lib/simkl';
import { traktLink } from '@/lib/trakt';
import { deleteLayouts, setLayoutProfile, startLayouts } from '@/lib/layout';
import { readGuide, saveGuide } from '@/lib/guideArchive';
import { openingOf, preloadHome, readEPG, saveEPG } from '@/lib/homeCache';
import { deleteLiveProfile, setLiveProfile, stampNewChannels, useChannelNames, useHiddenMedia } from '@/lib/live';
import { describeFailures, epgNotice, isOffline, type Notice, type PlaylistFailure, toFailure } from '@/lib/refreshErrors';
import {
  type Channel, emptySnapshot, type Episode, isFinished, type LibrarySnapshot, type MediaCategory, type MediaKind,
  type AccountInfo, customEPGSources, type StreamTech, type Movie, type PlaybackRequest, PLAYLIST_REFRESH, type Playlist, type PlaylistRefresh, type Programme, type Series, type TMDBItem, type WatchProgress,
} from '@/lib/types';
import { groupKey as rawGroupKey, normalize as rawNormalize, normalize, tmdbPoster } from '@/lib/utils';
import { deletePrefs, loadPrefs, readStartPage, usePref } from '@/lib/prefs';
import {
  deletePassword, deleteSnapshot, Keys, loadPassword, profileKey, readJSON, readSnapshot, readString, savePassword, writeJSON,
  writeSnapshot, writeString,
} from './storage';

// MARK: - Bibliotheek

interface LibraryValue {
  ready: boolean;
  playlists: Playlist[];
  /** Verandert zodra de zichtbare inhoud verandert (ook bij aan/uitzetten van films, series of live tv). */
  contentKey: string;
  activePlaylist?: Playlist;
  snapshot: LibrarySnapshot;
  /** Aantal titels per map (ook van verborgen mappen), per vaste mapsleutel */
  folderCounts: Map<string, number>;
  /** Films/series zonder dubbelen (zelfde titel in andere kwaliteit wordt samengevoegd). */
  movies: Movie[];
  series: Series[];
  movieVariants(id: string): Movie[];
  seriesVariants(id: string): Series[];
  recentMovies: Movie[];
  recentSeries: Series[];
  isLoading: boolean;
  /** Wordt nu de tv-gids opgehaald? Anders gaat isLoading over de inhoud */
  epgLoading: boolean;
  error?: string;
  /** Foutmelding sluiten */
  dismissNotice(): void;
  /** Mislukte playlists opnieuw ophalen */
  retryPlaylists(ids: readonly string[]): void;
  epg: EPG;
  /** Wanneer de tv-gids voor het laatst is opgehaald */
  epgAt: number;
  /** Is de startpagina (slide + rijen) helemaal geladen? Tot die tijd blijft de laadmelding staan. */
  homeReady: boolean;
  /** Wordt er bij het opstarten echt vernieuwd? Alleen dan blijft de melding staan tot Start klaar is. */
  bootRefresh: boolean;
  setHomeReady(v: boolean): void;
  addPlaylist(p: Playlist, password: string): Promise<void>;
  /** Eerste playlist na het instellen van het profiel: meteen opslaan en daarna laden, met voortgangsmelding. */
  startWithPlaylist(p: Playlist, password: string): Promise<void>;
  /** Accountinstellingen opslaan; met reload wordt de playlist meteen opnieuw opgehaald. */
  updatePlaylist(p: Playlist, password?: string, reload?: boolean): Promise<void>;
  removePlaylist(id: string): void;
  /** Alle ingeschakelde playlists vernieuwen. */
  refresh(): Promise<void>;
  /** Ruwe inhoud van één playlist (zonder zichtbaarheidsfilters). */
  playlistSnapshot(id: string): LibrarySnapshot | undefined;
  accountInfo(p: Playlist): Promise<AccountInfo>;
  /** Naam van de playlist (voor "Kies bron"). */
  playlistName(id?: string): string;
  categoryName(id?: string): string | undefined;
  /** Technische gegevens van een film (resolutie, audio, …), indien de server die levert. */
  movieTech(movie: Movie): Promise<StreamTech | undefined>;
  /** Alle dagen uit de tv-gids van één zender (leeg als die niet bekend is). */
  channelGuide(channel: Channel): Promise<Programme[]>;
  /** Alleen de tv-gids opnieuw ophalen (met voortgangsmelding). */
  refreshEPG(): Promise<void>;
  categories(kind: MediaKind): MediaCategory[];
  /** Hoort bij een titel uit je playlists. Staat "Alleen titels uit mijn playlist tonen" uit, dan ook titels die er niet in staan (outside) */
  matchMovie(t: TMDBItem): Movie | undefined;
  matchSeries(t: TMDBItem): Series | undefined;
  /** Alleen wat echt in een playlist staat */
  ownMovie(t: TMDBItem): Movie | undefined;
  ownSeries(t: TMDBItem): Series | undefined;
  /** Ook titels tonen die in geen enkele playlist staan? */
  showOutside: boolean;
  movieByID(id: string): Movie | undefined;
  seriesByID(id: string): Series | undefined;
  /** Een titel van buiten je playlists bewaren, zodat favorieten en kijkvoortgang hem kennen */
  remember(title: { movie?: Movie; series?: Series }): void;
  /** Hoort deze playlist bij een Jellyfin-server? */
  onServer(playlistID?: string): boolean;
  hasServer: boolean;
  /** Dezelfde titel op je Jellyfin-servers opzoeken */
  locate(t: TMDBItem): Promise<ServerTitle[]>;
  /** Versies van een film of aflevering op een Jellyfin-server */
  versions(playlistID: string | undefined, serverID: string, /** Laat de server opnieuw zoeken naar links */ again?: boolean): Promise<SourceVersion[]>;
  search(q: string): { movies: Movie[]; series: Series[]; channels: Channel[] };
  episodes(series: Series, /** Niet wat we nog weten, maar opnieuw vragen */ again?: boolean): Promise<Episode[]>;
}

const LibraryContext = createContext<LibraryValue | null>(null);

async function fetchLibrary(playlist: Playlist, password: string, onProgress?: (f: number) => void): Promise<LibrarySnapshot> {
  if (playlist.kind === 'jellyfin') return jellyfin(playlist).loadLibrary(onProgress);
  if (playlist.kind === 'xtream') return new XtreamClient(playlist.server, playlist.username, password).loadLibrary(onProgress);
  return loadM3U(playlist.server, onProgress);
}

/** Stuurde de server een onderdeel niet goed terug, dan blijft de vorige inhoud daarvan staan. */
function keepIncomplete(next: LibrarySnapshot, old: LibrarySnapshot | undefined) {
  if (!old) return;
  for (const kind of next.incomplete ?? []) {
    if (kind === 'live') next.channels = old.channels; else if (kind === 'movie') next.movies = old.movies; else next.series = old.series;
    next.categories = [...next.categories.filter((c) => c.kind !== kind), ...old.categories.filter((c) => c.kind === kind)];
  }
}

/** Zo oud mag de tv-gids hooguit worden als de app open blijft */
const GUIDE_MAX = 10 * 3600_000;
const refreshMS = (v?: PlaylistRefresh) => PLAYLIST_REFRESH.find((r) => r.value === v)?.ms ?? 0;

/** Algemene vernieuwinstelling (van vroeger; geldt nog voor playlists zonder eigen keuze). */
type RefreshPolicy = Exclude<PlaylistRefresh, 'general'>;

interface RefreshStatus {
  title: string;
  detail: string;
  percent?: number;
  /** Gezet bij een foutmelding */
  notice?: Notice;
}

/**
 * De voortgang van het vernieuwen staat los van de bibliotheek: hij verandert tientallen keren per seconde en
 * anders zou bij elk procentje de hele app opnieuw worden opgebouwd. Alleen de melding zelf luistert mee.
 */
type RefreshUpdate = RefreshStatus | undefined | ((cur: RefreshStatus | undefined) => RefreshStatus | undefined);
let refreshNow: RefreshStatus | undefined;
const refreshListeners = new Set<() => void>();
function publishRefresh(v: RefreshUpdate) {
  const next = typeof v === 'function' ? v(refreshNow) : v;
  if (next === refreshNow || (next && refreshNow && !next.notice && !refreshNow.notice && next.title === refreshNow.title && next.detail === refreshNow.detail && next.percent === refreshNow.percent)) return;
  refreshNow = next;
  refreshListeners.forEach((l) => l());
}
export const useRefreshStatus = () => useSyncExternalStore((l) => { refreshListeners.add(l); return () => { refreshListeners.delete(l); }; }, () => refreshNow);

const OWN_SETTINGS = 'watchtivo.ownSettings';
const EPG_AT = 'watchtivo.epgAt';
/** Titels van buiten je playlists die je opende, bewaarde of keek */
const OUTSIDE = 'watchtivo.outside';
const OUTSIDE_MAX = 400;
interface Outside { movies: Movie[]; series: Series[] }
const released = (t: TMDBItem) => !!t.releaseDate && Date.parse(t.releaseDate) <= Date.now();
const outsideFields = (t: TMDBItem) => ({ name: t.title, title: t.title, year: Number(t.releaseDate?.slice(0, 4)) || undefined, posterURL: tmdbPoster(t), added: Date.parse(t.releaseDate ?? '') || undefined, rating: t.voteAverage || undefined, tmdbID: t.id, outside: true });
/** Per playlist wanneer de tv-gids voor het laatst binnenkwam */
const EPG_TIMES = 'watchtivo.epgTimes';

/** Adressen van de tv-gids van een playlist: de provider (tenzij uit) en de eigen bronnen. */
const guideURLs = (p: Playlist, s: LibrarySnapshot) => [
  ...(p.epgProvider !== false && s.epgURL ? [s.epgURL] : []),
  ...customEPGSources(p).filter((x) => x.enabled && x.url).map((x) => x.url),
];

/** Mappen herkennen voor "Anime verbergen" en "Adult verbergen" */
const ANIME = /\banime\b/i;
const ADULT = /\b(adults?|xxx|porn\w*|eroti\w*|for adults)\b|18\s?\+|\+\s?18|volwassenen/i;

function bestMatch<T extends { year?: number; tmdbID?: number }>(index: Map<string, T[]>, item: TMDBItem): T | undefined {
  const wanted = item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : undefined;
  for (const title of [item.title, item.originalTitle]) {
    const candidates = index.get(normalize(title));
    if (!candidates?.length) continue;
    // Zelfde naam maar een ander nummer: dat is een andere film of serie
    const same = candidates.filter((c) => !c.tmdbID || !item.id || c.tmdbID === item.id);
    if (!wanted) { if (same.length) return same[0]; continue; }
    const exact = candidates.find((c) => c.year === wanted);
    if (exact) return exact;
    const close = same.find((c) => c.year === undefined || Math.abs(c.year - wanted) <= 1);
    if (close) return close;
  }
  return undefined;
}

const NEW_PLAYLIST = { enabled: true, showLive: true, showVOD: true, refresh: 'startup', epgRefresh: 'startup' } satisfies Partial<Playlist>;

/** Naam van het eerste profiel zolang de gebruiker het nog niet zelf heeft ingesteld. */
export const NEW_PROFILE_NAME = 'Mijn profiel';

// MARK: - Wie kijkt er? bij opstarten
// Zolang er nog geen profiel is gekozen, wordt er niet vernieuwd en geen melding getoond.
let whoDone = false;
const whoListeners = new Set<() => void>();
export function markWhoDone() {
  if (whoDone) return;
  whoDone = true;
  whoListeners.forEach((l) => l());
}
const waitForWho = () => (whoDone ? Promise.resolve() : new Promise<void>((resolve) => {
  const l = () => { whoListeners.delete(l); resolve(); };
  whoListeners.add(l);
}));
export function useWhoDone() {
  const [done, setDone] = useState(whoDone);
  useEffect(() => {
    const l = () => setDone(true);
    whoListeners.add(l);
    if (whoDone) setDone(true);
    return () => { whoListeners.delete(l); };
  }, []);
  return done;
}

function LibraryProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  /** Inhoud per playlist; de app toont de samengevoegde inhoud van alle ingeschakelde playlists. */
  const [snapshots, setSnapshots] = useState<Record<string, LibrarySnapshot>>({});
  const snapshotsRef = useRef<Record<string, LibrarySnapshot>>({});
  const playlistsRef = useRef<Playlist[]>([]);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const episodeCache = useRef(new Map<string, Episode[]>());
  const guideCache = useRef(new Map<string, { at: number; list: Programme[] }>());
  const techCache = useRef(new Map<string, StreamTech | null>());
  const loadingRef = useRef(false);
  const queued = useRef<Playlist[]>([]);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; publishRefresh(undefined); }, []);
  const setRefreshStatus = useCallback((v: RefreshUpdate) => { if (mounted.current) publishRefresh(v); }, []);
  const [epg, setEPG] = useState<EPG>({});
  const [epgAt, setEPGAt] = useState(0);
  const [epgLoading, setEPGLoading] = useState(false);
  const epgAtRef = useRef(0);
  const epgTimes = useRef<Record<string, number>>({});
  const profileRef = useRef('default');
  const [homeReady, setHomeReady] = useState(false);
  const [bootRefresh, setBootRefresh] = useState(false);
  const settings = useSettings();
  profileRef.current = settings.activeProfileID;

  const setSnap = (id: string, snap: LibrarySnapshot | undefined) => {
    const next = { ...snapshotsRef.current };
    if (snap) next[id] = snap; else delete next[id];
    snapshotsRef.current = next;
    setSnapshots(next);
  };
  const savePlaylists = (list: Playlist[]) => {
    playlistsRef.current = list;
    setPlaylists(list);
    writeJSON(profileKey(Keys.playlists, settings.activeProfileID), list);
  };

  const visiblePlaylists = playlists.filter((p) => p.enabled !== false);
  const activePlaylist = visiblePlaylists[0] ?? playlists[0];

  // Samengevoegde bibliotheek: alleen ingeschakelde accounts, met hun Live tv / Films en series-keuze.
  const hiddenMedia = useHiddenMedia();
  const showOutside = !usePref('onlyPlaylist');
  const [outside, setOutside] = useState<Outside>({ movies: [], series: [] });
  const hideAnime = usePref('hideAnime');
  const hideAdult = usePref('hideAdult');
  const labels = usePref('hiddenLabels');
  const folderLabels = usePref('hiddenFolderLabels');
  /** Alles met de namen zoals in de playlist. Het zware werk (films, series, zoeken) hangt hieraan en niet aan de nette namen. */
  const base = useMemo<LibrarySnapshot>(() => {
    const hidden = new Set(hiddenMedia ? hiddenMedia.split('\n') : []);
    const out = emptySnapshot();
    let first = true;
    for (const p of playlists) {
      const s = snapshots[p.id];
      if (p.enabled === false || !s) continue;
      const pre = first ? '' : `${p.id}:`;
      first = false;
      const fix = (id?: string) => (id && pre ? pre + id : id);
      const vod = p.showVOD !== false;
      const live = p.showLive !== false;
      if (vod) {
        // Titels uit verborgen mappen doen nergens mee. (Geen push(...lijst): dat loopt vast bij heel grote playlists.)
        const off = new Set(s.categories.filter((c) => (hideAnime && ANIME.test(c.name)) || (hideAdult && ADULT.test(c.name))).map((c) => c.id));
        const shown = (categoryID?: string) => !categoryID || (!hidden.has(`${p.id}|${categoryID}`) && !off.has(categoryID));
        for (const m of s.movies) if (shown(m.categoryID)) out.movies.push({ ...m, id: pre + m.id, categoryID: fix(m.categoryID), playlistID: p.id });
        for (const x of s.series) if (shown(x.categoryID)) out.series.push({ ...x, id: pre + x.id, categoryID: fix(x.categoryID), playlistID: p.id });
      }
      if (live) {
        for (const c of s.channels) out.channels.push({ ...c, raw: c.name, id: pre + c.id, categoryID: fix(c.categoryID), ...(c.alsoIn ? { alsoIn: c.alsoIn.map((x) => pre + x) } : {}), playlistID: p.id, key: `${p.id}|${c.id}` });
        if (!out.epgURL) out.epgURL = s.epgURL;
      }
      const folders = s.categories.filter((c) => (c.kind === 'live' ? live : vod && !(hideAnime && ANIME.test(c.name)) && !(hideAdult && ADULT.test(c.name))));
      out.categories.push(...folders.map((c) => ({ ...c, id: pre + c.id, playlistID: p.id, key: `${p.id}|${c.id}` })));
      out.loadedAt = Math.max(out.loadedAt, s.loadedAt);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlists, snapshots, hiddenMedia, hideAnime, hideAdult, showOutside]);
  // Nette namen (Zenderlabels en categorieën verbergen) komen er als laatste overheen
  const channelNames = useChannelNames();
  const channels = useMemo(() => {
    const own = Object.keys(channelNames).length > 0;
    if (!labels.length && !own) return base.channels;
    const clean = labels.length ? channelCleaner(labels) : (name: string) => name;
    // Een zelfgekozen naam gaat altijd voor
    return base.channels.map((c) => { const name = (c.key && channelNames[c.key]) || clean(c.name); return name === c.name ? c : { ...c, name }; });
  }, [base, labels, channelNames]);
  const categories = useMemo(() => {
    if (!folderLabels.length) return base.categories;
    const ids = [...new Set(base.categories.map((c) => c.playlistID))];
    return ids.flatMap((id) => cleanCategories(base.categories.filter((c) => c.playlistID === id), folderLabels));
  }, [base, folderLabels]);
  const snapshot = useMemo<LibrarySnapshot>(() => ({ ...base, channels, categories }), [base, channels, categories]);

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const add = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
    for (const p of playlists) {
      const s = snapshots[p.id];
      if (!s) continue;
      for (const m of s.movies) if (m.categoryID) add(`${p.id}|${m.categoryID}`);
      for (const x of s.series) if (x.categoryID) add(`${p.id}|${x.categoryID}`);
      const live = new Set(s.categories.filter((c) => c.kind === 'live').map((c) => c.id));
      for (const c of s.channels) add(c.categoryID && live.has(c.categoryID) ? `${p.id}|${c.categoryID}` : `${p.id}|none`);
      for (const c of s.channels) for (const x of c.alsoIn ?? []) if (x !== c.categoryID && live.has(x)) add(`${p.id}|${x}`);
    }
    return counts;
  }, [playlists, snapshots]);

  /** Tv-gids van alle playlists met live tv, samengevoegd. */
  // Geeft false als er wel bronnen zijn, maar er geen enkele kon worden opgehaald.
  const loadAllEPG = useCallback(async (show: (detail: string, f: number) => void, skip?: Set<string>): Promise<boolean> => {
    const result: EPG = {};
    let loaded = false;
    let empty = false;
    // Alle bronnen verzamelen: per playlist de provider-EPG (tenzij uit) en de aangepaste bronnen
    const jobs: { url: string; ids: Set<string>; replay: Set<string>; playlist: string }[] = [];
    const done = new Set<string>();
    for (const p of playlistsRef.current) {
      const s = snapshotsRef.current[p.id];
      if (p.enabled === false || p.showLive === false || !s || skip?.has(p.id)) continue;
      const ids = new Set(s.channels.map((c) => c.epgID).filter((x): x is string => !!x));
      if (!ids.size) continue;
      const replay = new Set(s.channels.filter((c) => c.catchup).map((c) => c.epgID).filter((x): x is string => !!x));
      for (const url of guideURLs(p, s)) jobs.push({ url, ids, replay, playlist: p.id });
    }
    if (!jobs.length && !skip?.size) setEPG({});
    for (let i = 0; i < jobs.length && mounted.current; i++) {
      const label = jobs.length > 1 ? `Tv-gids vernieuwen · EPG (${i + 1}/${jobs.length})` : 'Tv-gids vernieuwen · EPG';
      let active = true; // na een time-out geen voortgang meer tonen
      try {
        show(label, 0);
        const part = await Promise.race([
          loadEPG(jobs[i].url, jobs[i].ids, jobs[i].replay, (f) => { if (active) show(label, f); }, (text) => { if (active) saveGuide(jobs[i].url, text); }, () => active),
          new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 90_000)),
        ]);
        // Eerdere bronnen gaan voor; latere vullen alleen ontbrekende zenders aan
        // Een lege tv-gids (server druk of even stuk) mag de goede van de vorige keer niet wissen
        if (part && !Object.keys(part).length) { empty = true; done.add(jobs[i].playlist); }
        else if (part) { for (const [k, v] of Object.entries(part)) if (!result[k]?.length) result[k] = v; loaded = true; done.add(jobs[i].playlist); }
      } catch {
        // Tv-gids is optioneel
      } finally {
        active = false;
      }
    }
    if (done.size) {
      for (const id of done) epgTimes.current[id] = Date.now();
      writeString(profileKey(EPG_TIMES, profileRef.current), JSON.stringify(epgTimes.current));
    }
    if (loaded) {
      // Overgeslagen playlists houden hun eerder opgehaalde tv-gids
      setEPG((prev) => {
        const next = skip?.size ? { ...prev, ...result } : result;
        saveEPG(profileRef.current, next);
        return next;
      });
      epgAtRef.current = Date.now();
      setEPGAt(epgAtRef.current);
      writeString(profileKey(EPG_AT, profileRef.current), String(epgAtRef.current));
      show('Tv-gids vernieuwen · EPG', 1);
      await new Promise((r) => setTimeout(r, 350));
    }
    return loaded || empty || !jobs.length;
  }, []);

  /** Alle playlists behalve deze: hun tv-gids blijft zoals hij was. */
  const others = (list: Playlist[]) => new Set(playlistsRef.current.filter((p) => !list.some((x) => x.id === p.id)).map((p) => p.id));

  /** Foutmelding tonen: zonder knop 5 seconden, met knop tot je tikt of veegt. */
  const showNotice = useCallback((notice: Notice) => {
    const status: RefreshStatus = { title: notice.title, detail: notice.detail, notice };
    setRefreshStatus(status);
    if (!notice.action) setTimeout(() => setRefreshStatus((cur) => (cur === status ? undefined : cur)), 5000);
  }, []);

  /**
   * Vernieuwt de opgegeven playlists na elkaar ("Stream" of "Stream (1/2)", "Stream (2/2)")
   * en daarna de tv-gids ("EPG") van dezelfde playlists, of van de playlists in guides.
   */
  const refreshPlaylists = useCallback(async (list: Playlist[], guides: Playlist[] = list) => {
    if (!list.length) return;
    if (loadingRef.current) { queued.current.push(...list); return; }
    loadingRef.current = true;
    setLoading(true);
    setError(undefined);
    const show = (detail: string, fraction: number) =>
      setRefreshStatus({ title: 'Bijgewerkte inhoud ophalen', detail, percent: Math.round(Math.min(1, Math.max(0, fraction)) * 100) });

    const failures: PlaylistFailure[] = [];
    let failure: string | undefined;
    /** Van profiel gewisseld of de playlist intussen verwijderd: het resultaat is niet meer nodig */
    const gone = (p: Playlist) => !mounted.current || !playlistsRef.current.some((x) => x.id === p.id);
    for (let i = 0; i < list.length; i++) {
      const playlist = list[i];
      if (gone(playlist)) continue;
      const label = list.length > 1 ? `Inhoud vernieuwen · Stream (${i + 1}/${list.length})` : 'Inhoud vernieuwen · Stream';
      try {
        show(label, 0);
        const snap = await fetchLibrary(playlist, await loadPassword(playlist.id), (f) => show(label, f));
        show(label, 1);
        await new Promise((r) => setTimeout(r, 350));
        if (gone(playlist)) continue;
        keepIncomplete(snap, snapshotsRef.current[playlist.id]);
        stampNewChannels(snap, snapshotsRef.current[playlist.id]);
        writeSnapshot(playlist.id, snap);
        episodeCache.current.clear();
        setSnap(playlist.id, snap);
      } catch (e) {
        failures.push(toFailure(playlist, e));
        failure = `${playlist.name}: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    if (!mounted.current) return;
    // Reageert de server niet, dan heeft de tv-gids van die playlist ook geen zin
    const down = failures.filter((f) => f.code === 'network' || f.code === 'server');
    const offline = failures.some((f) => f.code === 'network') && await isOffline();
    if (!offline && guides.length) setEPGLoading(true);
    const epgOK = offline || !guides.length || await loadAllEPG(show, new Set([...others(guides), ...down.map((f) => f.playlist.id)]));
    setEPGLoading(false);

    const notice = describeFailures(failures, list.length, offline, Object.keys(snapshotsRef.current).length > 0);
    if (failure && notice) {
      setHomeReady(true);
      setError(failure);
      showNotice(notice);
    } else if (!epgOK) {
      showNotice(epgNotice(true));
    } else {
      setRefreshStatus(undefined);
    }
    loadingRef.current = false;
    setLoading(false);
    // Wat tijdens het vernieuwen werd aangevraagd, nu alsnog doen
    if (queued.current.length) {
      const next = queued.current.filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i);
      queued.current = [];
      refreshPlaylists(next);
    }
  }, [loadAllEPG, showNotice]);

  const generalRef = useRef(settings.refreshPolicy);
  generalRef.current = settings.refreshPolicy;
  const policyMS = (p: Playlist) => {
    const v = (p.refresh ?? 'general') === 'general' ? generalRef.current : p.refresh;
    return refreshMS(v);
  };
  const isGuideDue = (p: Playlist, startup: boolean) => {
    if (p.enabled === false || p.showLive === false) return false;
    const ms = refreshMS(p.epgRefresh);
    if (ms < 0) return false; // handmatig
    const age = Date.now() - (epgTimes.current[p.id] ?? epgAtRef.current);
    // "Bij opstarten": blijft de app dagen open staan, dan is de tv-gids op een gegeven moment op
    return ms === 0 ? startup || age >= GUIDE_MAX : age >= ms;
  };
  const isDue = (p: Playlist, startup: boolean) => {
    if (p.enabled === false) return false;
    const s = snapshotsRef.current[p.id];
    if (!s) return true;
    const ms = policyMS(p);
    if (ms < 0) return false; // handmatig
    return ms === 0 ? startup : Date.now() - s.loadedAt >= ms;
  };

  // Opstarten: eerst de bewaarde inhoud tonen, daarna vernieuwen volgens de instelling per playlist.
  const started = useRef(false);
  useEffect(() => {
    if (!settings.ready || started.current) return;
    started.current = true;
    // Vangnet: de laadmelding nooit langer dan 2 minuten laten staan.
    setTimeout(() => setHomeReady(true), 120_000);
    (async () => {
      // Een Jellyfin-server levert alleen films en series; daar valt niets aan uit te zetten
      const list = (await readProfilePlaylists(settings.activeProfileID)).map((p) => (p.kind === 'jellyfin' ? { ...p, showVOD: true } : p));
      for (const p of list) if (p.kind === 'jellyfin' && p.enabled !== false) jellyfin(p).open().catch(() => {});
      playlistsRef.current = list;
      setPlaylists(list);
      // Alles van de vorige keer tegelijk inlezen, zodat de app meteen gevuld opent
      const cached: Record<string, LibrarySnapshot> = {};
      await Promise.all([
        readString(profileKey(EPG_AT, settings.activeProfileID)).then((v) => { epgAtRef.current = Number(v) || 0; setEPGAt(epgAtRef.current); }),
        readJSON<Record<string, number>>(profileKey(EPG_TIMES, settings.activeProfileID), {}).then((v) => { epgTimes.current = v; }),
        readJSON<Outside>(profileKey(OUTSIDE, settings.activeProfileID), { movies: [], series: [] }).then(setOutside),
        preloadHome(settings.activeProfileID),
        ...list.map(async (p) => { const snap = await readSnapshot(p.id); if (snap) cached[p.id] = snap; }),
      ]);
      snapshotsRef.current = cached;
      setSnapshots(cached);
      setReady(true);
      // Tv-gids van de vorige keer tonen tot de nieuwe binnen is
      whenStill().then(() => readEPG(settings.activeProfileID)).then(async (old) => { await whenStill(); if (old) setEPG((cur) => (Object.keys(cur).length ? cur : old)); });
      // Pas vernieuwen nadat bij "Wie kijkt er?" een profiel is gekozen
      if (settings.showWhoOnStart) await waitForWho(); else markWhoDone();
      if (!mounted.current) return; // ander profiel gekozen: die bibliotheek vernieuwt zelf
      const due = list.filter((p) => isDue(p, true));
      const guides = list.filter((p) => isGuideDue(p, true));
      if (due.length) { setBootRefresh(true); refreshPlaylists(due, guides); }
      else {
        // Niets te vernieuwen (bv. "elke 4 uur" en nog niet verlopen): geen melding tonen,
        // de tv-gids stil op de achtergrond ophalen.
        setHomeReady(true);
        if (guides.length) loadAllEPG(() => {}, others(guides));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshPlaylists, settings.ready]);

  // Elke 4/6/8/12/24 uur: zolang de app open is periodiek controleren.
  useEffect(() => {
    const check = () => {
      if (!snapshotsRef.current || !Object.keys(snapshotsRef.current).length) return;
      const due = playlistsRef.current.filter((p) => policyMS(p) > 0 && isDue(p, false));
      const guides = playlistsRef.current.filter((p) => isGuideDue(p, false));
      if (due.length) refreshPlaylists(due, guides);
      else if (guides.length && !loadingRef.current) loadAllEPG(() => {}, others(guides));
    };
    const timer = setInterval(check, 5 * 60_000);
    // Terug in de app: meteen kijken, want op de achtergrond loopt er niets
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { clearInterval(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshPlaylists]);

  const index = useMemo(() => {
    // Elke titel wordt meermaals opgezocht; de sleutel maar één keer uitrekenen
    const once = (make: (s: string) => string) => {
      const known = new Map<string, string>();
      return (s: string) => { let v = known.get(s); if (v === undefined) { v = make(s); known.set(s, v); } return v; };
    };
    const groupKey = once(rawGroupKey);
    const normalize = once(rawNormalize);
    // Dubbele titels (andere kwaliteit/taal) samenvoegen tot één item met varianten.
    // Staat een titel ook in een gewone playlist, dan gaat die voor: favorieten en kijkvoortgang horen bij zijn nummer
    const servers = new Set(playlists.filter((p) => p.kind === 'jellyfin').map((p) => p.id));
    const dedupe = <T extends { id: string; title: string; year?: number; tmdbID?: number; posterURL?: string; added?: number; playlistID?: string }>(list: T[]) => {
      const fromServer = (x: T) => !!x.playlistID && servers.has(x.playlistID);
      const groups = new Map<string, T[]>();
      for (const item of list) {
        const base = groupKey(item.title) || item.id;
        const key = item.tmdbID ? `tmdb${item.tmdbID}` : `${base}|${item.year ?? ''}`;
        const existing = groups.get(key) ?? (item.tmdbID ? undefined : groups.get(`${base}|`));
        if (existing) existing.push(item);
        else groups.set(key, [item]);
      }
      // Titels zonder jaar bij de enige variant met jaar voegen
      const byBase = new Map<string, string[]>();
      for (const [key, items] of groups) {
        const base = groupKey(items[0].title);
        const same = byBase.get(base);
        if (same) same.push(key); else byBase.set(base, [key]);
      }
      for (const keys of byBase.values()) {
        const noYear = keys.find((k) => k.endsWith('|') && !k.startsWith('tmdb'));
        const withYear = keys.filter((k) => k !== noYear);
        if (noYear && withYear.length === 1) {
          groups.get(withYear[0])!.push(...groups.get(noYear)!);
          groups.delete(noYear);
        }
        if (!servers.size || keys.length < 2) continue;
        // Dezelfde titel op een server en in een playlist, waarvan er één het nummer niet weet: samen één
        for (const key of keys) {
          const items = groups.get(key);
          if (!items?.every(fromServer)) continue;
          const same = keys.filter((k) => { const other = k !== key && groups.get(k); return other && !other.every(fromServer) && (key.startsWith('tmdb') !== k.startsWith('tmdb')) && other.some((x) => !x.year || items.some((y) => !y.year || y.year === x.year)); });
          if (same.length !== 1) continue;
          groups.get(same[0])!.push(...items);
          groups.delete(key);
        }
      }
      const unique: T[] = [];
      const variants = new Map<string, T[]>();
      for (const items of groups.values()) {
        const mine = servers.size ? items.filter((i) => !fromServer(i)) : items;
        const pool = mine.length ? mine : items;
        let rep = pool.find((i) => i.tmdbID && i.posterURL) ?? pool.find((i) => i.posterURL) ?? pool[0];
        const own = rep;
        // Wat de playlist niet weet, vult de server aan
        if (pool !== items && (!rep.tmdbID || !rep.posterURL)) rep = { ...rep, tmdbID: rep.tmdbID ?? items.find((i) => i.tmdbID)?.tmdbID, posterURL: rep.posterURL ?? items.find((i) => i.posterURL)?.posterURL };
        // Kwam er later nog een versie bij, dan telt die datum voor "Recent toegevoegd"
        const added = Math.max(...pool.map((i) => i.added ?? 0));
        if (added > (rep.added ?? 0)) rep = { ...rep, added };
        unique.push(rep);
        variants.set(rep.id, [rep, ...items.filter((i) => i !== own)]);
      }
      return { unique, variants };
    };
    const movieGroups = dedupe(base.movies);
    const seriesGroups = dedupe(base.series);
    const movies = movieGroups.unique;
    const series = seriesGroups.unique;

    const movieByTMDB = new Map<number, Movie>();
    const seriesByTMDB = new Map<number, Series>();
    const movieByTitle = new Map<string, Movie[]>();
    const seriesByTitle = new Map<string, Series[]>();
    const movieKeys = movies.map((m) => normalize(m.title));
    const seriesKeys = series.map((x) => normalize(x.title));
    const channelKeys = base.channels.map((c) => normalize(c.raw ?? c.name));
    movies.forEach((m, i) => {
      if (m.tmdbID && !movieByTMDB.has(m.tmdbID)) movieByTMDB.set(m.tmdbID, m);
      const k = movieKeys[i];
      const list = movieByTitle.get(k);
      if (list) list.push(m); else movieByTitle.set(k, [m]);
      const g = groupKey(m.title);
      if (g !== k) { const l2 = movieByTitle.get(g); if (l2) l2.push(m); else movieByTitle.set(g, [m]); }
    });
    series.forEach((x, i) => {
      if (x.tmdbID && !seriesByTMDB.has(x.tmdbID)) seriesByTMDB.set(x.tmdbID, x);
      const k = seriesKeys[i];
      const list = seriesByTitle.get(k);
      if (list) list.push(x); else seriesByTitle.set(k, [x]);
      const g = groupKey(x.title);
      if (g !== k) { const l2 = seriesByTitle.get(g); if (l2) l2.push(x); else seriesByTitle.set(g, [x]); }
    });
    const recent = <T extends { added?: number }>(list: T[]) => {
      const dated = list.filter((x) => x.added).sort((a, b) => (b.added ?? 0) - (a.added ?? 0)).slice(0, 20);
      return dated.length ? dated : list.slice(-20).reverse();
    };
    return {
      movies, series, movieVariants: movieGroups.variants, seriesVariants: seriesGroups.variants,
      movieByID: new Map(base.movies.map((m) => [m.id, m])), seriesByID: new Map(base.series.map((x) => [x.id, x])),
      movieByTMDB, seriesByTMDB, movieByTitle, seriesByTitle, movieKeys, seriesKeys, channelKeys,
      recentMovies: recent(movies), recentSeries: recent(series),
    };
  }, [base]);
  const byKind = useMemo(() => {
    const map = new Map<MediaKind, MediaCategory[]>();
    for (const c of categories) { const list = map.get(c.kind); if (list) list.push(c); else map.set(c.kind, [c]); }
    return map;
  }, [categories]);

  // Titels van buiten je playlists: alleen als dat aanstaat, of als ze op een server staan die je gebruikt
  const usable = new Set(visiblePlaylists.map((p) => p.id));
  const outsideMovies = new Map(outside.movies.filter((m) => showOutside || (m.playlistID && usable.has(m.playlistID))).map((m) => [m.id, m]));
  const outsideSeries = new Map(outside.series.filter((x) => showOutside || (x.playlistID && usable.has(x.playlistID))).map((x) => [x.id, x]));
  const servers = visiblePlaylists.filter((p) => p.kind === 'jellyfin' && p.showVOD !== false);
  const ownMovie = (t: TMDBItem) => index.movieByTMDB.get(t.id) ?? bestMatch(index.movieByTitle, t);
  const ownSeries = (t: TMDBItem) => index.seriesByTMDB.get(t.id) ?? bestMatch(index.seriesByTitle, t);
  const movieByID = (id: string) => index.movieByID.get(id) ?? outsideMovies.get(id);
  const seriesByID = (id: string) => index.seriesByID.get(id) ?? outsideSeries.get(id);

  const value: LibraryValue = {
    ready,
    playlists,
    contentKey: `${snapshot.loadedAt}:${snapshot.movies.length}:${snapshot.series.length}:${snapshot.channels.length}:${playlists.map((p) => `${p.id}${p.enabled !== false ? 1 : 0}${p.showVOD !== false ? 1 : 0}${p.showLive !== false ? 1 : 0}`).join(',')}${showOutside ? ':alles' : ''}`,
    activePlaylist,
    snapshot,
    folderCounts,
    movies: index.movies,
    series: index.series,
    movieVariants: (id) => index.movieVariants.get(id) ?? [outsideMovies.get(id)].filter((x): x is Movie => !!x),
    seriesVariants: (id) => index.seriesVariants.get(id) ?? [outsideSeries.get(id)].filter((x): x is Series => !!x),
    recentMovies: index.recentMovies,
    recentSeries: index.recentSeries,
    isLoading,
    error,
    epg,
    epgAt,
    epgLoading,
    homeReady,
    bootRefresh,
    setHomeReady,
    async addPlaylist(p, password) {
      // Jellyfin logt zelf in met het bewaarde wachtwoord
      if (p.kind !== 'm3u') await savePassword(p.id, password);
      const snap = await fetchLibrary(p, password).catch((e) => { deletePassword(p.id); if (p.kind === 'jellyfin') forgetJellyfin(p.id); throw e; });
      savePlaylists([...playlistsRef.current, { ...NEW_PLAYLIST, ...p }]);
      episodeCache.current.clear();
      setError(undefined);
      writeSnapshot(p.id, snap);
      setSnap(p.id, snap);
      // Meteen ook de tv-gids van de nieuwe playlist, stil op de achtergrond
      if (!loadingRef.current) loadAllEPG(() => {}, others([p]));
    },
    async startWithPlaylist(p, password) {
      if (p.kind !== 'm3u') await savePassword(p.id, password);
      const added: Playlist = { ...NEW_PLAYLIST, ...p };
      setHomeReady(false);
      setBootRefresh(true);
      savePlaylists([...playlistsRef.current, added]);
      refreshPlaylists([added]);
    },
    async updatePlaylist(p, password, reload) {
      if (password !== undefined && p.kind !== 'm3u') await savePassword(p.id, password);
      if (password !== undefined && p.kind === 'jellyfin') forgetJellyfin(p.id);
      if (p.kind === 'jellyfin') jellyfin(p);
      const list = playlistsRef.current.map((x) => (x.id === p.id ? p : x));
      savePlaylists(list);
      episodeCache.current.clear();
      if (reload && p.enabled !== false) await refreshPlaylists([p]);
    },
    removePlaylist(id) {
      if (playlistsRef.current.find((p) => p.id === id)?.kind === 'jellyfin') forgetJellyfin(id);
      deletePassword(id);
      deleteSnapshot(id);
      setSnap(id, undefined);
      savePlaylists(playlistsRef.current.filter((p) => p.id !== id));
    },
    dismissNotice: () => setRefreshStatus((cur) => (cur?.notice ? undefined : cur)),
    retryPlaylists(ids) { refreshPlaylists(playlistsRef.current.filter((p) => ids.includes(p.id) && p.enabled !== false)); },
    async refresh() {
      // Zelf vernieuwen: alleen films, series en zenders; de tv-gids heeft een eigen knop
      await refreshPlaylists(playlistsRef.current.filter((p) => p.enabled !== false), []);
    },
    playlistSnapshot: (id) => snapshots[id],
    playlistName: (id) => playlists.find((p) => p.id === id)?.name ?? activePlaylist?.name ?? 'Playlist',
    categoryName: (id) => (id ? snapshot.categories.find((c) => c.id === id)?.name : undefined),
    async movieTech(movie) {
      const cached = techCache.current.get(movie.id);
      if (cached !== undefined) return cached ?? undefined;
      const p = playlists.find((x) => x.id === movie.playlistID) ?? activePlaylist;
      if (!p || p.kind !== 'xtream' || !movie.streamID) return undefined;
      try {
        const tech = await new XtreamClient(p.server, p.username, await loadPassword(p.id)).vodTech(movie.streamID);
        techCache.current.set(movie.id, tech ?? null);
        return tech;
      } catch {
        return undefined;
      }
    },
    async channelGuide(channel) {
      const p = playlists.find((x) => x.id === channel.playlistID);
      const s = p && snapshots[p.id];
      if (!p || !s) return [];
      const kept = guideCache.current.get(channel.id);
      if (kept && Date.now() - kept.at < 10 * 60_000) return kept.list;
      const known = (channel.epgID && epg[channel.epgID]) || [];
      const keep = (list: Programme[]) => {
        if (guideCache.current.size > 40) guideCache.current.clear();
        if (list.length) guideCache.current.set(channel.id, { at: Date.now(), list });
        return list;
      };
      const merge = (main: Programme[], extra: Programme[]) => {
        const first = main[0]?.start ?? Infinity;
        const last = main[main.length - 1]?.stop ?? Infinity;
        return tidy([...extra.filter((x) => x.stop <= first), ...main, ...extra.filter((x) => x.start >= last)]);
      };
      // Een Xtream-server geeft de gids per zender, ook van eerdere dagen. Dat is veel sneller dan het hele gidsbestand doorzoeken
      const streamID = p.kind === 'xtream' ? channel.streamURL?.match(/\/(\d+)(?:\.\w+)?$/)?.[1] : undefined;
      let own: Programme[] = [];
      if (streamID) {
        try { own = await new XtreamClient(p.server, p.username, await loadPassword(p.id)).channelGuide(streamID); } catch { /* dan het bestand */ }
        if (own.some((x) => x.start > Date.now() + 864e5)) return keep(own);
      }
      const file = channel.epgID ? await readGuide(guideURLs(p, s), channel.epgID) : [];
      return keep(merge(file.length ? file : known, own));
    },
    async refreshEPG() {
      if (loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      setEPGLoading(true);
      const ok = await loadAllEPG((detail, f) => setRefreshStatus({ title: 'Bijgewerkte inhoud ophalen', detail, percent: Math.round(Math.min(1, Math.max(0, f)) * 100) }));
      if (ok) setRefreshStatus(undefined); else showNotice(epgNotice(false));
      loadingRef.current = false;
      setLoading(false);
      setEPGLoading(false);
    },
    async accountInfo(p) {
      if (p.kind === 'jellyfin') return jellyfin(p).accountInfo();
      if (p.kind !== 'xtream') return {};
      return new XtreamClient(p.server, p.username, await loadPassword(p.id)).accountInfo();
    },
    categories: (kind) => byKind.get(kind) ?? [],
    ownMovie, ownSeries, movieByID, seriesByID, showOutside,
    matchMovie: (t) => ownMovie(t) ?? (showOutside && t.id && released(t) ? outsideMovies.get(`movie-tmdb${t.id}`) ?? { id: `movie-tmdb${t.id}`, ...outsideFields(t) } : undefined),
    matchSeries: (t) => ownSeries(t) ?? (showOutside && t.id && released(t) ? outsideSeries.get(`series-tmdb${t.id}`) ?? { id: `series-tmdb${t.id}`, sourceID: '', episodes: [], ...outsideFields(t) } : undefined),
    remember({ movie, series }) {
      setOutside((prev) => {
        const add = <T extends { id: string }>(list: T[], x?: T) => (x ? [x, ...list.filter((y) => y.id !== x.id)].slice(0, OUTSIDE_MAX) : list);
        const next = { movies: add(prev.movies, movie), series: add(prev.series, series) };
        writeJSON(profileKey(OUTSIDE, profileRef.current), next);
        return next;
      });
    },
    hasServer: servers.length > 0,
    onServer: (id) => !!id && servers.some((p) => p.id === id),
    async locate(t) {
      if (!t.id) return [];
      const imdb = async () => (await detailsOrUndefined(t))?.imdbID;
      return (await Promise.all(servers.map((p) => jellyfin(p).find(t, imdb).catch(() => undefined)))).filter((x): x is ServerTitle => !!x);
    },
    async versions(playlistID, serverID, again) {
      const p = servers.find((x) => x.id === playlistID);
      return p ? jellyfin(p).versions(serverID, !engineAvailable('aether') && !engineAvailable('ksplayer'), again) : [];
    },
    search(q) {
      const query = normalize(q);
      const result = { movies: [] as Movie[], series: [] as Series[], channels: [] as Channel[] };
      if (!query) return result;
      for (let i = 0; i < index.movieKeys.length && result.movies.length < 150; i++) if (index.movieKeys[i].includes(query)) result.movies.push(index.movies[i]);
      for (let i = 0; i < index.seriesKeys.length && result.series.length < 150; i++) if (index.seriesKeys[i].includes(query)) result.series.push(index.series[i]);
      for (let i = 0; i < index.channelKeys.length && result.channels.length < 80; i++) if (index.channelKeys[i].includes(query)) result.channels.push(snapshot.channels[i]);
      return result;
    },
    async episodes(series, again) {
      if (series.episodes.length) return series.episodes;
      const cached = episodeCache.current.get(series.id);
      if (cached && !again) return cached;
      const source = playlists.find((p) => p.id === series.playlistID) ?? activePlaylist;
      if (source?.kind === 'jellyfin' && series.sourceID) {
        const list = await jellyfin(source).episodes(series.sourceID);
        episodeCache.current.set(series.id, list);
        return list;
      }
      if (!source || source.kind !== 'xtream' || !series.sourceID) return [];
      const client = new XtreamClient(source.server, source.username, await loadPassword(source.id));
      const list = await client.episodes(series.sourceID);
      episodeCache.current.set(series.id, list);
      return list;
    },
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary buiten LibraryProvider');
  return ctx;
}

// MARK: - Kijkvoortgang & favorieten

interface UserDataValue {
  progress: Record<string, WatchProgress>;
  favorites: Set<string>;
  watched: Set<string>;
  continueWatching: WatchProgress[];
  record(req: PlaybackRequest, position: number, duration: number): void;
  latestEpisode(seriesID: string): WatchProgress | undefined;
  /** Kijkpositie en vinkje van deze titels wissen; met seriesID ook van alle afleveringen die je begon */
  resetHistory(ids: string[], seriesID?: string): void;
  /** Uit Verder kijken halen, met behoud van waar je was */
  dismiss(id: string, seriesID?: string): void;
  toggleFavorite(id: string): void;
  /** Meer favorieten tegelijk toevoegen of weghalen (synchroniseren met MDBList) */
  changeFavorites(add: string[], remove: string[]): void;
  /** Logo of beeld aanvullen bij een titel in Verder kijken die dat nog niet heeft */
  fillArt(id: string, art: { logoURL?: string; imageURL?: string }): void;
  /** Kijkposities van een ander apparaat; alleen als ze nieuwer zijn dan die van hier */
  mergeProgress(entries: WatchProgress[]): void;
  markWatchedAll(ids: string[]): void;
  /** Van welk profiel de gegevens hierboven zijn; leeg zolang er nog geladen wordt */
  loadedProfile?: string;
  toggleWatched(id: string): void;
  markWatched(id: string): void;
  /** Opnieuw kijken: het vinkje vervalt tot de titel weer helemaal is bekeken */
  startAgain(ids: string[]): void;
}

const UserDataContext = createContext<UserDataValue | null>(null);

function UserDataProvider({ children }: { children: ReactNode }) {
  const { activeProfileID, ready: settingsReady } = useSettings();
  // Elk profiel heeft eigen kijkgegevens; het eerste profiel gebruikt de bestaande opslag.
  const k = (base: string) => (activeProfileID === 'default' ? base : `${base}.${activeProfileID}`);
  const [progress, setProgress] = useState<Record<string, WatchProgress>>({});
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [loadedProfile, setLoadedProfile] = useState<string>();
  /** Van welk profiel de gegevens in het geheugen nu zijn */
  const holds = useRef<string>(undefined);
  /** Wijzigen en bewaren, maar alleen als het geheugen ook echt van dit profiel is: vlak na het wisselen staan de vorige gegevens er nog,
   *  en iets dat voor het wisselen begon (synchroniseren) kan nog een wijziging sturen. */
  const change = <T,>(set: React.Dispatch<React.SetStateAction<T>>, base: string, update: (prev: T) => T, raw: (value: T) => unknown) => {
    if (holds.current !== activeProfileID) return;
    set((prev) => {
      const next = update(prev);
      if (next !== prev) writeJSON(k(base), raw(next));
      return next;
    });
  };
  const changeProgress = (update: (prev: Record<string, WatchProgress>) => Record<string, WatchProgress>) => change(setProgress, Keys.progress, update, (v) => v);
  const changeSet = (which: 'favorites' | 'watched', update: (prev: Set<string>) => Set<string>) => change(which === 'favorites' ? setFavorites : setWatched, Keys[which], update, (v) => [...v]);

  useEffect(() => {
    if (!settingsReady) return;
    if (holds.current !== activeProfileID) {
      // Niets van het vorige profiel laten zien
      holds.current = undefined;
      setProgress({}); setFavorites(new Set()); setWatched(new Set()); setLoadedProfile(undefined);
    }
    let alive = true;
    (async () => {
      const [pr, fav, wat] = await Promise.all([
        readJSON(k(Keys.progress), {}), readJSON<string[]>(k(Keys.favorites), []),
        readJSON<string[]>(k(Keys.watched), []),
      ]);
      if (!alive) return;
      holds.current = activeProfileID;
      setProgress(pr);
      setFavorites(new Set(fav));
      setWatched(new Set(wat));
      setLoadedProfile(activeProfileID);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfileID, settingsReady]);

  const continueWatching = useMemo(() => {
    const seen = new Set<string>();
    const out: WatchProgress[] = [];
    for (const p of Object.values(progress).sort((a, b) => b.updatedAt - a.updatedAt)) {
      if (p.kind === 'live' || p.dismissed || isFinished(p) || p.position <= 20) continue;
      const key = p.seriesID ?? p.id;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
      if (out.length >= 20) break;
    }
    return out;
  }, [progress]);

  const value: UserDataValue = {
    progress,
    favorites,
    watched,
    continueWatching,
    record(req, position, duration) {
      if (req.kind === 'live' || req.archive || !Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return;
      const entry: WatchProgress = {
        id: req.itemID, kind: req.kind, title: req.title, subtitle: req.subtitle, imageURL: req.imageURL,
        logoURL: req.logoURL, streamURL: req.url, seriesID: req.seriesID, position, duration, updatedAt: Date.now(),
      };
      changeProgress((prev) => {
        const next = { ...prev, [req.itemID]: entry };
        return next;
      });
      if (isFinished(entry)) {
        changeSet('watched', (prev) => {
          const next = new Set(prev).add(req.itemID);
          return next;
        });
      }
    },
    latestEpisode(seriesID) {
      return Object.values(progress).filter((p) => p.seriesID === seriesID).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    },
    resetHistory(ids, seriesID) {
      const gone = new Set(ids);
      if (seriesID) for (const p of Object.values(progress)) if (p.seriesID === seriesID) gone.add(p.id);
      if (!gone.size) return;
      changeProgress((prev) => {
        if (!Object.keys(prev).some((id) => gone.has(id))) return prev;
        const next = Object.fromEntries(Object.entries(prev).filter(([id]) => !gone.has(id)));
        return next;
      });
      changeSet('watched', (prev) => {
        const next = new Set([...prev].filter((id) => !gone.has(id)));
        if (next.size === prev.size) return prev;
        return next;
      });
    },
    dismiss(id, seriesID) {
      changeProgress((prev) => {
        const next = Object.fromEntries(Object.entries(prev).map(([key, p]) => [key, key === id || (seriesID && p.seriesID === seriesID) ? { ...p, dismissed: true } : p]));
        return next;
      });
    },
    toggleFavorite(id) {
      Haptics.selectionAsync().catch(() => {});
      changeSet('favorites', (prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
    },
    loadedProfile,
    fillArt(id, art) {
      changeProgress((prev) => {
        const now = prev[id];
        return now ? { ...prev, [id]: { ...now, logoURL: now.logoURL ?? art.logoURL, imageURL: now.imageURL ?? art.imageURL } } : prev;
      });
    },
    mergeProgress(entries) {
      changeProgress((prev) => {
        const newer = entries.filter((e) => !prev[e.id] || prev[e.id].updatedAt < e.updatedAt);
        if (!newer.length) return prev;
        const next = { ...prev, ...Object.fromEntries(newer.map((e) => [e.id, e])) };
        return next;
      });
    },
    markWatchedAll(ids) {
      changeSet('watched', (prev) => {
        if (ids.every((id) => prev.has(id))) return prev;
        const next = new Set([...prev, ...ids]);
        return next;
      });
    },
    changeFavorites(add, remove) {
      changeSet('favorites', (prev) => {
        const next = new Set([...prev, ...add]);
        for (const id of remove) next.delete(id);
        return next;
      });
    },
    markWatched(id) {
      changeSet('watched', (prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev).add(id);
        return next;
      });
    },
    startAgain(ids) {
      changeSet('watched', (prev) => {
        if (!ids.some((id) => prev.has(id))) return prev;
        const next = new Set([...prev].filter((id) => !ids.includes(id)));
        return next;
      });
      changeProgress((prev) => {
        if (!ids.some((id) => prev[id] && isFinished(prev[id]))) return prev;
        const next = Object.fromEntries(Object.entries(prev).filter(([id, p]) => !ids.includes(id) || !isFinished(p)));
        return next;
      });
    },
    toggleWatched(id) {
      changeSet('watched', (prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
    },
  };

  // Posters kijken alleen hiernaar: tijdens het kijken verandert de kijkpositie steeds, maar dit niet
  const marks = useMemo(() => ({ favorites, watched }), [favorites, watched]);
  return <UserDataContext.Provider value={value}><MarksContext.Provider value={marks}>{children}</MarksContext.Provider></UserDataContext.Provider>;
}

const NO_MARKS = { favorites: new Set<string>(), watched: new Set<string>() };
const MarksContext = createContext<{ favorites: Set<string>; watched: Set<string> }>(NO_MARKS);
/** Alleen hartjes en vinkjes; lichter dan useUserData */
export const useMarks = () => useContext(MarksContext);

export function useUserData() {
  const ctx = useContext(UserDataContext);
  if (!ctx) throw new Error('useUserData buiten UserDataProvider');
  return ctx;
}

// MARK: - Instellingen

interface SettingsValue {
  ready: boolean;
  mdblistKey: string;
  profileImage?: string;
  profiles: Profile[];
  activeProfileID: string;
  activeProfile: Profile;
  selectProfile(id: string): void;
  addProfile(name: string, extra?: Partial<Omit<Profile, 'id' | 'name'>>): string;
  /** "Wie kijkt er?" tonen bij het opstarten (bij meer dan één profiel). */
  showWhoOnStart: boolean;
  setShowWhoOnStart(v: boolean): void;
  updateProfile(id: string, patch: Partial<Omit<Profile, 'id'>>): void;
  removeProfile(id: string): void;
  setMdblistKey(v: string): void;
  /** Titels onder de posters tonen (Instellingen → Uiterlijk). */
  showPosterTitles: boolean;
  setShowPosterTitles(v: boolean): void;
  refreshPolicy: RefreshPolicy;
}

export interface Profile { id: string; name: string; image?: string; color?: string }

/** Kleuren voor profielen zonder foto. */
export const PROFILE_COLORS = ['#534AB7', '#993556', '#0F6E56', '#854F0B', '#185FA5', '#A32D2D', '#3B6D11', '#5E5E5E'];
export const profileColor = (p: Profile, index = 0) => p.color ?? PROFILE_COLORS[index % PROFILE_COLORS.length];

const SettingsContext = createContext<SettingsValue | null>(null);

function SettingsProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  /** Elk profiel koppelt zelf; het profiel staat erbij zodat de sleutel nooit even bij een ander profiel hoort */
  const [mdb, setMdb] = useState({ profile: '', key: '' });
  const [profiles, setProfilesState] = useState<Profile[]>([{ id: 'default', name: NEW_PROFILE_NAME }]);
  const [activeProfileID, setActiveProfileID] = useState('default');
  const [showWhoOnStart, setShowWho] = useState(true);
  /** Altijd de nieuwste lijst, zodat een net gemaakt profiel meteen gekozen kan worden */
  const profilesRef = useRef(profiles);
  const saveProfiles = (list: Profile[]) => { profilesRef.current = list; setProfilesState(list); writeJSON(Keys.profiles, list); };
  const [showPosterTitles, setTitles] = useState(false);
  const [refreshPolicy, setPolicy] = useState<RefreshPolicy>('startup');

  useEffect(() => {
    (async () => {
      const p = await readString(Keys.profileImage);
      // Profielen (het eerste profiel neemt de oude profielfoto over)
      const stored = await readJSON<Profile[]>(Keys.profiles, []);
      const list = stored.length ? stored : [{ id: 'default', name: NEW_PROFILE_NAME, image: p || undefined }];
      profilesRef.current = list;
      setProfilesState(list);
      // Deze keuzes golden eerst voor alle profielen samen: één keer overnemen bij profielen die er al waren
      if (!(await readString(OWN_SETTINGS))) {
        for (const x of list) {
          if (x.id === 'default') continue;
          for (const base of ['watchtivo.playerPrefs', 'watchtivo.sourcePrefs', ...(list.length === 1 || (await readString(`watchtivo.mdbSync.${x.id}`)) ? [Keys.mdblistKey] : [])]) {
            const old = await readString(base);
            if (old) writeString(`${base}.${x.id}`, old);
          }
        }
        writeString(OWN_SETTINGS, '1');
      }
      const active = await readString(Keys.activeProfile);
      setActiveProfileID(list.some((x) => x.id === active) ? active : list[0].id);
      setShowWho((await readString(Keys.showWhoOnStart)) !== '0');
      setLayoutProfile(list.some((x) => x.id === active) ? active : list[0].id);

      const policy = shorter(await readString(Keys.refreshPolicy));
      const known = PLAYLIST_REFRESH.map((r) => r.value) as string[];
      if (known.includes(policy)) setPolicy(policy as RefreshPolicy);
      else if (policy === 'hourly') setPolicy('4h');
      const m = await readString(profileKey(Keys.mdblistKey, list.some((x) => x.id === active) ? active : list[0].id));
      setMdblistMetadataKey(m);
      await loadPrefs(list.some((x) => x.id === active) ? active : list[0].id);
      setReady(true);
    })();
  }, []);

  const mdblistKey = mdb.profile === activeProfileID ? mdb.key : '';

  useEffect(() => {
    setMdblistMetadataKey(mdblistKey);
  }, [mdblistKey]);

  // Instellingen per profiel
  useEffect(() => {
    setLayoutProfile(activeProfileID);
    if (ready) {
      setLiveProfile(activeProfileID); loadPrefs(activeProfileID); setPlayerProfile(activeProfileID); setSourceProfile(activeProfileID);
      readString(profileKey(Keys.mdblistKey, activeProfileID)).then((key) => setMdb({ profile: activeProfileID, key }));
    }
    readString(profileKey(Keys.showPosterTitles, activeProfileID)).then((v) => setTitles(v === '1'));
  }, [activeProfileID, ready]);

  const value: SettingsValue = {
    ready,
    mdblistKey,
    profileImage: (profiles.find((x) => x.id === activeProfileID) ?? profiles[0])?.image,
    profiles,
    activeProfileID,
    activeProfile: profiles.find((x) => x.id === activeProfileID) ?? profiles[0],
    selectProfile(id) {
      if (!profilesRef.current.some((x) => x.id === id)) return;
      Haptics.selectionAsync().catch(() => {});
      setActiveProfileID(id);
      writeString(Keys.activeProfile, id);
    },
    addProfile(name, extra) {
      const id = `p${Date.now().toString(36)}`;
      startLayouts(id);
      saveProfiles([...profiles, { id, name: name.trim() || `Profiel ${profiles.length + 1}`, color: PROFILE_COLORS[profiles.length % PROFILE_COLORS.length], ...extra }]);
      return id;
    },
    showWhoOnStart,
    setShowWhoOnStart(v) {
      setShowWho(v);
      writeString(Keys.showWhoOnStart, v ? '1' : '0');
    },
    updateProfile(id, patch) {
      saveProfiles(profiles.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    },
    removeProfile(id) {
      // Gegevens van dit profiel wissen (playlists met wachtwoord en bewaarde inhoud, kijkgegevens, lijst, favorieten)
      readProfilePlaylists(id).then((list) => {
        for (const p of list) { if (p.kind === 'jellyfin') forgetJellyfin(p.id); deletePassword(p.id); deleteSnapshot(p.id); }
        writeJSON(profileKey(Keys.playlists, id), []);
      });
      writeJSON(profileKey(Keys.progress, id), {});
      for (const base of [Keys.favorites, Keys.watched, Keys.watchlist]) writeJSON(profileKey(base, id), []);
      AsyncStorage.removeItem(profileKey(OUTSIDE, id)).catch(() => {});
      deleteLiveProfile(id);
      deletePrefs(id);
      traktLink.forget(id).catch(() => {});
      simklLink.forget(id).then((link) => { if (link) AsyncStorage.removeItem(`watchtivo.simklShelf.${link}`).catch(() => {}); }).catch(() => {});
      AsyncStorage.multiRemove([`watchtivo.mdbSync.${id}`, `watchtivo.traktSync.${id}`, `watchtivo.simklSync.${id}`, ...['watchtivo.playerPrefs', 'watchtivo.sourcePrefs', Keys.mdblistKey, Keys.showPosterTitles].map((base) => profileKey(base, id))]).catch(() => {});
      deleteLayouts(id);
      let list = profiles.filter((x) => x.id !== id);
      // Laatste profiel verwijderd: begin met een nieuw, leeg profiel
      if (!list.length) {
        list = [{ id: `p${Date.now().toString(36)}`, name: NEW_PROFILE_NAME, color: PROFILE_COLORS[0] }];
        startLayouts(list[0].id);
      }
      saveProfiles(list);
      if (activeProfileID === id || !profiles.some((x) => x.id === activeProfileID)) {
        setActiveProfileID(list[0].id);
        writeString(Keys.activeProfile, list[0].id);
      }
    },
    setMdblistKey(v) {
      setMdblistMetadataKey(v);
      setMdb({ profile: activeProfileID, key: v });
      writeString(profileKey(Keys.mdblistKey, activeProfileID), v);
    },
    showPosterTitles,
    refreshPolicy,
    setShowPosterTitles(v) {
      setTitles(v);
      writeString(profileKey(Keys.showPosterTitles, activeProfileID), v ? '1' : '0');
    },
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings buiten SettingsProvider');
  return ctx;
}

// MARK: - Router-staat (actieve tab, zoeken)

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <UserDataProvider>
        <ProfileLibrary>{children}</ProfileLibrary>
      </UserDataProvider>
    </SettingsProvider>
  );
}

/** Elk profiel heeft eigen playlists: bij wisselen wordt de bibliotheek opnieuw opgebouwd. */
function ProfileLibrary({ children }: { children: ReactNode }) {
  const { activeProfileID, ready } = useSettings();
  if (!ready) return <LibraryProvider key="loading">{children}</LibraryProvider>;
  return <LibraryProvider key={activeProfileID}>{children}</LibraryProvider>;
}

/** Playlists van een (ander) profiel lezen, bv. om te dupliceren. */
/** Elke 24 en 36 uur bestaan niet meer; dat wordt elke 12 uur */
const DAILY = /^(24|36)h$/;
const shorter = <T extends string | undefined>(v: T) => (v && DAILY.test(v) ? '12h' as const : v);
export const readProfilePlaylists = async (profileID: string) =>
  (await readJSON<Playlist[]>(profileKey(Keys.playlists, profileID), [])).map((p) => ({ ...p, refresh: shorter(p.refresh), epgRefresh: shorter(p.epgRefresh) }));
/** Waar dit profiel op opent. Op Live staat geen profielknop, en zonder playlist kom je op het welkomscherm. */
export const profileOpening = async (profileID: string) => {
  const [playlists, page] = await Promise.all([readProfilePlaylists(profileID), readStartPage(profileID)]);
  return playlists.length === 0 ? 'welcome' : page === 'live' ? 'plain' : 'button';
};

/** De bovenkant van de pagina waar dit profiel op opent; leeg bij Live of als het profiel nog nooit open is geweest. */
export const profilePage = async (profileID: string) => {
  const page = await readStartPage(profileID);
  return page === 'films' || page === 'series' ? openingOf(profileID, page === 'films' ? 'movie' : 'series') : undefined;
};

/** Een nieuwe playlist klaarzetten voor een profiel dat nog niet open is; zodra het opent, wordt hij geladen. */
export async function givePlaylist(p: Playlist, password: string, toProfileID: string) {
  if (p.kind !== 'm3u') await savePassword(p.id, password);
  writeJSON(profileKey(Keys.playlists, toProfileID), [...await readProfilePlaylists(toProfileID), { ...NEW_PLAYLIST, ...p }]);
}

/** Accounts (met wachtwoord, instellingen en bewaarde inhoud) naar een ander profiel kopiëren. */
export async function duplicatePlaylists(list: Playlist[], toProfileID: string) {
  const existing = await readProfilePlaylists(toProfileID);
  const copies: Playlist[] = [];
  for (const p of list) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (p.kind !== 'm3u') await savePassword(id, await loadPassword(p.id));
    const snap = await readSnapshot(p.id);
    if (snap) await writeSnapshot(id, snap);
    copies.push({ ...p, id });
  }
  writeJSON(profileKey(Keys.playlists, toProfileID), [...existing, ...copies]);
}
