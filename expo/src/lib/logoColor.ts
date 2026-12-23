import AsyncStorage from '@/lib/store';
import { Image } from 'expo-image';
import { useSyncExternalStore } from 'react';

/** Hoofdkleur (tint 0-359) van een zenderlogo voor de tv-gids; null = grijs/wit/zwart logo. */
const KEY = 'watchtivo.logoColors';
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
const hues = new Map<string, number | null>();
const listeners = new Set<() => void>();
const queue: string[] = [];
const requested = new Set<string>();
let running = 0;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

const stored = AsyncStorage.getItem(KEY).then((raw) => {
  if (raw) for (const [k, v] of JSON.parse(raw) as [string, number | null][]) hues.set(k, v);
}).catch(() => {});

/** De gemiddelde kleur staat in teken 3 t/m 6 van een blurhash. */
function hueFromBlurhash(hash: string): number | null {
  let n = 0;
  for (const ch of hash.slice(2, 6)) n = n * 83 + Math.max(0, DIGITS.indexOf(ch));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (max < 12 || d / max < 0.12) return null;
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(h * 60) % 360;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify([...hues].slice(-1500))).catch(() => {}); }, 3000);
}

async function pump() {
  if (running >= 3) return;
  const url = queue.pop(); // laatst gevraagd = nu in beeld
  if (!url) return;
  running++;
  try {
    const hash = await Image.generateBlurhashAsync(url, [1, 1]);
    hues.set(url, hash ? hueFromBlurhash(hash) : null);
    save();
    listeners.forEach((l) => l());
  } catch {
    // Logo niet te laden: neutrale kleur
  }
  running--;
  pump();
}

function request(url: string) {
  if (requested.has(url)) return;
  requested.add(url);
  stored.then(() => {
    if (hues.has(url)) { listeners.forEach((l) => l()); return; }
    queue.push(url);
    pump();
  });
}

export function useLogoHue(url: string | undefined): number | null {
  return useSyncExternalStore(
    (l) => { listeners.add(l); if (url) request(url); return () => { listeners.delete(l); }; },
    () => (url ? hues.get(url) ?? null : null),
  );
}
