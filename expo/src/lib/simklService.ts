import AsyncStorage from '@/lib/store';
import { simklLink } from './simkl';
import { asItem, episodeBody, type RemotePosition, type RemoteSeen, type SyncService } from './sync';
import { SyncError } from './syncPlan';
import { titleIDs } from './tmdb';
import { leaveAction } from './traktService';
import type { TMDBItem } from './types';
import { J, type Json } from './utils';

/**
 * Simkl als dienst om mee te synchroniseren. link = de koppeling van dit profiel.
 * Favorieten staan daar op "Plan to Watch": de echte favorietenlijst van Simkl is alleen voor betalende leden.
 */
const call = simklLink.call;

interface Entry { kind: 'movie' | 'series'; /** TMDB */ id: number; title: string; year?: number; status: string; /** Bekeken: "seizoen:aflevering" of, bij een film, "film" → wanneer */ seen: Record<string, number> }
/**
 * Wat er bij Simkl staat, op het nummer van Simkl. Dit wordt bewaard: Simkl wil dat apps alleen vragen wat er sinds de vorige keer
 * is veranderd, en sluit apps af die steeds alles ophalen.
 */
interface Shelf { link: string; stamp: string; removed: string; entries: Record<string, Entry> }
const shelfKey = (link: string) => `watchtivo.simklShelf.${link}`;
let shelf: Shelf | undefined;
let asked: { link: string; at: number; answer: Promise<Json> } | undefined;

/** Wanneer er bij Simkl voor het laatst iets is veranderd. Binnen één ronde maar één keer vragen. */
function activities(link: string): Promise<Json> {
  if (asked?.link === link && Date.now() - asked.at < 30_000) return asked.answer;
  const answer = call(link, 'GET', '/sync/activities').then(({ json }) => { const o = J.obj(json); if (!o) throw new SyncError('Simkl geeft geen antwoord'); return o; });
  asked = { link, at: Date.now(), answer };
  answer.catch(() => { asked = undefined; });
  return answer;
}
const removedStamp = (a: Json) => ['tv_shows', 'movies', 'anime'].map((k) => J.str(J.obj(a[k])?.removed_from_list) ?? '').join('|');
const time = (v: unknown) => Date.parse(J.str(v) ?? '') || 0;

function readEntry(row: Json, anime: boolean): [string, Entry] | undefined {
  const o = J.obj(row.movie) ?? J.obj(row.show) ?? J.obj(row.anime);
  const ids = J.obj(o?.ids);
  const number = J.int(ids?.simkl) ?? J.int(ids?.simkl_id);
  const id = J.int(ids?.tmdb);
  if (!o || !number || !id) return undefined;
  const status = J.str(row.status) ?? '';
  const kind = row.movie || (anime && J.str(row.anime_type) === 'movie') ? 'movie' : 'series';
  const seen: Entry['seen'] = {};
  if (kind === 'movie') { if (status === 'completed') seen.film = time(row.last_watched_at); }
  else {
    for (const s of J.arr(row.seasons)) for (const e of J.arr(J.obj(s)?.episodes)) {
      const episode = J.obj(e);
      const at = time(episode?.watched_at);
      // Anime telt bij Simkl anders; de telling van TheTVDB past bij die van je playlist
      const other = J.obj(episode?.tvdb);
      const season = J.int(other?.season) ?? J.int(J.obj(s)?.number);
      const part = J.int(other?.episode) ?? J.int(episode?.number);
      if (at && season !== undefined && part) seen[`${season}:${part}`] = at;
    }
  }
  // Van een afgebroken serie vult Simkl soms meer in dan je hebt gezien
  const count = J.int(row.watched_episodes_count);
  const sure = kind === 'movie' || status !== 'dropped' || count === undefined || Object.keys(seen).length <= count;
  return [String(number), { kind, id, title: J.str(o.title) ?? '', year: J.int(o.year), status, seen: sure ? seen : {} }];
}
function readAll(json: unknown): Record<string, Entry> {
  const o = J.obj(json);
  const out: Record<string, Entry> = {};
  for (const part of ['shows', 'movies', 'anime']) for (const row of J.arr(o?.[part])) { const e = J.obj(row) && readEntry(J.obj(row)!, part === 'anime'); if (e) out[e[0]] = e[1]; }
  return out;
}
/** Met afleveringen erbij, ook van series die je al uit hebt */
const FULL = 'extended=full,full_anime_seasons&episode_watched_at=yes&include_all_episodes=';
async function fetchItems(link: string, path: string, more = ''): Promise<Record<string, Entry>> {
  const first = await call(link, 'GET', `${path}?${FULL}yes${more}`, undefined, [400]);
  // Te veel in één keer: dan alleen wat er echt per aflevering is afgevinkt
  return readAll(first.status === 400 ? (await call(link, 'GET', `${path}?${FULL}original${more}`)).json : first.json);
}

let refreshing: { link: string; job: Promise<Shelf> } | undefined;
/** De stand bij Simkl, bijgewerkt met wat er veranderd is. */
function library(link: string): Promise<Shelf> {
  if (refreshing?.link === link) return refreshing.job;
  const job = (async () => {
    const now = await activities(link);
    const stamp = J.str(now.all) ?? '';
    const removed = removedStamp(now);
    const old = shelf?.link === link ? shelf : await AsyncStorage.getItem(shelfKey(link)).then((raw) => (raw ? (JSON.parse(raw) as Shelf) : undefined)).catch(() => undefined);
    if (old?.stamp === stamp && old.removed === removed) { shelf = old; return old; }
    let entries = { ...old?.entries };
    if (!old?.stamp) {
      entries = {};
      // Eén voor één, zoals Simkl vraagt. Een leeg account heeft nog geen tijdstip
      if (stamp) for (const type of ['shows', 'movies', 'anime']) entries = { ...entries, ...await fetchItems(link, `/sync/all-items/${type}`) };
    } else {
      entries = { ...entries, ...await fetchItems(link, '/sync/all-items', `&date_from=${encodeURIComponent(old.stamp)}`) };
      if (removed !== old.removed) {
        const { json } = await call(link, 'GET', '/sync/all-items?extended=simkl_ids_only');
        const o = J.obj(json) ?? {};
        const left = new Set(['shows', 'movies', 'anime'].flatMap((part) => J.arr(o[part]).map((row) => { const r = J.obj(row); const ids = J.obj((J.obj(r?.movie) ?? J.obj(r?.show) ?? J.obj(r?.anime) ?? r)?.ids); return String(J.int(ids?.simkl) ?? J.int(ids?.simkl_id) ?? ''); })));
        entries = Object.fromEntries(Object.entries(entries).filter(([k]) => left.has(k)));
      }
    }
    const next: Shelf = { link, stamp, removed, entries };
    shelf = next;
    AsyncStorage.setItem(shelfKey(link), JSON.stringify(next)).catch(() => {});
    return next;
  })().finally(() => { if (refreshing?.job === job) refreshing = undefined; });
  refreshing = { link, job };
  return job;
}
const keyOf = (e: Entry) => `${e.kind}:${e.id}`;
const itemOf = (e: Entry) => asItem(e.id, e.kind, { title: e.title, year: e.year });
/** Alles van één titel: anime staat bij Simkl per seizoen apart */
const entriesOf = (key: string) => Object.entries(shelf?.entries ?? {}).filter(([, e]) => keyOf(e) === key);

async function fetchList(link: string): Promise<Map<string, TMDBItem>> {
  const { entries } = await library(link);
  return new Map(Object.values(entries).filter((e) => e.status === 'plantowatch').map((e) => [keyOf(e), itemOf(e)]));
}

// MARK: Versturen

/** Hoe meer nummers Simkl krijgt, hoe zekerder hij de goede titel vindt */
const numbers = new Map<string, object>();
async function idsOf(key: string): Promise<object> {
  const [kind, id] = key.split(':');
  if (kind === 'movie') return { tmdb: Number(id) };
  const known = numbers.get(id);
  if (known) return known;
  const extra = await titleIDs(Number(id)).catch(() => undefined);
  const ids = { tmdb: Number(id), ...(extra?.imdb ? { imdb: extra.imdb } : {}), ...(extra?.tvdb ? { tvdb: extra.tvdb } : {}) };
  if (extra) numbers.set(id, ids);
  return ids;
}
const write = async (link: string, path: string, body: object, ok?: number[]) => { await call(link, 'POST', path, body, ok); asked = undefined; };
/** Kent Simkl een titel niet, dan niet blijven sturen */
const tries = new Map<string, number>();

async function send(link: string, action: 'add' | 'remove', keys: string[]): Promise<string[]> {
  const list = keys.filter((k) => {
    const own = entriesOf(k);
    // Weghalen wist bij Simkl ook wat je hebt gezien: dus alleen titels die daar nog helemaal niet gekeken zijn
    if (action === 'remove') return own.length > 0 && own.every(([, e]) => e.status === 'plantowatch' && !Object.keys(e.seen).length);
    const n = tries.get(k) ?? 0;
    tries.set(k, n + 1);
    return n < 2;
  });
  for (let i = 0; i < list.length; i += 200) {
    const movies: object[] = [];
    const shows: object[] = [];
    for (const k of list.slice(i, i + 200)) {
      const part = k.startsWith('movie:') ? movies : shows;
      if (action === 'add') part.push({ ids: await idsOf(k), to: 'plantowatch' });
      else for (const [simkl] of entriesOf(k)) part.push({ ids: { simkl: Number(simkl) } });
    }
    await write(link, action === 'add' ? '/sync/add-to-list' : '/sync/history/remove', { ...(movies.length ? { movies } : {}), ...(shows.length ? { shows } : {}) });
  }
  return keys;
}

async function sendSeen(link: string, keys: string[], when: (key: string) => number) {
  const stamp = (k: string) => new Date(when(k)).toISOString();
  for (let i = 0; i < keys.length; i += 400) {
    const movies: object[] = [];
    const shows = new Map<string, { ids: object; use_tvdb_anime_seasons: true; seasons: { number: number; episodes: object[] }[] }>();
    for (const k of keys.slice(i, i + 400)) {
      if (k.startsWith('movie:')) { movies.push({ ids: await idsOf(k), watched_at: stamp(k) }); continue; }
      const e = episodeBody(k);
      const show = shows.get(String(e.id)) ?? { ids: await idsOf(k), use_tvdb_anime_seasons: true, seasons: [] };
      shows.set(String(e.id), show);
      let season = show.seasons.find((s) => s.number === e.season);
      if (!season) { season = { number: e.season, episodes: [] }; show.seasons.push(season); }
      season.episodes.push({ number: e.number, watched_at: stamp(k) });
    }
    await write(link, '/sync/history', { ...(movies.length ? { movies } : {}), ...(shows.size ? { shows: [...shows.values()] } : {}) });
  }
}

/** Doorgeven wat je kijkt. 404: titel onbekend, 409: net al als bekeken gemeld. Dat zijn geen fouten. */
export async function simklScrobble(link: string, action: 'start' | 'pause' | 'stop', key: string, percent: number) {
  const progress = Math.round(Math.max(0, Math.min(100, percent)) * 100) / 100;
  const ids = await idsOf(key);
  const e = episodeBody(key);
  await write(link, `/scrobble/${action}`, key.startsWith('movie:') ? { progress, movie: { ids } } : { progress, show: { ids }, episode: { season: e.season, number: e.number } }, [404, 409, 422]);
}

// MARK: Ophalen

async function fetchPlaying(link: string): Promise<Map<string, RemotePosition>> {
  const { json } = await call(link, 'GET', '/sync/playback');
  // Een leeg antwoord betekent dat er niets op pauze staat
  if (json !== undefined && json !== null && !Array.isArray(json) && Object.keys(json).length) throw new SyncError('Simkl geeft geen antwoord');
  const out = new Map<string, RemotePosition>();
  for (const row of J.arr(json)) {
    const o = J.obj(row);
    const percent = J.num(o?.progress);
    if (!o || !percent || percent <= 0 || percent >= 100) continue;
    const movie = J.obj(o.movie);
    const title = movie ?? J.obj(o.show) ?? J.obj(o.anime);
    const episode = J.obj(o.episode);
    const id = J.int(J.obj(title?.ids)?.tmdb);
    const season = J.int(episode?.tvdb_season) ?? J.int(episode?.season);
    const number = J.int(episode?.tvdb_number) ?? J.int(episode?.number) ?? J.int(episode?.episode);
    if (!id || (!movie && (season === undefined || !number))) continue;
    const key = movie ? `movie:${id}` : `episode:${id}:${season}:${number}`;
    const at = time(o.paused_at);
    if ((out.get(key)?.at ?? -1) >= at) continue;
    out.set(key, { percent, at, playback: J.int(o.id), item: asItem(id, movie ? 'movie' : 'series', title), season, number });
  }
  return out;
}

async function fetchSeen(link: string): Promise<Map<string, RemoteSeen>> {
  const { entries } = await library(link);
  const out = new Map<string, RemoteSeen>();
  for (const e of Object.values(entries)) for (const [part, at] of Object.entries(e.seen)) out.set(e.kind === 'movie' ? keyOf(e) : `episode:${e.id}:${part}`, { item: itemOf(e), at });
  return out;
}

let now: string | undefined;
export const simklNow = { get: () => now, set: (key: string | undefined) => { now = key; } };

export const simklService: SyncService = {
  name: 'Simkl',
  store: 'watchtivo.simklSync',
  listName: 'lijst Plan to Watch',
  every: 15 * 60_000,
  onePerTitle: true,
  // Zonder abonnement bewaart Simkl een plek zeven dagen
  keeps: 7,
  async activity(link) { const a = await activities(link); return `${J.str(a.all)}|${removedStamp(a)}|${['tv_shows', 'movies', 'anime'].map((k) => J.str(J.obj(a[k])?.playback) ?? '').join('|')}`; },
  fetchList,
  elsewhere: (key) => { const e = entriesOf(key)[0]?.[1]; return e && itemOf(e); },
  send, fetchPlaying, fetchSeen, sendSeen,
  sendPosition: (link, key, percent) => simklScrobble(link, leaveAction(percent, false), key, percent),
  async clearPosition(link, _key, id) { if (id) await call(link, 'DELETE', `/sync/playback/${id}`, undefined, [404]); asked = undefined; },
  watching: (key) => key === now,
};
/** Bij ontkoppelen ook de bewaarde stand weg */
export function forgetShelf(link: string) {
  if (shelf?.link === link) shelf = undefined;
  asked = undefined;
  tries.clear();
  AsyncStorage.removeItem(shelfKey(link)).catch(() => {});
}
