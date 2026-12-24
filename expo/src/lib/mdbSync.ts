import AsyncStorage from '@/lib/store';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useLibrary, useSettings, useUserData } from '@/state/AppState';
import { planProgress, planSync, planWatched, type Position } from './mdbPlan';
import * as TMDB from './tmdb';
import { type Episode, isFinished, type Series, type TMDBItem, type WatchProgress } from './types';
import { fetchWithTimeout, J, type Json, normalize, tmdbBackdrop } from './utils';

/** Favorieten, kijkvoortgang en bekeken titels gelijk houden met MDBList. Elk profiel kiest zelf wat er meedoet. */
const API = 'https://api.mdblist.com';
const IDS_KEY = 'watchtivo.mdbSync.ids';
const storageKey = (profile: string) => `watchtivo.mdbSync.${profile}`;
/** Zo vaak kijken we op MDBList of er iets is veranderd, zolang de app open is */
const EVERY = 5 * 60_000;
/** Terug in de app: meteen kijken, behalve als dat net al is gebeurd */
const RECENT = 30_000;
/** Kijkvoortgang en bekeken titels ook zonder teken van verandering af en toe helemaal nalopen */
const FULL = 30 * 60_000;
/** Zoveel series per keer: van elke serie moeten de afleveringen bij je aanbieder worden opgehaald */
const SERIES_PER_RUN = 12;

export type SyncPart = 'on' | 'progress' | 'watched';
interface Saved {
  /** Favorieten (heette in 1.27 gewoon "aan") */
  on?: boolean; progress?: boolean; watched?: boolean;
  both: Record<string, string>;
  sent?: Record<string, string>; dropped?: string[];
  /** Wat er na de vorige keer aan voortgang en bekeken titels bekend was */
  playing?: string[]; seen?: string[];
  /** Staat wel op MDBList, maar niet in je playlists */
  missing?: string[];
  at?: number;
}
export interface SyncStatus { profile?: string; on?: boolean; progress?: boolean; watched?: boolean; busy: boolean; error?: string; at?: number; missing?: string[] }
let status: SyncStatus = { busy: false };
const listeners = new Set<() => void>();
const show = (patch: Partial<SyncStatus>) => { status = { ...status, ...patch }; listeners.forEach((l) => l()); };
export const useSyncStatus = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => status);

let request = () => {};
export const syncNow = () => request();

async function load(profile: string): Promise<Saved> {
  try { return { both: {}, ...(JSON.parse((await AsyncStorage.getItem(storageKey(profile))) ?? '{}') as Partial<Saved>) }; } catch { return { both: {} }; }
}
const save = (profile: string, s: Saved) => AsyncStorage.setItem(storageKey(profile), JSON.stringify(s)).catch(() => {});

export async function setSync(profile: string, part: SyncPart, on: boolean) {
  const old = await load(profile);
  // Opnieuw aanzetten begint schoon: dan wordt er alleen aangevuld en niets verwijderd
  await save(profile, { ...old, [part]: on, ...(part === 'on' ? { both: {}, sent: {}, dropped: [] } : part === 'progress' ? { playing: [] } : { seen: [] }) });
  if (status.profile === profile) show({ [part]: on, error: undefined });
  if (on) request();
}
/** Net gekoppeld: alles doet mee voor dit profiel. */
export async function startSync(profile: string) {
  await forgetSync(profile);
  await save(profile, { on: true, progress: true, watched: true, both: {} });
  if (status.profile === profile) show({ on: true, progress: true, watched: true });
}
/** Bij ontkoppelen: vergeten wat er gelijk stond. Alles in Watchtivo en op MDBList blijft staan. */
export async function forgetSync(profile: string) {
  await AsyncStorage.removeItem(storageKey(profile)).catch(() => {});
  show({ error: undefined, at: undefined, missing: undefined });
}

// MARK: Verkeer met MDBList

async function call(apiKey: string, path: string, params: Record<string, string> = {}, body?: object): Promise<{ json: Json | unknown[]; headers: Headers }> {
  const res = await fetchWithTimeout(`${API}${path}?${new URLSearchParams({ apikey: apiKey, ...params }).toString()}`,
    body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      // Nooit een onthouden antwoord: anders lijkt een net gewijzigde lijst nog de oude
      : { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } }, 25000);
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'De sleutel werkt niet meer' : res.status === 429 ? 'Daglimiet van MDBList bereikt' : body ? 'Opslaan bij MDBList is niet gelukt' : 'MDBList geeft geen antwoord');
  const text = await res.text();
  return { json: text.trim() ? (JSON.parse(text) as Json | unknown[]) : {}, headers: res.headers };
}

/** Alle bladzijden van een lijst. Gaat er onderweg iets mis, dan liever niets dan een halve lijst. */
async function pages(apiKey: string, path: string, names: string[]): Promise<Json[]> {
  const out: Json[] = [];
  let cursor: string | undefined;
  let offset = 0;
  for (let page = 0; page < 40; page++) {
    const { json, headers } = await call(apiKey, path, { limit: '1000', ...(cursor ? { cursor } : offset ? { offset: String(offset) } : {}) });
    if (Array.isArray(json) || !names.some((n) => Array.isArray(json[n]))) throw new Error('MDBList geeft geen antwoord');
    out.push(json);
    const info = J.obj(json.pagination);
    const next = J.str(info?.next_cursor) ?? J.str(json.next_cursor) ?? headers.get('x-next-cursor') ?? undefined;
    const more = info?.has_more ?? headers.get('x-has-more');
    if (more === false || more === 'false') return out;
    if (!next) {
      if (more !== true && more !== 'true') return out;
      // Wel meer, maar geen verwijzing naar de volgende bladzijde: dan doortellen
      const size = names.reduce((n, name) => n + J.arr(json[name]).length, 0);
      if (!size) return out;
      offset += size;
      continue;
    }
    if (next === cursor) throw new Error('MDBList geeft geen antwoord');
    cursor = next;
  }
  return out;
}

const tmdbOf = (o?: Json) => J.int(J.obj(o?.ids)?.tmdb) ?? J.int(o?.tmdb_id);
const asItem = (id: number, kind: 'movie' | 'series', o?: Json): TMDBItem => {
  const title = J.str(o?.title) ?? J.str(o?.name) ?? '';
  const year = J.int(o?.release_year) ?? J.int(o?.year);
  return { id, mediaType: kind, title, originalTitle: title, overview: '', voteAverage: 0, releaseDate: year ? `${year}-01-01` : undefined };
};

/** IMDb-nummers uit de lijst van MDBList: bij verwijderen sturen we beide nummers mee */
const imdbIDs = new Map<string, string>();

async function fetchList(apiKey: string): Promise<Map<string, TMDBItem>> {
  const out = new Map<string, TMDBItem>();
  for (const json of await pages(apiKey, '/watchlist/items', ['movies', 'shows'])) {
    for (const [list, kind] of [[json.movies, 'movie'], [json.shows, 'series']] as const) {
      for (const row of J.arr(list)) {
        const o = J.obj(row);
        const id = tmdbOf(o) ?? J.int(o?.id);
        if (!o || !id) continue;
        out.set(`${kind}:${id}`, asItem(id, kind, o));
        const imdb = J.str(J.obj(o.ids)?.imdb) ?? J.str(o.imdb_id);
        if (imdb) imdbIDs.set(`${kind}:${id}`, imdb);
      }
    }
  }
  return out;
}

/** Wanneer er op MDBList voor het laatst iets is veranderd. Lukt dat niet, dan lopen we gewoon alles na. */
const activity = (apiKey: string) => call(apiKey, '/sync/last_activities').then((r) => JSON.stringify(r.json)).catch(() => undefined);

async function send(apiKey: string, action: 'add' | 'remove', keys: string[]) {
  for (let i = 0; i < keys.length; i += 200) {
    const pick = (kind: string) => keys.slice(i, i + 200).filter((k) => k.startsWith(`${kind}:`)).map((k) => ({ tmdb: Number(k.split(':')[1]), ...(imdbIDs.has(k) ? { imdb: imdbIDs.get(k) } : {}) }));
    const movies = pick('movie');
    const shows = pick('series');
    await call(apiKey, `/watchlist/items/${action}`, {}, { ...(movies.length ? { movies } : {}), ...(shows.length ? { shows } : {}) });
  }
}

interface RemotePosition extends Position { playback?: number; item: TMDBItem; season?: number; number?: number; minutes?: number }
/** Waar je op andere apparaten gebleven bent. */
async function fetchPlaying(apiKey: string): Promise<Map<string, RemotePosition>> {
  const { json } = await call(apiKey, '/sync/playback');
  const buckets = Array.isArray(json) ? [json] : ['playback', 'items', 'sessions', 'movies', 'episodes'].map((n) => json[n]).filter(Array.isArray);
  if (!buckets.length) throw new Error('MDBList geeft geen antwoord');
  const out = new Map<string, RemotePosition>();
  for (const row of buckets.flat()) {
    const o = J.obj(row);
    const percent = J.num(o?.progress);
    if (!o || !percent || percent <= 0 || percent >= 100) continue;
    const movie = J.obj(o.movie);
    const showing = J.obj(o.show);
    const episode = J.obj(o.episode);
    const at = Date.parse(J.str(o.paused_at) ?? J.str(o.progress_at) ?? '') || 0;
    const id = tmdbOf(movie ?? showing);
    if (!id) continue;
    const season = J.int(episode?.season);
    const number = J.int(episode?.number) ?? J.int(episode?.episode);
    if (!movie && (season === undefined || !number)) continue;
    const key = movie ? `movie:${id}` : `episode:${id}:${season}:${number}`;
    const old = out.get(key);
    if (old && old.at >= at) continue;
    out.set(key, { percent, at, playback: J.int(o.id), item: asItem(id, movie ? 'movie' : 'series', movie ?? showing), season, number, minutes: J.int((movie ?? episode)?.runtime) ?? J.int(showing?.runtime) });
  }
  return out;
}

const episodeBody = (key: string) => { const [, id, season, number] = key.split(':'); return { id: Number(id), season: Number(season), number: Number(number) }; };

async function sendPosition(apiKey: string, key: string, percent: number) {
  const progress = Math.round(percent * 100) / 100;
  if (key.startsWith('movie:')) return call(apiKey, '/v2/scrobble/pause', { min_progress: '100' }, { movie: { ids: { tmdb: Number(key.split(':')[1]) } }, progress, app_name: 'Watchtivo' });
  const e = episodeBody(key);
  return call(apiKey, '/v2/scrobble/pause', { min_progress: '100' }, { show: { ids: { tmdb: e.id }, season: { number: e.season, episode: { number: e.number } } }, progress, app_name: 'Watchtivo' });
}

/** Alles wat op MDBList als bekeken staat. */
async function fetchSeen(apiKey: string): Promise<Map<string, { item: TMDBItem; at: number }>> {
  const out = new Map<string, { item: TMDBItem; at: number }>();
  for (const json of await pages(apiKey, '/sync/watched', ['movies', 'shows', 'seasons', 'episodes'])) {
    for (const row of J.arr(json.movies)) {
      const o = J.obj(row);
      const movie = J.obj(o?.movie) ?? o;
      const id = tmdbOf(movie);
      if (id) out.set(`movie:${id}`, { item: asItem(id, 'movie', movie), at: Date.parse(J.str(o?.watched_at) ?? J.str(o?.last_watched_at) ?? '') || 0 });
    }
    for (const row of J.arr(json.episodes)) {
      const o = J.obj(row);
      const episode = J.obj(o?.episode);
      const showing = J.obj(episode?.show) ?? J.obj(o?.show);
      const id = tmdbOf(showing);
      const season = J.int(episode?.season) ?? J.int(o?.season);
      const number = J.int(episode?.number) ?? J.int(episode?.episode) ?? J.int(o?.number);
      if (id && season !== undefined && number) out.set(`episode:${id}:${season}:${number}`, { item: asItem(id, 'series', showing), at: Date.parse(J.str(o?.watched_at) ?? J.str(o?.last_watched_at) ?? '') || 0 });
    }
  }
  return out;
}

async function sendSeen(apiKey: string, keys: string[], when: (key: string) => number) {
  const stamp = (k: string) => new Date(when(k)).toISOString();
  for (let i = 0; i < keys.length; i += 100) {
    const part = keys.slice(i, i + 100);
    const movies = part.filter((k) => k.startsWith('movie:')).map((k) => ({ ids: { tmdb: Number(k.split(':')[1]) }, watched_at: stamp(k) }));
    const shows = new Map<number, Map<number, { number: number; watched_at: string }[]>>();
    for (const k of part) {
      if (!k.startsWith('episode:')) continue;
      const e = episodeBody(k);
      const seasons = shows.get(e.id) ?? new Map<number, { number: number; watched_at: string }[]>();
      seasons.set(e.season, [...(seasons.get(e.season) ?? []), { number: e.number, watched_at: stamp(k) }]);
      shows.set(e.id, seasons);
    }
    if (movies.length) await call(apiKey, '/sync/watched', {}, { movies });
    if (shows.size) await call(apiKey, '/sync/watched', {}, { shows: [...shows].map(([id, seasons]) => ({ ids: { tmdb: id }, seasons: [...seasons].map(([number, episodes]) => ({ number, episodes })) })) });
  }
}

/**
 * MDBList geeft Engelse titels, je playlist vaak Nederlandse. Titels die we niet herkennen zoeken we daarom op hun nummer op,
 * met de titel in jouw taal erbij. Per keer een aantal; de rest volgt de keer erna.
 */
const translated = new Map<string, TMDBItem>();
const TRANSLATE_PER_RUN = 60;
async function translate(items: [string, TMDBItem][]) {
  const list = items.filter(([k]) => !translated.has(k)).slice(0, TRANSLATE_PER_RUN);
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(async ([k, item]) => { const found = await TMDB.resolve(item.id, '', undefined, item.mediaType).catch(() => undefined); if (found) translated.set(k, found); }));
  }
}

let ids: Record<string, number> | undefined;
/** TMDB-nummer van een titel uit je playlist; zonder nummer alleen als de naam precies klopt. */
async function tmdbNumber(x: { id: string; title: string; year?: number; tmdbID?: number }, kind: 'movie' | 'series'): Promise<number | undefined> {
  if (x.tmdbID) return x.tmdbID;
  ids ??= JSON.parse((await AsyncStorage.getItem(IDS_KEY).catch(() => null)) ?? '{}') as Record<string, number>;
  if (ids[x.id]) return ids[x.id];
  const item = await TMDB.resolve(undefined, x.title, x.year, kind).catch(() => undefined);
  if (!item || ![item.title, item.originalTitle].some((t) => normalize(t) === normalize(x.title))) return undefined;
  ids[x.id] = item.id;
  AsyncStorage.setItem(IDS_KEY, JSON.stringify(ids)).catch(() => {});
  return item.id;
}

/** Draait mee zolang de app open is: bij het opstarten, na elke wijziging, als je terugkomt in de app en verder elke vijf minuten. */
export function MdbSync() {
  const { mdblistKey, activeProfileID, profiles } = useSettings();
  const library = useLibrary();
  const user = useUserData();
  const latest = useRef({ mdblistKey, activeProfileID, library, user });
  latest.current = { mdblistKey, activeProfileID, library, user };
  const running = useRef(false);
  const again = useRef(false);
  /** Er is iets veranderd dat nog niet bij MDBList staat */
  const dirty = useRef(false);
  const ready = !!mdblistKey && user.loadedProfile === activeProfileID && library.snapshot.loadedAt > 0;
  const single = profiles.length === 1;
  /** Laatste stand op MDBList en wanneer alles voor het laatst is nagelopen */
  const seenActivity = useRef<string>(undefined);
  const fullAt = useRef(0);
  const confirming = useRef(false);

  /** light: favorieten altijd, de rest alleen als er iets veranderd is */
  const run = async (light = false) => {
    const { mdblistKey: key, activeProfileID: profile, library: lib, user: data } = latest.current;
    if (!key || data.loadedProfile !== profile || !lib.snapshot.loadedAt) return;
    if (running.current) { again.current = true; return; }
    running.current = true;
    try {
      const saved = await load(profile);
      const wants = { on: saved.on ?? single, progress: saved.progress ?? saved.on ?? single, watched: saved.watched ?? saved.on ?? single };
      if (!wants.on && !wants.progress && !wants.watched) return;
      show({ busy: true });
      const started = Date.now();
      // Intussen van profiel gewisseld of ontkoppeld: niets meer doen
      const same = () => latest.current.activeProfileID === profile && latest.current.mdblistKey === key;
      const next: Saved = { ...saved };
      const movieOf = (item: TMDBItem) => { const other = translated.get(`movie:${item.id}`); return lib.matchMovie(item) ?? (other && lib.matchMovie(other)); };
      const seriesOf = (item: TMDBItem) => { const other = translated.get(`series:${item.id}`); return lib.matchSeries(item) ?? (other && lib.matchSeries(other)); };
      const own = (item: TMDBItem) => (item.mediaType === 'movie' ? movieOf(item) : seriesOf(item))?.id;
      const now = wants.progress || wants.watched ? await activity(key) : undefined;
      const rest = !light || dirty.current || !now || now !== seenActivity.current || Date.now() - fullAt.current > FULL;
      let sent = false;

      if (wants.on) {
        const local = new Map<string, string>();
        for (const [list, kind] of [[lib.movies, 'movie'], [lib.series, 'series']] as const) {
          const mine = list.filter((x) => data.favorites.has(x.id));
          for (let i = 0; i < mine.length; i += 4) {
            await Promise.all(mine.slice(i, i + 4).map(async (x) => { const n = await tmdbNumber(x, kind); if (n) local.set(`${kind}:${n}`, x.id); }));
          }
        }
        const remote = await fetchList(key);
        if (!same()) return;
        await translate([...remote].filter(([k, item]) => !local.has(k) && !saved.both[k] && !own(item)));
        if (!same()) return;
        next.missing = [...remote].filter(([k, item]) => !local.has(k) && !saved.both[k] && !own(item)).map(([, item]) => translated.get(`${item.mediaType}:${item.id}`)?.title ?? item.title).filter(Boolean);
        const plan = planSync({
          local, favorites: data.favorites, remote: new Set(remote.keys()), before: saved.both, sent: saved.sent, dropped: new Set(saved.dropped),
          find: (k) => own(remote.get(k)!),
        });
        if (plan.addRemote.length) await send(key, 'add', plan.addRemote);
        if (plan.removeRemote.length) await send(key, 'remove', plan.removeRemote);
        sent = plan.addRemote.length > 0 || plan.removeRemote.length > 0;
        if (!same()) return;
        // Nieuw gestuurde titels gelden pas als "staat aan beide kanten" als de lijst van MDBList ze de volgende keer laat zien
        next.both = plan.both;
        next.sent = plan.sent;
        next.dropped = plan.dropped;
        if (plan.addLocal.length || plan.removeLocal.length) latest.current.user.changeFavorites(plan.addLocal, plan.removeLocal);
        await save(profile, next);
      }

      if (rest && (wants.progress || wants.watched)) {
        // Bij elke titel waar je aan begonnen bent het nummer zoeken: films op zichzelf, afleveringen via hun serie
        const movies = new Map(lib.movies.map((m) => [m.id, m]));
        const series = new Map(lib.series.map((x) => [x.id, x]));
        const entries = Object.values(data.progress).filter((p) => p.kind !== 'live' && p.duration > 0).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 400);
        const keyOf = async (p: WatchProgress) => {
          if (p.kind === 'movie') { const m = movies.get(p.id); const n = m && (await tmdbNumber(m, 'movie')); return n ? `movie:${n}` : undefined; }
          const part = p.subtitle?.match(/S(\d+)\D+E(\d+)/);
          const x = p.seriesID ? series.get(p.seriesID) : undefined;
          const n = x && part ? await tmdbNumber(x, 'series') : undefined;
          return n && part ? `episode:${n}:${Number(part[1])}:${Number(part[2])}` : undefined;
        };
        const known = new Map<string, WatchProgress>();
        for (const p of entries) { const k = await keyOf(p); if (k && !known.has(k)) known.set(k, p); }
        // Afleveringen per serie één keer ophalen
        const lists = new Map<string, Promise<Episode[]>>();
        const episodesOf = (x: Series) => { let l = lists.get(x.id); if (!l) { l = latest.current.library.episodes(x).catch(() => []); lists.set(x.id, l); } return l; };

        if (wants.progress) {
          const local = new Map([...known].filter(([, p]) => p.position > 20 && !isFinished(p)).map(([k, p]) => [k, { percent: (p.position / p.duration) * 100, at: p.updatedAt }]));
          const remote = await fetchPlaying(key);
          if (!same()) return;
          const plan = planProgress(local, remote, new Set(saved.playing), saved.at ?? 0);
          const pulled: WatchProgress[] = [];
          const done = new Set<string>();
          for (const k of plan.pull.sort((a, b) => remote.get(b)!.at - remote.get(a)!.at).slice(0, 40)) {
            const r = remote.get(k)!;
            const mine = known.get(k);
            // Net afgekeken op dit toestel: dat is nieuwer dan wat MDBList nog weet
            if (mine && isFinished(mine) && mine.updatedAt >= r.at) { plan.clear.push(k); continue; }
            const entry = mine ? { ...mine } : await (async (): Promise<WatchProgress | undefined> => {
              if (r.item.mediaType === 'movie') {
                const m = movieOf(r.item);
                const minutes = r.minutes ?? (m ? (await TMDB.detailsOrUndefined(r.item))?.runtime : undefined);
                return m?.streamURL && minutes ? { id: m.id, kind: 'movie', title: m.title, imageURL: m.posterURL, streamURL: m.streamURL, position: 0, duration: minutes * 60, updatedAt: 0 } : undefined;
              }
              const x = seriesOf(r.item);
              const e = x ? (await episodesOf(x)).find((v) => v.season === r.season && v.number === r.number) : undefined;
              const seconds = e?.duration ?? (r.minutes ? r.minutes * 60 : undefined);
              return x && e?.streamURL && seconds ? { id: e.id, kind: 'series', title: x.title, subtitle: `S${e.season} · E${e.number}`, imageURL: e.imageURL ?? x.backdropURL ?? x.posterURL ?? tmdbBackdrop(r.item), streamURL: e.streamURL, seriesID: x.id, position: 0, duration: seconds, updatedAt: 0 } : undefined;
            })();
            if (!entry) continue;
            done.add(k);
            pulled.push({ ...entry, position: (r.percent / 100) * entry.duration, updatedAt: r.at || started });
          }
          const push = plan.push.sort((a, b) => local.get(b)!.at - local.get(a)!.at);
          for (const k of push.slice(0, 40)) await sendPosition(key, k, local.get(k)!.percent);
          for (const k of plan.clear) {
            const r = remote.get(k)!;
            // Staat de titel nu niet in je bibliotheek (map verborgen, playlist uit), dan heb je hem niet zelf weggehaald
            if (!own(r.item)) { done.add(k); continue; }
            const id = r.playback;
            if (id) await call(key, '/scrobble/clear', {}, { id });
          }
          if (!same()) return;
          if (pulled.length) latest.current.user.mergeProgress(pulled);
          next.playing = [...new Set([...local.keys(), ...done])].filter((k) => !push.slice(40).includes(k));
        }

        if (wants.watched) {
          const remote = await fetchSeen(key);
          if (!same()) return;
          const mine = new Set([...known].filter(([, p]) => data.watched.has(p.id)).map(([k]) => k));
          for (const m of lib.movies) if (data.watched.has(m.id)) { const n = await tmdbNumber(m, 'movie'); if (n) mine.add(`movie:${n}`); }
          const before = new Set(saved.seen);
          const plan = planWatched(mine, new Set(remote.keys()), before);
          if (plan.push.length) await sendSeen(key, plan.push, (k) => known.get(k)?.updatedAt ?? started);
          const seen = new Set([...before, ...mine]);
          const mark: string[] = [];
          const shows = new Set<number>();
          for (const k of plan.pull.sort((a, b) => remote.get(b)!.at - remote.get(a)!.at)) {
            const { item } = remote.get(k)!;
            if (item.mediaType === 'movie') { const m = movieOf(item); if (m) { mark.push(m.id); seen.add(k); } continue; }
            const x = seriesOf(item);
            if (!x || (!shows.has(item.id) && shows.size >= SERIES_PER_RUN)) continue; // de rest komt de volgende keer
            shows.add(item.id);
            const part = episodeBody(k);
            const e = (await episodesOf(x)).find((v) => v.season === part.season && v.number === part.number);
            if (e) { mark.push(e.id); seen.add(k); }
          }
          if (!same()) return;
          if (mark.length) latest.current.user.markWatchedAll(mark);
          next.seen = [...seen];
        }
      }

      // Tijdens het synchroniseren kan er een schakelaar zijn omgezet: die keuze blijft staan
      const { on, progress, watched } = await load(profile);
      if (!same()) return;
      await save(profile, { ...next, on, progress, watched, at: Date.now() });
      if (rest) { dirty.current = false; seenActivity.current = now; fullAt.current = Date.now(); }
      show({ at: Date.now(), error: undefined, missing: next.missing });
      // Net iets doorgegeven: even later nakijken of het er echt staat. Pas dan telt een wijziging op de website weer als nieuw
      if (sent && !confirming.current) { confirming.current = true; setTimeout(() => runRef.current(true), 12_000); } else confirming.current = false;
    } catch (e) {
      confirming.current = false;
      const text = e instanceof Error ? e.message : '';
      show({ error: /MDBList|sleutel/.test(text) ? text : 'Geen verbinding met MDBList' });
    } finally {
      running.current = false;
      show({ busy: false });
      if (again.current) { again.current = false; setTimeout(() => runRef.current(), 1500); }
    }
  };
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => { request = () => { runRef.current(); }; return () => { request = () => {}; }; }, []);
  useEffect(() => {
    let alive = true;
    load(activeProfileID).then((s) => { if (alive) show({ profile: activeProfileID, on: s.on ?? single, progress: s.progress ?? s.on ?? single, watched: s.watched ?? s.on ?? single, at: s.at, missing: s.missing, error: undefined }); });
    seenActivity.current = undefined; fullAt.current = 0;
    return () => { alive = false; };
  }, [activeProfileID, single, mdblistKey]);
  // Kort wachten, zodat een paar hartjes achter elkaar samen gaan
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => runRef.current(), 4000);
    return () => clearTimeout(t);
  }, [ready, activeProfileID, user.favorites]);
  // Tijdens het kijken wordt de positie elke 15 seconden bewaard: pas versturen als je gestopt bent
  useEffect(() => {
    if (!ready) return;
    dirty.current = true;
    const t = setTimeout(() => runRef.current(), 20_000);
    return () => clearTimeout(t);
  }, [ready, user.progress]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && (dirty.current || Date.now() - (status.at ?? 0) > RECENT)) runRef.current(true); });
    // iOS zet de app op de achtergrond stil: dan loopt de klok niet en wordt er bij terugkomst meteen gekeken
    const timer = setInterval(() => { if (AppState.currentState !== 'background') runRef.current(true); }, EVERY);
    return () => { sub.remove(); clearInterval(timer); };
  }, []);
  return null;
}
