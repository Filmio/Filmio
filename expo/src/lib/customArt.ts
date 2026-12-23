import AsyncStorage from '@/lib/store';
import { useEffect, useState } from 'react';

/** Zelf gekozen achtergronden per film/serie (Metadata aanpassen → Achtergrond kiezen). */
const KEY = 'watchtivo.customBackdrops';
let store: Record<string, string> = {};
let loaded = false;
const listeners = new Set<() => void>();

async function ensure() {
  if (loaded) return;
  try { store = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}'); } catch { store = {}; }
  loaded = true;
  listeners.forEach((l) => l());
}
ensure();

/** Sleutel: TMDB-id als die er is, anders het playlist-id. */
export const artKey = (kind: string, tmdbID?: number, itemID?: string) => (tmdbID ? `${kind}-tmdb${tmdbID}` : `${kind}-${itemID ?? ''}`);

export const getCustomBackdrop = (key: string) => store[key];

export function setCustomBackdrop(key: string, url: string | undefined) {
  if (url) store = { ...store, [key]: url };
  else { const { [key]: _, ...rest } = store; store = rest; }
  AsyncStorage.setItem(KEY, JSON.stringify(store)).catch(() => {});
  listeners.forEach((l) => l());
}

export function useCustomBackdrop(key: string): string | undefined {
  const [value, setValue] = useState(store[key]);
  useEffect(() => {
    const l = () => setValue(store[key]);
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  }, [key]);
  return value;
}

/** Re-render bij elke wijziging (voor lijsten zoals de slideshow). */
export function useCustomArtVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const l = () => setV((x) => x + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return v;
}
