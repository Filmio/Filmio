import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, usePathname } from 'expo-router';
import { type ComponentRef, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { avatarSource } from '@/lib/avatars';
import { BlurredBackdrop } from './MediaHome';
import { reduceMotion } from './motion';
import { Theme } from './theme';

interface Spot { x: number; y: number; size: number }
interface Intro {
  name: string; image?: string; color: string;
  /** Plek van de foto in "Wie kijkt er?"; ontbreekt die, dan komt de foto groot in het midden met een begroeting */
  from?: Spot;
  /** Beeld achter de begroeting */
  picture?: string;
  /** Het scherm is bedekt: nu van profiel wisselen of naar de app gaan */
  onCovered(): void;
}
let show: ((intro: Intro) => void) | undefined;
/** Laat de foto van het gekozen profiel naar de profielknop rechtsboven vliegen, terwijl de app eronder verschijnt. */
export const playProfileIntro = (intro: Intro) => { if (show) show(intro); else intro.onCovered(); };

// MARK: - De profielknop waar de foto landt

/** 0 zolang de foto nog onderweg is: in de knop zelf staat hij dan nog niet. */
export const landed = new Animated.Value(1);
type Button = ComponentRef<typeof View>;
/** Alleen de knop op de pagina die in beeld is; andere tabbladen staan ook klaar, maar tellen niet mee */
const buttons = new Set<RefObject<Button | null>>();
/** Geef dit mee aan de foto in de profielknop, dan weet de animatie waar hij heen moet. */
export function useLandingSpot() {
  const ref = useRef<Button>(null);
  useFocusEffect(useCallback(() => { buttons.add(ref); return () => { buttons.delete(ref); }; }, []));
  return ref;
}
const findSpot = () => new Promise<Spot | undefined>((resolve) => {
  const node = [...buttons].pop()?.current;
  if (!node) { resolve(undefined); return; }
  node.measureInWindow((x, y, size) => resolve(size > 0 && x > 0 && y >= 0 ? { x, y, size } : undefined));
});
/** Op deze pagina's staat geen profielknop; daar vervaagt de foto gewoon. */
const NO_BUTTON = /^\/(live|settings|search|welcome)/;

const greeting = () => {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 12 ? 'Goedemorgen' : hour >= 12 && hour < 18 ? 'Goedemiddag' : 'Goedenavond';
};

/** Staat boven de hele app, buiten de profielen, zodat hij blijft staan terwijl het profiel wisselt. */
export function ProfileIntroHost() {
  const [intro, setIntro] = useState<Intro>();
  useEffect(() => { show = setIntro; return () => { show = undefined; }; }, []);
  return intro ? <ProfileIntro intro={intro} onDone={() => setIntro(undefined)} /> : null;
}

/** Zo lang blijft de begroeting minstens staan, zodat je hem kunt lezen. */
const READ = 1500;

function ProfileIntro({ intro, onDone }: { intro: Intro; onDone(): void }) {
  const { width, height } = useWindowDimensions();
  const path = useRef('');
  path.current = usePathname();
  const big = Math.min(240, width * 0.62);
  const start = useRef<Spot>(intro.from ?? { x: (width - big) / 2, y: height / 2 - big / 2 - 50, size: big }).current;
  const cover = useRef(new Animated.Value(0)).current; // achtergrond
  const come = useRef(new Animated.Value(intro.from ? 1 : 0)).current; // foto en begroeting komen op
  const words = useRef(new Animated.Value(1)).current;
  const fly = useRef(new Animated.Value(0)).current;
  const [target, setTarget] = useState<Spot>();

  useEffect(() => {
    const calm = reduceMotion();
    const began = Date.now();
    let frame = 0;
    let stopped = false;
    landed.setValue(0);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Animated.timing(cover, { toValue: 1, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    Animated.timing(come, { toValue: 1, duration: calm ? 0 : 520, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
    const leave = async () => {
      const spot = calm ? undefined : await findSpot();
      if (stopped) return;
      if (!spot) landed.setValue(1);
      setTarget(spot);
      Animated.parallel([
        Animated.timing(words, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(cover, { toValue: 0, duration: spot ? 440 : 300, delay: spot ? 90 : 0, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(fly, { toValue: 1, duration: spot ? 620 : 300, easing: Easing.bezier(0.55, 0, 0.15, 1), useNativeDriver: true }),
      ]).start(() => { landed.setValue(1); requestAnimationFrame(onDone); });
    };
    // Laden kost even alle aandacht van de telefoon. Daarom pas van profiel wisselen als er niets meer beweegt,
    // en pas vliegen als de app erachter klaar is: een paar beeldjes op rij zonder vertraging, met de profielknop erbij.
    const swap = setTimeout(() => {
      intro.onCovered();
      const swapped = Date.now();
      let last = swapped;
      let smooth = 0;
      const check = () => {
        const now = Date.now();
        smooth = now - last < 30 ? smooth + 1 : 0;
        last = now;
        const ready = smooth >= 6 && now - swapped > 170 && (buttons.size > 0 || NO_BUTTON.test(path.current));
        if ((ready || now - swapped > 1700) && (intro.from || now - began > READ)) leave(); else frame = requestAnimationFrame(check);
      };
      frame = requestAnimationFrame(check);
    }, intro.from ? 260 : 540);
    return () => { stopped = true; landed.setValue(1); clearTimeout(swap); cancelAnimationFrame(frame); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { size } = start;
  const half = size / 2;
  const to = (end: number) => fly.interpolate({ inputRange: [0, 1], outputRange: [0, end] });
  const opacity = target ? come : Animated.multiply(come, fly.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }));
  const enter = come.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] });
  const shrink = fly.interpolate({ inputRange: [0, 1], outputRange: [1, target ? target.size / size : 1.12] });
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: Theme.background, opacity: cover }]}>
        {intro.picture ? <BlurredBackdrop url={intro.picture} heroHeight={700} /> : null}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: start.x, top: start.y, width: size, height: size, borderRadius: half, overflow: 'hidden', backgroundColor: intro.color, alignItems: 'center', justifyContent: 'center', opacity,
        transform: [
          { translateX: to(target ? target.x + target.size / 2 - (start.x + half) : 0) }, { translateY: to(target ? target.y + target.size / 2 - (start.y + half) : 0) },
          { scale: enter }, { scale: shrink },
        ] }}>
        {intro.image ? <Image source={avatarSource(intro.image)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" priority="high" />
          : <Text style={{ color: '#fff', fontSize: size * 0.4, fontWeight: '600' }}>{(intro.name.trim()[0] ?? '?').toUpperCase()}</Text>}
      </Animated.View>
      {intro.from ? null : (
        <Animated.Text numberOfLines={1} adjustsFontSizeToFit style={{ position: 'absolute', left: 26, right: 26, top: start.y + size + 34, textAlign: 'center', color: '#fff', fontSize: 32, lineHeight: 40, letterSpacing: -0.6, fontWeight: '700',
          opacity: Animated.multiply(come, words), transform: [{ translateY: come.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>{greeting()}, {intro.name}</Animated.Text>
      )}
    </View>
  );
}
