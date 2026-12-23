import AsyncStorage from '@/lib/store';
import { type RefObject, useEffect, useState } from 'react';
import { Dimensions } from 'react-native';
import * as TMDB from './tmdb';
import type { PosterItem } from './types';

interface Measurable { measureInWindow(done: (x: number, y: number, width: number, height: number) => void): void }

/** IMDb- en Rotten Tomatoes-scores voor op de posters. Alleen voor posters die in beeld komen: de bron staat maar een beperkt aantal per dag toe. */
interface Score { imdb?: number; rt?: number; at: number }
const KEY = 'watchtivo.posterScores.v2';
const COUNT_KEY = 'watchtivo.posterScores.day';
const PER_DAY = 800;
/** Ontbreekt een van de twee, dan na een dag nog eens kijken */
const keep = (s: Score) => (s.imdb && s.rt ? 14 : 1) * 864e5;
const scores = new Map<string, Score>();
const today = () => new Date().toISOString().slice(0, 10);
let used = { day: today(), n: 0 };
const loaded = AsyncStorage.multiGet([KEY, COUNT_KEY]).then(([[, raw], [, count]]) => {
  if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, Score>)) scores.set(k, v);
  if (count) { const c = JSON.parse(count) as typeof used; if (c.day === today()) used = c; }
}).catch(() => {});

let saveTimer: ReturnType<typeof setTimeout> | undefined;
const save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.multiSet([[KEY, JSON.stringify(Object.fromEntries([...scores].slice(-3000)))], [COUNT_KEY, JSON.stringify(used)]]).catch(() => {});
  }, 1500);
};

interface Card { item: PosterItem; ref: RefObject<Measurable | null>; show(s: Score): void }
const waiting = new Set<Card>();
const queue: Card[] = [];
const tried = new Set<string>();
let busy = 0;
let watch: ReturnType<typeof setInterval> | undefined;

async function fetchScore(item: PosterItem): Promise<Score | undefined> {
  const { movie, series, tmdb } = item.subject;
  const kind = movie || tmdb?.mediaType === 'movie' ? 'movie' : 'series';
  const own = movie ?? series;
  const id = tmdb?.id ?? own?.tmdbID ?? (own ? (await TMDB.resolve(undefined, own.title, own.year, kind))?.id : undefined);
  if (!id) return undefined;
  if (used.day !== today()) used = { day: today(), n: 0 };
  used.n += 1;
  const r = await TMDB.extraRatings(id, kind);
  return r ? { imdb: r.imdb, rt: r.rottenTomatoes, at: Date.now() } : undefined;
}

function next() {
  while (busy < 2 && queue.length) {
    const card = queue.shift()!;
    const id = card.item.id;
    const known = scores.get(id);
    if (known) { card.show(known); continue; }
    if (tried.has(id) || (used.day === today() && used.n >= PER_DAY)) continue;
    tried.add(id);
    busy += 1;
    fetchScore(card.item).then((s) => { if (s) { scores.set(id, s); save(); card.show(s); } }).catch(() => {}).finally(() => { busy -= 1; next(); });
  }
}

/** Kijkt elke seconde welke wachtende posters nu in beeld staan. */
function look() {
  if (!waiting.size) { clearInterval(watch); watch = undefined; return; }
  const { width, height } = Dimensions.get('window');
  for (const card of waiting) {
    card.ref.current?.measureInWindow((x, y, w, h) => {
      if (!w || !h || !waiting.has(card) || x > width || x + w < 0 || y > height || y + h < 0) return;
      waiting.delete(card);
      queue.push(card);
      next();
    });
  }
}

export function useScore(item: PosterItem, source: 'none' | 'tmdb' | 'imdb' | 'rt', ref: RefObject<Measurable | null>): string | undefined {
  const wanted = source === 'imdb' || source === 'rt';
  const [score, setScore] = useState<Score | undefined>(() => scores.get(item.id));
  useEffect(() => {
    if (!wanted) return;
    setScore(scores.get(item.id));
    let card: Card | undefined;
    let alive = true;
    loaded.then(() => {
      if (!alive) return;
      const known = scores.get(item.id);
      if (known) setScore(known);
      if (known && Date.now() - known.at < keep(known)) return;
      if (known) scores.delete(item.id); // te oud: opnieuw ophalen zodra hij in beeld is
      card = { item, ref, show: (s) => { if (alive) setScore(s); } };
      waiting.add(card);
      watch ??= setInterval(look, 1000);
    });
    return () => { alive = false; if (card) waiting.delete(card); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, wanted]);
  if (source === 'tmdb') {
    const n = item.subject.tmdb?.voteAverage || item.subject.movie?.rating || item.subject.series?.rating;
    return n ? n.toFixed(1) : undefined;
  }
  if (source === 'imdb') return score?.imdb?.toFixed(1);
  if (source === 'rt') return score?.rt ? `${score.rt}%` : undefined;
  return undefined;
}
