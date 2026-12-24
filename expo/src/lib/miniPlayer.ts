import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { useSyncExternalStore } from 'react';
import type { EngineID } from '@/components/player/types';
import type { PlaybackRequest } from './types';

/** Zender in een klein venster boven de app. De speler van Apple verhuist mee en speelt zonder onderbreking door. */
interface Mini { request: PlaybackRequest; engine: EngineID; volume: number; player?: VideoPlayer }

let mini: Mini | undefined;
/** De grote speler heeft de lopende zender overgenomen: dan niet stoppen */
let adopted = false;
const listeners = new Set<() => void>();
const set = (next: Mini | undefined) => { mini = next; adopted = false; listeners.forEach((l) => l()); };
const stop = (player?: VideoPlayer) => { try { player?.pause(); player?.release(); } catch { /* al vrijgegeven */ } };

export const useMini = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => mini);
export function newPlayer(request: PlaybackRequest, volume: number): VideoPlayer {
  const player = createVideoPlayer({ uri: request.url, metadata: { title: request.title, artwork: request.imageURL } });
  player.timeUpdateEventInterval = 1;
  player.staysActiveInBackground = true;
  player.showNowPlayingNotification = true;
  player.volume = volume;
  player.play();
  return player;
}
/** Haalt het venster van de iPhone weg, als de zender daarin speelt */
let endFloating: (() => void) | undefined;
export const onEndFloating = (end: (() => void) | undefined) => { endFloating = end; };
export function openMini(next: Mini) { closeMini(); set(next); }
export function closeMini() {
  if (!mini) return;
  const closing = mini;
  const player = adopted ? undefined : closing.player;
  const finish = () => {
    if (mini === closing) set(undefined);
    // Eerst het beeld weg, dan de speler
    if (player) setTimeout(() => stop(player), 60);
  };
  if (!endFloating) { finish(); return; }
  // Het venster van de iPhone heeft het beeld nog nodig tot het is ingeklapt
  try { player?.pause(); } catch { /* al vrijgegeven */ }
  endFloating();
  endFloating = undefined;
  setTimeout(finish, 450);
}
/** Terug naar het grote scherm: dezelfde speler, als het om dezelfde zender gaat. */
export function adoptPlayer(url: string): VideoPlayer | undefined {
  if (mini?.request.url !== url || !mini.player) return undefined;
  adopted = true;
  return mini.player;
}
/** Zo hard stond de zender in het kleine venster */
export const miniVolume = (itemID: string) => (mini?.request.itemID === itemID ? mini.volume : undefined);
