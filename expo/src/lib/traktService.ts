import { asItem, episodeBody, type RemotePosition, type RemoteSeen, type SyncService } from './sync';
import { SyncError } from './syncPlan';
import { traktCall } from './trakt';
import type { TMDBItem } from './types';
import { J, type Json } from './utils';

/** Trakt als dienst om mee te synchroniseren. link = de koppeling van dit profiel. */
const tmdbOf = (o?: Json) => J.int(J.obj(o?.ids)?.tmdb);
const LIMIT = 250;

/** Alle bladzijden. Gaat er onderweg iets mis, dan liever niets dan een halve lijst. */
async function pages(link: string, path: string, most = 80): Promise<Json[]> {
  const out: Json[] = [];
  for (let page = 1; page <= most; page++) {
    const { json, headers } = await traktCall(link, 'GET', `${path}?page=${page}&limit=${LIMIT}`);
    if (!Array.isArray(json)) throw new SyncError('Trakt geeft geen antwoord');
    for (const row of json) { const o = J.obj(row); if (o) out.push(o); }
    // Zonder bladzijden in het antwoord is dit alles
    if (!json.length || !headers.get('x-pagination-page')) return out;
    // Het totaal klopt niet overal; een volle bladzijde kan dus nog een vervolg hebben
    const size = Number(headers.get('x-pagination-limit')) || LIMIT;
    if (json.length < size && page >= (Number(headers.get('x-pagination-page-count')) || 1)) return out;
  }
  return out;
}

async function fetchList(link: string): Promise<Map<string, TMDBItem>> {
  const out = new Map<string, TMDBItem>();
  for (const [type, field, kind] of [['movies', 'movie', 'movie'], ['shows', 'show', 'series']] as const) {
    for (const row of await pages(link, `/sync/favorites/${type}/added/desc`)) {
      const o = J.obj(row[field]);
      const id = tmdbOf(o);
      if (id) out.set(`${kind}:${id}`, asItem(id, kind, o));
    }
  }
  return out;
}

/** Trakt heeft een maximum aan favorieten: stuur wat erbij past. */
async function send(link: string, action: 'add' | 'remove', keys: string[], size: number): Promise<string[]> {
  let list = keys;
  if (action === 'add') {
    const { json } = await traktCall(link, 'GET', '/users/settings');
    const most = J.int(J.obj(J.obj(J.obj(json)?.limits)?.favorites)?.item_count);
    if (most) list = keys.slice(0, Math.max(0, most - size));
  }
  const done: string[] = [];
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const pick = (kind: string) => part.filter((k) => k.startsWith(`${kind}:`)).map((k) => ({ ids: { tmdb: Number(k.split(':')[1]) } }));
    const movies = pick('movie');
    const shows = pick('series');
    const { status } = await traktCall(link, 'POST', `/sync/favorites${action === 'remove' ? '/remove' : ''}`, { ...(movies.length ? { movies } : {}), ...(shows.length ? { shows } : {}) }, [420]);
    if (status === 420) break;
    done.push(...part);
  }
  return done;
}

/** Haal je bij Trakt een serie uit Verder kijken, dan zet Trakt hem op deze lijst; de plek waar je was blijft er gewoon staan. */
const quit = new Map<string, Map<number, number>>();
async function fetchQuit(link: string): Promise<Map<number, number>> {
  try {
    const out = new Map<number, number>();
    for (const o of await pages(link, '/users/hidden/dropped')) { const id = tmdbOf(J.obj(o.show)); if (id) out.set(id, Date.parse(J.str(o.hidden_at) ?? '') || 0); }
    quit.set(link, out);
  } catch { /* dan de vorige lijst */ }
  return quit.get(link) ?? new Map();
}

async function fetchPlaying(link: string): Promise<Map<string, RemotePosition>> {
  const [rows, stopped] = await Promise.all([pages(link, '/sync/playback'), fetchQuit(link)]);
  const out = new Map<string, RemotePosition>();
  for (const o of rows) {
    const percent = J.num(o.progress);
    if (!percent || percent <= 0 || percent >= 100) continue;
    const movie = J.obj(o.movie);
    const showing = J.obj(o.show);
    const episode = J.obj(o.episode);
    const id = tmdbOf(movie ?? showing);
    const season = J.int(episode?.season);
    const number = J.int(episode?.number);
    if (!id || (!movie && (season === undefined || !number))) continue;
    const key = movie ? `movie:${id}` : `episode:${id}:${season}:${number}`;
    const at = Date.parse(J.str(o.paused_at) ?? '') || 0;
    if (!movie && (stopped.get(id) ?? -1) >= at) continue;
    const old = out.get(key);
    if (old && old.at >= at) continue;
    out.set(key, { percent, at, playback: J.int(o.id), item: asItem(id, movie ? 'movie' : 'series', movie ?? showing), season, number });
  }
  return out;
}

/** Trakt wil bij kijken het nummer van de aflevering zelf */
const found = new Map<string, Promise<number | undefined>>();
const once = (name: string, job: () => Promise<number | undefined>) => {
  let p = found.get(name);
  if (!p) { p = job().catch(() => { found.delete(name); return undefined; }); found.set(name, p); }
  return p;
};
async function episodeID(link: string, key: string): Promise<number | undefined> {
  const e = episodeBody(key);
  return once(key, async () => {
    const showID = await once(`show:${e.id}`, async () => {
      const { json } = await traktCall(link, 'GET', `/search/tmdb/${e.id}?type=show`);
      return J.int(J.obj(J.obj(J.obj(J.arr(json)[0])?.show)?.ids)?.trakt);
    });
    if (!showID) return undefined;
    const { json } = await traktCall(link, 'GET', `/shows/${showID}/seasons/${e.season}/episodes/${e.number}`, undefined, [404]);
    return J.int(J.obj(J.obj(json)?.ids)?.trakt);
  });
}

/** Doorgeven wat je kijkt: begonnen, op pauze of gestopt. Onder 1% en dubbele meldingen slaat Trakt over; dat is geen fout. */
export async function traktScrobble(link: string, action: 'start' | 'pause' | 'stop', key: string, percent: number) {
  const progress = Math.round(Math.max(0, Math.min(100, percent)) * 100) / 100;
  const skip = [404, 409, 422];
  if (key.startsWith('movie:')) { await traktCall(link, 'POST', `/scrobble/${action}`, { progress, movie: { ids: { tmdb: Number(key.split(':')[1]) } } }, skip); return; }
  const id = await episodeID(link, key);
  if (id) await traktCall(link, 'POST', `/scrobble/${action}`, { progress, episode: { ids: { trakt: id } } }, skip);
}
/** Vanaf 80% telt stoppen bij Trakt als bekeken; Watchtivo houdt een hogere grens aan en meldt dan een pauze. */
export const leaveAction = (percent: number, finished: boolean) => (finished || percent < 80 ? 'stop' : 'pause');

/** Je geschiedenis kan lang zijn: alleen opnieuw ophalen als er iets bij is gekomen */
let history: { link: string; stamp: string; seen: Map<string, RemoteSeen> } | undefined;
const watchedStamp = async (link: string) => {
  const j = J.obj((await traktCall(link, 'GET', '/sync/last_activities')).json);
  return `${J.str(J.obj(j?.movies)?.watched_at)}|${J.str(J.obj(j?.episodes)?.watched_at)}`;
};
async function fetchSeen(link: string): Promise<Map<string, RemoteSeen>> {
  const stamp = await watchedStamp(link);
  if (history?.link === link && history.stamp === stamp) return new Map(history.seen);
  const seen = new Map<string, RemoteSeen>();
  const add = (key: string, item: TMDBItem, row: Json) => { const at = Date.parse(J.str(row.watched_at) ?? '') || 0; const old = seen.get(key); if (!old || old.at < at) seen.set(key, { item, at }); };
  for (const row of await pages(link, '/sync/history/movies')) {
    const o = J.obj(row.movie);
    const id = tmdbOf(o);
    if (id) add(`movie:${id}`, asItem(id, 'movie', o), row);
  }
  for (const row of await pages(link, '/sync/history/episodes')) {
    const o = J.obj(row.show);
    const e = J.obj(row.episode);
    const id = tmdbOf(o);
    const season = J.int(e?.season);
    const number = J.int(e?.number);
    if (id && season !== undefined && number) add(`episode:${id}:${season}:${number}`, asItem(id, 'series', o), row);
  }
  history = { link, stamp, seen };
  return new Map(seen);
}

async function sendSeen(link: string, keys: string[], when: (key: string) => number) {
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
    await traktCall(link, 'POST', '/sync/history', {
      ...(movies.length ? { movies } : {}),
      ...(shows.size ? { shows: [...shows].map(([id, seasons]) => ({ ids: { tmdb: id }, seasons: [...seasons].map(([number, episodes]) => ({ number, episodes })) })) } : {}),
    });
  }
}

/** Titel die de speler nu live doorgeeft */
let now: string | undefined;
export const traktNow = { get: () => now, set: (key: string | undefined) => { now = key; } };

export const traktService: SyncService = {
  name: 'Trakt',
  store: 'watchtivo.traktSync',
  listName: 'favorieten',
  async activity(link) {
    const j = J.obj((await traktCall(link, 'GET', '/sync/last_activities')).json);
    const at = (group: string, field: string) => J.str(J.obj(j?.[group])?.[field]) ?? '';
    return [at('movies', 'watched_at'), at('movies', 'paused_at'), at('episodes', 'watched_at'), at('episodes', 'paused_at')].join('|');
  },
  fetchList, send, fetchPlaying, fetchSeen, sendSeen,
  sendPosition: (link, key, percent) => traktScrobble(link, leaveAction(percent, false), key, percent),
  quietPlaying: true,
  clearPosition: async (link, _key, id) => { if (id) await traktCall(link, 'DELETE', `/sync/playback/${id}`, undefined, [404]); },
  watching: (key) => key === now,
};
