import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { type ComponentRef, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { avatarSource } from '@/lib/avatars';
import { holdStill } from '@/lib/calm';
import type { Opening as Page } from '@/lib/homeCache';
import { BlurredBackdrop, OpeningPage } from './MediaHome';
import { reduceMotion } from './motion';
import { setAmbientURL } from '@/lib/utils';
import { useAmbientURL } from './settingsUI';
import { Theme } from './theme';

interface Spot { x: number; y: number; size: number }
interface Intro {
  name: string; image?: string; color: string;
  /** Plek van de foto in "Wie kijkt er?"; ontbreekt die, dan komt de foto groot in het midden met een begroeting */
  from?: Spot;
  /** Wazig beeld achter de begroeting */
  picture?: string;
  /** Pagina waar de app straks mee opent: die staat er al terwijl de foto vliegt */
  page?: Page;
  /** De app staat al helemaal klaar achter "Wie kijkt er?": laat dat scherm wegvloeien, dan is er niets te bedekken */
  onReveal?(): void;
  /** Waar het profiel op opent: alleen op een pagina met de profielknop vliegt de foto, anders vervaagt hij */
  opening: Promise<Opening>;
  /** Het scherm is bedekt en er beweegt niets meer: nu van profiel wisselen of naar de app gaan */
  onCovered(): void;
}
/** Een pagina met de profielknop, een zonder (Live), of het welkomscherm als er nog geen playlist is */
type Opening = 'button' | 'plain' | 'welcome';
/** Wisselen vanuit de app zelf: meteen van het ene naar het andere profiel overvloeien. */
interface Switch { opening: Promise<Opening>; onSwitch(): void }
let show: ((intro: Intro | Switch) => void) | undefined;
/** Laat de foto van het gekozen profiel naar de profielknop rechtsboven vliegen, terwijl de app eronder verschijnt. */
export const playProfileIntro = (intro: Intro) => { if (show) show(intro); else intro.onCovered(); };

export const switchProfile = (to: Switch) => { if (show) show(to); else to.onSwitch(); };

// MARK: - Wachten op de app

/** Een profiel gaat net open, achter het beeld van de animatie */
let arriving = false;
export const profileArriving = () => arriving;

/** Staan de tabbladen van het gekozen profiel er? */
let appOpen = false;
export const setAppOpen = (open: boolean) => { appOpen = open; };
/** Wacht tot de app erachter klaar is: de tabbladen staan er, en een paar beeldjes op rij zonder vertraging. */
async function settled(opening: Promise<Opening>) {
  const needsApp = await opening !== 'welcome';
  const began = Date.now();
  let last = began;
  for (let smooth = 0; Date.now() - began < 6000;) {
    await new Promise(requestAnimationFrame);
    const now = Date.now();
    smooth = now - last < 30 ? smooth + 1 : 0;
    last = now;
    const passed = now - began;
    if ((appOpen || !needsApp) && passed > 170 && (smooth >= 6 || passed > 1700)) return;
  }
}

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
/** Waar de foto in de profielknop komt (TopActionsBar op de beginpagina), nog voordat die pagina er is. */
const expectedSpot = (width: number, top: number): Spot => ({ x: width - Theme.pad - 38, y: top + 12, size: 30 });

/**
 * Wacht tot de profielknop op zijn plek staat. Een pagina die net achter een andere vandaan komt, kent de rand boven in het scherm nog niet
 * en geeft dan even een te hoge plek door; daar moet de foto niet achteraan.
 */
async function buttonAt(spot: Spot) {
  for (const began = Date.now(); Date.now() - began < 900;) {
    const real = await findSpot();
    if (real && Math.abs(real.x - spot.x) + Math.abs(real.y - spot.y) < 3) return true;
    await new Promise(requestAnimationFrame);
  }
  return false;
}

const greeting = () => {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 12 ? 'Goedemorgen' : hour >= 12 && hour < 18 ? 'Goedemiddag' : 'Goedenavond';
};

/** Staat boven de hele app, buiten de profielen, zodat hij blijft staan terwijl het profiel wisselt. */
export function ProfileIntroHost() {
  const [intro, setIntro] = useState<Intro | Switch>();
  useEffect(() => { show = setIntro; return () => { show = undefined; }; }, []);
  const done = () => setIntro(undefined);
  if (!intro) return null;
  return 'onSwitch' in intro ? <ProfileSwitch to={intro} onDone={done} /> : <ProfileIntro intro={intro} onDone={done} />;
}

/** Dezelfde wazige achtergrond als de pagina's schuift er even overheen, zodat je het wisselen zelf niet ziet. */
function ProfileSwitch({ to, onDone }: { to: Switch; onDone(): void }) {
  const ambient = useAmbientURL();
  const cover = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const fade = (toValue: number, duration: number) => new Promise<void>((resolve) => {
      Animated.timing(cover, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(() => resolve());
    });
    (async () => {
      await fade(1, 170);
      to.onSwitch();
      await settled(to.opening);
      await fade(0, 260);
      onDone();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: Theme.background, opacity: cover }]}><BlurredBackdrop url={ambient} heroHeight={700} /></Animated.View>;
}

/** Zo lang blijft de begroeting minstens staan, zodat je hem kunt lezen. */
const READ = 900;

function ProfileIntro({ intro, onDone }: { intro: Intro; onDone(): void }) {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const big = Math.min(240, width * 0.62);
  const start = useRef<Spot>(intro.from ?? { x: (width - big) / 2, y: height / 2 - big / 2 - 50, size: big }).current;
  const v = useRef({
    cover: new Animated.Value(0), // achtergrond
    words: new Animated.Value(0),
    photo: new Animated.Value(intro.from ? 1 : 0),
    x: new Animated.Value(0), y: new Animated.Value(0), scale: new Animated.Value(intro.from ? 0.96 : 0.8),
  }).current;

  /** Het beeld is geladen, of er is er geen */
  const pictured = useRef<() => void>(() => {});
  const ambient = useAmbientURL();

  useEffect(() => {
    const calm = reduceMotion();
    let stopped = false;
    let frame = 0;
    const run = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad), delay = 0) =>
      Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: true });
    const play = (...list: Animated.CompositeAnimation[]) => new Promise<void>((resolve) => { Animated.parallel(list).start(() => resolve()); });
    const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
    const flyTo = (s: Spot, duration: number) => {
      const ease = Easing.bezier(0.5, 0, 0.15, 1);
      return [run(v.x, s.x + s.size / 2 - start.x - start.size / 2, duration, ease), run(v.y, s.y + s.size / 2 - start.y - start.size / 2, duration, ease), run(v.scale, s.size / start.size, duration, ease)];
    };

    (async () => {
      landed.setValue(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const spot = expectedSpot(width, top);
      if (intro.onReveal) {
        const lands = !calm && await intro.opening === 'button';
        if (stopped) return;
        const release = holdStill();
        intro.onReveal();
        await play(...(lands ? flyTo(spot, 560) : [run(v.photo, 0, 260)]));
        release();
        if (stopped) return;
        landed.setValue(1);
        await play(run(v.photo, 0, 90));
        intro.onCovered();
        onDone();
        return;
      }
      // Eerst het beeld klaar, anders vloeit het scherm even naar zwart. Daarna komt het op terwijl de foto vliegt
      const covering = (async () => {
        if (intro.page) await Promise.race([new Promise<void>((resolve) => { pictured.current = resolve; }), wait(350)]);
        await play(run(v.cover, 1, intro.from ? 380 : 220));
      })();
      if (!intro.from) {
        await play(run(v.photo, 1, 420), run(v.words, 1, 420, undefined, 120), run(v.scale, 1, calm ? 0 : 520, Easing.bezier(0.2, 0.8, 0.2, 1)));
        await wait(READ);
      }
      const lands = !calm && await intro.opening === 'button';
      if (stopped) return;
      // Eerst de vlucht, met verder niets erbij: het laden van de app zou hem laten haperen
      if (lands) await play(...flyTo(spot, 560), run(v.words, 0, 160));
      else await play(run(v.photo, 0, 260), run(v.words, 0, 160));
      await covering;
      if (stopped) return;
      arriving = true;
      if (intro.page) setAmbientURL(intro.page.hero.imageURL);
      intro.onCovered();
      await settled(intro.opening);
      if (stopped) return;
      // De foto blijft staan waar hij landde. Staat de knop ergens anders, dan vloeit hij weg in plaats van nog een keer te verschuiven
      const there = lands && await buttonAt(spot);
      if (stopped) return;
      if (!there) landed.setValue(1);
      await play(run(v.cover, 0, 320), run(v.photo, there ? 1 : 0, 200));
      landed.setValue(1);
      arriving = false;
      frame = requestAnimationFrame(onDone);
    })();
    return () => { stopped = true; arriving = false; landed.setValue(1); cancelAnimationFrame(frame); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { size } = start;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: Theme.background, opacity: v.cover }]}>
        {intro.page && !intro.onReveal ? <OpeningPage page={intro.page} onReady={() => pictured.current()} /> : <BlurredBackdrop url={intro.picture ?? ambient} heroHeight={700} instant />}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: start.x, top: start.y, width: size, height: size, opacity: v.photo, transform: [{ translateX: v.x }, { translateY: v.y }, { scale: v.scale }] }}>
        {intro.image ? <Image source={avatarSource(intro.image)} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" cachePolicy="memory-disk" priority="high" /> : (
          <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: intro.color, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: size * 0.4, fontWeight: '600' }}>{(intro.name.trim()[0] ?? '?').toUpperCase()}</Text>
          </View>
        )}
      </Animated.View>
      {intro.from ? null : (
        <Animated.Text numberOfLines={1} adjustsFontSizeToFit style={{ position: 'absolute', left: 26, right: 26, top: start.y + size + 34, textAlign: 'center', color: '#fff', fontSize: 32, lineHeight: 40, letterSpacing: -0.6, fontWeight: '700', opacity: v.words }}>{greeting()}, {intro.name}</Animated.Text>
      )}
    </View>
  );
}
