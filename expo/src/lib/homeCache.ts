import { File, Paths } from 'expo-file-system';
import { BACK, type EPG, tidy } from './epg';
import { APP_NAME, OLD_NAME } from './store';
import type { HeroEntry, PosterItem } from './types';

/**
 * Laatst getoonde inhoud van Films en Series (slideshow, trending en rijen) en de tv-gids.
 * Bij het opstarten staat die meteen in beeld; daarna wordt hij stil bijgewerkt.
 */
export interface HomePage {
  hero: HeroEntry[];
  trending: PosterItem[];
  rows: { id: string; title: string; items: PosterItem[] }[];
}

const pages = new Map<string, HomePage>();
let profile = 'default';
const file = (name: string, app = APP_NAME) => new File(Paths.document, `${app}-${name.replace(/[^A-Za-z0-9._-]/g, '')}.json`);
const pageName = (kind: string) => `home-${kind}-${profile}`;

async function read<T>(name: string): Promise<T | undefined> {
  try {
    const now = file(name);
    const f = now.exists ? now : file(name, OLD_NAME);
    return f.exists ? (JSON.parse(await f.text()) as T) : undefined;
  } catch {
    return undefined;
  }
}
async function write(name: string, value: unknown) {
  try {
    const f = file(name);
    if (!f.exists) f.create();
    await f.write(JSON.stringify(value));
    const old = file(name, OLD_NAME);
    if (old.exists) old.delete();
  } catch {
    // bewaren is optioneel
  }
}

/** Vóór het eerste scherm inlezen, zodat Films en Series direct gevuld zijn. */
export async function preloadHome(profileID: string) {
  profile = profileID;
  await Promise.all(['movie', 'series'].map(async (kind) => {
    const name = pageName(kind);
    if (pages.has(name)) return;
    const page = await read<HomePage>(name);
    if (page && Array.isArray(page.hero) && Array.isArray(page.trending) && Array.isArray(page.rows)) pages.set(name, page);
  }));
}
export const cachedHome = (kind: string) => pages.get(pageName(kind));

const timers = new Map<string, ReturnType<typeof setTimeout>>();
export function saveHome(kind: string, patch: Partial<HomePage>) {
  const name = pageName(kind);
  pages.set(name, { hero: [], trending: [], rows: [], ...pages.get(name), ...patch });
  clearTimeout(timers.get(name));
  timers.set(name, setTimeout(() => { write(name, pages.get(name)); }, 1500));
}

export const saveEPG = (profileID: string, epg: EPG) => write(`epg-${profileID}`, epg);
/** Bewaarde tv-gids, zonder programma's die al lang voorbij zijn. */
export async function readEPG(profileID: string): Promise<EPG | undefined> {
  const epg = await read<EPG>(`epg-${profileID}`);
  if (!epg) return undefined;
  const past = Date.now() - BACK.replay;
  const out: EPG = {};
  for (const [id, list] of Object.entries(epg)) {
    const rest = list.filter((p) => p.stop > past);
    if (rest.length) out[id] = tidy(rest);
  }
  return Object.keys(out).length ? out : undefined;
}
