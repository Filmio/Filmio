import { useEventListener } from 'expo';
import { type AudioTrack, createVideoPlayer, type SubtitleTrack, VideoView } from 'expo-video';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { adoptPlayer } from '@/lib/miniPlayer';
import type { SurfaceProps } from './types';

const trackID = (t: AudioTrack | SubtitleTrack, i: number) => t.id ?? `${t.language}-${t.label}-${i}`;
const codecName = (mime: string | null | undefined) => {
  const m = (mime ?? '').toLowerCase();
  return /avc|h264/.test(m) ? 'h264' : /hvc|hev|h265/.test(m) ? 'hevc' : /av01|av1/.test(m) ? 'av1' : undefined;
};

/** Afspelen met de speler van Apple (AVPlayer). Werkt overal, ook in Expo Go. */
export function AppleSurface({ ref, url, title, subtitle, artwork, live, startAt, startVolume, aspect, prefs, onStatus, onPlaying, onTime, onTracks, onEnd }: SurfaceProps) {
  const [{ player, adopted }] = useState(() => {
    // Uit het kleine venster: dezelfde speler, die loopt al
    const running = live ? adoptPlayer(url) : undefined;
    if (running) { running.volume = startVolume; running.play(); return { player: running, adopted: true }; }
    const p = createVideoPlayer({ uri: url, metadata: { title, artist: subtitle, artwork } });
    // Alleen de tijdbalk van films en series heeft de tijd vaker nodig
    p.timeUpdateEventInterval = live ? 1 : 0.25;
    p.staysActiveInBackground = true;
    p.showNowPlayingNotification = true;
    p.volume = startVolume;
    p.play();
    return { player: p, adopted: false };
  });
  const didSeek = useRef(adopted);
  const handed = useRef(false);

  const reportTracks = () => {
    const audio = player.availableAudioTracks;
    const subs = player.availableSubtitleTracks;
    const current = <T extends AudioTrack | SubtitleTrack>(list: T[], t: T | null) => {
      const i = t ? list.findIndex((x) => (t.id ? x.id === t.id : x.label === t.label && x.language === t.language)) : -1;
      return i >= 0 ? trackID(list[i], i) : undefined;
    };
    const map = (list: (AudioTrack | SubtitleTrack)[]) => list.map((t, i) => ({ id: trackID(t, i), label: t.label || t.name || t.language || `Spoor ${i + 1}`, language: t.language || undefined }));
    onTracks?.({ audio: map(audio), subtitles: map(subs), audioID: current(audio, player.audioTrack), subtitleID: current(subs, player.subtitleTrack) });
  };
  const ready = () => {
    if (!didSeek.current) {
      didSeek.current = true;
      // Live met een beginpunt: verder kijken vanaf een pauze
      const margin = live ? 0 : 5;
      if (startAt > margin && Math.abs(player.currentTime - startAt) > margin) player.currentTime = startAt;
    }
    onStatus('ready');
    reportTracks();
  };

  useEffect(() => {
    // Een overgenomen speler meldt zijn toestand niet opnieuw
    if (adopted && player.status === 'readyToPlay') ready();
    return () => { if (handed.current) return; try { player.pause(); player.release(); } catch { /* al vrijgegeven */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);
  useEffect(() => { player.bufferOptions = { preferredForwardBufferDuration: prefs.buffer }; }, [player, prefs.buffer]);

  useEventListener(player, 'statusChange', ({ status, error }) => {
    if (status === 'readyToPlay') ready();
    else if (status === 'error') onStatus('error', error?.message);
    else if (status === 'loading') onStatus('loading');
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => onPlaying?.(isPlaying));
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    // Vóór het hervatten nog geen tijd doorgeven, anders wordt je kijkpositie overschreven
    if (!didSeek.current) return;
    if (live) onTime?.(currentTime, 0);
    else if (Number.isFinite(player.duration) && player.duration > 0) onTime?.(currentTime, player.duration);
  });
  useEventListener(player, 'availableAudioTracksChange', reportTracks);
  useEventListener(player, 'availableSubtitleTracksChange', reportTracks);
  useEventListener(player, 'audioTrackChange', reportTracks);
  useEventListener(player, 'subtitleTrackChange', reportTracks);
  useEventListener(player, 'playToEnd', () => onEnd?.());

  useImperativeHandle(ref, () => ({
    play: () => player.play(),
    pause: () => player.pause(),
    seek: (s) => { player.currentTime = s; },
    setRate: (r) => { player.playbackRate = r; },
    setVolume: (v) => { player.volume = v; },
    selectAudio: (id) => { player.audioTrack = player.availableAudioTracks.find((t, i) => trackID(t, i) === id) ?? null; },
    selectSubtitle: (id) => { player.subtitleTrack = id ? player.availableSubtitleTracks.find((t, i) => trackID(t, i) === id) ?? null : null; },
    handOver: () => { handed.current = true; return player; },
    info: async () => {
      const v = player.videoTrack;
      return {
        width: v?.size?.width || undefined, height: v?.size?.height || undefined, range: v?.videoRange ? String(v.videoRange).toUpperCase() : undefined,
        fps: v?.frameRate ?? undefined, codec: codecName(v?.mimeType), bitrate: v?.averageBitrate ?? v?.peakBitrate ?? v?.bitrate ?? undefined,
      };
    },
  }), [player]);

  // Live tv speelt vanzelf in een klein venster verder als je naar je beginscherm gaat; films en series niet
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit={aspect} nativeControls={false} allowsPictureInPicture={live} startsPictureInPictureAutomatically={live} />;
}
