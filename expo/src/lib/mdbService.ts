import { asItem, episodeBody, type RemotePosition, type RemoteSeen, type SyncService } from './sync';
import { SyncError } from './syncPlan';
import type { TMDBItem } from './types';
import { fetchWithTimeout, J, type Json } from './utils';

/** MDBList als dienst om mee te synchroniseren. auth = de sleutel van het account. */
const API = 'https://api.mdblist.com';

async function call(apiKey: string, path: string, params: Record<string, string> = {}, body?: object, /** Foutcodes die niet erg zijn */ fine: number[] = []): Promise<{ json: Json | unknown[]; headers: Headers }> {
  const res = await fetchWithTimeout(`${API}${path}?${new URLSearchParams({ apikey: apiKey, ...params }).toString()}`,
    body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      // Nooit een onthouden antwoord: anders lijkt een net gewijzigde lijst nog de oude
      : { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } }, 25000);
  if (fine.includes(res.status)) return { json: {}, headers: res.headers };
  if (!res.ok) throw new SyncError(res.status === 401 || res.status === 403 ? 'De sleutel werkt niet meer' : res.status === 429 ? 'Daglimiet van MDBList bereikt' : body ? 'Opslaan bij MDBList is niet gelukt' : 'MDBList geeft geen antwoord');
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
    if (Array.isArray(json) || !names.some((n) => Array.isArray(json[n]))) throw new SyncError('MDBList geeft geen antwoord');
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
    if (next === cursor) throw new SyncError('MDBList geeft geen antwoord');
    cursor = next;
  }
  return out;
}

const tmdbOf = (o?: Json) => J.int(J.obj(o?.ids)?.tmdb) ?? J.int(o?.tmdb_id);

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

/** Waar je op andere apparaten gebleven bent. */
async function fetchPlaying(apiKey: string): Promise<Map<string, RemotePosition>> {
  const { json } = await call(apiKey, '/sync/playback');
  const buckets = Array.isArray(json) ? [json] : ['playback', 'items', 'sessions', 'movies', 'episodes'].map((n) => json[n]).filter(Array.isArray);
  if (!buckets.length) throw new SyncError('MDBList geeft geen antwoord');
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

/** Film of aflevering, zoals MDBList hem bij kijken wil hebben */
const titleBody = (key: string) => {
  if (key.startsWith('movie:')) return { movie: { ids: { tmdb: Number(key.split(':')[1]) } } };
  const e = episodeBody(key);
  return { show: { ids: { tmdb: e.id }, season: { number: e.season, episode: { number: e.number } } } };
};

async function sendPosition(apiKey: string, key: string, percent: number) {
  return call(apiKey, '/v2/scrobble/pause', { min_progress: '100' }, { ...titleBody(key), progress: Math.round(percent * 100) / 100, app_name: 'Watchtivo' });
}

/** Alles wat op MDBList als bekeken staat. */
async function fetchSeen(apiKey: string): Promise<Map<string, RemoteSeen>> {
  const out = new Map<string, RemoteSeen>();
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

export const mdbService: SyncService = {
  name: 'MDBList',
  store: 'watchtivo.mdbSync',
  listName: 'watchlist',
  activity: (key) => activity(key),
  fetchList,
  async send(key, action, keys) { await send(key, action, keys); return keys; },
  fetchPlaying,
  quietPlaying: true,
  sendPosition: async (key, k, percent) => { await sendPosition(key, k, percent); },
  clearPosition: async (key, k, id) => { await call(key, '/scrobble/clear', {}, id ? { id } : titleBody(k), [404]); },
  fetchSeen,
  sendSeen,
};
