import { requireNativeView, requireOptionalNativeModule } from 'expo';
import AsyncStorage from '@/lib/store';
import { type ComponentType, type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import type { Aspect } from '@/lib/playerSession';
import { getPrefs, languagePattern } from '@/lib/prefs';
import type { Chapter } from '@/lib/segments';
import type { EngineID, PlayerTrack, StreamInfo, SurfaceProps } from './types';

type NativeEngine = Exclude<EngineID, 'apple'>;
interface EnginesModule { engines: NativeEngine[] }

/** Bestaat alleen in de eigen Watchtivo-app; in Expo Go is dit leeg. */
const nativeModule = requireOptionalNativeModule<EnginesModule>('WatchtivoEngines');
export const nativeEngines: NativeEngine[] = nativeModule?.engines ?? [];

/**
 * Welke speler er net begint. Loopt het beeld (of sluit je de speler), dan gaat dit weer weg. Staat het er bij het
 * openen van de app nog, dan is de app door die speler gestopt en begint deze keer de andere.
 */
const TRIAL = 'watchtivo.engineTrial';
export let brokenEngine: NativeEngine | undefined;
if (nativeModule) AsyncStorage.getItem(TRIAL).then((v) => { if (v) { brokenEngine = v as NativeEngine; AsyncStorage.removeItem(TRIAL).catch(() => {}); } }).catch(() => {});
const endTrial = () => { AsyncStorage.removeItem(TRIAL).catch(() => {}); };

interface NativeHandle { command(name: string, value: string): Promise<void>; info(): Promise<StreamInfo> }
interface NativeEvent {
  type: 'status' | 'playing' | 'time' | 'tracks' | 'cue' | 'chapters' | 'end' | 'still';
  status?: 'loading' | 'ready' | 'error';
  message?: string;
  playing?: boolean;
  position?: number;
  duration?: number;
  audio?: PlayerTrack[];
  subtitles?: PlayerTrack[];
  audioID?: string;
  subtitleID?: string;
  text?: string;
  chapters?: Chapter[];
  /** Bij still: het nummer van de vraag en het beeld */
  id?: string;
  image?: string;
}
type NativeViewProps = ViewProps & {
  ref?: Ref<NativeHandle>;
  source: { engine: NativeEngine; url: string; startAt: number; title: string; subtitle: string; live: boolean; buffer: number; hardware: boolean; deinterlace: boolean; asyncDecode: boolean; rewind: number; /** Taal van het geluid: de speler kiest die dan meteen, in plaats van later opnieuw te laden */ audioLang: string; audioPattern: string };
  aspect: Aspect;
  onEngineEvent(e: { nativeEvent: NativeEvent }): void;
};

let NativeView: ComponentType<NativeViewProps> | undefined;
if (nativeModule) NativeView = requireNativeView<NativeViewProps>('WatchtivoEngines');

const STILL_PATIENCE = 8000;

/** Afspelen met KSPlayer of AetherEngine. */
export function NativeSurface({ engine, ref, url, title, subtitle, live, startAt, startVolume, aspect, prefs, ...on }: SurfaceProps & { engine: NativeEngine }) {
  const view = useRef<NativeHandle>(null);
  const send = (name: string, value: string | number = '') => { view.current?.command(name, String(value)).catch(() => {}); };
  const asked = useRef(0);
  const waiting = useRef(new Map<string, (image?: string) => void>());
  useImperativeHandle(ref, () => ({
    play: () => send('play'),
    pause: () => send('pause'),
    seek: (s) => send('seek', s),
    setRate: (r) => send('rate', r),
    setVolume: (v) => send('volume', v),
    selectAudio: (id) => send('audio', id),
    selectSubtitle: (id) => send('subtitle', id ?? ''),
    still: (seconds, extra) => new Promise((done) => {
      const id = String(++asked.current);
      // Geen antwoord: dan zonder beeld verder
      const timer = setTimeout(() => { waiting.current.delete(id); done(undefined); }, STILL_PATIENCE);
      waiting.current.set(id, (image) => { clearTimeout(timer); waiting.current.delete(id); done(image || undefined); });
      send('still', `${id}|${seconds}|${extra ? 1 : 0}`);
    }),
    endStills: () => send('stillsDone'),
    info: () => view.current?.info() ?? Promise.resolve({}),
  }), []);
  // Pas als de speler loopt neemt hij het geluid over
  const wantedVolume = useRef(startVolume).current;
  const calm = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { AsyncStorage.setItem(TRIAL, engine).catch(() => {}); return () => { clearTimeout(calm.current); endTrial(); }; }, [engine]);
  // Zelfde object houden, anders laadt de speler de film opnieuw
  const source = useRef({ engine, url, startAt, title, subtitle: subtitle ?? '', live, buffer: prefs.buffer, hardware: prefs.hardware, deinterlace: prefs.deinterlace, asyncDecode: getPrefs().asyncDecode, rewind: getPrefs().liveRewind ? getPrefs().liveWindow * 60 : 0, audioLang: getPrefs().audioLang, audioPattern: languagePattern(getPrefs().audioLang) }).current;
  if (!NativeView) return null;
  return (
    <NativeView ref={view} style={StyleSheet.absoluteFill} source={source} aspect={aspect} onEngineEvent={({ nativeEvent: e }) => {
      if (e.type === 'status') {
        if (e.status === 'ready' && wantedVolume < 1 && !calm.current) send('volume', wantedVolume);
        if (e.status === 'ready') calm.current ??= setTimeout(endTrial, 5000); else if (e.status === 'error') endTrial();
        on.onStatus(e.status ?? 'loading', e.message);
      }
      else if (e.type === 'playing') on.onPlaying?.(!!e.playing);
      else if (e.type === 'time') on.onTime?.(e.position ?? 0, e.duration ?? 0);
      else if (e.type === 'tracks') on.onTracks?.({ audio: e.audio ?? [], subtitles: e.subtitles ?? [], audioID: e.audioID || undefined, subtitleID: e.subtitleID || undefined });
      else if (e.type === 'cue') on.onCue?.(e.text ?? '');
      else if (e.type === 'chapters') on.onChapters?.(e.chapters ?? []);
      else if (e.type === 'end') on.onEnd?.();
      else if (e.type === 'still') waiting.current.get(e.id ?? '')?.(e.image);
    }} />
  );
}
