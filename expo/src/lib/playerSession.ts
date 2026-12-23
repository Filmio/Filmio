import AsyncStorage from '@/lib/store';
import { useSyncExternalStore } from 'react';

// MARK: Voorkeuren van de speler

export type Aspect = 'contain' | 'cover' | 'fill';
export interface PlayerPrefs {
  /** Seconden vooruit laden; 0 = automatisch */
  buffer: number;
  hardware: boolean;
  deinterlace: boolean;
}
const STANDARD: PlayerPrefs = { buffer: 0, hardware: true, deinterlace: true };
let profile = 'default';
const key = (id: string) => (id === 'default' ? 'watchtivo.playerPrefs' : `watchtivo.playerPrefs.${id}`);
let prefs = STANDARD;
const prefListeners = new Set<() => void>();
/** Elk profiel heeft eigen keuzes; een nieuw profiel begint met de standaard. */
export function setPlayerProfile(id: string) {
  profile = id;
  prefs = STANDARD;
  prefListeners.forEach((l) => l());
  AsyncStorage.getItem(key(id)).then((raw) => { if (raw && profile === id) { prefs = { ...STANDARD, ...(JSON.parse(raw) as Partial<PlayerPrefs>) }; prefListeners.forEach((l) => l()); } }).catch(() => {});
}
export function setPlayerPrefs(patch: Partial<PlayerPrefs>) {
  prefs = { ...prefs, ...patch };
  prefListeners.forEach((l) => l());
  AsyncStorage.setItem(key(profile), JSON.stringify(prefs)).catch(() => {});
}
export const usePlayerPrefs = () => useSyncExternalStore((l) => { prefListeners.add(l); return () => { prefListeners.delete(l); }; }, () => prefs);
