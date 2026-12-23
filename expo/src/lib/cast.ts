import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { languageName, LANGUAGES } from './prefs';
import type { PlaybackRequest } from './types';

/** Chromecast. Het zoeken en verbinden zit in de eigen Watchtivo-app; in Expo Go bestaat dit onderdeel niet. */
interface NativeCast {
  addListener(name: 'onCast', listener: (e: CastEvent) => void): { remove(): void };
  discover(): Promise<void>;
  connect(id: string): Promise<void>;
  disconnect(): Promise<void>;
  load(media: { url: string; contentType: string; title: string; subtitle: string; image?: string; live: boolean; startAt: number }): Promise<void>;
  command(name: 'play' | 'pause' | 'seek' | 'rate', value: number): Promise<void>;
  setTracks(ids: number[]): Promise<void>;
}
interface NativeTrack { id: number; name: string; language: string }
type CastEvent =
  | { type: 'devices'; devices: CastDevice[] }
  | { type: 'connected'; id: string; name: string }
  | { type: 'disconnected' }
  | { type: 'failed'; message: string }
  | { type: 'media'; state: CastState['media']; audio?: NativeTrack[]; subtitles?: NativeTrack[]; active?: number[] }
  | { type: 'time'; position: number; duration: number };

export interface CastDevice { id: string; name: string }
interface CastTrack { id: string; label: string; language?: string }
export interface CastState {
  devices: CastDevice[];
  /** Verbonden tv */
  device?: CastDevice;
  connecting?: string;
  message?: string;
  /** Wat er op de tv staat */
  request?: PlaybackRequest;
  url?: string;
  media: 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';
  position: number;
  duration: number;
  audio: CastTrack[];
  subtitles: CastTrack[];
  active: number[];
}

const EMPTY = { request: undefined, url: undefined, media: 'idle' as const, position: 0, duration: 0, audio: [], subtitles: [], active: [] };
let state: CastState = { devices: [], ...EMPTY };
const listeners = new Set<() => void>();
const update = (patch: Partial<CastState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const native = requireOptionalNativeModule<NativeCast>('WatchtivoCast');
export const castAvailable = !!native;

const label = (t: NativeTrack, i: number) => {
  const known = LANGUAGES.find((l) => l.test.test(t.language) || l.test.test(t.name));
  return known ? languageName(known.code)! : t.name || t.language || `Spoor ${i + 1}`;
};
const tracks = (list: NativeTrack[] | undefined): CastTrack[] => (list ?? []).map((t, i) => ({ id: String(t.id), label: label(t, i), language: t.language }));

/** Verwerkt een melding van de tv. */
function reduceCast(s: CastState, e: CastEvent): CastState {
  switch (e.type) {
    case 'devices': return { ...s, devices: e.devices };
    case 'connected': return { ...s, device: { id: e.id, name: e.name }, connecting: undefined, message: undefined };
    case 'disconnected': return { ...s, ...EMPTY, device: undefined, connecting: undefined };
    case 'failed': return { ...s, connecting: undefined, message: e.message };
    case 'media': return { ...s, media: e.state, ...(e.audio ? { audio: tracks(e.audio), subtitles: tracks(e.subtitles), active: e.active ?? [] } : {}) };
    case 'time': return { ...s, position: e.position, duration: e.duration };
  }
}
native?.addListener('onCast', (e) => { state = reduceCast(state, e); listeners.forEach((l) => l()); });

const subscribeCast = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCast = () => useSyncExternalStore(subscribeCast, () => state);
const ignore = () => {};

export const findDevices = () => { update({ message: undefined }); native?.discover().catch(ignore); };
export const connectCast = (d: CastDevice) => { update({ connecting: d.id, message: undefined }); native?.connect(d.id).catch(() => update({ connecting: undefined, message: 'Verbinden met de tv is mislukt.' })); };
/** Stopt het afspelen op de tv en verbreekt de verbinding. */
export const stopCast = () => { native?.disconnect().catch(ignore); };

const TYPES: Record<string, string> = { m3u8: 'application/x-mpegurl', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', ts: 'video/mp2t' };
/** Soort bestand volgens het adres; zonder uitgang is live tv een .m3u8 en al het andere een mp4. */
const contentType = (url: string, live: boolean) => TYPES[(url.split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? '').toLowerCase()] ?? (live ? TYPES.m3u8 : TYPES.mp4);
/** Een tv kan geen losse .ts-stream aan; Xtream-servers geven dezelfde zender ook als .m3u8. */
const castURL = (url: string, live: boolean) => (live ? url.replace(/(\/live\/[^/]+\/[^/]+\/[^/.?]+)\.ts(?=$|\?)/i, '$1.m3u8') : url);

export function loadCast(request: PlaybackRequest, subtitle: string | undefined, startAt: number) {
  const live = request.kind === 'live';
  const url = castURL(request.url, live);
  update({ ...EMPTY, request, url: request.url, media: 'loading', position: startAt });
  native?.load({ url, contentType: contentType(url, live), title: request.title, subtitle: subtitle ?? '', image: request.imageURL, live, startAt }).catch(() => update({ media: 'error' }));
}
export const castCommand = (name: 'play' | 'pause' | 'seek' | 'rate', value = 0) => { native?.command(name, value).catch(ignore); };
/** Eén geluids- of ondertitelspoor kiezen en het andere soort laten staan. */
export function castTrack(kind: 'audio' | 'subtitles', id: string | undefined) {
  const same = new Set(state[kind].map((t) => Number(t.id)));
  const next = [...state.active.filter((x) => !same.has(x)), ...(id ? [Number(id)] : [])];
  update({ active: next });
  native?.setTracks(next).catch(ignore);
}
