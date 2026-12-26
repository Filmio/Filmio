import { File, Paths } from 'expo-file-system';
import { getPrefs } from './prefs';
import { APP_NAME } from './store';
import { discoverPage } from './tmdb';
import type { TMDBItem } from './types';

/** Lange lijsten van TMDB, zoals alles wat een streamingdienst heeft. Eén keer per week opnieuw ophalen is genoeg. */
interface Catalogue { at: number; lang: string; filter: string; items: TMDBItem[] }
const WEEK = 7 * 24 * 3600_000;
/** Verder dan dit bladert TMDB niet */
const LAST_PAGE = 500;
const file = (name: string) => new File(Paths.cache, `${APP_NAME}-catalogue-${name}.json`);

export async function readSaved<T>(name: string): Promise<T | undefined> {
  try {
    const f = file(name);
    return f.exists ? (JSON.parse(await f.text()) as T) : undefined;
  } catch {
    return undefined;
  }
}
export async function writeSaved(name: string, value: unknown) {
  try {
    const f = file(name);
    if (!f.exists) f.create();
    await f.write(JSON.stringify(value));
  } catch {
    // bewaren is optioneel
  }
}

/** Alle titels bij dit filter, de populairste voorop. Lukt het niet helemaal, dan de vorige lijst of niets. */
export async function loadCatalogue(name: string, kind: 'movie' | 'series', filter: Record<string, string>): Promise<TMDBItem[] | undefined> {
  const lang = getPrefs().metaLang;
  const same = JSON.stringify(filter);
  const saved = await readSaved<Catalogue>(name);
  const usable = saved?.filter === same && saved.lang === lang ? saved : undefined;
  if (usable && Date.now() - usable.at < WEEK) return usable.items;
  const ask = (page: number) => {
    const params = { ...filter, sort_by: 'popularity.desc', page: String(page) };
    return discoverPage(kind, params).catch(() => new Promise((r) => setTimeout(r, 2000)).then(() => discoverPage(kind, params)));
  };
  try {
    const first = await ask(1);
    const pages = [first.items];
    const last = Math.min(first.pages, LAST_PAGE);
    let page = 2;
    const worker = async () => { while (page <= last) { const n = page++; pages[n - 1] = (await ask(n)).items; } };
    // Rustig aan: de pagina zelf gaat voor
    await Promise.all([worker(), worker()]);
    const items = pages.flat();
    writeSaved(name, { at: Date.now(), lang, filter: same, items } satisfies Catalogue);
    return items;
  } catch {
    return usable?.items;
  }
}
