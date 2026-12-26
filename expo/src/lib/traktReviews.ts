import { daily } from './dayCache';
import { TRAKT_ID } from './keys';
import { fetchWithTimeout, J } from './utils';

/** Recensies van kijkers bij Trakt; koppelen hoeft daar niet voor */
export interface TraktReview { id: string; author: string; created?: string; rating?: number; content: string }
const LANGUAGES = ['en', 'nl'];

async function ask(path: string): Promise<unknown> {
  const res = await fetchWithTimeout(`https://api.trakt.tv${path}`, { headers: { 'Content-Type': 'application/json', 'User-Agent': 'Watchtivo', 'trakt-api-version': '2', 'trakt-api-key': TRAKT_ID } }, 8000);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** De recensies die andere kijkers het best vonden, zonder spoilers. Leeg als Trakt de titel niet kent of niet antwoordt. */
export async function traktReviews(kind: 'movie' | 'series', tmdbID: number): Promise<TraktReview[]> {
  if (!TRAKT_ID) return [];
  const type = kind === 'movie' ? 'movie' : 'show';
  try {
    return await daily(`trakt-recensies-${type}-${tmdbID}`, async () => {
      const found = J.obj(J.arr(await ask(`/search/tmdb/${tmdbID}?type=${type}`))[0]);
      const id = J.int(J.obj(J.obj(found?.[type])?.ids)?.trakt);
      if (!id) return [];
      return J.arr(await ask(`/${type}s/${id}/comments/likes?limit=60`)).flatMap((row): TraktReview[] => {
        const o = J.obj(row);
        const user = J.obj(o?.user);
        const content = J.str(o?.comment);
        const language = J.str(o?.language);
        if (!o || !content || o.spoiler === true || /\[spoiler\]/i.test(content) || (language && !LANGUAGES.includes(language))) return [];
        return [{ id: `trakt-${J.int(o.id)}`, author: J.str(user?.name) ?? J.str(user?.username) ?? 'Anoniem', created: J.str(o.created_at), rating: J.num(J.obj(o.user_stats)?.rating) ?? J.num(o.user_rating), content }];
      });
    });
  } catch {
    return [];
  }
}
