import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reduceMotion } from '@/components/motion';
import { DownloadButton, tapDownload, useDownload } from '@/components/DownloadButton';
import { appleCanOpen, engineOrder } from '@/components/player/engines';
import { Text } from '@/components/Text';
import { Glass } from '@/components/ui';
import { keepRequest, replayRequest } from '@/lib/catchup';
import { canDownload } from '@/lib/downloads';
import { useLogoHue } from '@/lib/logoColor';
import { play } from '@/lib/player';
import { programmeImage } from '@/lib/tmdb';
import type { Channel, PlaybackRequest, Programme } from '@/lib/types';
import { ChannelLogo, timeRange } from './parts';

/** iOS opent niets boven een venster dat nog sluit */
const CLOSING = 400;
const DAY = 864e5;
const dayStart = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

/** Venster van onderen met een uitzending die je kunt terugkijken: beeld, uitleg en afspelen. */
export function ReplaySheet({ channel, programme, now, onClose }: { channel: Channel; programme: Programme; now: number; onClose(): void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hue = useLogoHue(channel.logoURL);
  // Alles is er al behalve het beeld; dat wordt meteen gezocht terwijl het venster opschuift
  const [image, setImage] = useState(programme.image);
  const search = () => { programmeImage(programme.title).then((found) => { if (alive.current) setImage(found); }); };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (!programme.image) search();
    return () => { alive.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const slide = useRef(new Animated.Value(height)).current;
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: reduceMotion() ? 0 : 300, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start(); }, [slide]);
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
  const date = new Date(programme.start).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  const keep = keepRequest(channel, programme, `${date} ${timeRange(programme)}`, image);
  const saved = useDownload(keep?.itemID);
  const download = () => {
    if (!keep) return;
    // Aanbieders geven uitzendingen als .ts; de speler in Expo Go kan zo'n bestand niet openen, die in de eigen app wel
    if (!saved && canDownload(keep) && !engineOrder().some((e) => e !== 'apple') && !appleCanOpen(keep.url)) {
      Alert.alert('Afspelen kan hier nog niet', 'Je kunt deze uitzending downloaden, maar het bestand speelt alleen af in de eigen app van Watchtivo, niet in Expo Go.', [
        { text: 'Annuleren', style: 'cancel' }, { text: 'Toch downloaden', onPress: () => tapDownload(keep) },
      ]);
    } else tapDownload(keep);
  };
  const start = (request: PlaybackRequest | undefined) => { if (request) close(() => play(request)); };
  const wide = width > height;
  const picture = wide ? Math.min(150, height * 0.32) : 212;

  return (
    <Modal visible transparent animationType="none" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => close()}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: slide.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Sluiten" />
      <Animated.View style={{ position: 'absolute', bottom: 0, alignSelf: 'center', width: Math.min(width, 560), maxHeight: height - Math.max(insets.top, 16), borderTopLeftRadius: 34, borderTopRightRadius: 34, overflow: 'hidden', backgroundColor: '#23292a', transform: [{ translateY: slide }] }}>
        <View {...drag.panHandlers} style={{ height: picture }}>
          <LinearGradient colors={hue === null ? ['#4a5152', '#23292a'] : [`hsl(${hue}, 38%, 38%)`, '#23292a']} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingBottom: 24 }]}>
            {image ? null : <ChannelLogo url={channel.logoURL} name={channel.name} width={132} height={78} />}
          </LinearGradient>
          {image ? <Image source={image} style={[StyleSheet.absoluteFill, { bottom: 3 }]} contentFit="cover" transition={200} onError={() => { setImage(undefined); if (image === programme.image) search(); }} /> : null}
          <LinearGradient pointerEvents="none" colors={['rgba(35,41,42,0)', '#23292a', '#23292a']} locations={[0.35, 0.97, 1]} style={StyleSheet.absoluteFill} />
          <Pressable onPress={() => close()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Sluiten" style={{ position: 'absolute', right: 14, top: 14 }}>
            <Glass style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={22} color="#fff" /></Glass>
          </Pressable>
        </View>
        <View style={{ flexShrink: 1, marginTop: -26, paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <Text numberOfLines={2} style={{ color: '#fff', fontSize: 23, lineHeight: 28, fontWeight: '700' }}>{programme.title}</Text>
          <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.62)', fontSize: 15, lineHeight: 20, marginTop: 4, fontVariant: ['tabular-nums'] }}>{channel.name} · {when}</Text>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1, maxHeight: wide ? undefined : 200, marginTop: 12 }} showsVerticalScrollIndicator={false}>
            <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 15.5, lineHeight: 21 }}>{programme.desc ?? 'Geen omschrijving beschikbaar.'}</Text>
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Pressable onPress={() => start(replayRequest(channel, programme, when))} accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: '#fff', opacity: pressed ? 0.75 : 1 })}>
              <Ionicons name="play" size={20} color="#111" />
              <Text style={{ color: '#111', fontSize: 17, fontWeight: '700' }}>Terugkijken</Text>
            </Pressable>
            <DownloadButton id={keep?.itemID} onPress={download} />
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}
