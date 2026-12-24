import AsyncStorage from '@/lib/store';
import { TVDB_KEY } from './keys';
import { getPrefs } from './prefs';
import { type SeasonEpisode, titleIDs } from './tmdb';
import type { TMDBItem } from './types';
import { fetchWithTimeout, J, type Json } from './utils';

/**
 * TheTVDB als bron voor posters, achtergronden, logo's, titels en beschrijvingen (Instellingen → Uiterlijk → Metadata-bron).
 * Welke film of serie het is, zoekt TMDB nog steeds uit; heeft TheTVDB iets niet, dan blijft dat van TMDB staan.
 * Gratis te gebruiken zolang de naam met een link in beeld staat bij de gegevens (zie de infopagina).
 */
export const tvdbReady = TVDB_KEY.length > 0;
export const usesTVDB = () => tvdbReady && getPrefs().posterSource === 'tvdb';

const API = 'https://api4.thetvdb.com/v4';
const TOKEN = 'watchtivo.tvdbToken';
/** Een toegangsbewijs is een maand geldig */
const TOKEN_AGE = 25 * 864e5;
const LANGUAGES: Record<string, string> = { nl: 'nld', en: 'eng', de: 'deu', fr: 'fra', es: 'spa', it: 'ita', pt: 'por', tr: 'tur', pl: 'pol', ar: 'ara' };
const language = () => LANGUAGES[getPrefs().metaLang.slice(0, 2)] ?? 'eng';
/** Soorten afbeeldingen bij TheTVDB */
const ART = { series: { poster: 2, backdrop: 3, logo: 23 }, movie: { poster: 14, backdrop: 15, logo: 25 } };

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

/** Ligt TheTVDB eruit, dan een poosje niets vragen: anders wacht elk plaatje opnieuw */
let downUntil = 0;
async function get(path: string): Promise<unknown> {
  if (Date.now() < downUntil) throw new Error('TheTVDB is even niet bereikbaar');
  try { return await request(path); } catch (e) { downUntil = Date.now() + 30_000; throw e; }
}
async function request(path: string): Promise<unknown> {
  const ask = async (fresh: boolean) => fetchWithTimeout(API + path, { headers: { Accept: 'application/json', Authorization: `Bearer ${await access(fresh)}` } }, 20000);
  let res = await ask(false);
  if (res.status === 401) res = await ask(true);
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`TheTVDB-fout (HTTP ${res.status})`);
  return ((await res.json()) as Json).data;
}

/** Onthoudt antwoorden zolang de app open is; een mislukte vraag niet. */
function remember<T>(make: (key: string) => Promise<T>) {
  const kept = new Map<string, Promise<T>>();
  const ask = (key: string) => {
    let found = kept.get(key);
    if (!found) {
      found = make(key);
      kept.set(key, found);
      found.catch(() => kept.delete(key));
    }
    return found;
  };
  return { ask, clear: () => kept.clear() };
}
/** Sommige adressen staan er zonder domein */
const picture = (x: unknown) => { const s = J.str(x); return !s ? undefined : /^https?:/.test(s) ? s : `https://artworks.thetvdb.com${s.startsWith('/') ? '' : '/'}${s}`; };
const keyOf = (item: Pick<TMDBItem, 'id' | 'mediaType'>) => `${item.mediaType}:${item.id}`;

/** Nummer en beste poster bij TheTVDB, van "movie:603" of "series:1399" */
const found = remember(async (key): Promise<{ id: number; poster?: string } | undefined> => {
  const [kind, id] = key.split(':') as ['movie' | 'series', string];
  const { tvdb, imdb } = await titleIDs(Number(id), kind);
  if (imdb) {
    for (const hit of J.arr(await get(`/search/remoteid/${encodeURIComponent(imdb)}`))) {
      const record = J.obj(J.obj(hit)?.[kind]);
      const number = J.int(record?.id);
      if (number) return { id: number, poster: picture(record?.image) };
    }
  }
  if (!tvdb || kind !== 'series') return undefined;
  const record = J.obj(await get(`/series/${tvdb}`));
  return record ? { id: tvdb, poster: picture(record.image) } : undefined;
});

interface Look { title?: string; overview?: string; poster?: string; backdrop?: string; logo?: string; cleanPoster?: string; backdrops: string[] }
const looks = remember(async (key): Promise<Look | undefined> => {
  const kind = key.split(':')[0] as 'movie' | 'series';
  const known = await found.ask(key);
  if (!known) return undefined;
  const record = J.obj(await get(`/${kind === 'movie' ? 'movies' : 'series'}/${known.id}/extended?meta=translations`));
  if (!record) return undefined;
  const mine = language();
  const translated = (list: unknown, field: string) => J.str(J.arr(list).map((x) => J.obj(x)).find((x) => J.str(x?.language) === mine && x?.isAlias !== true)?.[field]);
  const texts = J.obj(record.translations);
  const art = (type: number) => J.arr(record.artworks).map((x) => J.obj(x)).filter((x): x is Json => !!x && J.int(x.type) === type && !!J.str(x.image))
    .sort((a, b) => (J.num(b.score) ?? 0) - (J.num(a.score) ?? 0));
  const inLanguage = (list: Json[], ...wanted: (string | undefined)[]) => { for (const w of wanted) { const hit = list.find((x) => J.str(x.language) === w); if (hit) return picture(hit.image); } return undefined; };
  const types = ART[kind];
  const posters = art(types.poster);
  const backdrops = art(types.backdrop);
  const logos = art(types.logo);
  return {
    title: translated(texts?.nameTranslations, 'name'),
    overview: translated(texts?.overviewTranslations, 'overview'),
    poster: inLanguage(posters, mine) ?? known.poster ?? picture(posters[0]?.image),
    cleanPoster: picture(posters.find((x) => x.includesText === false)?.image),
    backdrop: picture((backdrops.find((x) => x.includesText !== true && !J.str(x.language)) ?? backdrops[0])?.image),
    logo: inLanguage(logos, mine, 'eng') ?? picture(logos[0]?.image),
    backdrops: backdrops.map((x) => picture(x.image)).filter((x): x is string => !!x).slice(0, 40),
  };
});
/** Duurt het te lang, dan verder met wat TMDB heeft */
const PATIENCE = 8000;
const lookOf = (item: Pick<TMDBItem, 'id' | 'mediaType'>) => Promise.race([looks.ask(keyOf(item)).catch(() => undefined), new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), PATIENCE); })]);

/** Poster van TheTVDB, voor in de rijen; geeft een fout als TheTVDB niet bereikbaar is */
export const tvdbPoster = async (item: TMDBItem) => (await found.ask(keyOf(item)))?.poster;

/** Dezelfde titel, met de teksten en beelden van TheTVDB als dat de gekozen bron is. */
export async function withTVDB<T extends TMDBItem | undefined>(item: T): Promise<T> {
  if (!item || item.source === 'tvdb' || !usesTVDB()) return item;
  const look = await lookOf(item);
  if (!look) return item;
  return { ...item, source: 'tvdb', title: look.title ?? item.title, overview: look.overview ?? item.overview, posterPath: look.poster ?? item.posterPath, backdropPath: look.backdrop ?? item.backdropPath };
}
/** Logo en beelden zonder titel */
export async function tvdbArt(item: Pick<TMDBItem, 'id' | 'mediaType'>) {
  const look = usesTVDB() ? await lookOf(item) : undefined;
  return look && { logoURL: look.logo, overview: look.overview, cleanPoster: look.cleanPoster, cleanBackdrop: look.backdrop };
}
export const tvdbBackdrops = async (id: number, mediaType: 'movie' | 'series') => (usesTVDB() ? (await lookOf({ id, mediaType }))?.backdrops ?? [] : []);

const episodeLists = remember(async (key): Promise<Json[]> => {
  const known = await found.ask(key);
  const out: Json[] = [];
  for (let page = 0; known && page < 6; page++) {
    const data = J.obj(await get(`/series/${known.id}/episodes/default/${language()}?page=${page}`));
    const list = J.arr(data?.episodes ?? J.obj(data?.series)?.episodes).map((x) => J.obj(x)).filter((x): x is Json => !!x);
    out.push(...list);
    if (list.length < 500) break;
  }
  return out;
});
/** Titels, beschrijvingen en beelden van een seizoen; wat TheTVDB niet heeft, blijft zoals het was. */
export async function withTVDBEpisodes(seriesID: number, season: number, base: SeasonEpisode[]): Promise<SeasonEpisode[]> {
  if (!usesTVDB()) return base;
  const list = (await episodeLists.ask(`series:${seriesID}`).catch(() => [])).filter((x) => J.int(x.seasonNumber) === season);
  if (!list.length) return base;
  const numbers = [...new Set([...base.map((e) => e.number), ...list.map((x) => J.int(x.number) ?? 0)])].filter((n) => n > 0).sort((a, b) => a - b);
  return numbers.map((number) => {
    const old = base.find((e) => e.number === number);
    const x = list.find((e) => J.int(e.number) === number);
    return {
      number, name: J.str(x?.name) ?? old?.name, overview: J.str(x?.overview) ?? old?.overview, stillURL: picture(x?.image) ?? old?.stillURL,
      airDate: old?.airDate ?? J.str(x?.aired), runtime: old?.runtime ?? J.int(x?.runtime),
    };
  });
}

export function clearTVDB() { looks.clear(); episodeLists.clear(); }
