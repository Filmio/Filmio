import { File, Paths } from 'expo-file-system';
import { getPrefs } from './prefs';
import { APP_NAME } from './store';
import { discoverPage } from './tmdb';
import type { TMDBItem } from './types';

/**
 * Het hele aanbod van een streamingdienst volgens TMDB. Daarmee controleert de app of een titel uit een map als
 * "Netflix" daar ook echt te zien is. Eén keer per week opnieuw ophalen is genoeg.
 */
export interface Catalogue {
  at: number; lang: string; ids: string; items: TMDBItem[];
  /** Titels uit de playlist zonder nummer die apart zijn opgezocht: nummer bij TMDB, 0 = niet gevonden */
  looked: Record<string, number>;
}
const WEEK = 7 * 24 * 3600_000;
/** Verder dan dit bladert TMDB niet */
const LAST_PAGE = 500;
const file = (name: string) => new File(Paths.cache, `${APP_NAME}-catalogue-${name}.json`);

async function read(name: string): Promise<Catalogue | undefined> {
  try {
    const f = file(name);
    return f.exists ? (JSON.parse(await f.text()) as Catalogue) : undefined;
  } catch {
    return undefined;
  }
}
export async function saveCatalogue(name: string, c: Catalogue) {
  try {
    const f = file(name);
    if (!f.exists) f.create();
    await f.write(JSON.stringify(c));
  } catch {
    // bewaren is optioneel
  }
}

/** undefined als het niet helemaal is gelukt: met een half aanbod zou de app goede titels afkeuren. */
export async function loadCatalogue(name: string, kind: 'movie' | 'series', ids: string, region: string): Promise<Catalogue | undefined> {
  const lang = getPrefs().metaLang;
  const saved = await read(name);
  const usable = saved?.ids === ids && saved.lang === lang ? saved : undefined;
  if (usable && Date.now() - usable.at < WEEK) return usable;
  const ask = (page: number) => {
    const params = { with_watch_providers: ids, watch_region: region, with_watch_monetization_types: 'flatrate|free|ads', sort_by: 'popularity.desc', page: String(page) };
    return discoverPage(kind, params).catch(() => new Promise((r) => setTimeout(r, 2000)).then(() => discoverPage(kind, params)));
  };
  try {
    const first = await ask(1);
    const items = [...first.items];
    const last = Math.min(first.pages, LAST_PAGE);
    let page = 2;
    const worker = async () => { while (page <= last) items.push(...(await ask(page++)).items); };
    // Rustig aan: de pagina zelf gaat voor
    await Promise.all([worker(), worker()]);
    const c: Catalogue = { at: Date.now(), lang, ids, items, looked: {} };
    saveCatalogue(name, c);
    return c;
  } catch {
    return usable;
  }
}
