import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reduceMotion } from '@/components/motion';
import { ChannelGuide } from '@/components/player/ChannelGuide';
import { Text } from '@/components/Text';
import { Glass } from '@/components/ui';
import { replayRequest } from '@/lib/catchup';
import { useLogoHue } from '@/lib/logoColor';
import { play, playChannel } from '@/lib/player';
import { resolve } from '@/lib/tmdb';
import type { Channel, PlaybackRequest, Programme } from '@/lib/types';
import { groupKey, tmdbBackdrop } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';
import { ChannelLogo, timeRange } from './parts';

/** iOS opent niets boven een venster dat nog sluit */
const CLOSING = 400;
const DAY = 864e5;
const dayStart = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

/** Beeld bij een programma: alleen als de titel precies klopt, anders staat er een verkeerde serie of film bij. */
async function findImage(title: string): Promise<string | undefined> {
  const wanted = groupKey(title);
  if (!wanted) return undefined;
  for (const kind of ['series', 'movie'] as const) {
    const item = await resolve(undefined, title, undefined, kind);
    if (item?.backdropPath && (groupKey(item.title) === wanted || groupKey(item.originalTitle) === wanted)) return tmdbBackdrop(item);
  }
  return undefined;
}

/** Venster van onderen met een uitzending die je kunt terugkijken: beeld, uitleg en afspelen. */
export function ReplaySheet({ channel, programme, now, onClose }: { channel: Channel; programme: Programme; now: number; onClose(): void }) {
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hue = useLogoHue(channel.logoURL);
  const [desc, setDesc] = useState(programme.desc);
  const [image, setImage] = useState<string>();
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      // De bewaarde gids heeft de hele omschrijving, en soms een eigen beeld
      const full = (await library.channelGuide(channel).catch(() => [])).find((p) => p.start === programme.start);
      if (alive && full?.desc) setDesc(full.desc);
      const found = full?.image ?? await findImage(programme.title);
      if (alive) setImage(found);
    })().catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const slide = useRef(new Animated.Value(height)).current;
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: reduceMotion() ? 0 : 360, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start(); }, [slide]);
  const close = (then?: () => void) => Animated.timing(slide, { toValue: height, duration: 230, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => { onClose(); if (then) setTimeout(then, CLOSING); });
  const closeRef = useRef(close);
  closeRef.current = close;
  const [drag] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => slide.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 90 || g.vy > 1) closeRef.current(); else Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }));

  const ago = Math.round((dayStart(now) - dayStart(programme.start)) / DAY);
  const day = ago === 0 ? 'Vandaag' : ago === 1 ? 'Gisteren' : new Date(programme.start).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  const when = `${day} ${timeRange(programme)}`;
  const start = (request: PlaybackRequest | undefined) => { if (request) close(() => play(request)); };
  const wide = width > height;
  const picture = wide ? Math.min(150, height * 0.32) : 212;

  return (
    <Modal visible transparent animationType="none" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => close()}>
      {guide ? (
        <ChannelGuide channel={channel} name={channel.name} now={now} onClose={onClose}
          onWatch={() => setTimeout(() => playChannel(channel), CLOSING + 250)} onReplay={(r) => setTimeout(() => play(r), CLOSING + 250)} />
      ) : (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: slide.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Sluiten" />
          <Animated.View style={{ position: 'absolute', bottom: 0, alignSelf: 'center', width: Math.min(width, 560), maxHeight: height - Math.max(insets.top, 16), borderTopLeftRadius: 34, borderTopRightRadius: 34, overflow: 'hidden', backgroundColor: '#23292a', transform: [{ translateY: slide }] }}>
            <View {...drag.panHandlers} style={{ height: picture }}>
              <LinearGradient colors={hue === null ? ['#4a5152', '#23292a'] : [`hsl(${hue}, 38%, 38%)`, '#23292a']} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingBottom: 24 }]}>
                {image ? null : <ChannelLogo url={channel.logoURL} name={channel.name} width={132} height={78} />}
              </LinearGradient>
              {image ? <Image source={image} style={[StyleSheet.absoluteFill, { bottom: 3 }]} contentFit="cover" transition={300} onError={() => setImage(undefined)} /> : null}
              <LinearGradient pointerEvents="none" colors={['rgba(35,41,42,0)', '#23292a', '#23292a']} locations={[0.35, 0.97, 1]} style={StyleSheet.absoluteFill} />
              <Pressable onPress={() => close()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Sluiten" style={{ position: 'absolute', right: 14, top: 14 }}>
                <Glass style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={22} color="#fff" /></Glass>
              </Pressable>
            </View>
            <View style={{ flexShrink: 1, marginTop: -26, paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
              <Text numberOfLines={2} style={{ color: '#fff', fontSize: 23, lineHeight: 28, fontWeight: '700' }}>{programme.title}</Text>
              <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.62)', fontSize: 15, lineHeight: 20, marginTop: 4, fontVariant: ['tabular-nums'] }}>{channel.name} · {when}</Text>
              <ScrollView style={{ flexGrow: 0, flexShrink: 1, maxHeight: wide ? undefined : 200, marginTop: 12 }} showsVerticalScrollIndicator={false}>
                <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 15.5, lineHeight: 21 }}>{desc ?? 'Geen omschrijving beschikbaar.'}</Text>
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                <Pressable onPress={() => start(replayRequest(channel, programme, when))} accessibilityRole="button"
                  style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: '#fff', opacity: pressed ? 0.75 : 1 })}>
                  <Ionicons name="play" size={20} color="#111" />
                  <Text style={{ color: '#111', fontSize: 17, fontWeight: '700' }}>Terugkijken</Text>
                </Pressable>
                <Pressable onPress={() => setGuide(true)} accessibilityRole="button" accessibilityLabel={`TV-gids van ${channel.name}`}
                  style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.16)' })}>
                  <Ionicons name="calendar-outline" size={21} color="#fff" />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        </>
      )}
    </Modal>
  );
}
