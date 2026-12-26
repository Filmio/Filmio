import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Bouncy, reduceMotion } from '@/components/motion';
import { ButtonGlass } from '@/components/ui';

export interface NextInfo { id: string; line: string; title: string; image?: string }

/** Zo hoog is de kaart; ondertitels gaan zo ver omhoog */
export const CARD_HEIGHT = 158;

/** Kaart aan het einde van een aflevering: wat er hierna komt. De witte knop loopt vol tot het zover is. */
export function NextCard({ next, left, total, auto, playing, right, bottom, width, onPlay, onDismiss }: {
  next?: NextInfo; /** Nog zoveel seconden te gaan */ left: number; /** Zoveel seconden is de kaart in totaal in beeld */ total: number; /** Start de volgende vanzelf? */ auto: boolean; playing: boolean;
  right: number; bottom: number; width: number; onPlay(): void; onDismiss(): void;
}) {
  // De laatste kaart blijft nog even staan om rustig weg te gaan.
  const [last, setLast] = useState(next);
  if (next && (next.id !== last?.id || next.title !== last.title || next.image !== last.image)) setLast(next);
  const show = useRef(new Animated.Value(0)).current;
  const on = !!next;
  useEffect(() => {
    const move = on
      ? Animated.timing(show, { toValue: 1, duration: 700, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true })
      : Animated.timing(show, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true });
    move.start(({ finished }) => { if (finished && !on) setLast(undefined); });
    return () => move.stop();
  }, [on, show]);
  // De witte knop loopt vloeiend vol: de animatie loopt zelf door en wordt alleen bijgestuurd bij pauze of spoelen
  const [button, setButton] = useState(0);
  const fill = useRef(new Animated.Value(0)).current;
  const run = useRef({ id: '', at: 0, left: 0, playing: false });
  useEffect(() => {
    if (!next || !auto) { fill.stopAnimation(); if (!auto) fill.setValue(1); run.current.id = ''; return; }
    const r = run.current;
    const now = Date.now();
    const expected = r.left - (r.playing ? (now - r.at) / 1000 : 0);
    if (r.id === next.id && r.playing === playing && Math.abs(expected - left) < 1.3) return;
    run.current = { id: next.id, at: now, left, playing };
    fill.stopAnimation();
    fill.setValue(Math.min(1, Math.max(0, 1 - left / Math.max(1, total))));
    if (playing) Animated.timing(fill, { toValue: 1, duration: Math.max(0, left) * 1000, easing: Easing.linear, useNativeDriver: true }).start();
  }, [next, auto, left, total, playing, fill]);
  if (!last) return null;
  const rest = Math.max(0, Math.ceil(left));
  const time = rest < 60 ? `${rest} s` : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
  // De tekst komt net iets later binnen dan de kaart zelf
  const late = (from: number) => ({ opacity: show.interpolate({ inputRange: [0, from, 1], outputRange: [0, 0, 1] }), transform: [{ translateX: show.interpolate({ inputRange: [0, from, 1], outputRange: [28, 28, 0] }) }] });
  return (
    // De kaart schuift plat in beeld. Niet draaien: de helft die naar achteren draait, verdwijnt op een iPhone achter de video. En niet vervagen, want glas kan niet vanuit doorzichtig beginnen
    <Animated.View pointerEvents={on ? 'box-none' : 'none'} style={{ position: 'absolute', right, bottom, width, transform: [
      { translateX: show.interpolate({ inputRange: [0, 1], outputRange: [width + right + 20, 0] }) }, { scale: show.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion() ? 1 : 0.92, 1] }) },
    ] }}>
      <ButtonGlass radius={30} style={{ padding: 13 }}>
        {/* Iets donkerder, zodat de titel ook op een licht beeld te lezen is */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.16)' }]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 130, height: 73, borderRadius: 17, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' }}>
            {last.image ? <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: show.interpolate({ inputRange: [0, 1], outputRange: [1.3, 1.02] }) }] }]}><Image source={last.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /></Animated.View> : null}
          </View>
          <Animated.View style={[{ flex: 1 }, late(0.55)]}>
            <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13, fontVariant: ['tabular-nums'] }}>{auto ? `Volgende over ${time}` : 'Volgende aflevering'}</Text>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700', marginTop: 3 }}>{last.line}</Text>
            <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14.5, marginTop: 2 }}>{last.title}</Text>
          </Animated.View>
        </View>
        <Animated.View style={[{ flexDirection: 'row', gap: 9, marginTop: 13 }, late(0.7)]}>
          <Bouncy onPress={onPlay} accessibilityRole="button" accessibilityLabel={`Volgende aflevering afspelen, ${last.line}, ${last.title}`} outerStyle={{ flex: 1.4 }}
            style={{ height: 44, borderRadius: 22, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.5)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
            <View pointerEvents="none" onLayout={(e) => setButton(e.nativeEvent.layout.width)} style={StyleSheet.absoluteFill}>
              {button ? <Animated.View style={{ flex: 1, backgroundColor: '#fff', transform: [{ translateX: fill.interpolate({ inputRange: [0, 1], outputRange: [-button, 0] }) }] }} /> : null}
            </View>
            <Ionicons name="play" size={17} color="#000" />
            <Text style={{ color: '#000', fontSize: 15.5, fontWeight: '700' }}>Afspelen</Text>
          </Bouncy>
          <Bouncy onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Aftiteling bekijken" outerStyle={{ flex: 1 }}
            style={{ height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 15.5, fontWeight: '600' }}>Aftiteling</Text>
          </Bouncy>
        </Animated.View>
      </ButtonGlass>
    </Animated.View>
  );
}
