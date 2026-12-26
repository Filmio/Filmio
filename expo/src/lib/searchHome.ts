import { Image } from 'expo-image';
import { useSyncExternalStore } from 'react';
import { resolveTile, runLimited, TILES, type TileResult } from './discover';
import { getPrefs } from './prefs';
import * as TMDB from './tmdb';
import type { LibrarySnapshot, Movie, PosterItem, Series, TMDBItem } from './types';
import { posterFromMovie, posterFromSeries, tmdbBackdrop, uniqueBy } from './utils';

/**
 * Het overzicht van Zoeken: trending en alle tegels. Wordt kort na het opstarten op de achtergrond klaargezet,
 * met de afbeeldingen erbij, zodat alles er al staat als je Zoeken opent.
 */
interface SearchHome { trending: { title: string; items: PosterItem[] }[]; tiles: Record<string, TileResult> }
interface Source {
  contentKey: string; showOutside: boolean; movies: Movie[]; series: Series[]; recentMovies: Movie[]; snapshot: LibrarySnapshot;
  matchMovie(t: TMDBItem): Movie | undefined; matchSeries(t: TMDBItem): Series | undefined;
}

const EMPTY: SearchHome = { trending: [], tiles: {} };
/** Trending verandert; daarna stil verversen, terwijl het oude blijft staan */
const FRESH = 3 * 3600_000;
let home = EMPTY;
let key = '';
let at = 0;
const listeners = new Set<() => void>();
const show = (next: SearchHome) => { home = next; listeners.forEach((l) => l()); };
export const useSearchHome = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => home);

const pause = () => new Promise((r) => setTimeout(r, 0));

/** Elke tegel een eigen achtergrond: de eerste afbeelding die nog niet gebruikt is. */
export function tileImages(tiles: SearchHome['tiles']): Record<string, string | undefined> {
  const used = new Set<string>();
  const out: Record<string, string | undefined> = {};
  for (const def of TILES) {
    const r = tiles[def.id];
    if (!r) continue;
    const pick = r.images.find((u) => !used.has(u)) ?? r.imageURL;
    if (pick) used.add(pick);
    out[def.id] = pick;
  }
  return out;
}

export async function prepareSearch(library: Source) {
  const { movies, series, recentMovies } = library;
  const contentKey = `${library.contentKey}|${getPrefs().metaLang}`;
  if (key === contentKey && Date.now() - at < FRESH) return;
  const changed = key !== contentKey;
  key = contentKey;
  at = Date.now();
  const mine = at;
  const current = () => key === contentKey && at === mine;
  // Geen films of series (bv. uitgezet in de playlist): ook geen trending of tegels tonen
  if (!movies.length && !series.length && !library.showOutside) { show(EMPTY); return; }

  const [hotMovies, hotSeries] = await Promise.all([TMDB.trendingOrEmpty('movie'), TMDB.trendingOrEmpty('series')]);
  if (!current()) return;
  const mapped = uniqueBy([...hotMovies.flatMap((m, i) => (hotSeries[i] ? [m, hotSeries[i]] : [m])), ...hotSeries.slice(hotMovies.length)].map((i) => {
    if (i.mediaType === 'movie') { const m = library.matchMovie(i); return m ? posterFromMovie(m, i) : undefined; }
    const s = library.matchSeries(i);
    return s ? posterFromSeries(s, i) : undefined;
  }).filter((x): x is PosterItem => !!x), (p) => p.id).map((p, i) => ({ ...p, rank: i + 1 }));
  const trending = [
    // Films en series samen, om en om (beide lijsten staan al op populariteit)
    { title: 'Trending', items: mapped },
    { title: 'Recent toegevoegd', items: recentMovies.map((m) => posterFromMovie(m)) },
  ].filter((t) => t.items.length);
  show({ trending, tiles: changed && !Object.keys(home.tiles).length ? {} : home.tiles });

  const matcher = { matchMovie: library.matchMovie, matchSeries: library.matchSeries, movies, series, categories: library.snapshot.categories, outside: library.showOutside };
  const tiles: SearchHome['tiles'] = {};
  await runLimited(TILES.map((def) => async () => { await pause(); return resolveTile(def, matcher, contentKey); }), 4, (i, result) => {
    tiles[TILES[i].id] = result;
    // Wat er al stond blijft staan tot het nieuwe er is
    if (current()) show({ ...home, tiles: { ...home.tiles, [TILES[i].id]: result } });
  });
  if (!current()) return;
  // Zonder internet is er niets gevonden: dan bij de volgende keer openen opnieuw
  if (!Object.values(tiles).some((t) => t.items.length)) at = 0;
  const pictures = [...trending.map((t) => tmdbBackdrop(t.items[0].subject.tmdb) ?? t.items[0].posterURL), ...Object.values(tileImages(home.tiles))].filter((u): u is string => !!u);
  Image.prefetch(pictures, 'memory-disk').catch(() => {});
}
