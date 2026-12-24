import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { type ReactNode, type Ref, type RefObject, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, AppState, Easing, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ButtonGlass } from '@/components/ui';

type Kind = 'volume' | 'brightness';
type Icon = 'volume-mute' | 'volume-low' | 'volume-medium' | 'volume-high' | 'sunny';
const iconFor = (kind: Kind, value: number): Icon => (kind === 'brightness' ? 'sunny' : value < 0.01 ? 'volume-mute' : value < 0.35 ? 'volume-low' : value < 0.7 ? 'volume-medium' : 'volume-high');
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Helderheid van het scherm; een oudere eigen app heeft dit onderdeel nog niet. */
let screen: typeof import('expo-brightness') | undefined;
// eslint-disable-next-line @typescript-eslint/no-require-imports
try { screen = require('expo-brightness'); } catch { screen = undefined; }

/** Veeg je over zoveel van de schermhoogte, dan ga je van helemaal uit naar helemaal aan */
const TRAVEL = 0.75;
/** Vegen vanaf de boven- of onderrand is van de iPhone zelf */
const EDGE = 26;

export interface SwipePillHandle { show(kind: Kind, value: number): void; hide(): void }
const BAR = 180;

/** Klein glazen balkje bovenin, alleen te zien terwijl je veegt. */
export function SwipePill({ ref, top }: { ref: Ref<SwipePillHandle>; top: number }) {
  const [icon, setIcon] = useState<Icon>('volume-high');
  const level = useRef(new Animated.Value(-BAR)).current;
  const shown = useRef(new Animated.Value(0)).current;
  const up = useRef(false);
  // Eén keer via de telefoon laten lopen: daarna verschuift het balkje zonder dat de app opnieuw tekent
  useEffect(() => { Animated.timing(level, { toValue: -BAR, duration: 1, useNativeDriver: true }).start(); }, [level]);
  useImperativeHandle(ref, () => ({
    show: (kind, value) => {
      setIcon(iconFor(kind, value));
      level.setValue((value - 1) * BAR);
      if (up.current) return;
      up.current = true;
      Animated.timing(shown, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    },
    hide: () => {
      up.current = false;
      Animated.timing(shown, { toValue: 0, duration: 260, delay: 500, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start();
    },
  }), [level, shown]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center', /* Schuiven, niet vervagen: glas dat doorzichtig begint, wordt op een iPhone niet getekend */ transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-(top + 70), 0] }) }] }}>
      <ButtonGlass style={{ height: 47, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        <View style={{ width: 22, alignItems: 'center' }}><Ionicons name={icon} size={20} color="#fff" /></View>
        <View style={{ width: BAR, height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.25)' }}>
          <Animated.View style={{ width: BAR, height: 5, borderRadius: 3, backgroundColor: '#fff', transform: [{ translateX: level }] }} />
        </View>
      </ButtonGlass>
    </Animated.View>
  );
}

/** Speler gekanteld: veeg links omhoog of omlaag voor het geluid, rechts voor de helderheid. Gewoon tikken gaat naar wat eronder ligt. */
export function SwipeLayer({ enabled, startVolume, onStart, onVolume, onLoudest, pill, children }: {
  enabled: boolean; startVolume: number; onStart(): void; onVolume(value: number): void; /** Harder geveegd dan de app kan */ onLoudest(): void; pill: RefObject<SwipePillHandle | null>; children: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const latest = useRef({ enabled, width, height, onStart, onVolume, onLoudest });
  latest.current = { enabled, width, height, onStart, onVolume, onLoudest };

  const volume = useRef(startVolume);
  /** Helderheid van vóór de speler, om straks terug te zetten */
  const before = useRef<number>(undefined);
  const chosen = useRef<number>(undefined);
  useEffect(() => {
    const restore = () => { if (before.current !== undefined) screen?.setBrightnessAsync(before.current).catch(() => {}); };
    // Ga je even naar een andere app, dan daar ook je eigen helderheid
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') restore();
      else if (s === 'active' && chosen.current !== undefined) screen?.setBrightnessAsync(chosen.current).catch(() => {});
    });
    return () => { sub.remove(); restore(); };
  }, []);

  const swipe = useRef<{ kind: Kind; from?: number; y: number; value: number }>(undefined);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      const c = latest.current;
      // Waar je vinger neerkwam; x0 en y0 zijn hier nog leeg
      const side = (g.moveX - g.dx) / c.width;
      const startY = g.moveY - g.dy;
      return c.enabled && g.numberActiveTouches === 1 && Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5
        && startY > EDGE && startY < c.height - EDGE && (side < 0.45 || (side > 0.55 && !!screen));
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_, g) => {
      const kind: Kind = g.x0 < latest.current.width / 2 ? 'volume' : 'brightness';
      const now: NonNullable<typeof swipe.current> = { kind, from: kind === 'volume' ? volume.current : undefined, y: g.dy, value: volume.current };
      swipe.current = now;
      latest.current.onStart();
      if (kind === 'volume') { pill.current?.show(kind, volume.current); return; }
      screen?.getBrightnessAsync().then((value) => {
        before.current ??= value;
        now.from = now.value = value;
        if (swipe.current === now) pill.current?.show(kind, value);
      }).catch(() => {});
    },
    onPanResponderMove: (_, g) => {
      const s = swipe.current;
      if (!s || s.from === undefined) return;
      const wanted = s.from - (g.dy - s.y) / (latest.current.height * TRAVEL);
      const value = clamp(wanted);
      // Voorbij het einde geveegd: terug vegen werkt dan meteen weer
      if (wanted !== value) {
        if (s.kind === 'volume' && wanted > 1.12) latest.current.onLoudest();
        if (Math.abs(wanted - value) > 0.12) { s.from = value; s.y = g.dy; }
      }
      if (Math.abs(value - s.value) < 0.004 && value !== 0 && value !== 1) return;
      if (value !== s.value && (value === 0 || value === 1)) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      s.value = value;
      pill.current?.show(s.kind, value);
      if (s.kind === 'volume') { volume.current = value; latest.current.onVolume(value); }
      else { chosen.current = value; screen?.setBrightnessAsync(value).catch(() => {}); }
    },
    onPanResponderRelease: () => { swipe.current = undefined; pill.current?.hide(); },
    onPanResponderTerminate: () => { swipe.current = undefined; pill.current?.hide(); },
  })).current;

  return <View {...pan.panHandlers} style={StyleSheet.absoluteFill}>{children}</View>;
}
