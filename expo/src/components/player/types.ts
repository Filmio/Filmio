import type { Ref } from 'react';
import type { Chapter } from '@/lib/segments';
import type { Still } from './ScrubPreview';
import type { Aspect, PlayerPrefs } from '@/lib/playerSession';

/** De spelers waar Watchtivo mee kan afspelen. KSPlayer en AetherEngine zitten alleen in de eigen app. */
export type EngineID = 'apple' | 'ksplayer' | 'aether';
export const ENGINE_NAMES: Record<EngineID, string> = { apple: 'Apple', aether: 'AetherEngine', ksplayer: 'KSPlayer' };

export interface PlayerTrack { id: string; label: string; /** Taalcode, als de speler die kent */ language?: string; /** Ondertitel die als plaatje in het bestand staat: '1' of leeg */ picture?: string; /** Geluid: soort, aantal kanalen en 'atmos' of 'dtsx' */ codec?: string; channels?: string; extra?: string }

export interface TrackState {
  audio: PlayerTrack[];
  subtitles: PlayerTrack[];
  audioID?: string;
  subtitleID?: string;
}

/** Gegevens voor "Stream info"; alleen wat de speler echt weet. */
export interface StreamInfo {
  width?: number;
  height?: number;
  range?: string;
  fps?: number;
  codec?: string;
  bitrate?: number;
  /** Verschil tussen beeld en geluid in seconden */
  sync?: number;
  dropped?: number;
}

/** Wat elke speler moet kunnen, zodat de bediening voor alle spelers gelijk is. */
export interface SurfaceHandle {
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setRate(rate: number): void;
  /** Geluid van de speler zelf, van 0 tot 1 */
  setVolume(volume: number): void;
  selectAudio(id: string): void;
  selectSubtitle(id: string | undefined): void;
  info(): Promise<StreamInfo>;
  /** Beeld op een moment in de film. extra = er mag een tweede verbinding voor open; anders alleen wat de speler al binnen heeft */
  still?(seconds: number, extra: boolean): Promise<Still | undefined>;
  /** Klaar met slepen: ruimt op wat daarvoor openstond */
  endStills?(): void;
}

interface SurfaceEvents {
  onStatus(status: 'loading' | 'ready' | 'error', message?: string): void;
  onPlaying?(playing: boolean): void;
  /** duration is 0 bij live tv */
  onTime?(position: number, duration: number): void;
  onTracks?(tracks: TrackState): void;
  /** Ondertitelregel die de app zelf moet tekenen (Apple tekent ze zelf) */
  onCue?(text: string): void;
  /** Hoofdstukken uit het bestand */
  onChapters?(chapters: Chapter[]): void;
  onEnd?(): void;
}

export interface SurfaceProps extends SurfaceEvents {
  ref?: Ref<SurfaceHandle>;
  url: string;
  title: string;
  subtitle?: string;
  artwork?: string;
  live: boolean;
  startAt: number;
  startVolume: number;
  aspect: Aspect;
  prefs: PlayerPrefs;
}
