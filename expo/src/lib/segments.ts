import type { Json } from './utils';
import { fetchWithTimeout, J } from './utils';

/**
 * Waar de intro, samenvatting en aftiteling van een aflevering zitten.
 * Eerst de hoofdstukken in het bestand zelf, dan TheIntroDB (theintrodb.org) en IntroDB (introdb.app):
 * openbare databases die door kijkers worden bijgehouden.
 */
export interface Segment { kind: 'intro' | 'recap' | 'credits'; start: number; /** Ontbreekt als het tot het einde duurt */ end?: number }
const cache = new Map<string, Segment[]>();

function parseSegments(json: Json): Segment[] {
  const out: Segment[] = [];
  for (const kind of ['intro', 'recap', 'credits'] as const) {
    for (const x of J.arr(json[kind])) {
      const o = J.obj(x);
      if (!o) continue;
      const start = (J.num(o.start_ms) ?? 0) / 1000;
      const endMs = J.num(o.end_ms);
      const end = endMs ? endMs / 1000 : undefined;
      // Zonder einde weten we bij een intro niet waarheen we moeten springen
      if (kind !== 'credits' && !end) continue;
      if (end !== undefined && end - start < 4) continue;
      out.push({ kind, start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** undefined = niet bereikbaar, dus later opnieuw proberen */
async function fromTheIntroDB(query: string): Promise<Segment[] | undefined> {
  try {
    const res = await fetchWithTimeout(`https://api.theintrodb.org/v4/media?${query}`, { headers: { Accept: 'application/json' } }, 10000);
    if (res.status === 404) return [];
    return res.ok ? parseSegments((await res.json()) as Json) : undefined;
  } catch {
    return undefined;
  }
}

/** Tweede bron, met een andere groep kijkers erachter. Zoekt op het IMDb-nummer van de serie. */
async function fromIntroDB(imdbID: string, season: number, episode: number): Promise<Segment[] | undefined> {
  try {
    const res = await fetchWithTimeout(`https://api.introdb.app/segments?imdb_id=${encodeURIComponent(imdbID)}&season=${season}&episode=${episode}`, { headers: { Accept: 'application/json' } }, 10000);
    if (res.status === 404) return [];
    if (!res.ok) return undefined;
    const json = (await res.json()) as Json;
    const one = (x: unknown) => (J.obj(x) ? [x] : []);
    return parseSegments({ intro: one(json.intro), recap: one(json.recap), credits: one(json.outro) } as Json);
  } catch {
    return undefined;
  }
}

export async function episodeSegments(tmdbID: number, season: number, episode: number, duration: number, imdbID: () => Promise<string | undefined>): Promise<Segment[]> {
  const key = `${tmdbID}-${season}-${episode}`;
  const known = cache.get(key);
  if (known) return known;
  const query = `tmdb_id=${tmdbID}&season=${season}&episode=${episode}`;
  let first = await fromTheIntroDB(duration > 300 ? `${query}&duration_ms=${Math.round(duration * 1000)}` : query);
  // Geen tijden voor precies deze lengte: dan die van een andere uitgave
  if (first && !first.length && duration > 300) first = await fromTheIntroDB(query);
  let second: Segment[] | undefined = [];
  if (!first?.some((s) => s.kind === 'intro')) {
    const id = await imdbID().catch(() => undefined);
    second = id ? await fromIntroDB(id, season, episode) : [];
  }
  const list = merge(first ?? [], second ?? []).filter((s) => !duration || s.start < duration - 5);
  if (first && second) cache.set(key, list);
  return list;
}

/** Per soort telt de eerste bron die er iets over weet. */
export const merge = (...lists: Segment[][]): Segment[] =>
  (['recap', 'intro', 'credits'] as const).flatMap((kind) => lists.find((l) => l.some((s) => s.kind === kind))?.filter((s) => s.kind === kind) ?? []).sort((a, b) => a.start - b.start);

/** Hoofdstukken uit het bestand zelf: veel series hebben daar een hoofdstuk "Intro" of "Credits" in. */
export interface Chapter { title: string; start: number; end: number }
export function chapterSegments(chapters: Chapter[], duration: number): Segment[] {
  return chapters.flatMap((c): Segment[] => {
    const name = c.title.trim();
    const kind = /^(recap|previously|samenvatting)\b/i.test(name) ? 'recap'
      : /^(intro|introduction|opening|op|(opening|main|title) (credits|titles?|sequence|theme)|begintune|titelsong)( ?\d+)?$/i.test(name) ? 'intro'
      : /^(end(ing)?|closing)? ?(credits|titles)( ?\d+)?$|^(outro|ending|ed|aftiteling)$/i.test(name) ? 'credits' : undefined;
    const length = c.end - c.start;
    // Een "intro" van een halve aflevering is er geen
    if (!kind || length < 4 || (kind !== 'credits' && (length > 240 || c.start > duration * 0.5)) || (kind === 'credits' && c.start < duration * 0.5)) return [];
    return [{ kind, start: c.start, end: c.end }];
  });
}
export const segmentAt = (list: Segment[], position: number) => list.find((s) => s.kind !== 'credits' && position >= s.start && position < (s.end ?? 0) - 1);
