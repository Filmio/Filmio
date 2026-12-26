import { useEffect, useMemo, useState } from 'react';
import { usePref } from '@/lib/prefs';
import { useLibrary } from '@/state/AppState';
import { buildRow, GENRE_ROWS, type Matcher, runLimited, toPosters } from './discover';
import { loadCatalogue, readSaved, writeSaved } from './catalogue';
import { cachedHome, saveHome } from './homeCache';
import { companiesNamed, discoverRaw, filmOrigin, networksOf, providerIDs } from './tmdb';
import type { PosterItem, TMDBItem } from './types';
import { tmdbImage } from './utils';

interface Known {
  id: string; title: string;
  /** Zo heet de dienst in de mappen van een playlist */
  folder: RegExp;
  /** Vaste nummers bij TMDB; anders zoeken we de dienst daar op naam op */
  ids?: string; name?: RegExp;
  /** Nummers bij TMDB waaronder de dienst zijn eigen series uitbrengt; anders zoeken we ze op */
  makes?: string;
  /** Zo heten de makers en het webadres van eigen titels, als dat anders is dan de map */
  made?: RegExp;
  /** Woorden om de makers van de films mee op te zoeken; anders de naam van de dienst */
  seek?: string[];
  region?: string;
  /** Hier te krijgen: ook zonder eigen map herkennen, aan de titels */
  here?: boolean;
}

/** Diensten die de app kan herkennen. Wat er in je playlist staat, bepaalt welke je ziet. */
const SERVICES: Known[] = [
  { id: 'netflix', title: 'Netflix', folder: /netflix|\bnf\b/i, ids: '8', makes: '213', made: /netflix/i, here: true },
  { id: 'prime', title: 'Prime Video', folder: /\bprime\b|amazon/i, ids: '119', makes: '1024', made: /amazon|prime ?video/i, seek: ['Amazon', 'Prime Video'], here: true },
  { id: 'disney', title: 'Disney+', folder: /disney/i, ids: '337', makes: '2739', made: /disney|pixar|marvel studios|lucasfilm/i, seek: ['Disney', 'Pixar', 'Marvel Studios', 'Lucasfilm'], here: true },
  { id: 'apple', title: 'Apple TV+', folder: /apple ?tv|\bapple\b/i, ids: '350', makes: '2552', made: /apple (tv|original|studios)|tv\.apple/i, seek: ['Apple'], here: true },
  { id: 'hbo', title: 'HBO Max', folder: /\bhbo\b|(?<!vrt ?)\bmax\b/i, ids: '1899', makes: '49|3186', made: /\bhbo|\bmax\.com/i, seek: ['HBO'], here: true },
  { id: 'videoland', title: 'Videoland', folder: /videoland/i, name: /^videoland/i, here: true },
  { id: 'viaplay', title: 'Viaplay', folder: /viaplay/i, name: /^viaplay$/i, here: true },
  { id: 'skyshowtime', title: 'SkyShowtime', folder: /sky ?showtime/i, ids: '1773', here: true },
  { id: 'paramount', title: 'Paramount+', folder: /paramount/i, ids: '531|2303|2616|582', here: true },
  { id: 'npo', title: 'NPO Start', folder: /\bnpo\b/i, name: /^npo\b/i, made: /\bnpo/i, seek: ['NPO'], here: true },
  { id: 'nlziet', title: 'NLZIET', folder: /nl ?ziet/i, name: /^nlziet/i, here: true },
  { id: 'discovery', title: 'Discovery+', folder: /discovery/i, name: /^discovery ?(\+|plus)$/i, here: true },
  { id: 'crunchyroll', title: 'Crunchyroll', folder: /crunchy ?roll/i, name: /^crunchyroll$/i, here: true },
  { id: 'canal', title: 'CANAL+', folder: /canal ?(\+|plus)/i, name: /^canal ?(\+|plus)$/i, region: 'FR', made: /canal ?(\+|plus) ?(original|sér)|canalplus\.com/i },
  { id: 'streamz', title: 'Streamz', folder: /streamz/i, name: /^streamz$/i, region: 'BE' },
  { id: 'vrt', title: 'VRT MAX', folder: /\bvrt\b/i, name: /^vrt/i, region: 'BE' },
  { id: 'vtm', title: 'VTM GO', folder: /\bvtm\b/i, name: /^vtm/i, region: 'BE' },
  { id: 'goplay', title: 'GoPlay', folder: /go ?play/i, name: /^go ?play/i, region: 'BE' },
  { id: 'hayu', title: 'hayu', folder: /\bhayu\b/i, name: /^hayu$/i },
  { id: 'mubi', title: 'MUBI', folder: /\bmubi\b/i, name: /^mubi$/i },
  { id: 'pathe', title: 'Pathé Thuis', folder: /path[eé] ?thuis/i, name: /^path[eé] thuis/i },
  { id: 'film1', title: 'Film1', folder: /\bfilm ?1\b/i, name: /^film1/i },
  { id: 'rtlplus', title: 'RTL+', folder: /\brtl ?(\+|plus)/i, name: /^rtl ?(\+|plus)$/i, region: 'DE' },
  { id: 'joyn', title: 'Joyn', folder: /\bjoyn\b/i, name: /^joyn$/i, region: 'DE' },
  { id: 'sky', title: 'Sky', folder: /\bsky\b(?! ?showtime)/i, name: /^sky go$/i, region: 'GB', made: /\bsky (original|studios|cinema|atlantic|max|one)|\bsky\.com/i },
  { id: 'bbc', title: 'BBC iPlayer', folder: /\bbbc\b|iplayer/i, name: /^bbc iplayer$/i, region: 'GB' },
  { id: 'itvx', title: 'ITVX', folder: /\bitvx?\b/i, name: /^itvx$/i, region: 'GB' },
  { id: 'hulu', title: 'Hulu', folder: /\bhulu\b/i, name: /^hulu$/i, region: 'US', makes: '453' },
  { id: 'peacock', title: 'Peacock', folder: /peacock/i, name: /^peacock premium$/i, region: 'US' },
  { id: 'starz', title: 'STARZ', folder: /\bstarz\b/i, name: /^starz$/i, region: 'US' },
  { id: 'amc', title: 'AMC+', folder: /\bamc\b/i, name: /^amc\+$/i, region: 'US', made: /\bamc\b(?! theat)|amcplus/i },
  { id: 'shudder', title: 'Shudder', folder: /shudder/i, name: /^shudder$/i, region: 'US' },
  { id: 'exxen', title: 'Exxen', folder: /\bexxen\b/i, name: /^exxen$/i, region: 'TR' },
  { id: 'gain', title: 'GAİN', folder: /\bga[iİ]n\b/i, name: /^ga[iİ]n$/i, region: 'TR', made: /\bga[iİ]n\.tv|^ga[iİ]n$/i },
  { id: 'blutv', title: 'BluTV', folder: /\bblu ?tv\b/i, name: /^blutv$/i, region: 'TR' },
  { id: 'tabii', title: 'tabii', folder: /\btabii\b/i, name: /^tabii$/i, region: 'TR' },
  { id: 'tod', title: 'TOD', folder: /\btod\b/i, name: /^tod/i, region: 'TR', made: /\btod ?tv|todtv/i },
  { id: 'shahid', title: 'Shahid', folder: /shahid/i, name: /^shahid/i, region: 'AE' },
  { id: 'osn', title: 'OSN+', folder: /\bosn\b/i, name: /^osn/i, region: 'AE' },
  { id: 'zee5', title: 'ZEE5', folder: /zee ?5/i, name: /^zee5$/i, region: 'IN' },
  { id: 'hotstar', title: 'Hotstar', folder: /hotstar/i, name: /hotstar$/i, region: 'IN' },
  { id: 'sonyliv', title: 'Sony LIV', folder: /sony ?liv/i, name: /^sony ?liv$/i, region: 'IN' },
];

/** Zoveel titels uit het aanbod van een dienst moeten er in je playlist staan als er geen map naar heet */
const ENOUGH = 5;
export interface FoundService { id: string; title: string; images: string[] }
type Kind = 'all' | 'movie' | 'series';
type Match = Pick<Matcher, 'matchMovie' | 'matchSeries'>;
const kindsOf = (kind: Kind) => (kind === 'all' ? ['movie', 'series'] as const : [kind]);

const numbersOf = async (kind: 'movie' | 'series', s: Known) => s.ids ?? (s.name ? providerIDs(kind, s.region ?? 'NL', s.name) : undefined);
const offerOf = (s: Known, ids: string) => ({ with_watch_providers: ids, watch_region: s.region ?? 'NL', with_watch_monetization_types: 'flatrate|free|ads' });
const pagesOf = async (kind: 'movie' | 'series', pages: number, filter: Record<string, string>) =>
  (await Promise.all(Array.from({ length: pages }, (_, i) => discoverRaw(kind, { ...filter, sort_by: 'popularity.desc', page: String(i + 1) })))).flat();

// MARK: Wat de dienst zelf heeft uitgebracht

/** Hoort deze naam of dit webadres bij de dienst zelf? */
const isOf = (s: Known, text: string) => (s.made ?? s.folder).test(text);

const makers = new Map<string, Promise<string>>();
/** De nummers waaronder een dienst zijn eigen series uitbrengt; leeg als hij die niet heeft. */
function makersOf(s: Known): Promise<string> {
  if (s.makes) return Promise.resolve(s.makes);
  let known = makers.get(s.id);
  if (!known) {
    known = (async () => {
      const ids = await numbersOf('series', s);
      const by = new Set<number>();
      const shows = ids ? await pagesOf('series', 2, offerOf(s, ids)) : [];
      await runLimited(shows.map((x) => () => networksOf(x.id)), 4, (_, list) => list.forEach((n) => { if (isOf(s, n.name)) by.add(n.id); }));
      return [...by].join('|');
    })();
    makers.set(s.id, known);
    // Niets gevonden kan ook aan de verbinding liggen
    known.then((x) => { if (!x) makers.delete(s.id); }, () => makers.delete(s.id));
  }
  return known;
}

/** Films die de dienst onder eigen naam heeft gemaakt, ook als ze hier nu niet bij de dienst staan. */
async function madeBy(s: Known): Promise<{ with_companies: string } | undefined> {
  const words = s.seek ?? [s.title.replace(/\+$/, '')];
  const found = (await Promise.all(words.map((w) => companiesNamed(w).catch(() => [])))).flat().filter((c) => isOf(s, c.name));
  return found.length ? { with_companies: [...new Set(found.map((c) => c.id))].join('|') } : undefined;
}

/**
 * Van films weet TMDB niet bij welke dienst ze horen. Wel per film: het webadres, wie hem maakte en waar hij als eerste uitkwam.
 * Het antwoord verandert niet meer en blijft dus bewaard: 1 = van de dienst zelf.
 */
type Verdicts = Record<number, 0 | 1>;
const verdicts = new Map<string, Promise<Verdicts>>();
const verdictsOf = (s: Known) => {
  let known = verdicts.get(s.id);
  if (!known) { known = readSaved<Verdicts>(`eigen-${s.id}`).then((v) => v ?? {}); verdicts.set(s.id, known); }
  return known;
};
async function check(s: Known, films: TMDBItem[], /** Gaat door zolang dit waar is */ on: () => boolean, onFound: () => void) {
  const known = await verdictsOf(s);
  const todo = films.filter((x) => known[x.id] === undefined);
  let count = 0;
  await runLimited(todo.map((x) => () => (on() ? filmOrigin(x.id) : Promise.resolve(undefined))), 6, (i, origin) => {
    if (!origin) return;
    known[todo[i].id] = [origin.site, ...origin.makers, ...origin.first].some((t) => isOf(s, t)) ? 1 : 0;
    if (known[todo[i].id]) onFound();
    if (++count % 60 === 0) writeSaved(`eigen-${s.id}`, known);
  });
  if (count) writeSaved(`eigen-${s.id}`, known);
}

/** Alle eigen films of series van een dienst, de populairste voorop. onMore komt telkens als er weer iets bij is gekomen. */
async function originals(kind: 'movie' | 'series', s: Known, m: Match, on: () => boolean, onMore: (list: TMDBItem[]) => void): Promise<void> {
  if (kind === 'series') {
    const by = await makersOf(s);
    if (!by) return;
    onMore(await pagesOf('series', 3, { with_networks: by }));
    const all = await loadCatalogue(`${s.id}-eigen`, 'series', { with_networks: by });
    if (all && on()) onMore(all);
    return;
  }
  const known = await verdictsOf(s);
  const own = new Map<number, TMDBItem>();
  const tell = () => { if (on()) onMore([...own.values()].sort((x, y) => (y.popularity ?? 0) - (x.popularity ?? 0))); };
  const put = (list: TMDBItem[]) => { for (const x of list) own.set(x.id, x); tell(); };
  /** Films uit het aanbod: alleen die van de dienst zelf */
  const look = async (list: TMDBItem[]) => {
    const mine = list.filter((x) => m.matchMovie(x));
    const sure = () => put(mine.filter((x) => known[x.id] === 1));
    let last = Date.now();
    sure();
    await check(s, mine.filter((x) => !own.has(x.id)), on, () => { if (Date.now() - last > (own.size > 400 ? 4000 : 800)) { last = Date.now(); sure(); } });
    sure();
  };
  const by = await madeBy(s);
  if (by) put(await pagesOf('movie', 5, by));
  const ids = await numbersOf('movie', s);
  if (ids) await look(await pagesOf('movie', 5, offerOf(s, ids)));
  // Daarna alles: ook minder bekende films. Wat is nagekeken blijft bewaard, dus dit duurt maar één keer
  const made = by && on() ? await loadCatalogue(`${s.id}-makers`, 'movie', by) : undefined;
  if (made) put(made);
  const offer = ids && on() ? await loadCatalogue(`${s.id}-films`, 'movie', offerOf(s, ids)) : undefined;
  if (offer && on()) await look(offer);
}

/** Zoveel films worden er nagekeken om te weten of een dienst zelf iets uitbrengt */
const TRY = 40;
/** Een paar eigen titels van een dienst uit je playlist; leeg = deze dienst hoort er niet bij te staan. */
async function titlesOf(kind: 'movie' | 'series', s: Known, m: Matcher, libraryKey: string): Promise<PosterItem[]> {
  const folder = m.categories.some((c) => s.folder.test(c.raw ?? c.name));
  if (!folder && !s.here) return [];
  if (kind === 'series') {
    const by = await makersOf(s);
    const own = by ? toPosters(await pagesOf('series', 3, { with_networks: by }), m) : [];
    return folder || own.length >= ENOUGH ? own : [];
  }
  const by = await madeBy(s);
  const made = by ? toPosters(await pagesOf('movie', 3, by), m) : [];
  if (made.length && (folder || made.length >= ENOUGH)) return made;
  const ids = await numbersOf(kind, s);
  if (!ids) return [];
  const offer = await buildRow(kind, `service-${s.id}`, offerOf(s, ids), () => false, m, libraryKey, 'rating');
  if (!folder && offer.length < ENOUGH) return [];
  const known = await verdictsOf(s);
  const films = offer.map((p) => p.subject.tmdb).filter((x): x is TMDBItem => !!x);
  const own = () => films.filter((x) => known[x.id] === 1);
  let left = TRY;
  if (!own().length) await check(s, films.filter((x) => known[x.id] === undefined && left-- > 0), () => !own().length, () => {});
  return [...made, ...toPosters(own(), m)];
}

export interface ServicePage { id: string; title: string; kind: Kind }
/** Om en om, zodat films en series allebei vooraan staan */
const mixed = <T,>(lists: T[][]) => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i])).flat().filter((x) => !!x);
/** Alles wat een dienst zelf heeft uitgebracht. m bepaalt of ook titels van buiten je playlist meedoen. */
export async function ownTitles({ id, kind }: ServicePage, m: Match, on: () => boolean, onMore: (list: PosterItem[]) => void): Promise<void> {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return;
  const kinds = kindsOf(kind);
  const lists: TMDBItem[][] = kinds.map(() => []);
  await Promise.all(kinds.map((k, i) => originals(k, s, m, on, (list) => { lists[i] = list; onMore(toPosters(mixed(lists), m)); })));
}

export interface ServiceList { id: string; title: string; items: PosterItem[] }
const daysAgo = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
/** Zoveel stemmen heeft een titel op zijn minst om bij Hoogst gewaardeerd te staan */
const TRUSTED = 100;
/** De rijen op de pagina van een dienst: Populair, Nieuw (echt net uitgekomen), Hoogst gewaardeerd en daarna de genres. */
export function serviceRows(kind: Kind, titles: PosterItem[]): ServiceList[] {
  const facts = (p: PosterItem) => p.subject.tmdb;
  const released = (days: number) => titles.filter((p) => { const d = facts(p)?.releaseDate; return !!d && d >= daysAgo(days) && d <= daysAgo(0); }).sort((a, b) => facts(b)!.releaseDate!.localeCompare(facts(a)!.releaseDate!));
  const year = released(365);
  return [
    { id: 'popular', title: 'Populair', items: titles },
    { id: 'new', title: kind === 'movie' ? 'Nieuwe films' : kind === 'series' ? 'Nieuwe series' : 'Nieuw', items: year.length >= 6 ? year : released(730) },
    { id: 'top', title: 'Hoogst gewaardeerd', items: titles.filter((p) => (facts(p)?.votes ?? 0) >= TRUSTED).sort((a, b) => facts(b)!.voteAverage - facts(a)!.voteAverage) },
    ...GENRE_ROWS.map((g) => ({ id: `genre-${g.title}`, title: g.title, items: titles.filter((p) => { const genre = facts(p)?.mediaType === 'movie' ? g.movieGenre : g.tvGenre; return !!genre && !!facts(p)?.genreIDs?.includes(genre); }) })),
  ];
}

/** Titels met een beeld voor op de tegel van een dienst: liefst series die de dienst zelf heeft uitgebracht. */
export async function serviceFaces(id: string): Promise<TMDBItem[]> {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return [];
  const by = await makersOf(s);
  const own = by ? (await pagesOf('series', 2, { with_networks: by })).filter((x) => x.backdropPath) : [];
  if (own.length >= 3) return own;
  const ids = await numbersOf('movie', s);
  const known = await verdictsOf(s);
  const films = ids ? await pagesOf('movie', 2, offerOf(s, ids)) : [];
  return [...own, ...films.filter((x) => known[x.id] === 1), ...films].filter((x) => x.backdropPath);
}

/** Per pagina welke diensten er het laatst zijn gevonden */
const found = new Map<Kind, { key: string; list: FoundService[]; done: boolean }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const busy = new Map<Kind, string>();

async function search(kind: Kind, m: Matcher, libraryKey: string, key: string, save: boolean) {
  if (busy.get(kind) === key || (found.get(kind)?.key === key && found.get(kind)!.done)) return;
  busy.set(kind, key);
  const images = new Map<string, string[]>();
  const used = new Set<string>();
  // Is er net een mediaserver bij gekomen of weggehaald, dan klopt de vorige lijst niet meer
  const last = found.get(kind);
  const before = last && last.key.includes(':alles') === key.includes(':alles') ? last.list : [];
  const show = (done: boolean) => {
    if (busy.get(kind) !== key) return;
    // Zolang er nog wordt gezocht, blijft staan wat er al stond
    const list = SERVICES.flatMap((s): FoundService[] => (images.has(s.id) ? [{ id: s.id, title: s.title, images: images.get(s.id)! }] : done && images.size ? [] : before.filter((x) => x.id === s.id)));
    found.set(kind, { key, list, done: done && images.size > 0 });
    if (save && kind !== 'all' && list.length) saveHome(kind, { services: list });
    changed();
  };
  const kinds = kindsOf(kind);
  const add = (id: string, list: PosterItem[]) => {
    if (!list.length) return;
    // Elk beeld hoort bij hooguit één dienst
    const art = list.map((x) => x.subject.tmdb?.backdropPath).filter((x): x is string => !!x && !used.has(x)).slice(0, 6);
    art.forEach((x) => used.add(x));
    images.set(id, art.length ? art.map((x) => tmdbImage(x, 'w780')!) : list.map((x) => x.posterURL).filter((x): x is string => !!x).slice(0, 4));
    show(false);
  };
  await runLimited(SERVICES.map((s) => async () => (busy.get(kind) === key ? mixed(await Promise.all(kinds.map((k) => titlesOf(k, s, m, libraryKey)))) : [])), 2, (i, list) => add(SERVICES[i].id, list));
  show(true);
  if (busy.get(kind) === key) busy.delete(kind);
}

/** De streamingdiensten die de app in je playlist herkent. */
export function useServices(kind: Kind, enabled: boolean): { list: FoundService[]; searching: boolean } {
  const library = useLibrary();
  const metaLang = usePref('metaLang');
  const [, redraw] = useState(0);
  useEffect(() => { const l = () => redraw((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const matcher: Matcher = { matchMovie: library.matchMovie, matchSeries: library.matchSeries, movies: library.movies, series: library.series, categories: library.snapshot.categories };
  const key = `${library.contentKey}|${metaLang}`;
  useEffect(() => {
    if (!enabled || !library.snapshot.loadedAt) return;
    search(kind, matcher, library.contentKey, key, true).catch(() => { busy.delete(kind); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, enabled, key, library.snapshot.loadedAt]);
  const now = found.get(kind);
  // De vorige keer gevonden: die staan er meteen
  const list = useMemo(() => now?.list ?? (kind === 'all' ? [] : cachedHome(kind)?.services ?? []).flatMap((x) => { const s = SERVICES.find((y) => y.id === x.id); return s ? [{ ...x, title: s.title }] : []; }), [now, kind]);
  return { list, searching: busy.has(kind) };
}
