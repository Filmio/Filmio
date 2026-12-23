import type { Json } from './utils';
import { fetchWithTimeout, J } from './utils';

/**
 * Waar de intro, samenvatting en aftiteling van een aflevering zitten.
 * Bron: TheIntroDB (theintrodb.org), een openbare database die door kijkers wordt bijgehouden.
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

export async function episodeSegments(tmdbID: number, season: number, episode: number, duration: number): Promise<Segment[]> {
  const key = `${tmdbID}-${season}-${episode}`;
  const known = cache.get(key);
  if (known) return known;
  const query = `tmdb_id=${tmdbID}&season=${season}&episode=${episode}${duration > 300 ? `&duration_ms=${Math.round(duration * 1000)}` : ''}`;
  try {
    const res = await fetchWithTimeout(`https://api.theintrodb.org/v4/media?${query}`, { headers: { Accept: 'application/json' } }, 10000);
    // Onbekende aflevering: niet steeds opnieuw vragen
    if (res.status === 404) { cache.set(key, []); return []; }
    if (!res.ok) return [];
    const list = parseSegments((await res.json()) as Json);
    cache.set(key, list);
    return list;
  } catch {
    return [];
  }
}
export const segmentAt = (list: Segment[], position: number) => list.find((s) => s.kind !== 'credits' && position >= s.start && position < (s.end ?? 0) - 1);
