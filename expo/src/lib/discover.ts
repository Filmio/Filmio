import { genresLoaded, hasGenre, matches } from './genres';
import { getPrefs } from './prefs';
import { inSlices, mapped } from './slices';
import { sortPosters, type TitleSort } from './sortTitles';
import * as TMDB from './tmdb';
import type { Movie, PosterItem, Series, TMDBItem } from './types';
import { normalize, posterFromMovie, posterFromSeries, tmdbBackdrop, tmdbImage, uniqueBy } from './utils';

/**
 * Tegels voor het zoekscherm. Elke tegel haalt kandidaten op bij TMDB en houdt
 * alleen titels over die in de playlist staan. Lege tegels worden niet getoond.
 */
type TileStyle = 'plain' | 'serif' | 'script' | 'heavy';

export interface TileDef {
  id: string;
  title: string;
  section: 'awards' | 'genres' | 'collections' | 'studios';
  style?: TileStyle;
  /** Bron bij TMDB */
  source:
    | { kind: 'discover'; media: 'movie' | 'series'; params: Record<string, string>; pages?: number }
    | { kind: 'collection'; id: number }
    | { kind: 'list'; id: number }
    | { kind: 'genre'; movieGenre?: number; tvGenre?: number; keywords: string[] };
}

export interface TileResult {
  items: PosterItem[];
  imageURL?: string;
  /** Meerdere kandidaat-afbeeldingen, zodat tegels niet dezelfde achtergrond krijgen. */
  images: string[];
}

const MOVIE_GENRES: [string, number | undefined, number | undefined, string[]][] = [
  ['Actie', 28, 10759, ['actie', 'action']],
  ['Avontuur', 12, 10759, ['avontuur', 'adventure']],
  ['Komedie', 35, 35, ['komedie', 'comedy', 'comedie']],
  ['Drama', 18, 18, ['drama']],
  ['Sciencefiction', 878, 10765, ['scifi', 'sciencefiction', 'sciencefiction']],
  ['Fantasy', 14, 10765, ['fantasy']],
  ['Horror', 27, undefined, ['horror']],
  ['Thriller', 53, undefined, ['thriller']],
  ['Misdaad', 80, 80, ['misdaad', 'crime']],
  ['Mysterie', 9648, 9648, ['mysterie', 'mystery']],
  ['Romantiek', 10749, undefined, ['romantiek', 'romance', 'romantisch']],
  ['Animatie', 16, 16, ['animatie', 'animation', 'tekenfilm']],
  ['Familie', 10751, 10751, ['familie', 'family', 'kids', 'kinderen']],
  ['Documentaire', 99, 99, ['documentaire', 'documentary']],
  ['Kerst', undefined, undefined, ['kerst', 'christmas', 'xmas']],
];

const COLLECTIONS: [string, number][] = [
  ['Harry Potter', 1241], ['The Lord of the Rings', 119], ['The Hobbit', 121938], ['Star Wars', 10],
  ['The Avengers', 86311], ['Jurassic Park', 328], ['Fast & Furious', 9485], ['Pirates of the Caribbean', 295],
  ['Mission: Impossible', 87359], ['James Bond', 645], ['The Hunger Games', 131635], ['John Wick', 404609],
  ['The Matrix', 2344], ['Toy Story', 10194], ['Shrek', 2150], ['Verschrikkelijke Ikke', 86066],
  ['The Godfather', 230], ['Back to the Future', 264], ['Ice Age', 8354], ['Madagascar', 14740],
  ['Kung Fu Panda', 77816], ['How to Train Your Dragon', 89137], ['Transformers', 8650], ['The Dark Knight', 263],
];

const STUDIOS: [string, string][] = [
  ['Disney', '2'], ['Pixar', '3'], ['Marvel', '420'], ['DC', '128064|9993'], ['Studio Ghibli', '10342'],
  ['DreamWorks', '521'], ['A24', '41077'], ['Universal Pictures', '33'], ['Paramount', '4'], ['Warner Bros.', '174'],
  ['Lucasfilm', '1'], ['Illumination', '6704'],
];

export const TILES: TileDef[] = [
  { id: 'oscars', title: 'Oscarwinnaars', section: 'awards', style: 'serif', source: { kind: 'list', id: 28 } },
  { id: 'classics', title: 'Oude klassiekers', section: 'awards', style: 'serif', source: { kind: 'discover', media: 'movie', params: { 'primary_release_date.lte': '1975-12-31', sort_by: 'vote_count.desc' }, pages: 5 } },
  { id: '80s', title: "80's", section: 'awards', style: 'script', source: { kind: 'discover', media: 'movie', params: { 'primary_release_date.gte': '1980-01-01', 'primary_release_date.lte': '1989-12-31', sort_by: 'vote_count.desc' }, pages: 5 } },
  { id: '90s', title: "90's", section: 'awards', style: 'heavy', source: { kind: 'discover', media: 'movie', params: { 'primary_release_date.gte': '1990-01-01', 'primary_release_date.lte': '1999-12-31', sort_by: 'vote_count.desc' }, pages: 5 } },
  ...MOVIE_GENRES.map(([title, movieGenre, tvGenre, keywords]): TileDef => ({
    id: `genre-${normalize(title)}`, title, section: 'genres',
    source: title === 'Kerst'
      ? { kind: 'discover', media: 'movie', params: { with_keywords: '207317', sort_by: 'popularity.desc' }, pages: 5 }
      : { kind: 'genre', movieGenre, tvGenre, keywords },
  })),
  ...COLLECTIONS.map(([title, id]): TileDef => ({ id: `col-${id}`, title, section: 'collections', source: { kind: 'collection', id } })),
  ...STUDIOS.map(([title, ids]): TileDef => ({
    id: `studio-${normalize(title)}`, title, section: 'studios',
    source: { kind: 'discover', media: 'movie', params: { with_companies: ids, sort_by: 'popularity.desc' }, pages: 5 },
  })),
];

export const SECTIONS: { id: TileDef['section']; title: string; icon: string }[] = [
  { id: 'awards', title: 'Awards & klassiekers', icon: 'trophy-outline' },
  { id: 'genres', title: 'Genres', icon: 'grid-outline' },
  { id: 'collections', title: 'Filmreeksen', icon: 'film-outline' },
  { id: 'studios', title: "Studio's", icon: 'business-outline' },
];

export interface Matcher {
  matchMovie(t: TMDBItem): Movie | undefined;
  matchSeries(t: TMDBItem): Series | undefined;
  movies: Movie[];
  series: Series[];
  /** Ook titels die niet in je playlists staan ("Alleen uit mijn bronnen" uit) */
  outside?: boolean;
  categories: { id: string; name: string; raw?: string }[];
}

const cache = new Map<string, TileResult>();
let cacheKey = '';

export function toPosters(items: TMDBItem[], m: Pick<Matcher, 'matchMovie' | 'matchSeries'>): PosterItem[] {
  const out: PosterItem[] = [];
  for (const item of items) {
    if (item.mediaType === 'movie') { const x = m.matchMovie(item); if (x) out.push(posterFromMovie(x, item)); }
    else { const x = m.matchSeries(item); if (x) out.push(posterFromSeries(x, item)); }
  }
  return uniqueBy(out, (p) => p.id);
}

/** Zoveel stemmen heeft een titel die mensen kennen; TMDB noemt ook onbekende titels populair zodra er even naar gekeken wordt */
const KNOWN = { movie: '500', series: '150' };
/** Bij een klein genre als Documentaire ligt de lat lager, anders blijft er te weinig over */
const LESS_KNOWN = { movie: '100', series: '40' };
/** Wat iedereen kent in een genre: eerst wat deze week veel wordt bekeken, dan de populairste. */
async function popularIn(kind: 'movie' | 'series', genre: number): Promise<TMDBItem[]> {
  const ask = (pages: number, votes: string) => pagesOf(kind, pages, { with_genres: String(genre), sort_by: 'popularity.desc', 'vote_count.gte': votes });
  const [week, known] = await Promise.all([TMDB.trendingOrEmpty(kind), ask(10, KNOWN[kind])]);
  const list = [...week.filter((t) => t.genreIDs?.includes(genre) && (t.votes ?? 0) >= 50), ...known];
  return known.length < 100 ? [...list, ...await ask(5, LESS_KNOWN[kind])] : list;
}

async function candidates(def: TileDef): Promise<TMDBItem[]> {
  const src = def.source;
  if (src.kind === 'collection') return (await TMDB.collectionParts(src.id)) ?? [];
  if (src.kind === 'list') return TMDB.listItems(src.id);
  if (src.kind === 'discover') {
    const pages = await Promise.all(Array.from({ length: src.pages ?? 3 }, (_, i) => TMDB.discoverRaw(src.media, { ...src.params, page: String(i + 1) })));
    return pages.flat();
  }
  const [films, shows] = await Promise.all([src.movieGenre ? popularIn('movie', src.movieGenre) : [], src.tvGenre ? popularIn('series', src.tvGenre) : []]);
  // Films en series om en om, de populairste voorop
  return Array.from({ length: Math.max(films.length, shows.length) }, (_, i) => [films[i], shows[i]]).flat().filter((t) => !!t);
}

/** Vult één tegel met titels uit de playlist. */
export async function resolveTile(def: TileDef, m: Matcher, libraryKey: string): Promise<TileResult> {
  const now = `${libraryKey}|${getPrefs().metaLang}`;
  if (cacheKey !== now) { cache.clear(); cacheKey = now; }
  const cached = cache.get(def.id);
  if (cached) return cached;

  let items = toPosters(await candidates(def), m);

  // Genres: vul aan met playlist-categorieën die die naam dragen (bijv. "NL | Actie").
  // Staan ook titels van buiten je playlists aan, dan zijn er al genoeg bekende.
  if (def.source.kind === 'genre' && !m.outside) {
    const keys = def.source.keywords.map(normalize);
    // Eerst de (paar honderd) categorienamen controleren, daarna snel filteren op ID.
    const cats = new Set(m.categories.filter((c) => { const n = normalize(c.raw ?? c.name); return keys.some((k) => n.includes(k)); }).map((c) => c.id));
    const byCategory: PosterItem[] = [];
    if (cats.size) {
      for (const x of m.movies) { if (x.categoryID && cats.has(x.categoryID)) { byCategory.push(posterFromMovie(x)); } }
      for (const x of m.series) { if (x.categoryID && cats.has(x.categoryID)) { byCategory.push(posterFromSeries(x)); } }
    }
    items = uniqueBy([...items, ...byCategory], (p) => p.id);
  }
  const images = items.map((p) => tmdbBackdrop(p.subject.tmdb)).filter((u): u is string => !!u).slice(0, 15);
  const result: TileResult = { items, imageURL: images[0] ?? items[0]?.posterURL, images: images.length ? images : items.slice(0, 5).map((p) => p.posterURL).filter((u): u is string => !!u) };
  cache.set(def.id, result);
  return result;
}

/** Simpele wachtrij zodat TMDB niet met honderd verzoeken tegelijk wordt bestookt. */
export async function runLimited<T>(tasks: (() => Promise<T>)[], limit: number, onResult: (i: number, r: T) => void) {
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      try {
        onResult(i, await tasks[i]());
      } catch {
        // overslaan
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
}

/** Eigen genre-rijen voor de Films- en Seriespagina (geen playlist-mappen). */
export const GENRE_ROWS = MOVIE_GENRES.filter(([title]) => title !== 'Kerst').map(([title, movieGenre, tvGenre, keywords]) => ({ title, movieGenre, tvGenre, keywords: keywords.map(normalize) }));

const rowCache = new Map<string, PosterItem[]>();
let rowCacheKey = '';
/** Andere inhoud of een andere taal: dan gelden de bewaarde rijen niet meer */
function freshRows(libraryKey: string) {
  const now = `${libraryKey}|${getPrefs().metaLang}`;
  if (rowCacheKey !== now) { rowCache.clear(); rowCacheKey = now; }
}

const ROW_MAX = 240;
const today = () => new Date().toISOString().slice(0, 10);

/** Kandidaten van TMDB die passen bij de gekozen sortering, zodat er genoeg van de juiste titels tussen zitten. */
async function rowCandidates(kind: 'movie' | 'series', filter: Record<string, string>, sort: TitleSort): Promise<TMDBItem[]> {
  const date = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
  const ask = (pages: number, params: Record<string, string>) => Array.from({ length: pages }, (_, i) => TMDB.discoverRaw(kind, { ...filter, ...params, page: String(i + 1) }));
  const newest = { sort_by: `${date}.desc`, [`${date}.lte`]: today(), 'vote_count.gte': '5' };
  const lists = [
    ...ask(sort === 'az' || sort === 'playlist' ? 10 : 5, { sort_by: 'popularity.desc' }),
    ...(sort === 'recent' ? ask(5, newest) : sort === 'year' ? ask(8, newest) : sort === 'rating' ? ask(8, { sort_by: 'vote_average.desc', 'vote_count.gte': '200' }) : []),
  ];
  return (await Promise.all(lists)).flat();
}

/** Een rij vullen: titels van TMDB plus alles uit de playlist waarvan we weten dat het erbij hoort, in de gekozen volgorde. */
export async function buildRow(kind: 'movie' | 'series', key: string, filter: Record<string, string>, fits: (x: Movie | Series, category?: string) => boolean, m: Matcher, libraryKey: string, sort: TitleSort, max = ROW_MAX): Promise<PosterItem[]> {
  freshRows(libraryKey);
  const id = `${kind}-${key}-${sort}`;
  const cached = rowCache.get(id);
  if (cached) return cached;
  const found = toPosters(await rowCandidates(kind, filter, sort), m);
  const names = new Map(m.categories.map((c) => [c.id, c.raw ?? c.name]));
  const suits = (x: Movie | Series) => fits(x, x.categoryID && names.get(x.categoryID));
  // In stukjes: bij een grote playlist duurt dit even, en er staan veel rijen op een pagina
  const own = (await inSlices(kind === 'movie' ? mapped(m.movies, (x) => (suits(x) ? posterFromMovie(x) : undefined)) : mapped(m.series, (x) => (suits(x) ? posterFromSeries(x) : undefined))))!;
  const items = sortPosters(uniqueBy([...found, ...own], (p) => p.id), sort, m).slice(0, max);
  // Zonder verbinding niet onthouden, dan probeert de volgende keer het opnieuw
  if (found.length) rowCache.set(id, items);
  return items;
}

/** Zijn er minder bekende titels dan dit, dan vult je eigen playlist de rij aan */
const FEW_POPULAR = 12;

/**
 * Een categorie op Films of Series: eerst wat deze week trending is in dat genre, daarna de populairste.
 * version: hoeveel keer er nieuwe genres bekend zijn geworden (zie genres.ts).
 */
export async function resolveGenreRow(kind: 'movie' | 'series', row: (typeof GENRE_ROWS)[number], m: Matcher, libraryKey: string, version: number): Promise<PosterItem[]> {
  const genre = kind === 'movie' ? row.movieGenre : row.tvGenre;
  if (!genre) return [];
  const id = `${kind}-${row.title}`;
  freshRows(libraryKey);
  const cached = rowCache.get(id);
  if (cached) return cached;
  const found = toPosters(await popularIn(kind, genre), m).slice(0, ROW_MAX);
  if (found.length >= FEW_POPULAR || (m.outside && found.length)) { rowCache.set(id, found); return found; }
  await genresLoaded;
  return buildRow(kind, `${row.title}-${version}`, { with_genres: String(genre) }, (x, category) => hasGenre(x, genre, row.keywords) || (!!category && matches(category, row.keywords)), m, libraryKey, 'rating')
    .then((rest) => uniqueBy([...found, ...rest], (p) => p.id));
}

/** Alles van een genretegel: de bekendste titels voorop, en daarachter wat er verder in je playlist bij hoort. */
export function tileItems(def: TileDef, items: PosterItem[], library: { movies: Movie[]; series: Series[]; showOutside: boolean }): PosterItem[] {
  const src = def.source;
  if (src.kind !== 'genre' || library.showOutside) return items;
  return uniqueBy([
    ...items,
    ...(src.movieGenre ? library.movies.filter((x) => hasGenre(x, src.movieGenre!, src.keywords)).map((x) => posterFromMovie(x)) : []),
    ...(src.tvGenre ? library.series.filter((x) => hasGenre(x, src.tvGenre!, src.keywords)).map((x) => posterFromSeries(x)) : []),
  ], (p) => p.id);
}

const pagesOf = async (kind: 'movie' | 'series', pages: number, params: Record<string, string>) =>
  (await Promise.all(Array.from({ length: pages }, (_, i) => TMDB.discoverRaw(kind, { ...params, page: String(i + 1) })))).flat();

/** Hoogst gewaardeerd: titels met de beste score, en genoeg stemmen om dat te vertrouwen. */
export const resolveTopRated = async (kind: 'movie' | 'series', m: Matcher) =>
  toPosters(await pagesOf(kind, 8, { sort_by: 'vote_average.desc', 'vote_count.gte': kind === 'movie' ? '1500' : '400' }), m);

/** Korte films: hooguit anderhalf uur, geen losse filmpjes. */
export const resolveShort = async (m: Matcher) =>
  toPosters(await pagesOf('movie', 7, { sort_by: 'popularity.desc', 'with_runtime.gte': '45', 'with_runtime.lte': '90', 'vote_count.gte': '80' }), m);

/** Filmreeksen waarvan er minstens twee delen in de playlist staan. */
export async function resolveCollections(m: Matcher, libraryKey: string): Promise<{ id: string; title: string; images: string[]; items: PosterItem[] }[]> {
  const defs = TILES.filter((t) => t.section === 'collections');
  const found: ({ id: string; title: string; images: string[]; items: PosterItem[] } | undefined)[] = [];
  await runLimited(defs.map((d) => () => resolveTile(d, m, libraryKey)), 3, (i, r) => {
    if (r.items.length > 1) found[i] = { id: defs[i].id, title: defs[i].title, items: r.items, images: r.items.map((p) => tmdbImage(p.subject.tmdb?.backdropPath, 'w780')).filter((u): u is string => !!u).slice(0, 6) };
  });
  return found.filter((x) => !!x);
}

/** Waar heb je zin in? Genres bij TMDB voor films en series. */
export const MOODS = [
  { id: 'tense', title: 'Spannend', movie: '53|9648|80', series: '9648|80' },
  { id: 'funny', title: 'Grappig', movie: '35', series: '35' },
  { id: 'romance', title: 'Romantisch', movie: '10749', series: '18' },
  { id: 'action', title: 'Actie', movie: '28|12', series: '10759' },
  { id: 'kids', title: 'Met de kinderen', movie: '10751|16', series: '10751|10762|16' },
  { id: 'any', title: 'Verrassend', movie: '', series: '' },
] as const;

/** Kandidaten voor Verras me, in willekeurige volgorde. */
export async function resolveSurprise(kinds: ('movie' | 'series')[], mood: (typeof MOODS)[number], minutes: number | undefined, m: Pick<Matcher, 'matchMovie' | 'matchSeries'>, seen: (id: string) => boolean): Promise<PosterItem[]> {
  const lists = await Promise.all(kinds.map((kind) => pagesOf(kind, 6, {
    sort_by: 'popularity.desc', 'vote_count.gte': '150', 'vote_average.gte': '6',
    ...(mood[kind] ? { with_genres: mood[kind] } : {}), ...(kind === 'movie' && minutes ? { 'with_runtime.gte': '45', 'with_runtime.lte': String(minutes) } : {}),
  })));
  const all = lists.flatMap((l) => toPosters(l, m)).filter((p) => p.posterURL);
  const fresh = all.filter((p) => !seen(p.id));
  const list = fresh.length > 3 ? fresh : all;
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
