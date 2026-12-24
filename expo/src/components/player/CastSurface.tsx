import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { castCommand, castTrack, loadCast, useCast } from '@/lib/cast';
import type { PlaybackRequest } from '@/lib/types';
import type { SurfaceProps } from './types';

/** De tv als beeld: zelfde bediening als de andere spelers, maar het beeld staat op de Chromecast. */
export function CastSurface({ ref, request, subtitle, live, startAt, onStatus, onPlaying, onTime, onTracks, onEnd }: SurfaceProps & { request: PlaybackRequest }) {
  const cast = useCast();
  const events = useRef({ onStatus, onPlaying, onTime, onTracks, onEnd });
  events.current = { onStatus, onPlaying, onTime, onTracks, onEnd };
  const mine = cast.url === request.url;

  useEffect(() => {
    // Staat deze titel al op de tv (na het openen van de balk onderaan), dan gewoon meekijken
    if (mine && cast.media !== 'error' && cast.media !== 'ended' && cast.media !== 'idle') return;
    loadCast(request, subtitle, startAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mine) return;
    const e = events.current;
    if (cast.media === 'loading') e.onStatus('loading');
    else if (cast.media === 'playing' || cast.media === 'paused') { e.onStatus('ready'); e.onPlaying?.(cast.media === 'playing'); }
    else if (cast.media === 'ended') e.onEnd?.();
    else if (cast.media === 'error') e.onStatus('error', 'De tv kan deze stream niet afspelen. Dat komt door het soort bestand of door je aanbieder.');
  }, [cast.media, mine]);
  useEffect(() => {
    if (mine && (cast.media === 'playing' || cast.media === 'paused')) events.current.onTime?.(cast.position, live ? 0 : cast.duration);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cast.position, cast.duration, mine, live]);
  useEffect(() => {
    if (!mine) return;
    const on = (id: string) => cast.active.includes(Number(id));
    events.current.onTracks?.({ audio: cast.audio, subtitles: cast.subtitles, audioID: cast.audio.find((t) => on(t.id))?.id ?? cast.audio[0]?.id, subtitleID: cast.subtitles.find((t) => on(t.id))?.id });
  }, [cast.audio, cast.subtitles, cast.active, mine]);

  useImperativeHandle(ref, () => ({
    play: () => castCommand('play'), pause: () => castCommand('pause'), seek: (s) => castCommand('seek', s), setRate: (r) => castCommand('rate', r), setVolume: () => {},
    selectAudio: (id) => castTrack('audio', id), selectSubtitle: (id) => castTrack('subtitles', id), info: async () => ({}),
  }), []);

  return (
    <View style={StyleSheet.absoluteFill}>
      {request.imageURL && !live ? <Image source={request.imageURL} style={[StyleSheet.absoluteFill, { opacity: 0.4 }]} contentFit="cover" blurRadius={24} /> : null}
      <View style={{ position: 'absolute', left: 30, right: 30, top: '24%', alignItems: 'center', gap: 8 }}>
        <MaterialCommunityIcons name="cast-connected" size={34} color="rgba(255,255,255,0.85)" />
        <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '600' }}>Speelt op {cast.device?.name ?? 'je tv'}</Text>
      </View>
    </View>
  );
}
