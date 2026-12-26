import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Bouncy, reduceMotion } from '@/components/motion';
import { ButtonGlass } from '@/components/ui';

export interface Skip { id: string; label: string; /** Stuk van de video waarin de knop te zien is, in seconden */ from: number; to: number; onPress(): void }

/**
 * Glazen knop in de speler: "Intro overslaan" of "Volgende aflevering". De lichte vulling loopt gelijk met de video leeg:
 * is hij op, dan is de intro voorbij en verdwijnt de knop. Bij pauze staat de vulling stil.
 */
export function SkipPill({ skip, position, playing, speed = 1, right, bottom }: { skip?: Skip; position: number; playing: boolean; speed?: number; right: number; bottom: number }) {
  // De laatste knop blijft nog even staan om rustig weg te gaan
  const [last, setLast] = useState(skip);
  if (skip && skip.id !== last?.id) setLast(skip);
  const show = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(-bottom)).current;
  const on = !!skip;
  useEffect(() => {
    const move = on
      ? Animated.spring(show, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: reduceMotion() ? 0 : 7 })
      : Animated.timing(show, { toValue: 0, duration: 240, easing: Easing.in(Easing.quad), useNativeDriver: true });
    move.start(({ finished }) => { if (finished && !on) setLast(undefined); });
    return () => move.stop();
  }, [on, show]);
  // Schuift mee als de bediening verschijnt of verdwijnt. Gaat de knop zelf weg, dan blijft hij op zijn hoogte
  const placed = useRef(false);
  useEffect(() => {
    if (!on) { placed.current = false; return; }
    if (!placed.current) { placed.current = true; lift.stopAnimation(); lift.setValue(-bottom); return; }
    Animated.timing(lift, { toValue: -bottom, duration: reduceMotion() ? 0 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [bottom, lift, on]);

  const [width, setWidth] = useState(0);
  const left = useRef(new Animated.Value(1)).current; // 1 = vol, 0 = leeg
  const run = useRef({ id: '', at: 0, position: 0, playing: false, speed: 1 });
  const shown = skip ?? last;
  useEffect(() => {
    if (!skip) { left.stopAnimation(); return; }
    const r = run.current;
    const now = Date.now();
    // De animatie loopt zelf door; alleen bijsturen bij pauze, spoelen, een andere snelheid of haperen
    const expected = r.position + (r.playing ? (now - r.at) / 1000 * r.speed : 0);
    if (r.id === skip.id && r.playing === playing && r.speed === speed && Math.abs(expected - position) < 1.3) return;
    run.current = { id: skip.id, at: now, position, playing, speed };
    const rest = Math.max(0, skip.to - position);
    left.stopAnimation();
    left.setValue(Math.min(1, rest / Math.max(1, skip.to - skip.from)));
    if (playing) Animated.timing(left, { toValue: 0, duration: rest * 1000 / speed, easing: Easing.linear, useNativeDriver: true }).start();
  }, [skip, position, playing, speed, left]);

  if (!shown) return null;
  return (
    <Animated.View pointerEvents={on ? 'box-none' : 'none'} style={{ position: 'absolute', right, bottom: 0, /* Schuiven, niet vervagen: glas dat doorzichtig begint, wordt op een iPhone niet getekend */ transform: [{ translateY: lift }, { translateX: show.interpolate({ inputRange: [0, 1], outputRange: [(width || 260) + right + 20, 0] }) }] }}>
      <Bouncy accessibilityRole="button" accessibilityLabel={shown.label} hitSlop={8} onPress={() => skip?.onPress()}>
        <ButtonGlass style={{ height: 47 }}>
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 47, paddingLeft: 20, paddingRight: 17, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
            {width ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.24)', transform: [{ translateX: left.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }]} /> : null}
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{shown.label}</Text>
            <Ionicons name="play-skip-forward" size={18} color="#fff" />
          </View>
        </ButtonGlass>
      </Bouncy>
    </Animated.View>
  );
}
