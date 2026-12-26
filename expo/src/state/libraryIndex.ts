import { shareCatchup } from '@/lib/catchup';
import { mapped } from '@/lib/slices';
import { type Channel, emptySnapshot, type LibrarySnapshot, type Movie, type Playlist, type Series } from '@/lib/types';
import { groupKey as rawGroupKey, normalize as rawNormalize } from '@/lib/utils';

/**
 * Alles wat de app van je playlists samen uitrekent: één lijst van alle playlists, dubbele titels samengevoegd en de zoektabellen.
 * Met tienduizenden titels is dat veel werk; daarom gaat het in kleine stukjes (elke yield), zodat een tik altijd meteen doorkomt.
 */
export interface BuildInput { playlists: Playlist[]; snapshots: Record<string, LibrarySnapshot>; hiddenMedia: string; hideAnime: boolean; hideAdult: boolean }

/** Mappen herkennen voor "Anime verbergen" en "Adult verbergen" */
const ANIME = /\banime\b/i;
const ADULT = /\b(adults?|xxx|porn\w*|eroti\w*|for adults)\b|18\s?\+|\+\s?18|volwassenen/i;

function* byID<T extends { id: string }>(list: T[]): Generator<void, Map<string, T>> {
  const map = new Map<string, T>();
  for (let i = 0; i < list.length; i++) { map.set(list[i].id, list[i]); if (i % 300 === 299) yield; }
  return map;
}

/** Alles met de namen zoals in de playlist; de nette namen komen er in de app overheen. */
function* buildBase({ playlists, snapshots, hiddenMedia, hideAnime, hideAdult }: BuildInput): Generator<void, LibrarySnapshot> {
  const hidden = new Set(hiddenMedia ? hiddenMedia.split('\n') : []);
  const out = emptySnapshot();
  let first = true;
  let n = 0;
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
      for (const m of s.movies) { if (shown(m.categoryID)) out.movies.push({ ...m, id: pre + m.id, categoryID: fix(m.categoryID), playlistID: p.id }); if (++n % 100 === 0) yield; }
      for (const x of s.series) { if (shown(x.categoryID)) out.series.push({ ...x, id: pre + x.id, categoryID: fix(x.categoryID), playlistID: p.id }); if (++n % 100 === 0) yield; }
    }
    if (live) {
      for (const c of s.channels) {
        const channel: Channel = { ...c, raw: c.name, id: pre + c.id, categoryID: fix(c.categoryID), ...(c.alsoIn ? { alsoIn: c.alsoIn.map((x) => pre + x) } : {}), playlistID: p.id, key: `${p.id}|${c.id}` };
        out.channels.push(channel);
        if (++n % 100 === 0) yield;
      }
      if (!out.epgURL) out.epgURL = s.epgURL;
    }
    const folders = s.categories.filter((c) => (c.kind === 'live' ? live : vod && !(hideAnime && ANIME.test(c.name)) && !(hideAdult && ADULT.test(c.name))));
    out.categories.push(...folders.map((c) => ({ ...c, id: pre + c.id, playlistID: p.id, key: `${p.id}|${c.id}` })));
    out.loadedAt = Math.max(out.loadedAt, s.loadedAt);
  }
  yield* shareCatchup(out.channels, new Map(out.categories.map((c) => [c.id, c.name])));
  return out;
}

/** Aantal titels per map, ook van verborgen mappen. */
function* countFolders({ playlists, snapshots }: BuildInput): Generator<void, Map<string, number>> {
  const counts = new Map<string, number>();
  let n = 0;
  const add = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
  for (const p of playlists) {
    const s = snapshots[p.id];
    if (!s) continue;
    for (const list of [s.movies, s.series]) for (const x of list) { if (x.categoryID) add(`${p.id}|${x.categoryID}`); if (++n % 200 === 0) yield; }
    const live = new Set(s.categories.filter((c) => c.kind === 'live').map((c) => c.id));
    for (const c of s.channels) {
      add(c.categoryID && live.has(c.categoryID) ? `${p.id}|${c.categoryID}` : `${p.id}|none`);
      for (const x of c.alsoIn ?? []) if (x !== c.categoryID && live.has(x)) add(`${p.id}|${x}`);
      if (++n % 200 === 0) yield;
    }
  }
  return counts;
}

function* buildIndex(base: LibrarySnapshot, playlists: Playlist[]) {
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
  function* dedupe<T extends { id: string; title: string; year?: number; tmdbID?: number; posterURL?: string; added?: number; playlistID?: string }>(list: T[]): Generator<void, { unique: T[]; variants: Map<string, T[]> }> {
    const fromServer = (x: T) => !!x.playlistID && servers.has(x.playlistID);
    const groups = new Map<string, T[]>();
    let n = 0;
    for (const item of list) {
      if (++n % 40 === 0) yield;
      const base = groupKey(item.title) || item.id;
      const key = item.tmdbID ? `tmdb${item.tmdbID}` : `${base}|${item.year ?? ''}`;
      const existing = groups.get(key) ?? (item.tmdbID ? undefined : groups.get(`${base}|`));
      if (existing) existing.push(item);
      else groups.set(key, [item]);
    }
    // Titels zonder jaar bij de enige variant met jaar voegen
    const byBase = new Map<string, string[]>();
    for (const [key, items] of groups) {
      if (++n % 60 === 0) yield;
      const base = groupKey(items[0].title);
      const same = byBase.get(base);
      if (same) same.push(key); else byBase.set(base, [key]);
    }
    for (const keys of byBase.values()) {
      if (++n % 60 === 0) yield;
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
      if (++n % 60 === 0) yield;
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
  }
  const movieGroups = yield* dedupe(base.movies);
  const seriesGroups = yield* dedupe(base.series);
  const movies = movieGroups.unique;
  const series = seriesGroups.unique;

  const movieByTMDB = new Map<number, Movie>();
  const seriesByTMDB = new Map<number, Series>();
  const movieByTitle = new Map<string, Movie[]>();
  const seriesByTitle = new Map<string, Series[]>();
  const movieKeys = yield* mapped(movies, (m) => normalize(m.title));
  const seriesKeys = yield* mapped(series, (x) => normalize(x.title));
  const channelKeys = yield* mapped(base.channels, (c) => normalize(c.raw ?? c.name));
  for (let i = 0; i < movies.length; i++) {
    if (i % 80 === 79) yield;
    const m = movies[i];
    if (m.tmdbID && !movieByTMDB.has(m.tmdbID)) movieByTMDB.set(m.tmdbID, m);
    const k = movieKeys[i];
    const list = movieByTitle.get(k);
    if (list) list.push(m); else movieByTitle.set(k, [m]);
    const g = groupKey(m.title);
    if (g !== k) { const l2 = movieByTitle.get(g); if (l2) l2.push(m); else movieByTitle.set(g, [m]); }
  }
  for (let i = 0; i < series.length; i++) {
    if (i % 80 === 79) yield;
    const x = series[i];
    if (x.tmdbID && !seriesByTMDB.has(x.tmdbID)) seriesByTMDB.set(x.tmdbID, x);
    const k = seriesKeys[i];
    const list = seriesByTitle.get(k);
    if (list) list.push(x); else seriesByTitle.set(k, [x]);
    const g = groupKey(x.title);
    if (g !== k) { const l2 = seriesByTitle.get(g); if (l2) l2.push(x); else seriesByTitle.set(g, [x]); }
  }
  const recent = <T extends { added?: number }>(list: T[]) => {
    const dated = list.filter((x) => x.added).sort((a, b) => (b.added ?? 0) - (a.added ?? 0)).slice(0, 20);
    return dated.length ? dated : list.slice(-20).reverse();
  };
  const movieByID = yield* byID(base.movies);
  const seriesByID = yield* byID(base.series);
  yield;
  return {
    movies, series, movieVariants: movieGroups.variants, seriesVariants: seriesGroups.variants,
    movieByID, seriesByID,
    movieByTMDB, seriesByTMDB, movieByTitle, seriesByTitle, movieKeys, seriesKeys, channelKeys,
    recentMovies: recent(movies), recentSeries: recent(series),
  };
}

/** Welke playlists aanstaan en waarvoor; hoort bij de inhoud waarmee is gerekend. */
const flagsOf = (playlists: Playlist[]) => playlists.map((p) => `${p.id}${p.enabled !== false ? 1 : 0}${p.showVOD !== false ? 1 : 0}${p.showLive !== false ? 1 : 0}`).join(',');

export function* buildLibrary(input: BuildInput) {
  const base = yield* buildBase(input);
  const folderCounts = yield* countFolders(input);
  const index = yield* buildIndex(base, input.playlists);
  return { base, folderCounts, index, flags: flagsOf(input.playlists) };
}
type ReturnOf<G> = G extends Generator<void, infer T> ? T : never;
export type BuiltLibrary = ReturnOf<ReturnType<typeof buildLibrary>>;

export const EMPTY_LIBRARY: BuiltLibrary = (() => {
  const work = buildLibrary({ playlists: [], snapshots: {}, hiddenMedia: '', hideAnime: false, hideAdult: false });
  while (true) { const step = work.next(); if (step.done) return step.value; }
})();

const equal = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && !!a && !!b && JSON.stringify(a) === JSON.stringify(b));
function* sameList<T extends object>(a: T[], b: T[]): Generator<void, boolean> {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as Record<string, unknown>, y = b[i] as Record<string, unknown>;
    // Beide kanten langs: een veld dat erbij komt of wegvalt telt ook
    for (const k in x) if (!equal(x[k], y[k])) return false;
    for (const k in y) if (y[k] !== undefined && x[k] === undefined) return false;
    if (i % 60 === 59) yield;
  }
  return true;
}
/** Staat er na het vernieuwen precies hetzelfde in? Dan hoeft de app niets opnieuw uit te rekenen. */
export function* sameContent(a: LibrarySnapshot, b: LibrarySnapshot): Generator<void, boolean> {
  return a.epgURL === b.epgURL && (yield* sameList(a.categories, b.categories)) && (yield* sameList(a.channels, b.channels)) && (yield* sameList(a.series, b.series)) && (yield* sameList(a.movies, b.movies));
}
