import { useEffect, useMemo, useState } from 'react';
import { getPrefs, usePref } from '@/lib/prefs';
import { useLibrary } from '@/state/AppState';
import { buildRow, GENRE_ROWS, type Matcher, runLimited, toPosters } from './discover';
import { loadCatalogue, saveCatalogue } from './catalogue';
import { cachedHome, saveHome } from './homeCache';
import { sortPosters } from './sortTitles';
import { discoverRaw, lookUp, networksOf, providerIDs } from './tmdb';
import type { Movie, PosterItem, Series, TMDBItem } from './types';
import { posterFromMovie, posterFromSeries, tmdbImage } from './utils';

interface Known {
  id: string; title: string;
  /** Zo heet de dienst in de mappen van een playlist */
  folder: RegExp;
  /** Vaste nummers bij TMDB; anders zoeken we de dienst daar op naam op */
  ids?: string; name?: RegExp;
  region?: string;
  /** Hier te krijgen: ook zonder eigen map herkennen, aan de titels */
  here?: boolean;
}

/** Diensten die de app kan herkennen. Wat er in je playlist staat, bepaalt welke je ziet. */
const SERVICES: Known[] = [
  { id: 'netflix', title: 'Netflix', folder: /netflix|\bnf\b/i, ids: '8', here: true },
  { id: 'prime', title: 'Prime Video', folder: /\bprime\b|amazon/i, ids: '119', here: true },
  { id: 'disney', title: 'Disney+', folder: /disney/i, ids: '337', here: true },
  { id: 'apple', title: 'Apple TV+', folder: /apple ?tv|\bapple\b/i, ids: '350', here: true },
  { id: 'hbo', title: 'HBO Max', folder: /\bhbo\b|(?<!vrt ?)\bmax\b/i, ids: '1899', here: true },
  { id: 'videoland', title: 'Videoland', folder: /videoland/i, name: /^videoland/i, here: true },
  { id: 'viaplay', title: 'Viaplay', folder: /viaplay/i, name: /^viaplay$/i, here: true },
  { id: 'skyshowtime', title: 'SkyShowtime', folder: /sky ?showtime/i, ids: '1773', here: true },
  { id: 'paramount', title: 'Paramount+', folder: /paramount/i, ids: '531|2303|2616|582', here: true },
  { id: 'npo', title: 'NPO Start', folder: /\bnpo\b/i, name: /^npo\b/i, here: true },
  { id: 'nlziet', title: 'NLZIET', folder: /nl ?ziet/i, name: /^nlziet/i, here: true },
  { id: 'discovery', title: 'Discovery+', folder: /discovery/i, name: /^discovery ?(\+|plus)$/i, here: true },
  { id: 'crunchyroll', title: 'Crunchyroll', folder: /crunchy ?roll/i, name: /^crunchyroll$/i, here: true },
  { id: 'canal', title: 'CANAL+', folder: /canal ?(\+|plus)/i, name: /^canal ?(\+|plus)$/i, region: 'FR' },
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
  { id: 'sky', title: 'Sky', folder: /\bsky\b(?! ?showtime)/i, name: /^sky go$/i, region: 'GB' },
  { id: 'bbc', title: 'BBC iPlayer', folder: /\bbbc\b|iplayer/i, name: /^bbc iplayer$/i, region: 'GB' },
  { id: 'itvx', title: 'ITVX', folder: /\bitvx?\b/i, name: /^itvx$/i, region: 'GB' },
  { id: 'hulu', title: 'Hulu', folder: /\bhulu\b/i, name: /^hulu$/i, region: 'US' },
  { id: 'peacock', title: 'Peacock', folder: /peacock/i, name: /^peacock premium$/i, region: 'US' },
  { id: 'starz', title: 'STARZ', folder: /\bstarz\b/i, name: /^starz$/i, region: 'US' },
  { id: 'amc', title: 'AMC+', folder: /\bamc\b/i, name: /^amc\+$/i, region: 'US' },
  { id: 'shudder', title: 'Shudder', folder: /shudder/i, name: /^shudder$/i, region: 'US' },
  { id: 'exxen', title: 'Exxen', folder: /\bexxen\b/i, name: /^exxen$/i, region: 'TR' },
  { id: 'gain', title: 'GAİN', folder: /\bga[iİ]n\b/i, name: /^ga[iİ]n$/i, region: 'TR' },
  { id: 'blutv', title: 'BluTV', folder: /\bblu ?tv\b/i, name: /^blutv$/i, region: 'TR' },
  { id: 'tabii', title: 'tabii', folder: /\btabii\b/i, name: /^tabii$/i, region: 'TR' },
  { id: 'tod', title: 'TOD', folder: /\btod\b/i, name: /^tod/i, region: 'TR' },
  { id: 'shahid', title: 'Shahid', folder: /shahid/i, name: /^shahid/i, region: 'AE' },
  { id: 'osn', title: 'OSN+', folder: /\bosn\b/i, name: /^osn/i, region: 'AE' },
  { id: 'zee5', title: 'ZEE5', folder: /zee ?5/i, name: /^zee5$/i, region: 'IN' },
  { id: 'hotstar', title: 'Hotstar', folder: /hotstar/i, name: /hotstar$/i, region: 'IN' },
  { id: 'sonyliv', title: 'Sony LIV', folder: /sony ?liv/i, name: /^sony ?liv$/i, region: 'IN' },
];

/** Zoveel titels uit het aanbod van een dienst moeten er in je playlist staan als er geen map naar heet */
const ENOUGH = 5;
/** Zoveel titels van één dienst hooguit */
const MAX = 3000;
export interface FoundService { id: string; title: string; images: string[] }
type Kind = 'all' | 'movie' | 'series';

/** Zoveel titels zonder nummer worden per dienst hooguit apart opgezocht, de nieuwste eerst */
const LOOK_UP = 300;

const poster = (kind: 'movie' | 'series', x: Movie | Series, item?: TMDBItem) => (kind === 'movie' ? posterFromMovie(x as Movie, item) : posterFromSeries(x as Series, item));

/** Wat er in de mappen van een dienst staat */
function inFolders(kind: 'movie' | 'series', s: Known, m: Matcher): (Movie | Series)[] {
  const folders = new Set(m.categories.filter((c) => s.folder.test(c.raw ?? c.name)).map((c) => c.id));
  if (!folders.size) return [];
  return (kind === 'movie' ? m.movies : m.series).filter((x) => !!x.categoryID && folders.has(x.categoryID));
}

const numbersOf = async (kind: 'movie' | 'series', s: Known) => s.ids ?? (s.name ? providerIDs(kind, s.region ?? 'NL', s.name) : undefined);

const checks = new Map<string, Promise<PosterItem[] | undefined>>();
let checksKey = '';
/** Als titlesOf, maar dan met alles uit de mappen dat volgens het hele aanbod ook echt bij de dienst te zien is. */
function checkedTitles(kind: 'movie' | 'series', s: Known, m: Matcher, libraryKey: string, /** Ook zonder map in de playlist */ whole = false): Promise<PosterItem[] | undefined> {
  const key = `${libraryKey}|${getPrefs().titleSort}|${getPrefs().metaLang}`;
  if (checksKey !== key) { checks.clear(); checksKey = key; }
  const id = `${s.id}-${kind}`;
  let check = checks.get(id);
  if (!check) {
    check = compare(kind, s, m, whole).catch(() => undefined);
    checks.set(id, check);
    // Geen verbinding: de volgende keer opnieuw
    check.then((r) => { if (!r && checks.get(id) === check) checks.delete(id); });
  }
  return check;
}

async function compare(kind: 'movie' | 'series', s: Known, m: Matcher, whole: boolean): Promise<PosterItem[] | undefined> {
  const own = inFolders(kind, s, m);
  const ids = own.length || whole ? await numbersOf(kind, s) : undefined;
  if (!ids) return undefined;
  const name = `${s.id}-${kind}`;
  const all = await loadCatalogue(name, kind, ids, s.region ?? 'NL');
  if (!all) return undefined;
  const items = new Map<string, PosterItem>();
  const byNumber = new Map(all.items.map((x) => [x.id, x]));
  // In stukken, zodat de app intussen soepel blijft
  for (let i = 0; i < all.items.length; i += 400) {
    for (const p of toPosters(all.items.slice(i, i + 400), m)) if (!items.has(p.id)) items.set(p.id, p);
    await new Promise((r) => setTimeout(r, 0));
  }
  const left: (Movie | Series)[] = [];
  let confirmed = 0;
  for (const x of own) {
    const known = x.tmdbID ? byNumber.get(x.tmdbID) : undefined;
    const p = poster(kind, x, known);
    if (known && !items.has(p.id)) items.set(p.id, p);
    if (items.has(p.id)) confirmed++;
    else if (!x.tmdbID) left.push(x);
  }
  // Anders geschreven titels zonder nummer: opzoeken om welke het gaat
  const todo = left.sort((a, b) => (b.added ?? 0) - (a.added ?? 0)).slice(0, LOOK_UP);
  const fresh = todo.filter((x) => all.looked[x.id] === undefined);
  let count = 0;
  // Met twee tegelijk: dit is werk voor op de achtergrond, de pagina zelf gaat voor
  await runLimited(fresh.map((x) => () => lookUp(undefined, x.title, x.year, kind)), 2, (i, item) => {
    const x = fresh[i];
    const year = Number(item?.releaseDate?.slice(0, 4)) || undefined;
    all.looked[x.id] = item && (!x.year || !year || Math.abs(x.year - year) <= 1) ? item.id : 0;
    // Tussendoor bewaren: sluit je de app halverwege, dan begint hij de volgende keer niet overnieuw
    if (++count % 100 === 0) saveCatalogue(name, all);
  });
  if (fresh.length) saveCatalogue(name, all);
  for (const x of todo) {
    const item = byNumber.get(all.looked[x.id]);
    if (item) { const p = poster(kind, x, item); items.set(p.id, p); confirmed++; }
  }
  // Van sommige diensten weet TMDB niets of bijna niets; dan zegt de map meer
  if (!all.items.length || (!s.here && confirmed < own.length / 5)) for (const x of own) { const p = poster(kind, x); if (!items.has(p.id)) items.set(p.id, p); }
  return sortPosters([...items.values()], getPrefs().titleSort, m).slice(0, MAX);
}

/** Titels van een dienst in de playlist volgens TMDB; de mappen tellen alleen mee als TMDB de dienst niet kent. Leeg = staat er niet in. */
async function titlesOf(kind: 'movie' | 'series', s: Known, m: Matcher, libraryKey: string): Promise<PosterItem[]> {
  const sort = getPrefs().titleSort;
  const own = inFolders(kind, s, m);
  if (!own.length && !s.here) return [];
  const ids = await numbersOf(kind, s);
  const items = ids
    ? await buildRow(kind, `service-${s.id}`, { with_watch_providers: ids, watch_region: s.region ?? 'NL', with_watch_monetization_types: 'flatrate|free|ads' }, () => false, m, libraryKey, sort, MAX)
    : sortPosters(own.map((x) => poster(kind, x)), sort, m);
  return own.length || items.length >= ENOUGH ? items : [];
}

export interface ServicePage { id: string; title: string; kind: Kind; items: PosterItem[] }
/** Het hele aanbod van een dienst, ook wat niet in je playlist staat. Duurt de eerste keer even; undefined als het niet lukt. */
export async function wholeOffer({ id, kind }: ServicePage, m: Matcher, libraryKey: string): Promise<PosterItem[] | undefined> {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return undefined;
  const lists = await Promise.all((kind === 'all' ? ['movie', 'series'] as const : [kind]).map((k) => checkedTitles(k, s, m, libraryKey, true)));
  return lists.every((l) => !!l) ? lists.flat() : undefined;
}
export interface ServiceList { id: string; title: string; items: PosterItem[] }
const daysAgo = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
/** Zoveel stemmen maken dat je een titel waarschijnlijk kent */
const HEARD_OF = '20';

/**
 * De rijen op de pagina van een dienst, op volgorde van wat nu het meest wordt bekeken: Populair, Nieuw (echt net uitgekomen),
 * Hoogst gewaardeerd, eigen series van de dienst en daarna de genres. m bepaalt of ook titels van buiten je playlist meedoen.
 * onRow komt per rij, zodra die binnen is. Kent TMDB de dienst niet, dan komt er niets.
 */
export async function serviceRows({ id, title, kind }: ServicePage, m: Pick<Matcher, 'matchMovie' | 'matchSeries'>, onRow: (row: ServiceList & { at: number }) => void): Promise<void> {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return;
  const region = s.region ?? 'NL';
  const kinds = kind === 'all' ? ['movie', 'series'] as const : [kind];
  const numbers = await Promise.all(kinds.map((k) => numbersOf(k, s)));
  const mix = (lists: TMDBItem[][]) => toPosters(Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i])).flat().filter((x) => !!x), m);
  const ask = (k: 'movie' | 'series', pages: number, params: Record<string, string>) => {
    const ids = numbers[kinds.indexOf(k as never)];
    return !ids ? Promise.resolve([] as TMDBItem[]) : Promise.all(Array.from({ length: pages }, (_, i) => discoverRaw(k, { with_watch_providers: ids, watch_region: region, sort_by: 'popularity.desc', ...params, page: String(i + 1) }))).then((l) => l.flat());
  };
  const each = async (load: (k: 'movie' | 'series') => Promise<TMDBItem[]>) => mix(await Promise.all(kinds.map(load)));
  /** Uitgekomen in de laatste zoveel dagen: eerst kijken wat ervan bekend is, dan de nieuwste voorop */
  const released = (days: number) => each(async (k) => {
    const date = k === 'movie' ? 'primary_release_date' : 'first_air_date';
    return (await ask(k, 4, { [`${date}.gte`]: daysAgo(days), [`${date}.lte`]: daysAgo(0), 'vote_count.gte': '5' })).sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
  });
  const rows: { id: string; title: string; load(): Promise<PosterItem[]> }[] = [
    { id: 'popular', title: `Populair op ${title}`, load: () => each((k) => ask(k, 5, {})) },
    { id: 'new', title: kind === 'movie' ? 'Nieuwe films' : kind === 'series' ? 'Nieuwe series' : 'Nieuw', load: async () => { const year = await released(365); return year.length >= 6 ? year : released(730); } },
    { id: 'top', title: 'Hoogst gewaardeerd', load: () => each((k) => ask(k, 4, { sort_by: 'vote_average.desc', 'vote_count.gte': k === 'movie' ? '700' : '250' })) },
    ...(kind === 'movie' ? [] : [{ id: 'own', title: `Gemaakt door ${title}`, load: async () => { const f = await serviceFaces(id); return f.makers.length ? toPosters(f.titles, m) : []; } }]),
    ...GENRE_ROWS.map((g) => ({ id: `genre-${g.title}`, title: g.title, load: () => each((k) => { const genre = k === 'movie' ? g.movieGenre : g.tvGenre; return genre ? ask(k, 3, { with_genres: String(genre), 'vote_count.gte': HEARD_OF }) : Promise.resolve([]); }) })),
  ];
  await runLimited(rows.map((r) => r.load), 3, (at, items) => onRow({ at, id: rows[at].id, title: rows[at].title, items }));
}

/** Zoveel stemmen heeft een titel op zijn minst, zodat je hem waarschijnlijk herkent */
const KNOWN = '200';
/**
 * Titels die echt bij een dienst horen, met een beeld erbij: liefst series die de dienst zelf heeft gemaakt.
 * makers zijn de nummers waaronder dat gebeurt; die hoeven maar één keer te worden opgezocht.
 */
export async function serviceFaces(id: string, makers?: number[]): Promise<{ titles: TMDBItem[]; makers: number[] }> {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return { titles: [], makers: [] };
  const offered = async (kind: 'movie' | 'series') => {
    const ids = await numbersOf(kind, s);
    return ids ? discoverRaw(kind, { with_watch_providers: ids, watch_region: s.region ?? 'NL', sort_by: 'popularity.desc' }) : [];
  };
  const shows = makers?.length ? [] : await offered('series');
  const by = new Set(makers);
  if (!by.size) await runLimited(shows.slice(0, 14).map((x) => () => networksOf(x.id)), 4, (_, list) => list.forEach((n) => { if (s.folder.test(n.name)) by.add(n.id); }));
  const own = async (extra: Record<string, string>) => (by.size ? (await discoverRaw('series', { with_networks: [...by].join('|'), sort_by: 'popularity.desc', ...extra })).filter((x) => x.backdropPath) : []);
  let titles = await own({ 'vote_count.gte': KNOWN });
  // Een kleine dienst heeft weinig series met veel stemmen
  if (titles.length < 6) titles = [...titles, ...(await own({})).filter((x) => !titles.some((y) => y.id === x.id))];
  // Maakt de dienst zelf niets, dan iets bekends uit het aanbod
  if (titles.length < 3) titles = [...titles, ...shows, ...await offered('movie')].filter((x) => x.backdropPath);
  return { titles, makers: [...by] };
}

/** Per pagina wat er het laatst is gevonden, met alle titels erbij */
const found = new Map<Kind, { key: string; list: FoundService[]; items: Map<string, PosterItem[]>; done: boolean }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const busy = new Map<Kind, string>();

async function search(kind: Kind, m: Matcher, libraryKey: string, key: string, save: boolean) {
  if (busy.get(kind) === key || (found.get(kind)?.key === key && found.get(kind)!.done)) return;
  busy.set(kind, key);
  const items = new Map<string, PosterItem[]>();
  const images = new Map<string, string[]>();
  const used = new Set<string>();
  // Is "Alleen uit mijn playlist" net omgezet, dan klopt de vorige lijst niet meer
  const last = found.get(kind);
  const before = last && last.key.includes(':alles') === key.includes(':alles') ? last.list : [];
  const show = (done: boolean) => {
    if (busy.get(kind) !== key) return;
    // Zolang er nog wordt gezocht, blijft staan wat er al stond
    const list = SERVICES.flatMap((s): FoundService[] => (images.has(s.id) ? [{ id: s.id, title: s.title, images: images.get(s.id)! }] : done && items.size ? [] : before.filter((x) => x.id === s.id)));
    found.set(kind, { key, list, items, done: done && items.size > 0 });
    if (save && kind !== 'all' && list.length) saveHome(kind, { services: list });
    changed();
  };
  const kinds = kind === 'all' ? ['movie', 'series'] as const : [kind];
  // Op Start films en series om en om
  const mixed = (lists: PosterItem[][]) => Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i])).flat().filter((x) => !!x);
  const add = (id: string, list: PosterItem[]) => {
    if (!list.length) return;
    items.set(id, list);
    // Elk beeld hoort bij hooguit één dienst; kent TMDB de titels niet, dan de posters
    const art = list.map((x) => x.subject.tmdb?.backdropPath).filter((x): x is string => !!x && !used.has(x)).slice(0, 6);
    art.forEach((x) => used.add(x));
    // De beelden wisselen niet meer als de lijst later langer wordt
    if (!images.has(id)) images.set(id, art.length ? art.map((x) => tmdbImage(x, 'w780')!) : list.map((x) => x.posterURL).filter((x): x is string => !!x).slice(0, 4));
    show(false);
  };
  // Eerst wat snel te vinden is, daarna de mappen vergelijken met het hele aanbod
  await runLimited(SERVICES.map((s) => async () => (busy.get(kind) === key ? mixed(await Promise.all(kinds.map((k) => titlesOf(k, s, m, libraryKey)))) : [])), 2, (i, list) => add(SERVICES[i].id, list));
  const named = SERVICES.filter((s) => kinds.some((k) => inFolders(k, s, m).length));
  await runLimited(named.map((s) => async () => {
    if (busy.get(kind) !== key) return [];
    const lists = await Promise.all(kinds.map((k) => checkedTitles(k, s, m, libraryKey)));
    if (!lists.some(Boolean)) return [];
    return mixed(await Promise.all(lists.map((l, i) => l ?? titlesOf(kinds[i], s, m, libraryKey))));
  }), 1, (i, list) => add(named[i].id, list));
  show(true);
  if (busy.get(kind) === key) busy.delete(kind);
}

/** De streamingdiensten die de app in je playlist herkent. */
export function useServices(kind: Kind, enabled: boolean): { list: FoundService[]; searching: boolean; titles(id: string): Promise<PosterItem[]> } {
  const library = useLibrary();
  const metaLang = usePref('metaLang');
  const [, redraw] = useState(0);
  useEffect(() => { const l = () => redraw((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const matcher: Matcher = { matchMovie: library.matchMovie, matchSeries: library.matchSeries, movies: library.movies, series: library.series, categories: library.snapshot.categories };
  const key = `${library.contentKey}|${getPrefs().titleSort}|${metaLang}`;
  useEffect(() => {
    if (!enabled || !library.snapshot.loadedAt) return;
    search(kind, matcher, library.contentKey, key, true).catch(() => { busy.delete(kind); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, enabled, key, library.snapshot.loadedAt]);
  const now = found.get(kind);
  // De vorige keer gevonden: die staan er meteen
  const list = useMemo(() => now?.list ?? (kind === 'all' ? [] : cachedHome(kind)?.services ?? []).flatMap((x) => { const s = SERVICES.find((y) => y.id === x.id); return s ? [{ ...x, title: s.title }] : []; }), [now, kind]);
  return {
    list, searching: busy.has(kind),
    titles: async (id) => now?.items.get(id) ?? (await Promise.all((kind === 'all' ? ['movie', 'series'] as const : [kind]).map((k) => titlesOf(k, SERVICES.find((s) => s.id === id)!, matcher, library.contentKey)))).flat(),
  };
}
