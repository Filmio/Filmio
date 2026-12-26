import { File, Paths } from 'expo-file-system';
import { useEffect, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@/lib/store';
import { fetchWithTimeout } from './utils';

/**
 * Eigen foto per streamingdienst (Bewerken → Diensten, ingedrukt houden). Zonder foto krijgt de tegel elke dag een ander beeld (serviceDay).
 * We bewaren alleen de bestandsnaam: de map van de app krijgt bij een update van iOS soms een ander adres.
 */
const KEY = 'watchtivo.serviceImages';
let names: Record<string, string> = {};
/** Diensten waarvan de naam niet op de tegel staat, bijvoorbeeld omdat er al een logo op je eigen foto staat */
const TITLES_KEY = 'watchtivo.serviceTitlesOff';
let untitled: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const ready = AsyncStorage.getItem(KEY).then((raw) => { names = raw ? (JSON.parse(raw) as Record<string, string>) : {}; changed(); }).catch(() => {});

AsyncStorage.getItem(TITLES_KEY).then((raw) => { if (raw) { untitled = new Set(JSON.parse(raw) as string[]); changed(); } }).catch(() => {});

const drop = (name?: string) => {
  if (!name) return;
  try { const f = new File(Paths.document, name); if (f.exists) f.delete(); } catch { /* opruimen is optioneel */ }
};

/**
 * Haalt de afbeelding achter een link op en geeft het adres van de kopie op het toestel: zo blijft hij staan als de link verdwijnt.
 * Is het een gewone webpagina, dan de afbeelding die de pagina zelf meegeeft voor een voorbeeld. Geeft een fout als er geen afbeelding is.
 */
export async function imageFromLink(link: string): Promise<string> {
  const find = async (address: string, page: boolean): Promise<string> => {
    const res = await fetchWithTimeout(address, { headers: { Accept: 'image/*,text/html;q=0.8' } }, 15_000);
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && /^image\/(?!svg)/i.test(type)) return address;
    if (!res.ok || !page || !/html/i.test(type)) throw new Error('geen afbeelding');
    const tag = (await res.text()).match(/<meta[^>]+(?:property|name)=["'](?:og|twitter):image(?::url)?["'][^>]*>/i)?.[0];
    const found = tag?.match(/content=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, '&');
    if (!found) throw new Error('geen afbeelding');
    return find(new URL(found, address).href, false);
  };
  const text = link.trim();
  const copy = new File(Paths.cache, `link-${Date.now()}.jpg`);
  await File.downloadFileAsync(await find(/^https?:\/\//i.test(text) ? text : `https://${text}`, true), copy);
  return copy.uri;
}

/** uri: de gekozen foto; zonder uri weer elke dag een ander beeld. */
export async function setServiceImage(id: string, uri?: string) {
  await ready;
  const { [id]: old, ...rest } = names;
  let next = rest;
  if (uri) {
    const name = `service-${id}-${Date.now()}.jpg`;
    await new File(uri).copy(new File(Paths.document, name));
    next = { ...rest, [id]: name };
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  names = next;
  drop(old);
  changed();
}

export function setServiceTitle(id: string, shown: boolean) {
  const next = new Set(untitled);
  if (shown) next.delete(id); else next.add(id);
  untitled = next;
  AsyncStorage.setItem(TITLES_KEY, JSON.stringify([...next])).catch(() => {});
  changed();
}
/** Diensten zonder naam op de tegel. */
export const useUntitledServices = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => untitled);

/** Adres van de eigen foto per dienst. */
export function useServiceImages(): Record<string, string> {
  const [now, setNow] = useState(names);
  useEffect(() => {
    const l = () => setNow(names);
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  }, []);
  return Object.fromEntries(Object.entries(now).map(([id, name]) => [id, new File(Paths.document, name).uri]));
}
