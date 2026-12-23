import AsyncStorage from '@/lib/store';
import type { DetailSubject, MediaKind, Movie, PosterItem, Series, TMDBDetails, TMDBItem } from './types';

type Json = Record<string, unknown>;
export type { Json };

/** Xtream-servers sturen getallen soms als string en omgekeerd; lees tolerant uit. */
export const J = {
  str(v: unknown): string | undefined {
    if (typeof v === 'string') {
      const t = v.trim();
      return t.length ? t : undefined;
    }
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    return undefined;
  },
  int(v: unknown): number | undefined {
    if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v);
    if (typeof v === 'string' && v.trim().length) {
      const n = Number(v.trim());
      return Number.isFinite(n) ? Math.trunc(n) : undefined;
    }
    return undefined;
  },
  num(v: unknown): number | undefined {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim().length) {
      const n = Number(v.trim().replace(',', '.'));
      return Number.isFinite(n) ? n : undefined;
    }
    return undefined;
  },
  url(v: unknown): string | undefined {
    const s = J.str(v);
    return s && /^https?:\/\//i.test(s) ? s : undefined;
  },
  date(v: unknown): number | undefined {
    const n = J.int(v);
    return n && n > 0 ? n * 1000 : undefined;
  },
  obj(v: unknown): Json | undefined {
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined;
  },
  arr(v: unknown): unknown[] {
    return Array.isArray(v) ? v : [];
  },
};

const PREFIX = /^\s*(\[[^\]]{1,14}\]\s*|(?:[A-Z]{2,3}|MULTI|4K|UHD|FHD|HD|VOD|BIOSCOOP|CINEMA|NIEUW|NEW)(?:\s*[-|│┃｜¦❘‖–—]\s*(?:[A-Z]{2,3}|MULTI|4K|UHD|FHD|HD))?\s*(?:[-|│┃｜¦❘‖–—•·]|:(?=\s))\s*)/;
/** Kwaliteits- en taallabels achter de titel, bv. "[MULTI]", "4K", "1080p", "HDR", "NL SUBS". */
const SUFFIX = /(\s*([[(](?:[^\])]*?(?:sub|multi|dual|4k|uhd|hdr|1080|720|2160|x26[45]|hevc|web-?dl|bluray|bioscoop|cinema|\bcam\b|\bts\b|hdcam|nieuw|\bnew\b|\bnl\b|\ben\b)[^\])]*?)[\])]|[-|]?\s*\b(?:4K|UHD|FHD|HDR10\+?|HDR|DV|1080p|720p|2160p|x26[45]|HEVC|MULTI(?:[- ]?SUBS?)?|DUAL|NL ?SUBS?|SUBS?|WEB-?DL|BLURAY|BIOSCOOP|IN DE BIOSCOOP|CINEMA|HDCAM|CAM|HDTS|TS|NIEUW|NEW|ATMOS|TRUE ?HD|DTS(?:[- ]?HD)?(?:[- ]?MA)?|DD[P+]?\s?[57]\.1|E?-?AC-?3|DDP|AAC|[57]\.1)\b))+\s*$/i;
const YEAR = /[\s-]*[([]?((?:19|20)\d{2})[)\]]?\s*$/;

/** Labels van achteren weghalen, en stoppen zodra er niets meer afgaat */
function dropSuffix(title: string, times: number): string {
  for (let i = 0; i < times; i++) {
    const next = title.replace(SUFFIX, '');
    if (next === title) break;
    title = next;
  }
  return title;
}

/** "NL - Dune: Part Three (2026)" -> { title: "Dune: Part Three", year: 2026 } */
export function cleanTitle(raw: string): { title: string; year?: number } {
  let title = raw.replace(PREFIX, '').replace(PREFIX, '');
  // Vangnet voor andere scheidingstekens: "NL ❘ Titel", "MULTI ⁄ Titel"
  title = title.replace(/^\s*(?:[A-Z]{2,3}|MULTI|4K|UHD|FHD|HD)\s*[^\p{L}\p{N}\s([\]'"]+\s*(?=\S)/u, '');
  title = dropSuffix(title, 3);
  let year: number | undefined;
  const m = title.match(YEAR);
  if (m && m.index !== undefined) {
    const rest = title.slice(0, m.index);
    if (rest.trim().length) {
      year = Number(m[1]);
      title = rest;
    }
  }
  title = dropSuffix(title, 2);
  title = title.replace(/^[\s\-|:│┃｜¦❘‖–—•·]+|[\s\-|:│┃｜¦❘‖–—•·]+$/g, '');
  // Losse streepjes/verticale strepen tussen woorden weg (Spider-Man blijft gewoon)
  title = title.replace(/\s+[-–—|│┃｜¦❘‖]+\s+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return { title: title.length ? title : raw, year };
}

const FOREIGN = /[^\x00-\x7f]/;
export function normalize(s: string): string {
  // Gewone letters hebben de zware bewerking hieronder niet nodig
  if (!FOREIGN.test(s)) return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u0590-\u06ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/g, '');
}

export function episodeDisplayTitle(title: string, number: number): string {
  const t = title.replace(/^.*?S\d{1,2}\s*E\d{1,3}\s*[-–:|]*\s*/i, '').trim();
  return t.length ? t : `Aflevering ${number}`;
}

export function uniqueBy<T>(items: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = key(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// MARK: TMDB-helpers

export const tmdbImage = (path: string | undefined, size: string) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined);
export const tmdbPoster = (t?: TMDBItem) => tmdbImage(t?.posterPath, 'w342');
export const tmdbBackdrop = (t?: TMDBItem) => tmdbImage(t?.backdropPath, 'w1280');
export const tmdbYear = (t?: TMDBItem) => (t?.releaseDate && t.releaseDate.length >= 4 ? Number(t.releaseDate.slice(0, 4)) : undefined);
const tmdbStableID = (t: TMDBItem) => `tmdb-${t.mediaType}-${t.id}`;

export function metaLine(year: number | undefined, details: TMDBDetails | undefined, kind: MediaKind): string {
  const parts: string[] = [];
  if (year) parts.push(String(year));
  if (details?.genres.length) parts.push(details.genres.slice(0, 3).join(', '));
  if (kind === 'series' && details?.seasonCount) parts.push(details.seasonCount === 1 ? '1 seizoen' : `${details.seasonCount} seizoenen`);
  else if (details?.runtime) parts.push(`${details.runtime} min`);
  if (details?.certification) parts.push(details.certification);
  return parts.join('  ·  ');
}

// MARK: Onderwerpen & posters

export const subjectKind = (s: DetailSubject): MediaKind => (s.movie ? 'movie' : s.series ? 'series' : s.tmdb?.mediaType ?? 'movie');
export const subjectID = (s: DetailSubject) => s.movie?.id ?? s.series?.id ?? (s.tmdb ? tmdbStableID(s.tmdb) : 'unknown');
export const subjectTitle = (s: DetailSubject) => s.tmdb?.title ?? s.movie?.title ?? s.series?.title ?? '';
export const subjectAvailable = (s: DetailSubject) => !!(s.movie || s.series);

export const posterFromMovie = (movie: Movie, tmdb?: TMDBItem): PosterItem => ({
  id: movie.id,
  title: movie.title,
  posterURL: tmdbPoster(tmdb) ?? movie.posterURL,
  subject: { movie, tmdb },
});

export const posterFromSeries = (series: Series, tmdb?: TMDBItem): PosterItem => ({
  id: series.id,
  title: series.title,
  posterURL: tmdbPoster(tmdb) ?? series.posterURL,
  subject: { series, tmdb },
});

/** Simpele registry zodat we objecten via een route-parameter kunnen doorgeven. */
const registry = new Map<string, unknown>();
let counter = 0;
export function stash(value: unknown): string {
  counter += 1;
  const key = `k${counter}`;
  registry.set(key, value);
  return key;
}
export function unstash<T>(key: string | undefined): T | undefined {
  return key ? (registry.get(key) as T | undefined) : undefined;
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 60000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Laatst getoonde slide-afbeelding, zodat andere schermen (zoals Instellingen) dezelfde wazige sfeer krijgen. */
let ambientURL: string | undefined;
const ambientListeners = new Set<() => void>();
// De laatste achtergrond onthouden, zodat schermen bij het opstarten (Wie kijkt er?) meteen een achtergrond hebben
const AMBIENT_KEY = 'watchtivo.ambientURL';
AsyncStorage.getItem(AMBIENT_KEY).then((v) => {
  if (v && !ambientURL) { ambientURL = v; ambientListeners.forEach((l) => l()); }
}).catch(() => {});
export function setAmbientURL(url: string | undefined) {
  if (!url || url === ambientURL) return;
  ambientURL = url;
  AsyncStorage.setItem(AMBIENT_KEY, url).catch(() => {});
  ambientListeners.forEach((l) => l());
}
export function subscribeAmbient(listener: () => void) {
  ambientListeners.add(listener);
  return () => { ambientListeners.delete(listener); };
}
export const getAmbientURL = () => ambientURL;

const QUALITY_TOKENS = /\b(4k|uhd|fhd|hd|sd|hq|lq|1080p|720p|480p|2160p|hevc|h\.?265|h\.?264|x265|x264|hdr10?\+?|hdr|dv|dolby ?vision|atmos|remux|bluray|web-?dl|webrip|multi|multisub|nl ?subs?|nl ?gesproken|vlaams|dubbed|subbed|3d)\b/gi;

/** Sleutel om dezelfde titel in verschillende kwaliteiten samen te voegen. */
export function groupKey(title: string): string {
  return normalize(title.replace(/[[(][^\])]*[\])]/g, ' ').replace(QUALITY_TOKENS, ' '));
}

/** Kort kwaliteitslabel uit de originele naam, voor de bronkeuze. */
export function qualityLabel(name: string): string {
  const tags = [...new Set((name.match(QUALITY_TOKENS) ?? []).map((t) => t.toUpperCase()))];
  const bracket = (name.match(/[[(]([^\])]{1,14})[\])]/g) ?? []).map((b) => b.slice(1, -1)).filter((b) => !/^(19|20)\d{2}$/.test(b));
  const prefix = name.match(/^\s*([A-Z]{2,3})\s*[-|:]/)?.[1];
  const label = [...(prefix ? [prefix] : []), ...tags, ...bracket].join(' · ');
  return label || 'Standaard';
}
