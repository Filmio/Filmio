import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { avatarSource } from '@/lib/avatars';
import { BlurredBackdrop } from './MediaHome';
import { reduceMotion } from './motion';
import { useAmbientURL } from './settingsUI';
import { Theme } from './theme';

interface Intro { greeting: string; name: string; image?: string; color: string; x: number; y: number; size: number; onCovered(): void }
let show: ((intro: Intro) => void) | undefined;
/** Speelt de animatie van het gekozen profiel af; onCovered komt zodra het scherm bedekt is. */
export const playProfileIntro = (intro: Intro) => { if (show) show(intro); else intro.onCovered(); };

/** Staat boven de hele app, buiten de profielen, zodat hij blijft staan terwijl het profiel wisselt. */
export function ProfileIntroHost() {
  const [intro, setIntro] = useState<Intro>();
  useEffect(() => { show = setIntro; return () => { show = undefined; }; }, []);
  return intro ? <ProfileIntro key={`${intro.name}${intro.x}`} intro={intro} onDone={() => setIntro(undefined)} /> : null;
}

const SIZE = 150;

function ProfileIntro({ intro, onDone }: { intro: Intro; onDone(): void }) {
  const { width, height } = useWindowDimensions();
  const ambient = useAmbientURL();
  const cover = useRef(new Animated.Value(0)).current; // achtergrond
  const move = useRef(new Animated.Value(0)).current; // van zijn plek naar het midden
  const ring = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(0)).current; // naar de app toe

  useEffect(() => {
    const calm = reduceMotion();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Animated.timing(cover, { toValue: 1, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    if (calm) move.setValue(1); else Animated.timing(move, { toValue: 1, duration: 400, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start();
    Animated.timing(ring, { toValue: 1, duration: 440, delay: calm ? 0 : 60, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // Laden kost even alle aandacht van de telefoon. Daarom pas van profiel wisselen als er niets meer beweegt,
    // en pas weg als de app erachter klaar is: een paar beeldjes op rij zonder vertraging.
    let frame = 0;
    let stopped = false;
    const leave = () => {
      if (stopped) return;
      Animated.timing(out, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(onDone);
    };
    const swap = setTimeout(() => {
      intro.onCovered();
      const begin = Date.now();
      let last = begin;
      let calmFrames = 0;
      const check = () => {
        const now = Date.now();
        calmFrames = now - last < 30 ? calmFrames + 1 : 0;
        last = now;
        if ((calmFrames >= 6 && now - begin > 170) || now - begin > 1700) leave(); else frame = requestAnimationFrame(check);
      };
      frame = requestAnimationFrame(check);
    }, calm ? 300 : 500);
    return () => { stopped = true; clearTimeout(swap); cancelAnimationFrame(frame); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const from = intro.size / SIZE;
  const between = (a: number, b: number) => move.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const fade = out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const zoom = out.interpolate({ inputRange: [0, 1], outputRange: [1, reduceMotion() ? 1 : 1.18] });
  const rise = (from: number) => ({
    opacity: ring.interpolate({ inputRange: [from, from + 0.35], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateY: ring.interpolate({ inputRange: [from, from + 0.35], outputRange: [14, 0], extrapolate: 'clamp' }) }],
  });
  const cx = width / 2 - SIZE / 2;
  const cy = height / 2 - SIZE / 2 - 30;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
      {/* Dezelfde wazige slide-afbeelding als op de andere pagina's */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: Theme.background, opacity: cover }]}><BlurredBackdrop url={ambient} heroHeight={700} /></Animated.View>
      <Animated.View style={{ position: 'absolute', left: cx, top: cy, width: SIZE, height: SIZE, transform: [
        { translateX: between(intro.x + intro.size / 2 - (cx + SIZE / 2), 0) }, { translateY: between(intro.y + intro.size / 2 - (cy + SIZE / 2), 0) },
        { scale: between(from, 1) }, { scale: zoom },
      ] }}>
        {[0, 1].map((i) => (
          <Animated.View key={i} style={[StyleSheet.absoluteFill, { borderRadius: SIZE / 2, borderWidth: i ? 1.5 : 3, borderColor: '#fff',
            opacity: ring.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, i ? 0.5 : 0.85, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, i ? 1.75 : 1.4] }) }] }]} />
        ))}
        <View style={{ flex: 1, borderRadius: SIZE / 2, overflow: 'hidden', backgroundColor: intro.color, alignItems: 'center', justifyContent: 'center' }}>
          {intro.image ? <Image source={avatarSource(intro.image)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" priority="high" />
            : <Text style={{ color: '#fff', fontSize: SIZE * 0.4, fontWeight: '600' }}>{(intro.name.trim()[0] ?? '?').toUpperCase()}</Text>}
        </View>
      </Animated.View>
      {/* Begroeting en naam schuiven na elkaar omhoog */}
      <Animated.Text numberOfLines={1} style={{ position: 'absolute', left: 30, right: 30, top: cy + SIZE + 24, textAlign: 'center', color: 'rgba(255,255,255,0.75)', fontSize: 18, fontWeight: '500', ...rise(0.1) }}>{intro.greeting}</Animated.Text>
      <Animated.Text numberOfLines={1} style={{ position: 'absolute', left: 30, right: 30, top: cy + SIZE + 50, textAlign: 'center', color: '#fff', fontSize: 30, lineHeight: 38, fontWeight: '700', ...rise(0.3) }}>{intro.name}</Animated.Text>
    </Animated.View>
  );
}
