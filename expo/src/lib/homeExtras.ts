import { runLimited, toPosters } from './discover';
import type { Extras, NewEpisode } from './homeCache';
import * as TMDB from './tmdb';
import { type Episode, isFinished, type Movie, type Series, type TMDBItem, type WatchProgress } from './types';
import { tmdbPoster } from './utils';

interface Library {
  matchMovie(t: TMDBItem): Movie | undefined;
  matchSeries(t: TMDBItem): Series | undefined;
  snapshot: { movies: Movie[]; series: Series[] };
  episodes(series: Series): Promise<Episode[]>;
}
interface Watching { progress: Record<string, WatchProgress>; watched: ReadonlySet<string>; favorites: ReadonlySet<string> }

const DAY = 864e5;
/** Zo lang na de uitzending telt een aflevering als nieuw */
const NEW_DAYS = 45;
const recent = (progress: Watching['progress']) => Object.values(progress).filter((p) => p.kind !== 'live').sort((a, b) => b.updatedAt - a.updatedAt);

/** Titels die lijken op het laatste wat je keek. Vindt die te weinig in je playlist, dan de titel daarvoor. */
export async function loadBecause(kind: 'all' | 'movie' | 'series', library: Library, { progress, watched }: Watching): Promise<Extras['because']> {
  const tried = new Set<string>();
  for (const p of recent(progress)) {
    if ((kind !== 'all' && p.kind !== kind) || p.position < 180) continue;
    const id = p.seriesID ?? p.id;
    if (tried.has(id)) continue;
    if (tried.size === 6) break;
    tried.add(id);
    const movie = p.kind === 'movie' ? library.snapshot.movies.find((m) => m.id === id) : undefined;
    const series = p.seriesID ? library.snapshot.series.find((x) => x.id === id) : undefined;
    const own = movie ?? series;
    if (!own) continue;
    const item = await TMDB.resolve(own.tmdbID, own.title, own.year, p.kind);
    if (!item) continue;
    const items = toPosters(await TMDB.similar(item), library).filter((x) => x.id !== id && !watched.has(x.id) && !(progress[x.id] && isFinished(progress[x.id])));
    if (items.length >= 3) return { title: item.title, poster: tmdbPoster(item) ?? own.posterURL, items };
  }
  return undefined;
}

/** Nieuwe afleveringen van series die je volgt (Favorieten en wat je keek), als ze in je playlist staan en je ze nog niet zag. */
export async function loadNewEpisodes(library: Library, { progress, watched, favorites }: Watching): Promise<NewEpisode[]> {
  const byID = new Map(library.snapshot.series.map((s) => [s.id, s]));
  const followed = [...new Set([...recent(progress).map((p) => p.seriesID), ...favorites])].map((id) => byID.get(id ?? '')).filter((s): s is Series => !!s).slice(0, 30);
  const found: NewEpisode[] = [];
  await runLimited(followed.map((s) => async () => {
    const item = await TMDB.resolve(s.tmdbID, s.title, s.year, 'series');
    const last = item && await TMDB.latestEpisode(item.id);
    if (!last || Date.now() - new Date(last.airDate).getTime() > NEW_DAYS * DAY) return;
    const mine = (await library.episodes(s)).find((e) => e.season === last.season && e.number === last.number);
    if (!mine || watched.has(mine.id) || (progress[mine.id] && isFinished(progress[mine.id]))) return;
    found.push({ id: s.id, title: item.title, season: last.season, number: last.number, airDate: last.airDate, imageURL: last.imageURL, logoURL: (await TMDB.detailsOrUndefined(item))?.logoURL });
  }), 3, () => {});
  return found.sort((a, b) => b.airDate.localeCompare(a.airDate));
}

/** "vandaag", "gisteren" of "3 dagen geleden" */
export function airedAgo(airDate: string): string {
  const [y, m, d] = airDate.split('-').map(Number);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(y, m - 1, d).getTime()) / DAY);
  return days <= 0 ? 'vandaag' : days === 1 ? 'gisteren' : days < 14 ? `${days} dagen geleden` : `${Math.round(days / 7)} weken geleden`;
}
