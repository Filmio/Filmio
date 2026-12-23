import AsyncStorage from '@/lib/store';
import * as Files from 'expo-file-system/legacy';
import { useSyncExternalStore } from 'react';
import type { PlaybackRequest } from './types';

/** Films en afleveringen die op het toestel staan. */
export interface Download {
  id: string;
  request: PlaybackRequest;
  /** Bestandsnaam in de map met downloads */
  file: string;
  /** wait = in de wachtrij, tot de vorige klaar is */
  state: 'wait' | 'busy' | 'done' | 'failed';
  progress: number;
  bytes: number;
}
const KEY = 'watchtivo.downloads';
const folder = () => `${Files.documentDirectory}downloads/`;
let items: Download[] = [];
const running = new Map<string, Files.DownloadResumable>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const save = () => { AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {}); };
const patch = (id: string, change: Partial<Download>) => { items = items.map((d) => (d.id === id ? { ...d, ...change } : d)); emit(); };

AsyncStorage.getItem(KEY).then((raw) => {
  if (!raw) return;
  // Wat nog bezig was toen de app sloot, is afgebroken
  items = (JSON.parse(raw) as Download[]).map((d) => (d.state === 'busy' || d.state === 'wait' ? { ...d, state: 'failed' as const } : d));
  emit();
}).catch(() => {});

export const useDownloads = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => items);
/** Live en .m3u8 bestaan uit losse stukjes en kunnen niet als één bestand worden bewaard. */
export const canDownload = (r: PlaybackRequest) => r.kind !== 'live' && /^https?:/i.test(r.url) && !/\.m3u8/i.test(r.url);
/** Adres van het bestand op het toestel, als deze titel klaar is met downloaden. */
export function localFile(id: string): string | undefined {
  const d = items.find((x) => x.id === id && x.state === 'done');
  return d ? folder() + d.file : undefined;
}

export function startDownload(request: PlaybackRequest) {
  const id = request.itemID;
  if (items.some((d) => d.id === id && d.state !== 'failed') || !canDownload(request)) return;
  const type = request.url.split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? 'mp4';
  const file = `${id.replace(/[^A-Za-z0-9_-]/g, '_')}.${type}`;
  items = [{ id, request: { ...request, startAt: undefined }, file, state: 'wait', progress: 0, bytes: 0 }, ...items.filter((d) => d.id !== id)];
  emit(); save();
  next();
}

/** Eén voor één: de meeste aanbieders staan maar één verbinding tegelijk toe. */
function next() {
  if (items.some((d) => d.state === 'busy')) return;
  // Nieuwe downloads staan vooraan, dus de oudste in de wachtrij staat achteraan
  const d = [...items].reverse().find((x) => x.state === 'wait');
  if (d) run(d);
}

async function run({ id, request, file }: Download) {
  patch(id, { state: 'busy' });
  try {
    await Files.makeDirectoryAsync(folder(), { intermediates: true }).catch(() => {});
    let shown = 0;
    const task = Files.createDownloadResumable(request.url, folder() + file, {}, (p) => {
      const now = Date.now();
      if (now - shown < 500) return;
      shown = now;
      patch(id, { bytes: p.totalBytesWritten, progress: p.totalBytesExpectedToWrite > 0 ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0 });
    });
    running.set(id, task);
    const result = await task.downloadAsync();
    if (!items.some((d) => d.id === id)) return; // intussen verwijderd
    if (!result || result.status >= 400) throw new Error('mislukt');
    const info = await Files.getInfoAsync(result.uri);
    const bytes = info.exists ? info.size : 0;
    // Een uitzending die er niet meer is, komt soms als leeg bestand binnen
    if (request.archive && bytes < 200_000) throw new Error('leeg');
    patch(id, { state: 'done', progress: 1, bytes });
  } catch {
    if (items.some((d) => d.id === id)) patch(id, { state: 'failed' });
    Files.deleteAsync(folder() + file, { idempotent: true }).catch(() => {});
  } finally {
    running.delete(id);
    save();
    next();
  }
}

export async function removeDownload(id: string) {
  const d = items.find((x) => x.id === id);
  items = items.filter((x) => x.id !== id);
  emit(); save();
  await running.get(id)?.cancelAsync().catch(() => {});
  running.delete(id);
  if (d) await Files.deleteAsync(folder() + d.file, { idempotent: true }).catch(() => {});
  next();
}
