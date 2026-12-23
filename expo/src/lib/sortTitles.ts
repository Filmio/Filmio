import type { Prefs } from './prefs';
import type { PosterItem } from './types';

/** Sorteren van films en series volgens Instellingen → Inhoud. Overal dezelfde regels. */
export type TitleSort = Prefs['titleSort'];
interface Sortable { id: string; title: string; year?: number; rating?: number; added?: number }

const names = new Intl.Collator('nl', { numeric: true, sensitivity: 'base' });

// Plaats in de playlist, per lijst één keer uitgerekend
const positions = new WeakMap<object, Map<string, number>>();
function positionsIn(list: readonly { id: string }[]): Map<string, number> {
  let map = positions.get(list);
  if (!map) { map = new Map(list.map((x, i) => [x.id, i])); positions.set(list, map); }
  return map;
}

/**
 * Nieuwste eerst, met de datum waarop de titel in de playlist kwam. Zonder datum staan ze achteraan,
 * de onderste in de playlist eerst: daar komen nieuwe titels bij.
 */
function compareTitles(sort: TitleSort, at: (x: Sortable) => number): (a: Sortable, b: Sortable) => number {
  switch (sort) {
    case 'az': return (a, b) => names.compare(a.title, b.title);
    case 'year': return (a, b) => (b.year ?? 0) - (a.year ?? 0) || (b.added ?? 0) - (a.added ?? 0);
    case 'rating': return (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.year ?? 0) - (a.year ?? 0);
    case 'playlist': return (a, b) => at(a) - at(b);
    default: return (a, b) => (b.added ?? 0) - (a.added ?? 0) || at(b) - at(a);
  }
}

export function sortTitles<T extends Sortable>(list: readonly T[], sort: TitleSort, library: readonly { id: string }[]): T[] {
  const at = positionsIn(library);
  return [...list].sort(compareTitles(sort, (x) => at.get(x.id) ?? 0));
}

export function sortPosters(items: PosterItem[], sort: TitleSort, library: { movies: readonly { id: string }[]; series: readonly { id: string }[] }): PosterItem[] {
  const movies = positionsIn(library.movies);
  const series = positionsIn(library.series);
  const at = (x: Sortable) => movies.get(x.id) ?? series.get(x.id) ?? 0;
  const compare = compareTitles(sort, at);
  return items
    .map((p) => {
      const own = p.subject.movie ?? p.subject.series;
      const tmdb = p.subject.tmdb;
      const year = own?.year ?? (tmdb?.releaseDate ? Number(tmdb.releaseDate.slice(0, 4)) || undefined : undefined);
      return { p, k: { id: p.id, title: tmdb?.title ?? p.title, year, rating: own?.rating || tmdb?.voteAverage, added: own?.added } };
    })
    .sort((a, b) => compare(a.k, b.k))
    .map((x) => x.p);
}
