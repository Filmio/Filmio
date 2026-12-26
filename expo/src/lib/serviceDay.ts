import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@/lib/store';
import { runLimited } from './discover';
import { serviceFaces } from './services';
import { detailsOrUndefined } from './tmdb';
import type { TMDBItem } from './types';
import { tmdbBackdrop } from './utils';

/**
 * Het beeld van vandaag op de tegel van een streamingdienst: uit een serie of film van die dienst, liefst zonder
 * tekst erop. De hele dag hetzelfde, ook op de andere pagina's, en morgen een ander.
 */
const KEY = 'watchtivo.serviceDay';
/** Zo lang komt een titel niet terug */
const REST = 10;
interface Face { day: string; url: string; /** Titels van de afgelopen dagen, die van vandaag voorop */ before: number[]; makers?: number[] }

let faces: Record<string, Face> = {};
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const ready = AsyncStorage.getItem(KEY).then((raw) => { if (raw) { faces = JSON.parse(raw) as Record<string, Face>; changed(); } }).catch(() => {});
/** De dag op je eigen klok */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

const busy = new Set<string>();
async function choose(id: string) {
  await ready;
  const day = today();
  const old = faces[id];
  if (busy.has(id) || old?.day === day) return;
  busy.add(id);
  try {
    const { titles, makers } = await serviceFaces(id, old?.makers);
    // Staat een titel bij meer diensten, dan krijgt elke dienst toch een eigen beeld
    const taken = new Set(Object.values(faces).filter((f) => f.day === day).map((f) => f.before[0]));
    const free = titles.filter((x) => !old?.before.includes(x.id) && !taken.has(x.id)).slice(0, 14);
    // Elke dag ergens anders beginnen, zodat het niet steeds de bovenste is
    const at = free.length ? (new Date().getDate() * 5 + id.length) % free.length : 0;
    const order = [...free.slice(at), ...free.slice(0, at)];
    let pick: { title: TMDBItem; url: string } | undefined;
    for (const title of order.slice(0, 4)) {
      const clean = (await detailsOrUndefined(title))?.cleanBackdrop;
      if (clean) { pick = { title, url: clean }; break; }
    }
    const first = order[0] ?? titles[0];
    const url = first && tmdbBackdrop(first);
    if (!pick && url) pick = { title: first, url };
    if (!pick) return;
    faces = { ...faces, [id]: { day, url: pick.url, before: [pick.title.id, ...(old?.before ?? [])].slice(0, REST), makers } };
    AsyncStorage.setItem(KEY, JSON.stringify(faces)).catch(() => {});
    changed();
  } finally { busy.delete(id); }
}

/** Per dienst het beeld van vandaag; tot het is opgezocht dat van de vorige keer. */
export function useServiceDay(services: { id: string }[], enabled = true): Record<string, string> {
  const [now, setNow] = useState(faces);
  useEffect(() => {
    const l = () => setNow(faces);
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  }, []);
  const ids = services.map((s) => s.id).join();
  const day = today();
  useEffect(() => {
    // Eén voor één, zodat het laden van de pagina voorgaat
    if (enabled && ids) runLimited(ids.split(',').map((id) => () => choose(id).catch(() => {})), 1, () => {}).catch(() => {});
  }, [ids, enabled, day]);
  return useMemo(() => Object.fromEntries(ids.split(',').flatMap((id) => (now[id] ? [[id, now[id].url]] : []))), [now, ids]);
}
