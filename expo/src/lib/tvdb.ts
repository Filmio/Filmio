import AsyncStorage from '@/lib/store';
import { TVDB_KEY } from './keys';
import { getPrefs } from './prefs';
import { type SeasonEpisode, titleIDs } from './tmdb';
import { fetchWithTimeout, J, type Json } from './utils';

/**
 * Titels, beschrijvingen en beelden van afleveringen bij TheTVDB (Instellingen → Uiterlijk → Afleveringsgegevens).
 * Welke serie het is, zoekt TMDB uit; heeft TheTVDB iets niet, dan blijft dat van TMDB staan.
 * Gratis te gebruiken zolang de naam met een link in beeld staat bij de gegevens (zie de infopagina).
 */
export const tvdbReady = TVDB_KEY.length > 0;
const usesTVDB = () => tvdbReady && getPrefs().episodeSource === 'tvdb';

const API = 'https://api4.thetvdb.com/v4';
const TOKEN = 'watchtivo.tvdbToken';
/** Een toegangsbewijs is een maand geldig */
const TOKEN_AGE = 25 * 864e5;
/** Duurt het te lang, dan verder met wat TMDB heeft */
const PATIENCE = 8000;
const PER_PAGE = 500;
const LANGUAGES: Record<string, string> = { nl: 'nld', en: 'eng', de: 'deu', fr: 'fra', es: 'spa', it: 'ita', pt: 'por', tr: 'tur', pl: 'pol', ar: 'ara' };
const language = () => LANGUAGES[getPrefs().metaLang.slice(0, 2)] ?? 'eng';

let token: Promise<string> | undefined;
async function login(fresh: boolean): Promise<string> {
  if (!fresh) {
    const saved = JSON.parse((await AsyncStorage.getItem(TOKEN).catch(() => null)) ?? 'null') as { at: number; token: string } | null;
    if (saved && Date.now() - saved.at < TOKEN_AGE) return saved.token;
  }
  const res = await fetchWithTimeout(`${API}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apikey: TVDB_KEY }) }, 15000);
  const value = res.ok ? J.str(J.obj(((await res.json()) as Json).data)?.token) : undefined;
  if (!value) throw new Error(`TheTVDB: aanmelden lukt niet (HTTP ${res.status})`);
  AsyncStorage.setItem(TOKEN, JSON.stringify({ at: Date.now(), token: value })).catch(() => {});
  return value;
}
const access = (fresh = false) => {
  if (fresh || !token) {
    const next = login(fresh);
    token = next;
    // Mislukt: de volgende keer opnieuw proberen
    next.catch(() => { if (token === next) token = undefined; });
  }
  return token!;
};

async function get(path: string): Promise<unknown> {
  const ask = async (fresh: boolean) => fetchWithTimeout(API + path, { headers: { Accept: 'application/json', Authorization: `Bearer ${await access(fresh)}` } }, 20000);
  let res = await ask(false);
  if (res.status === 401) res = await ask(true);
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`TheTVDB-fout (HTTP ${res.status})`);
  return ((await res.json()) as Json).data;
}

/** Nummer van de serie bij TheTVDB; TMDB weet het meestal zelf, anders via IMDb */
async function seriesNumber(tmdbID: number): Promise<number | undefined> {
  const { tvdb, imdb } = await titleIDs(tmdbID);
  if (tvdb || !imdb) return tvdb;
  return J.arr(await get(`/search/remoteid/${encodeURIComponent(imdb)}`)).map((x) => J.int(J.obj(J.obj(x)?.series)?.id)).find((x) => !!x);
}

/** Alle afleveringen van een serie in de gekozen taal; onthouden zolang de app open is, een mislukte vraag niet */
const lists = new Map<string, Promise<Json[]>>();
function allEpisodes(tmdbID: number): Promise<Json[]> {
  const mine = language();
  const key = `${tmdbID}|${mine}`;
  const known = lists.get(key);
  if (known) return known;
  const task = (async () => {
    const id = await seriesNumber(tmdbID);
    const out: Json[] = [];
    for (let page = 0; id && page < 6; page++) {
      const data = J.obj(await get(`/series/${id}/episodes/default/${mine}?page=${page}`));
      const list = J.arr(data?.episodes ?? J.obj(data?.series)?.episodes).map((x) => J.obj(x)).filter((x): x is Json => !!x);
      out.push(...list);
      if (list.length < PER_PAGE) break;
    }
    return out;
  })();
  lists.set(key, task);
  task.catch(() => lists.delete(key));
  return task;
}

/** Sommige adressen staan er zonder domein */
const picture = (x: unknown) => { const s = J.str(x); return !s ? undefined : /^https?:/.test(s) ? s : `https://artworks.thetvdb.com${s.startsWith('/') ? '' : '/'}${s}`; };

/** Een seizoen aangevuld met TheTVDB, als dat de gekozen bron is. `final` = false: TheTVDB was niet bereikbaar, dus later opnieuw proberen. */
export async function withTVDB(tmdbID: number, season: number, base: SeasonEpisode[]): Promise<{ list: SeasonEpisode[]; final: boolean }> {
  if (!usesTVDB()) return { list: base, final: true };
  const all = await Promise.race([allEpisodes(tmdbID).catch(() => undefined), new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), PATIENCE); })]);
  if (!all) return { list: base, final: false };
  const found = new Map(all.filter((x) => J.int(x.seasonNumber) === season).map((x) => [J.int(x.number) ?? 0, x]));
  const before = new Map(base.map((e) => [e.number, e]));
  const numbers = [...new Set([...before.keys(), ...found.keys()])].filter((n) => n > 0).sort((a, b) => a - b);
  return {
    final: true,
    list: numbers.map((number) => {
      const x = found.get(number);
      const old = before.get(number);
      return {
        number, name: J.str(x?.name) ?? old?.name, overview: J.str(x?.overview) ?? old?.overview, stillURL: picture(x?.image) ?? old?.stillURL,
        airDate: J.str(x?.aired) ?? old?.airDate, runtime: J.int(x?.runtime) ?? old?.runtime,
      };
    }),
  };
}
