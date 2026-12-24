import AsyncStorage from '@/lib/store';
import { useEffect, useState } from 'react';
import * as TMDB from './tmdb';
import type { PosterItem } from './types';
import { getPrefs, usePref } from './prefs';
import { tvdbPoster, tvdbReady, usesTVDB } from './tvdb';
import { subjectKind, tmdbPoster } from './utils';

/**
 * Posters komen van TMDB of TheTVDB (Instellingen → Uiterlijk → Metadata-bron). Hebben die geen poster, dan gebruiken we die van de playlist.
 * Resultaten worden onthouden (ook tussen app-starts) zodat we TMDB niet steeds opnieuw vragen.
 */
const STORAGE_KEY = 'watchtivo.tmdbPosters.v1';
const memory = new Map<string, string>(); // item-id -> poster-url ('' = geen TMDB-poster)
const pending = new Map<string, Promise<string>>();
/** Elke bron onthoudt zijn eigen posters */
const memoryKey = (id: string) => (getPrefs().posterSource === 'tvdb' && tvdbReady ? `tvdb|${id}` : id);
let loaded = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let active = 0;
const queue: (() => void)[] = [];

const loadPromise = AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, string>)) if (v) memory.set(k, v);
  })
  .catch(() => {})
  .finally(() => { loaded = true; });

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    // "Geen poster" niet bewaren: het kan ook aan de verbinding hebben gelegen, dus de volgende keer opnieuw proberen
    const obj = Object.fromEntries([...memory.entries()].filter(([, v]) => v).slice(-6000));
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(obj)).catch(() => {});
  }, 2000);
}

/** Maximaal 6 TMDB-zoekopdrachten tegelijk. */
function limited<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      active++;
      task().then(resolve, reject).finally(() => {
        active--;
        queue.shift()?.();
      });
    };
    if (active < 6) run(); else queue.push(run);
  });
}

async function lookup(item: PosterItem): Promise<string> {
  await loadPromise;
  const key = memoryKey(item.id);
  const cached = memory.get(key);
  if (cached !== undefined) return cached;
  const existing = pending.get(key);
  if (existing) return existing;
  const kind = subjectKind(item.subject);
  const source = item.subject.movie ?? item.subject.series;
  /** Was TheTVDB niet bereikbaar, dan nu die van TMDB tonen, maar het de volgende keer opnieuw proberen */
  let final = true;
  const task = limited(async () => {
    const tmdb = item.subject.tmdb ?? await TMDB.resolve(source?.tmdbID, source?.title ?? item.title, source?.year, kind);
    if (tmdb?.title) { titles.set(item.id, tmdb.title); scheduleTitleSave(); }
    return (tmdb && usesTVDB() ? await tvdbPoster(tmdb).catch(() => { final = false; return undefined; }) : undefined) ?? tmdbPoster(tmdb) ?? '';
  }).catch(() => '');
  pending.set(key, task);
  const url = await task;
  pending.delete(key);
  if (final) memory.set(key, url);
  scheduleSave();
  return url;
}

/** Geeft de TMDB-poster, of de playlist-poster als TMDB er geen heeft. `undefined` = nog aan het laden. */
export function usePoster(item: PosterItem, /** Plaatjes die niet te laden waren */ broken: string[] = []): string | undefined | null {
  const fits = (x?: string) => (x && !broken.includes(x) ? x : undefined);
  const source = usePref('posterSource');
  const other = source === 'tvdb' && tvdbReady;
  const own = fits(source === 'playlist' ? item.subject.movie?.posterURL ?? item.subject.series?.posterURL : undefined);
  // Met TheTVDB als bron telt een poster van TMDB pas mee als TheTVDB er geen heeft
  const direct = other && item.subject.tmdb?.source !== 'tvdb' ? undefined : tmdbPoster(item.subject.tmdb);
  const initial = direct ?? (loaded ? memory.get(memoryKey(item.id)) : undefined);
  const [url, setUrl] = useState<string | undefined>(initial);

  useEffect(() => {
    if (own) return;
    if (direct) { setUrl(direct); return; }
    let cancelled = false;
    const cached = loaded ? memory.get(memoryKey(item.id)) : undefined;
    if (cached !== undefined) { setUrl(cached); return; }
    if (!TMDB.hasTMDBKey()) { setUrl(''); return; }
    setUrl(undefined);
    lookup(item).then((u) => { if (!cancelled) setUrl(u); });
    return () => { cancelled = true; };
  }, [item.id, direct, own, other]);

  if (own) return own;
  if (url === undefined) return undefined;
  return fits(url) ?? fits(item.posterURL) ?? fits(item.subject.movie?.posterURL ?? item.subject.series?.posterURL) ?? null;
}

// MARK: - Titels van TMDB (voor de titel onder de poster)

const TITLE_KEY = 'watchtivo.tmdbTitles.v1';
const titles = new Map<string, string>();
const pendingTitles = new Map<string, Promise<string>>();
let titleTimer: ReturnType<typeof setTimeout> | undefined;
const titlesLoaded = AsyncStorage.getItem(TITLE_KEY)
  .then((raw) => { if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, string>)) titles.set(k, v); })
  .catch(() => {});

function scheduleTitleSave() {
  if (titleTimer) clearTimeout(titleTimer);
  titleTimer = setTimeout(() => {
    AsyncStorage.setItem(TITLE_KEY, JSON.stringify(Object.fromEntries([...titles.entries()].slice(-8000)))).catch(() => {});
  }, 2000);
}

/** Na het wisselen van taal de titels opnieuw opzoeken. */
export function clearTitles() { titles.clear(); AsyncStorage.removeItem(TITLE_KEY).catch(() => {}); }

async function lookupTitle(item: PosterItem): Promise<string> {
  await titlesLoaded;
  const cached = titles.get(item.id);
  if (cached) return cached;
  const existing = pendingTitles.get(item.id);
  if (existing) return existing;
  const kind = subjectKind(item.subject);
  const source = item.subject.movie ?? item.subject.series;
  const task = limited(async () => {
    const tmdb = await TMDB.resolve(source?.tmdbID, source?.title ?? item.title, source?.year, kind);
    return tmdb?.title ?? '';
  }).catch(() => '');
  pendingTitles.set(item.id, task);
  const title = await task;
  pendingTitles.delete(item.id);
  if (title) { titles.set(item.id, title); scheduleTitleSave(); }
  return title;
}

/** Titel van TMDB (zoals op TMDB), of die uit de playlist zolang TMDB nog niet bekend is. */
export function usePosterTitle(item: PosterItem, enabled = true): string {
  const direct = item.subject.tmdb?.title;
  const [title, setTitle] = useState<string | undefined>(direct ?? titles.get(item.id));
  useEffect(() => {
    if (!enabled) return;
    if (direct) { setTitle(direct); return; }
    const cached = titles.get(item.id);
    if (cached) { setTitle(cached); return; }
    if (!TMDB.hasTMDBKey()) return;
    let cancelled = false;
    lookupTitle(item).then((t) => { if (!cancelled && t) setTitle(t); });
    return () => { cancelled = true; };
  }, [item.id, direct, enabled]);
  return title || item.title;
}
