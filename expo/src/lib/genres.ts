import AsyncStorage from '@/lib/store';
import * as TMDB from './tmdb';
import type { Movie, Series } from './types';
import { normalize } from './utils';

/**
 * Onthoudt bij welke genres een titel uit de playlist hoort. Zo staan ook de nieuwste titels in de rijen Actie,
 * Drama enzovoort, en niet alleen de bekendste.
 */
const KEY = 'watchtivo.genres.v1';
const NEWEST = 250;
const known = new Map<string, number[]>();
/** Kent TMDB een titel niet, dan staat er min de dag waarop dat bleek; na een week proberen we het nog eens */
const day = () => Math.floor(Date.now() / 864e5);
const settled = (id: string) => { const list = known.get(id); return !!list && (!(list[0] < 0) || day() + list[0] < 7); };
export const genresLoaded = AsyncStorage.getItem(KEY).then((raw) => { if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, number[]>)) known.set(k, v); }).catch(() => {});
let running = '';
// Dezelfde namen komen duizenden keren voor: antwoord onthouden
const answers = new WeakMap<string[], Map<string, boolean>>();

export function hasGenre(x: Movie | Series, genre: number, keywords: string[]): boolean {
  if (known.get(x.id)?.includes(genre)) return true;
  return !!x.genre && matches(x.genre, keywords);
}
/** Past een van de woorden bij deze naam? ("NL | Actie", "Drama / Crime") */
export function matches(name: string, keywords: string[]): boolean {
  let seen = answers.get(keywords);
  if (!seen) { seen = new Map(); answers.set(keywords, seen); }
  let hit = seen.get(name);
  if (hit === undefined) { const n = normalize(name); hit = keywords.some((k) => n.includes(k)); seen.set(name, hit); }
  return hit;
}

/** Zoekt de genres op van de nieuwste titels, een paar tegelijk en maar één keer per titel. */
export async function learnGenres(kind: 'movie' | 'series', newest: (Movie | Series)[], onChange: () => void) {
  await genresLoaded;
  const todo = newest.slice(0, NEWEST).filter((x) => !settled(x.id) && !x.genre);
  const job = `${kind}:${todo.length}:${todo[0]?.id ?? ''}`;
  if (!todo.length || running.includes(job) || !TMDB.hasTMDBKey()) return;
  running += `|${job}`;
  let i = 0;
  let fresh = 0;
  const flush = () => {
    if (!fresh) return;
    fresh = 0;
    AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...known].slice(-6000)))).catch(() => {});
    onChange();
  };
  const worker = async () => {
    while (i < todo.length) {
      const x = todo[i++];
      try {
        const item = await TMDB.lookUp(x.tmdbID, x.title, x.year, kind);
        known.set(x.id, item ? item.genreIDs ?? [] : [-day()]);
      } catch {
        continue; // geen verbinding: volgende keer opnieuw
      }
      if (++fresh >= 80) flush();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  flush();
  running = running.replace(`|${job}`, '');
}
