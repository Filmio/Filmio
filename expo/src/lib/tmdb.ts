import AsyncStorage from '@/lib/store';
import type { MediaKind, Ratings, TMDBDetails, TMDBItem } from './types';
import { OMDB_KEY, TMDB_KEY } from './keys';
import { daily } from './dayCache';
import { getPrefs } from './prefs';
import { withTVDB } from './tvdb';
import { traktReviews } from './traktReviews';
import { fetchWithTimeout, J, type Json, tmdbImage, normalize } from './utils';

/** Taal van titels en beschrijvingen (Instellingen → Uiterlijk → Metadata-taal) */
const language = () => getPrefs().metaLang;
const REGION = 'NL';

const apiKey = TMDB_KEY;
let mdblistKey = '';
const detailCache = new Map<string, TMDBDetails>();
const trendingCache = new Map<string, { at: number; items: TMDBItem[] }>();
const ratingsCache = new Map<string, Ratings>();

export function setMdblistMetadataKey(key: string) { mdblistKey = key.trim(); }

export const hasTMDBKey = () => apiKey.length > 0;

/** Vragen die nu onderweg zijn: verschillende delen van de app vragen vaak tegelijk hetzelfde */
const underway = new Map<string, Promise<Json>>();
function get(path: string, params: Record<string, string> = {}): Promise<Json> {
  const key = `${path}?${new URLSearchParams(params).toString()}`;
  let answer = underway.get(key);
  if (!answer) {
    answer = request(path, params).finally(() => { underway.delete(key); });
    underway.set(key, answer);
  }
  return answer;
}

async function request(path: string, params: Record<string, string>): Promise<Json> {
  if (!apiKey) throw new Error('Er is geen TMDB API-sleutel ingesteld.');
  // Een v4 "Read Access Token" is veel langer dan een v3 API-sleutel.
  const bearer = apiKey.length > 60;
  const query = new URLSearchParams(params);
  if (!bearer) query.set('api_key', apiKey);
  const ask = () => fetchWithTimeout(`https://api.themoviedb.org/3${path}?${query.toString()}`, {
    headers: { Accept: 'application/json', ...(bearer ? { Authorization: `Bearer ${apiKey}` } : {}) },
  }, 20000);
  let res = await ask();
  // Te veel vragen tegelijk: even wachten en opnieuw, anders ontbreken er logo's en posters
  for (let i = 1; res.status === 429 && i <= 4; i++) {
    await new Promise((r) => setTimeout(r, Math.min(10, Number(res.headers.get('retry-after')) || i) * 1000 + Math.random() * 500));
    res = await ask();
  }
  if (!res.ok) throw new Error(res.status === 401 ? 'De TMDB API-sleutel is ongeldig.' : `TMDB-fout (HTTP ${res.status})`);
  return (await res.json()) as Json;
}

function parseTMDB(json: Json, kind?: 'movie' | 'series'): TMDBItem | undefined {
  const id = J.int(json.id);
  if (!id) return undefined;
  let type = kind;
  if (!type) {
    const mt = J.str(json.media_type);
    type = mt === 'movie' ? 'movie' : mt === 'tv' ? 'series' : undefined;
  }
  const title = J.str(json.title) ?? J.str(json.name);
  if (!type || !title) return undefined;
  return {
    id,
    mediaType: type,
    title,
    originalTitle: J.str(json.original_title) ?? J.str(json.original_name) ?? title,
    overview: J.str(json.overview) ?? '',
    posterPath: J.str(json.poster_path),
    backdropPath: J.str(json.backdrop_path),
    voteAverage: J.num(json.vote_average) ?? 0,
    votes: J.int(json.vote_count),
    popularity: J.num(json.popularity),
    releaseDate: J.str(json.release_date) ?? J.str(json.first_air_date),
    genreIDs: (Array.isArray(json.genre_ids) ? (json.genre_ids as unknown[]).map(Number) : J.arr(json.genres).map((g) => J.int(J.obj(g)?.id) ?? 0)).filter((n) => n > 0),
  };
}

const results = (json: Json, kind?: 'movie' | 'series') =>
  J.arr(json.results).map((r) => (J.obj(r) ? parseTMDB(r as Json, kind) : undefined)).filter((x): x is TMDBItem => !!x);

async function trending(kind: 'movie' | 'series'): Promise<TMDBItem[]> {
  const cached = trendingCache.get(kind);
  if (cached && Date.now() - cached.at < 3600_000) return cached.items;
  const path = kind === 'movie' ? '/trending/movie/week' : '/trending/tv/week';
  const pages = await Promise.all([1, 2].map((page) => get(path, { language: language(), page: String(page) })));
  const items = pages.flatMap((p) => results(p, kind));
  trendingCache.set(kind, { at: Date.now(), items });
  return items;
}

export const trendingOrEmpty = (kind: 'movie' | 'series') => trending(kind).catch(() => [] as TMDBItem[]);

async function details(item: TMDBItem): Promise<TMDBDetails> {
  const key = `${item.mediaType}-${item.id}`;
  const cached = detailCache.get(key);
  if (cached) return cached;
  const d = await daily(`details-${language()}-${key}`, () => askDetails(item), (x) => !incomplete.has(x));
  detailCache.set(key, d);
  return d;
}

/** Hiervan kon het logo niet worden opgehaald: niet bewaren, dan probeert de volgende keer het opnieuw */
const incomplete = new WeakSet<TMDBDetails>();
async function askDetails(item: TMDBItem): Promise<TMDBDetails> {
  const isMovie = item.mediaType === 'movie';
  const json = await get(isMovie ? `/movie/${item.id}` : `/tv/${item.id}`, {
    language: language(),
    append_to_response: isMovie ? 'release_dates,images,credits' : 'content_ratings,images,credits,external_ids',
    include_image_language: `${language().slice(0, 2)},en,null`,
  });

  const d: TMDBDetails = {
    genres: J.arr(json.genres).map((g) => J.str(J.obj(g)?.name)).filter((x): x is string => !!x),
    tagline: J.str(json.tagline),
    overview: J.str(json.overview),
    cast: J.arr(J.obj(json.credits)?.cast).map((c) => J.str(J.obj(c)?.name)).filter((x): x is string => !!x).slice(0, 8),
    logoURL: bestLogo(J.arr(J.obj(json.images)?.logos)),
    cleanPoster: tmdbImage(textless(J.arr(J.obj(json.images)?.posters)), 'w780'),
    cleanBackdrop: tmdbImage(textless(J.arr(J.obj(json.images)?.backdrops)), 'w1280'),
  };
  if (isMovie) {
    const runtime = J.int(json.runtime);
    d.runtime = runtime && runtime > 0 ? runtime : undefined;
    d.imdbID = J.str(json.imdb_id);
    d.certification = movieCertification(J.arr(J.obj(json.release_dates)?.results));
  } else {
    d.runtime = J.int(J.arr(json.episode_run_time)[0]);
    d.imdbID = J.str(J.obj(json.external_ids)?.imdb_id);
    d.certification = tvCertification(J.arr(J.obj(json.content_ratings)?.results));
    d.seasonCount = J.int(json.number_of_seasons);
  }
  if (!d.logoURL) {
    // Geen NL/EN-logo gevonden: probeer alle talen.
    try {
      const images = await get(isMovie ? `/movie/${item.id}/images` : `/tv/${item.id}/images`);
      d.logoURL = bestLogo(J.arr(images.logos));
    } catch {
      incomplete.add(d);
    }
  }
  return d;
}

export const detailsOrUndefined = (item: TMDBItem) => details(item).catch(() => undefined);

/** Beelden zonder taal hebben geen titel erop staan */
const textless = (list: unknown[]) => J.str(list.map((x) => J.obj(x)).find((x) => x && !J.str(x.iso_639_1))?.file_path);

function bestLogo(logos: unknown[]): string | undefined {
  const usable = logos.map((l) => J.obj(l)).filter((l): l is Json => !!l && !(J.str(l.file_path) ?? '.svg').endsWith('.svg'));
  const pick = usable.find((l) => J.str(l.iso_639_1) === language().slice(0, 2)) ?? usable.find((l) => J.str(l.iso_639_1) === 'en') ?? usable[0];
  return tmdbImage(J.str(pick?.file_path), 'w500');
}

function movieCertification(list: unknown[]): string | undefined {
  for (const country of [REGION, 'US']) {
    const entry = list.map((x) => J.obj(x)).find((x) => J.str(x?.iso_3166_1) === country);
    const cert = J.arr(entry?.release_dates).map((r) => J.str(J.obj(r)?.certification)).find((c) => !!c);
    if (cert) return cert;
  }
  return undefined;
}

function tvCertification(list: unknown[]): string | undefined {
  for (const country of [REGION, 'US']) {
    const entry = list.map((x) => J.obj(x)).find((x) => J.str(x?.iso_3166_1) === country);
    const rating = J.str(entry?.rating);
    if (rating) return rating;
  }
  return undefined;
}

/** Poster, titel, genre en dienst van dezelfde titel worden apart gevraagd; één keer opzoeken is genoeg */
const lookups = new Map<string, Promise<TMDBItem | undefined>>();
const MAX_LOOKUPS = 5000;

/** Zoek het TMDB-item bij een playlist-titel; undefined als TMDB hem niet kent. Geeft een fout als het opzoeken niet lukt. */
export function lookUp(id: number | undefined, title: string, year: number | undefined, kind: MediaKind): Promise<TMDBItem | undefined> {
  if (!apiKey || kind === 'live') return Promise.resolve(undefined);
  const key = `${kind}|${id ?? ''}|${title}|${year ?? ''}|${language()}`;
  let found = lookups.get(key);
  if (!found) {
    found = findItem(id, title, year, kind);
    if (lookups.size >= MAX_LOOKUPS) lookups.clear();
    lookups.set(key, found);
    // Geen verbinding: de volgende keer opnieuw
    found.catch(() => { lookups.delete(key); });
  }
  return found;
}
export const resolve = (id: number | undefined, title: string, year: number | undefined, kind: MediaKind) => lookUp(id, title, year, kind).catch(() => undefined);

async function findItem(id: number | undefined, title: string, year: number | undefined, kind: MediaKind): Promise<TMDBItem | undefined> {
  const type = kind === 'movie' ? 'movie' : 'tv';
  const mt = kind === 'movie' ? 'movie' : 'series';
  if (id) {
    try {
      const item = parseTMDB(await get(`/${type}/${id}`, { language: language() }), mt);
      if (item) return item;
    } catch {
      // val terug op zoeken
    }
  }
  if (!title) return undefined;
  const params: Record<string, string> = { language: language(), query: title };
  if (year) params[kind === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = String(year);
  const first = results(await get(`/search/${type}`, params), mt)[0];
  if (first) return first;
  return year ? lookUp(undefined, title, undefined, kind) : undefined;
}

/** Films en series die zo heten, ook als ze in geen enkele playlist staan. */
export async function searchTitles(query: string): Promise<TMDBItem[]> {
  const [movies, series] = await Promise.all((['movie', 'tv'] as const).map((t) => get(`/search/${t}`, { language: language(), query }).then((x) => results(x, t === 'movie' ? 'movie' : 'series'), () => [])));
  return [...movies, ...series];
}

const programmeImages = new Map<string, Promise<string | undefined>>();
/**
 * Beeld bij een programma uit de tv-gids. Gidsen zetten vaak iets extra's bij de titel ("LIVE:", "(R)", een aflevering);
 * dat gaat er eerst af. De gevonden titel moet wel kloppen, anders staat er een verkeerde serie of film bij.
 */
export function programmeImage(title: string): Promise<string | undefined> {
  const clean = title.replace(/^\s*(live|nieuw|herhaling)\s*[:\-–]\s*/i, '').replace(/[[(][^\])]*[\])]/g, ' ').replace(/\b(s\d+\s*[·:]?\s*e\d+|afl(evering|\.)?\s*\d+|seizoen\s*\d+)\b.*$/i, '').replace(/\s+/g, ' ').trim();
  const names = [...new Set([clean, clean.split(/\s+[-–|]\s+|:\s+/)[0]])].filter((n) => normalize(n).length > 2);
  const key = names.join('|');
  let found = programmeImages.get(key);
  if (!found) {
    found = (async () => {
      for (const name of names) {
        const wanted = normalize(name);
        const list = results(await get('/search/multi', { language: language(), query: name })).slice(0, 8);
        const same = (t: string) => { const k = normalize(t); return k === wanted || (Math.min(k.length, wanted.length) >= 6 && (k.startsWith(wanted) || wanted.startsWith(k)) && Math.min(k.length, wanted.length) / Math.max(k.length, wanted.length) > 0.6); };
        const hit = list.find((i) => i.backdropPath && [i.title, i.originalTitle].some((t) => normalize(t) === wanted)) ?? list.find((i) => i.backdropPath && (same(i.title) || same(i.originalTitle)));
        if (hit) return tmdbImage(hit.backdropPath, 'w780');
      }
      return undefined;
    })().catch(() => { programmeImages.delete(key); return undefined; });
    programmeImages.set(key, found);
  }
  return found;
}

/** IMDb, Rotten Tomatoes en Popcorn via MDBList. */
const RATINGS_KEY = 'watchtivo.ratings.v2';
let storedRatings: Record<string, { at: number; r: Ratings }> | undefined;
async function loadStoredRatings() {
  if (!storedRatings) {
    try { storedRatings = JSON.parse((await AsyncStorage.getItem(RATINGS_KEY)) ?? '{}'); } catch { storedRatings = {}; }
  }
  return storedRatings!;
}

async function mdblistRatings(tmdbID: number, kind: 'movie' | 'series'): Promise<Ratings | undefined> {
  if (!mdblistKey) return undefined;
  try {
    const type = kind === 'movie' ? 'movie' : 'show';
    const res = await fetchWithTimeout(`https://api.mdblist.com/tmdb/${type}/${tmdbID}?apikey=${encodeURIComponent(mdblistKey)}`, {}, 15000);
    if (!res.ok) return undefined;
    const json = (await res.json()) as Json;
    const r: Ratings = {};
    for (const entry of J.arr(json.ratings)) {
      const o = J.obj(entry);
      const value = J.num(o?.value);
      if (!value || value <= 0) continue;
      switch (J.str(o?.source)) {
        case 'imdb': r.imdb = value; break;
        case 'tomatoes': r.rottenTomatoes = Math.round(value); break;
        case 'popcorn': case 'tomatoesaudience': r.popcorn = Math.round(value); break;
        case 'metacritic': r.metacritic = Math.round(value); break;
        case 'letterboxd': r.letterboxd = value; break;
        case 'trakt': r.trakt = Math.round(value); break;
      }
    }
    return r;
  } catch {
    return undefined;
  }
}

/** Nummers van een serie bij IMDb en TheTVDB */
export async function titleIDs(tmdbID: number) {
  const ids = await get(`/tv/${tmdbID}/external_ids`);
  return { imdb: J.str(ids.imdb_id), tvdb: J.int(ids.tvdb_id) };
}
export const seriesIMDb = async (tmdbID: number) => (await titleIDs(tmdbID)).imdb;

/** IMDb- en Rotten Tomatoes-score via OMDb (op basis van het IMDb-id uit TMDB). */
async function omdbRatings(tmdbID: number, kind: 'movie' | 'series'): Promise<Ratings | undefined> {
  if (!OMDB_KEY) return undefined;
  try {
    const ids = await get(`/${kind === 'movie' ? 'movie' : 'tv'}/${tmdbID}/external_ids`);
    const imdbID = J.str(ids.imdb_id);
    if (!imdbID) return {}; // geen IMDb-pagina: dan is er ook geen score
    const res = await fetchWithTimeout(`https://www.omdbapi.com/?i=${encodeURIComponent(imdbID)}&apikey=${encodeURIComponent(OMDB_KEY)}`, {}, 15000);
    if (!res.ok) return undefined;
    const json = (await res.json()) as Json;
    if (J.str(json.Response) === 'False') return /not found|incorrect imdb/i.test(J.str(json.Error) ?? '') ? {} : undefined;
    const r: Ratings = {};
    const imdb = Number.parseFloat(J.str(json.imdbRating) ?? '');
    if (imdb > 0) r.imdb = imdb;
    for (const entry of J.arr(json.Ratings)) {
      const o = J.obj(entry);
      if (J.str(o?.Source) === 'Rotten Tomatoes') {
        const pct = Number.parseInt(J.str(o?.Value) ?? '', 10);
        if (pct > 0) r.rottenTomatoes = pct;
      }
      else if (J.str(o?.Source) === 'Metacritic') r.metacritic = Number.parseInt(J.str(o?.Value) ?? '', 10) || undefined;
    }
    return r;
  } catch {
    return undefined;
  }
}

/** Na het koppelen van MDBList opnieuw ophalen, zodat de extra scores meteen meedoen. */
export function forgetRatings() {
  ratingsCache.clear();
  storedRatings = {};
  AsyncStorage.removeItem(RATINGS_KEY).catch(() => {});
}

export async function extraRatings(tmdbID: number, kind: MediaKind): Promise<Ratings | undefined> {
  if (kind === 'live') return undefined;
  const key = `${kind}-${tmdbID}`;
  const cached = ratingsCache.get(key);
  if (cached) return cached;
  // Bewaarde scores gebruiken, zodat de bronnen niet steeds opnieuw worden gevraagd. Ontbreekt er nog een, dan korter bewaren.
  const stored = await loadStoredRatings();
  const hit = stored[key];
  if (hit && Date.now() - hit.at < (hit.r.imdb && hit.r.rottenTomatoes ? 3 * 864e5 : 12 * 36e5)) { ratingsCache.set(key, hit.r); return hit.r; }
  // MDBList gaat voor; OMDb vult alleen aan wat ontbreekt (die staat maar een beperkt aantal vragen per dag toe)
  const mdb = await mdblistRatings(tmdbID, kind);
  const omdb = mdb?.imdb && mdb.rottenTomatoes && mdb.metacritic ? {} : await omdbRatings(tmdbID, kind);
  if (!mdb && !omdb) return hit?.r;
  const r: Ratings = clean({ ...clean(omdb ?? {}), ...clean(mdb ?? {}) });
  // Gaf een van de bronnen geen antwoord, dan niet bewaren: de volgende keer opnieuw proberen
  if (!omdb || (mdblistKey && !mdb)) return { ...hit?.r, ...r };
  ratingsCache.set(key, r);
  stored[key] = { at: Date.now(), r };
  AsyncStorage.setItem(RATINGS_KEY, JSON.stringify(stored)).catch(() => {});
  return r;
}
const clean = (r: Ratings): Ratings => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined));

export function mergeRatings(base: Ratings, extra?: Ratings): Ratings {
  if (!extra) return base;
  return {
    imdb: extra.imdb ?? base.imdb,
    tmdb: base.tmdb ?? extra.tmdb,
    rottenTomatoes: extra.rottenTomatoes ?? base.rottenTomatoes,
    popcorn: extra.popcorn ?? base.popcorn,
    metacritic: extra.metacritic ?? base.metacritic,
    letterboxd: extra.letterboxd ?? base.letterboxd,
    trakt: extra.trakt ?? base.trakt,
  };
}

// MARK: - Volledige details voor de infopagina

interface CastMember { id: number; name: string; character?: string; photoURL?: string }
export interface Trailer { key: string; /** Taal volgens TMDB */ language?: string; name: string; /** Van de maker zelf */ official: boolean; label: string; thumbnailURL: string; url: string }
/** Minstens dit cijfer (van de 10), en genoeg tekst om iets te vertellen */
const GOOD = 7;
const LONG_ENOUGH = 120;
/**
 * Alleen goede recensies: een hoog cijfer en een echt verhaal. Reclame met links, spoilers en geschreeuw vallen af.
 * unrated = ook zonder cijfer: bij Trakt geeft niet iedereen er een, maar daar staan de best gevonden recensies al voorop.
 */
function bestReviews(list: ReviewItem[], unrated = false): ReviewItem[] {
  const authors = new Set<string>();
  return list.filter((r) => {
    if ((r.rating || (unrated ? GOOD : 0)) < GOOD || r.content.length < LONG_ENOUGH || authors.has(r.author)) return false;
    if (/https?:|www\.|\.com\b/i.test(r.content) || /(?<!no |non-?|without )spoilers?(?![- ]free)/i.test(r.content)) return false;
    const letters = r.content.replace(/[^a-z]/gi, '');
    if (letters.replace(/[^A-Z]/g, '').length > letters.length * 0.4) return false;
    authors.add(r.author);
    return true;
  }).slice(0, 10);
}

/** Talen voor trailers: eerst die van het geluid, dan die van de ondertiteling (Instellingen → Speler), en anders Engels */
function trailerLanguages(): string[] {
  const { audioLang, subtitleLang, subtitles, metaLang } = getPrefs();
  const text = subtitles === 'off' ? '' : subtitleLang;
  return [...new Set([audioLang || text || metaLang.slice(0, 2), text, 'en'].filter(Boolean))];
}
/** De drie beste trailers: eerst je eigen taal, dan officiële. Is er geen enkele trailer, dan een teaser. */
function bestTrailers(list: (Trailer & { type: string })[], languages: string[]): Trailer[] {
  const spoken = getPrefs().audioLang;
  const rank = (t: Trailer) => {
    const at = languages.indexOf(t.language ?? '');
    // Van dezelfde trailer is er vaak een ingesproken en een ondertitelde versie
    const dubbed = /gesproken|nasynchroni|dubbed|synchro|doblad|\bvf\b/i.test(t.name), subbed = /ondertitel|subtit|untertitel|\bvost/i.test(t.name);
    const version = t.language === spoken ? (dubbed ? 0 : subbed ? 2 : 1) : dubbed ? 2 : subbed ? 0 : 1;
    return (at < 0 ? languages.length : at) * 100 + version * 10 + (t.official ? 0 : 2) + (/offici[ae]l|offici[eë]le/i.test(t.name) ? 0 : 1);
  };
  const of = (type: string) => list.filter((v) => v.type === type).sort((a, b) => rank(a) - rank(b));
  const trailers = of('Trailer');
  return trailers.length ? trailers.slice(0, 3) : of('Teaser').slice(0, 1);
}

interface ReviewItem { id: string; author: string; date?: string; rating?: number; content: string }
interface InfoRow { label: string; value: string; column: 0 | 1 }

export interface FullDetails {
  trailers: Trailer[];
  cast: CastMember[];
  collection?: { name: string; parts: TMDBItem[] };
  related: TMDBItem[];
  reviews: ReviewItem[];
  info: InfoRow[];
  tmdbURL: string;
}

const fullCache = new Map<string, FullDetails>();

const LANGUAGES: Record<string, string> = {
  en: 'Engels', nl: 'Nederlands', fr: 'Frans', de: 'Duits', es: 'Spaans', it: 'Italiaans', ja: 'Japans', ko: 'Koreaans',
  zh: 'Chinees', cn: 'Chinees', hi: 'Hindi', tr: 'Turks', pt: 'Portugees', ru: 'Russisch', sv: 'Zweeds', da: 'Deens',
  no: 'Noors', nb: 'Noors', pl: 'Pools', ar: 'Arabisch', th: 'Thais', fi: 'Fins', he: 'Hebreeuws', te: 'Telugu', ta: 'Tamil',
};
const COUNTRIES: Record<string, string> = {
  US: 'Verenigde Staten', GB: 'Verenigd Koninkrijk', NL: 'Nederland', BE: 'België', DE: 'Duitsland', FR: 'Frankrijk',
  CA: 'Canada', AU: 'Australië', ES: 'Spanje', IT: 'Italië', JP: 'Japan', KR: 'Zuid-Korea', IN: 'India', TR: 'Turkije',
  MX: 'Mexico', NZ: 'Nieuw-Zeeland', IE: 'Ierland', CN: 'China', SE: 'Zweden', DK: 'Denemarken', NO: 'Noorwegen',
  BR: 'Brazilië', ZA: 'Zuid-Afrika', HK: 'Hongkong', AT: 'Oostenrijk', CH: 'Zwitserland', PL: 'Polen', FI: 'Finland',
};
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

export function formatDate(iso?: string): string | undefined {
  if (!iso || iso.length < 10) return undefined;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return undefined;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const formatMoney = (n: number) => `US$ ${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

export async function fullDetails(item: TMDBItem): Promise<FullDetails | undefined> {
  const spoken = trailerLanguages();
  const key = `${item.mediaType}-${item.id}-${spoken}`;
  const cached = fullCache.get(key);
  if (cached) return cached;
  const isMovie = item.mediaType === 'movie';
  const type = isMovie ? 'movie' : 'tv';
  try {
    const [json, reviewsJson, videosEn, fromTrakt] = await Promise.all([
      get(`/${type}/${item.id}`, {
        language: language(),
        append_to_response: isMovie ? 'videos,credits,recommendations,similar' : 'videos,aggregate_credits,credits,recommendations,similar',
        include_video_language: `${spoken.join()},null`,
      }),
      get(`/${type}/${item.id}/reviews`).catch(() => ({} as Json)),
      get(`/${type}/${item.id}/videos`).catch(() => ({} as Json)),
      traktReviews(item.mediaType, item.id),
    ]);

    const videoList = [...J.arr(J.obj(json.videos)?.results), ...J.arr(videosEn.results)];
    const seenVideo = new Set<string>();
    const found: (Trailer & { type: string })[] = [];
    for (const v of videoList) {
      const o = J.obj(v);
      const vkey = J.str(o?.key);
      if (!o || !vkey || J.str(o.site) !== 'YouTube' || seenVideo.has(vkey)) continue;
      seenVideo.add(vkey);
      found.push({
        official: o.official === true, label: o.type === 'Teaser' ? 'Teaser' : o.official === true ? 'Officiële trailer' : 'Trailer',
        language: J.str(o.iso_639_1), key: vkey, name: J.str(o.name) ?? 'Trailer', type: J.str(o.type) ?? '',
        thumbnailURL: `https://i.ytimg.com/vi/${vkey}/hqdefault.jpg`, url: `https://www.youtube.com/watch?v=${vkey}`,
      });
    }

    const credits = J.obj(isMovie ? json.credits : json.aggregate_credits ?? json.credits);
    const cast: CastMember[] = J.arr(credits?.cast).slice(0, 20).map((c) => {
      const o = J.obj(c) ?? {};
      const roles = J.arr(o.roles);
      return {
        id: J.int(o.id) ?? 0,
        name: J.str(o.name) ?? '',
        character: J.str(o.character) ?? J.str(J.obj(roles[0])?.character),
        photoURL: tmdbImage(J.str(o.profile_path), 'w185'),
      };
    }).filter((c) => c.name);

    const related = uniqueItems([...results(J.obj(json.recommendations) ?? {}, item.mediaType), ...results(J.obj(json.similar) ?? {}, item.mediaType)]);

    let collection: FullDetails['collection'];
    const coll = J.obj(json.belongs_to_collection);
    const collID = J.int(coll?.id);
    if (collID) {
      try {
        const c = await get(`/collection/${collID}`, { language: language() });
        const parts = J.arr(c.parts).map((p) => (J.obj(p) ? parseTMDB(p as Json, 'movie') : undefined)).filter((x): x is TMDBItem => !!x)
          .sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''));
        collection = { name: J.str(c.name) ?? J.str(coll?.name) ?? 'Collectie', parts };
      } catch {
        // geen collectie
      }
    }

    const plain = (text: string) => text.replace(/\*\*|__|<[^>]+>|:[a-z_]+:/g, '').replace(/\s+/g, ' ').trim();
    // De recensies van Trakt; heeft Trakt er geen, dan die van TMDB
    const trakt = bestReviews(fromTrakt.map(({ created, ...r }) => ({ ...r, rating: r.rating || undefined, date: formatDate(created), content: plain(r.content) })), true);
    const reviews: ReviewItem[] = trakt.length ? trakt : bestReviews(J.arr(reviewsJson.results).map((r) => {
      const o = J.obj(r) ?? {};
      const details = J.obj(o.author_details);
      return {
        id: J.str(o.id) ?? Math.random().toString(36),
        author: J.str(details?.username) ?? J.str(o.author) ?? 'Anoniem',
        date: formatDate(J.str(o.created_at)),
        rating: J.num(details?.rating),
        content: plain(J.str(o.content) ?? ''),
      };
    }));

    const info: InfoRow[] = [{ label: 'Bron', value: 'Stream', column: 0 }];
    const add = (label: string, value: string | undefined, column: 0 | 1) => { if (value) info.push({ label, value, column }); };
    add('Genres', J.arr(json.genres).map((g) => J.str(J.obj(g)?.name)).filter(Boolean).join(', '), 0);
    const countries = J.arr(json.production_countries).map((c) => {
      const o = J.obj(c);
      const code = J.str(o?.iso_3166_1) ?? '';
      return COUNTRIES[code] ?? J.str(o?.name);
    }).filter(Boolean).join(', ');
    const original = J.str(json.original_language);
    const crew = J.arr(credits?.crew ?? J.obj(json.credits)?.crew).map((c) => J.obj(c) ?? {});
    const crewNames = (jobs: string[]) => [...new Set(crew.filter((c) => {
      const job = J.str(c.job) ?? J.str(J.obj(J.arr(c.jobs)[0])?.job) ?? '';
      return jobs.includes(job);
    }).map((c) => J.str(c.name)).filter((n): n is string => !!n))].slice(0, 4).join(', ');

    add('Productielanden', countries, 1);
    if (isMovie) {
      add('Releasedatum', formatDate(J.str(json.release_date)), 0);
      const runtime = J.int(json.runtime);
      add('Speelduur', runtime ? (runtime >= 60 ? `${Math.floor(runtime / 60)} u ${runtime % 60} min` : `${runtime} min`) : undefined, 0);
      add('Oorspronkelijke taal', original ? LANGUAGES[original] ?? original.toUpperCase() : undefined, 0);
      add('Regie', crewNames(['Director']), 1);
      add('Scenario', crewNames(['Screenplay', 'Writer']), 1);
      add('Productie', crewNames(['Producer']), 1);
      const budget = J.int(json.budget);
      add('Budget', budget && budget > 0 ? formatMoney(budget) : undefined, 1);
    } else {
      add('Eerste uitzending', formatDate(J.str(json.first_air_date)), 0);
      add('Oorspronkelijke taal', original ? LANGUAGES[original] ?? original.toUpperCase() : undefined, 0);
      add('Makers', J.arr(json.created_by).map((c) => J.str(J.obj(c)?.name)).filter(Boolean).join(', '), 1);
      add('Tv-netwerk', J.arr(json.networks).map((n) => J.str(J.obj(n)?.name)).filter(Boolean).join(', '), 1);
    }

    const full: FullDetails = {
      trailers: bestTrailers(found, spoken), cast, collection, related, reviews, info,
      tmdbURL: `https://www.themoviedb.org/${type}/${item.id}`,
    };
    fullCache.set(key, full);
    return full;
  } catch {
    return undefined;
  }
}

function uniqueItems(items: TMDBItem[]) {
  const seen = new Set<number>();
  return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

export interface SeasonEpisode { number: number; name?: string; overview?: string; stillURL?: string; airDate?: string; runtime?: number }
const seasonCache = new Map<string, SeasonEpisode[]>();

/** Nederlandse titels, beschrijvingen en stills van een seizoen. */
export async function seasonEpisodes(tvID: number, season: number): Promise<SeasonEpisode[]> {
  const key = `${tvID}-${season}`;
  const cached = seasonCache.get(key);
  if (cached) return cached;
  try {
    const json = await get(`/tv/${tvID}/season/${season}`, { language: language() });
    const list = J.arr(json.episodes).map((e) => {
      const o = J.obj(e) ?? {};
      return {
        number: J.int(o.episode_number) ?? 0,
        name: J.str(o.name),
        overview: J.str(o.overview),
        stillURL: tmdbImage(J.str(o.still_path), 'w780'),
        airDate: J.str(o.air_date),
        runtime: J.int(o.runtime),
      };
    });
    const best = await withTVDB(tvID, season, list);
    if (best.final) seasonCache.set(key, best.list);
    return best.list;
  } catch {
    return [];
  }
}

// MARK: - Zoekscherm-bronnen

const rawCache = new Map<string, TMDBItem[]>();

export async function discoverRaw(kind: 'movie' | 'series', params: Record<string, string>): Promise<TMDBItem[]> {
  const key = `${kind}?${new URLSearchParams({ language: language(), ...params }).toString()}`;
  const cached = rawCache.get(key);
  if (cached) return cached;
  try {
    const items = await daily(key, async () => (await discoverPage(kind, params)).items);
    rawCache.set(key, items);
    return items;
  } catch {
    return [];
  }
}

/** De zenders en diensten die een serie hebben gemaakt. */
export const networksOf = (tvID: number): Promise<{ id: number; name: string }[]> =>
  daily(`zenders-${tvID}`, async () => J.arr((await get(`/tv/${tvID}`)).networks).flatMap((n) => { const o = J.obj(n); const id = J.int(o?.id); return id ? [{ id, name: J.str(o?.name) ?? '' }] : []; })).catch(() => []);

/** Filmmaatschappijen met deze woorden in hun naam. */
export const companiesNamed = (query: string): Promise<{ id: number; name: string }[]> =>
  daily(`makers-${query}`, async () => (await Promise.all(['1', '2', '3'].map((page) => get('/search/company', { query, page })))).flatMap((json) => J.arr(json.results)).flatMap((r) => { const o = J.obj(r); const id = J.int(o?.id); return id ? [{ id, name: J.str(o?.name) ?? '' }] : []; }));

/** Waar een film vandaan komt: het webadres, de makers en waar hij als eerste te zien was (voor zover TMDB het weet). */
export async function filmOrigin(id: number): Promise<{ site: string; makers: string[]; first: string[] }> {
  const json = await get(`/movie/${id}`, { append_to_response: 'release_dates' });
  // 1 = première en 2 = een paar zalen: dat doen diensten ook met hun eigen films, dus die tellen niet
  const shown = J.arr(J.obj(json.release_dates)?.results).flatMap((r) => J.arr(J.obj(r)?.release_dates)).flatMap((r) => { const o = J.obj(r); const at = Date.parse(J.str(o?.release_date) ?? ''); return o && at && (J.int(o.type) ?? 0) >= 3 ? [{ at, note: J.str(o.note) ?? '' }] : []; });
  const start = Math.min(...shown.map((x) => x.at));
  return {
    site: J.str(json.homepage) ?? '',
    makers: J.arr(json.production_companies).map((c) => J.str(J.obj(c)?.name)).filter((x): x is string => !!x),
    first: shown.filter((x) => x.at - start < 3 * 864e5).map((x) => x.note).filter(Boolean),
  };
}

/** Eén bladzijde met het aantal bladzijden erbij; geeft een fout als het niet lukt. */
export async function discoverPage(kind: 'movie' | 'series', params: Record<string, string>): Promise<{ items: TMDBItem[]; pages: number }> {
  const json = await get(kind === 'movie' ? '/discover/movie' : '/discover/tv', { language: language(), ...params });
  return { items: results(json, kind), pages: J.int(json.total_pages) ?? 1 };
}

export async function collectionParts(id: number): Promise<TMDBItem[] | undefined> {
  const key = `collection-${id}-${language()}`;
  const cached = rawCache.get(key);
  if (cached) return cached;
  try {
    const parts = await daily(key, async () => J.arr((await get(`/collection/${id}`, { language: language() })).parts).map((p) => (J.obj(p) ? parseTMDB(p as Json, 'movie') : undefined)).filter((x): x is TMDBItem => !!x));
    rawCache.set(key, parts);
    return parts;
  } catch {
    return undefined;
  }
}

export async function listItems(id: number): Promise<TMDBItem[]> {
  const key = `list-${id}-${language()}`;
  const cached = rawCache.get(key);
  if (cached) return cached;
  try {
    const items = await daily(key, async () => J.arr((await get(`/list/${id}`, { language: language() })).items).map((p) => (J.obj(p) ? parseTMDB(p as Json) : undefined)).filter((x): x is TMDBItem => !!x));
    rawCache.set(key, items);
    return items;
  } catch {
    return [];
  }
}

/** Alle achtergronden (backdrops) van een film of serie, voor "Achtergrond kiezen". */
export async function backdropImages(id: number, kind: 'movie' | 'series'): Promise<string[]> {
  try {
    const json = await get(`/${kind === 'movie' ? 'movie' : 'tv'}/${id}/images`, { include_image_language: 'null,nl,en' });
    return J.arr(json.backdrops)
      .map((b) => J.str(J.obj(b)?.file_path))
      .filter((x): x is string => !!x)
      .slice(0, 60)
      .map((path) => `https://image.tmdb.org/t/p/w1280${path}`);
  } catch {
    return [];
  }
}

export interface PersonDetails {
  id: number;
  name: string;
  photoURL?: string;
  birthday?: string;
  deathday?: string;
  birthplace?: string;
  biography: string;
  credits: TMDBItem[];
}

/** Persoon (cast) met biografie en alle films/series waarin die speelde. */
export async function personDetails(id: number): Promise<PersonDetails | undefined> {
  try {
    const json = await get(`/person/${id}`, { language: language(), append_to_response: 'combined_credits' });
    let biography = J.str(json.biography) ?? '';
    if (!biography) {
      try { biography = J.str((await get(`/person/${id}`, { language: 'en-US' })).biography) ?? ''; } catch { /* geen biografie */ }
    }
    const cc = J.obj(json.combined_credits);
    const raw = [...J.arr(cc?.cast), ...J.arr(cc?.crew)];
    const seen = new Set<string>();
    const credits: TMDBItem[] = [];
    for (const r of raw) {
      const item = J.obj(r) ? parseTMDB(r as Json) : undefined;
      if (!item) continue;
      const key = `${item.mediaType}-${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      credits.push(item);
    }
    credits.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    return {
      id,
      name: J.str(json.name) ?? '',
      photoURL: tmdbImage(J.str(json.profile_path), 'h632'),
      birthday: J.str(json.birthday),
      deathday: J.str(json.deathday),
      birthplace: J.str(json.place_of_birth),
      biography,
      credits,
    };
  } catch {
    return undefined;
  }
}

/** Na het wisselen van taal of bron alles opnieuw opvragen. */
export function clearMetadata() {
  detailCache.clear(); trendingCache.clear(); fullCache.clear(); seasonCache.clear();
}

const providerLists = new Map<string, Promise<{ id: number; name: string }[]>>();
/** Nummers van een streamingdienst bij TMDB in een land, op naam; undefined als die dienst daar niet bestaat. */
export async function providerIDs(kind: 'movie' | 'series', region: string, name: RegExp): Promise<string | undefined> {
  const key = `${kind}-${region}`;
  let list = providerLists.get(key);
  if (!list) {
    list = get(`/watch/providers/${kind === 'movie' ? 'movie' : 'tv'}`, { watch_region: region }).then((json) => J.arr(json.results).flatMap((r) => { const o = J.obj(r); const id = J.int(o?.provider_id); return id ? [{ id, name: J.str(o?.provider_name) ?? '' }] : []; }));
    providerLists.set(key, list);
    list.catch(() => providerLists.delete(key));
  }
  const ids = (await list.catch(() => [])).filter((p) => name.test(p.name)).map((p) => p.id);
  return ids.length ? ids.join('|') : undefined;
}

/** Titels die lijken op deze film of serie. */
export async function similar(item: TMDBItem): Promise<TMDBItem[]> {
  const key = `lijkt-op-${item.mediaType}-${item.id}-${language()}`;
  const cached = rawCache.get(key);
  if (cached) return cached;
  const type = item.mediaType === 'movie' ? 'movie' : 'tv';
  const pages = await Promise.all(['1', '2'].map((page) => get(`/${type}/${item.id}/recommendations`, { language: language(), page }).then((json) => results(json, item.mediaType)).catch(() => [] as TMDBItem[])));
  const items = pages.flat();
  if (items.length) rawCache.set(key, items);
  return items;
}

/** Laatste aflevering die al is uitgezonden. */
export async function latestEpisode(tvID: number): Promise<{ season: number; number: number; airDate: string; imageURL?: string } | undefined> {
  const json = await get(`/tv/${tvID}`, { language: language() });
  const last = J.obj(json.last_episode_to_air);
  const airDate = J.str(last?.air_date);
  return airDate ? { season: J.int(last?.season_number) ?? 0, number: J.int(last?.episode_number) ?? 0, airDate, imageURL: tmdbImage(J.str(last?.still_path) ?? J.str(json.backdrop_path), 'w780') } : undefined;
}

/** Eerstvolgende aflevering die nog moet verschijnen. */
export async function nextEpisode(s: { title: string; tmdbID?: number; year?: number }): Promise<{ season: number; number: number; airDate: string } | undefined> {
  const item = s.tmdbID ? { id: s.tmdbID } : await resolve(undefined, s.title, s.year, 'series');
  if (!item) return undefined;
  const next = J.obj((await get(`/tv/${item.id}`, { language: language() })).next_episode_to_air);
  const airDate = J.str(next?.air_date);
  return airDate ? { season: J.int(next?.season_number) ?? 0, number: J.int(next?.episode_number) ?? 0, airDate } : undefined;
}
