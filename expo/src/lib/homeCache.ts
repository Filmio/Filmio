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
  /** Beelden bij Streamingdiensten */
  services?: { id: string; images: string[] }[];
  /** Rijen die je zelf aanzet: Omdat je keek, Hoogst gewaardeerd enzovoort */
  extras?: Extras;
  /** De eerste rijen precies zoals ze in beeld stonden: die staan er meteen als je een profiel kiest */
  top?: TopRow[];
}
export interface NewEpisode { id: string; title: string; season: number; number: number; airDate: string; imageURL?: string; logoURL?: string }
export interface Extras {
  because?: { title: string; poster?: string; items: PosterItem[] };
  topRated?: PosterItem[];
  short?: PosterItem[];
  collections?: { id: string; title: string; images: string[]; items: PosterItem[] }[];
  newEpisodes?: NewEpisode[];
}
export interface TopRow { title: string; wide?: boolean; /** Tegels, zoals Streamingdiensten */ services?: boolean; /** Omdat je keek: poster van de titel in de kop */ lead?: string; items: { id: string; image?: string; rank?: number; /** Alleen bij Verder kijken */ name?: string; logo?: string; line?: string; done?: number }[] }

const pages = new Map<string, HomePage>();
let profile = 'default';
const file = (name: string, app = APP_NAME) => new File(Paths.document, `${app}-${name.replace(/[^A-Za-z0-9._-]/g, '')}.json`);
const pageName = (kind: string, id = profile) => `home-${kind}-${id}`;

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
  await Promise.all(['movie', 'series'].map((kind) => preload(kind, profileID)));
}
async function preload(kind: string, profileID: string): Promise<HomePage | undefined> {
  const name = pageName(kind, profileID);
  if (!pages.has(name)) {
    const page = await read<HomePage>(name);
    if (page && Array.isArray(page.hero) && Array.isArray(page.trending) && Array.isArray(page.rows) && !pages.has(name)) pages.set(name, page);
  }
  return pages.get(name);
}
/** Hoe Films of Series van dit profiel opent, ook als het profiel nog niet gekozen is. */
export interface Opening { hero: HeroEntry; slides: number; rows: TopRow[] }
export async function openingOf(profileID: string, kind: 'movie' | 'series'): Promise<Opening | undefined> {
  const page = await preload(kind, profileID);
  return page?.hero[0]?.imageURL ? { hero: page.hero[0], slides: page.hero.length, rows: page.top ?? [] } : undefined;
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
