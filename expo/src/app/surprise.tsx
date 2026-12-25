import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Loader } from '@/components/Loader';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Bouncy, reduceMotion } from '@/components/motion';
import { useAmbientURL } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { MOODS, resolveSurprise } from '@/lib/discover';
import { detailsOrUndefined } from '@/lib/tmdb';
import type { PosterItem } from '@/lib/types';
import { metaLine, stash, tmdbBackdrop, tmdbImage, tmdbYear } from '@/lib/utils';
import { useLibrary, useUserData } from '@/state/AppState';

const TIMES = [{ id: 'short', title: 'Tot 1,5 uur', minutes: 90 }, { id: 'medium', title: 'Tot 2 uur', minutes: 120 }, { id: 'any', title: 'Maakt niet uit', minutes: undefined }];
const KINDS = [{ id: 'movie', title: 'Film' }, { id: 'series', title: 'Serie' }, { id: 'all', title: 'Allebei' }] as const;
type Kind = (typeof KINDS)[number]['id'];

const CARD = { width: 224, height: 336 };
/** Zo groot zijn de kaarten tijdens het schudden */
const SMALL = 0.52;
/** Zo vaak wisselen er twee kaarten van plek */
const SWAPS = 6;

/** Verras me: eerst een paar vragen, dan kiest een van de drie kaarten iets uit je eigen playlist. */
export default function SurpriseScreen() {
  const { kind: from = 'movie' } = useLocalSearchParams<{ kind?: Kind }>();
  const insets = useSafeAreaInsets();
  const ambient = useAmbientURL();
  const library = useLibrary();
  const { watched, progress } = useUserData();
  const [kind, setKind] = useState<Kind>(from);
  const [time, setTime] = useState('any');
  const [mood, setMood] = useState<string>('any');
  const [busy, setBusy] = useState(false);
  /** Zodra de kaart is omgedraaid, kleurt de pagina mee met de keuze */
  const [backdrop, setBackdrop] = useState<string>();
  const [picked, setPicked] = useState<{ item: PosterItem; run: number }>();
  /** Alles wat bij je keuze past; wat al is geweest, komt achteraan */
  const pool = useRef<PosterItem[]>([]);

  const deal = () => {
    const [pick, ...rest] = pool.current;
    pool.current = [...rest, pick];
    setBackdrop(undefined);
    setPicked((p) => ({ item: pick, run: (p?.run ?? 0) + 1 }));
  };
  const start = async () => {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusy(true);
    const found = await resolveSurprise(kind === 'all' ? ['movie', 'series'] : [kind], MOODS.find((m) => m.id === mood)!, kind === 'series' ? undefined : TIMES.find((t) => t.id === time)!.minutes, library, (id) => watched.has(id) || !!progress[id]).catch(() => []);
    setBusy(false);
    if (!found.length) { Alert.alert('Niets gevonden', 'Er staat niets in je playlist dat hierbij past. Kies iets anders.'); return; }
    pool.current = found;
    deal();
  };

  const question = <T extends { id: string; title: string }>(title: string, options: readonly T[], value: string, choose: (id: T['id']) => void) => (
    <View style={{ gap: 12 }}>
      <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16, fontWeight: '500' }}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Bouncy key={o.id} onPress={() => { Haptics.selectionAsync().catch(() => {}); choose(o.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.title}
              style={{ height: 46, borderRadius: 23, paddingHorizontal: 19, justifyContent: 'center', backgroundColor: on ? '#fff' : 'rgba(255,255,255,0.14)' }}>
              <Text style={{ color: on ? '#000' : '#fff', fontSize: 16, fontWeight: '600' }}>{o.title}</Text>
            </Bouncy>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={(picked && backdrop) || ambient} heroHeight={700} />
      <View style={{ height: insets.top + 60, paddingTop: insets.top + 6, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700' }}>Verras me</Text>
        <Pressable onPress={() => (picked ? setPicked(undefined) : router.back())} accessibilityRole="button" accessibilityLabel={picked ? 'Terug naar de vragen' : 'Sluiten'} style={{ position: 'absolute', left: Theme.pad, top: insets.top + 8 }}>
          <Glass style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={picked ? 'chevron-back' : 'close'} size={25} color="#fff" /></Glass>
        </Pressable>
      </View>
      {picked ? <Cards key={picked.run} pick={picked.item} onAgain={deal} onStop={setBackdrop} /> : (
        <>
          <ScrollView contentContainerStyle={{ paddingHorizontal: Theme.pad, paddingTop: 14, paddingBottom: 24, gap: 28, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 34, lineHeight: 40, fontWeight: '700' }}>Waar heb je{'\n'}zin in?</Text>
            {question('Film of serie?', KINDS, kind, setKind)}
            {kind === 'series' ? null : question('Hoeveel tijd heb je?', TIMES, time, setTime)}
            {question('Wat voor avond?', MOODS, mood, setMood)}
          </ScrollView>
          <View style={{ paddingHorizontal: Theme.pad, paddingBottom: insets.bottom + 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
            <WhiteButton icon="dice-outline" label="Verras me" busy={busy} onPress={() => { start().catch(() => setBusy(false)); }} />
          </View>
        </>
      )}
    </View>
  );
}

function WhiteButton({ icon, label, busy, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; busy?: boolean; onPress(): void }) {
  return (
    <Bouncy to={0.97} onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={{ height: 58, borderRadius: 29, backgroundColor: '#fff', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
      {busy ? <Loader size={24} color="#000" /> : <Ionicons name={icon} size={23} color="#000" />}
      <Text style={{ color: '#000', fontSize: 18, fontWeight: '700' }}>{label}</Text>
    </Bouncy>
  );
}

/** Achterkant van een kaart */
function Back() {
  return (
    <LinearGradient colors={['#5C6058', '#262823']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.face, { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' }]}>
      <View style={{ position: 'absolute', top: 12, left: 12, right: 12, bottom: 12, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)' }} />
      <Ionicons name="dice" size={84} color="rgba(255,255,255,0.88)" />
    </LinearGradient>
  );
}

/** Drie dichte kaarten worden geschud; de middelste komt naar voren en draait om. */
function Cards({ pick, onAgain, onStop }: { pick: PosterItem; onAgain(): void; onStop(backdrop?: string): void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  /** Plek (-1 links, 0 midden, 1 rechts), hoogte tijdens het wisselen, en van onderaf binnenkomen */
  const cards = useRef([-1, 0, 1].map((slot) => ({ slot: new Animated.Value(slot), hop: new Animated.Value(0), deal: new Animated.Value(0) }))).current;
  /** 0 = klein tussen de andere, 1 = groot vooraan */
  const front = useRef(new Animated.Value(0)).current;
  const flip = useRef(new Animated.Value(0)).current;
  const calm = useRef(new Animated.Value(0)).current;
  const [chosen, setChosen] = useState<number>();
  const [done, setDone] = useState(false);
  const [meta, setMeta] = useState('');
  useEffect(() => {
    const { tmdb } = pick.subject;
    if (!tmdb) return;
    let alive = true;
    detailsOrUndefined(tmdb).then((d) => { if (alive) setMeta(metaLine(tmdbYear(tmdb), d, tmdb.mediaType)); }).catch(() => {});
    return () => { alive = false; };
  }, [pick]);

  useEffect(() => {
    let stopped = false;
    const play = (a: Animated.CompositeAnimation) => new Promise<void>((next) => a.start(({ finished }) => { if (finished && !stopped) next(); }));
    const tick = () => { Haptics.selectionAsync().catch(() => {}); };
    const reveal = () => {
      setDone(true);
      onStop(tmdbBackdrop(pick.subject.tmdb));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.timing(calm, { toValue: 1, duration: 320, useNativeDriver: true }).start();
    };
    (async () => {
      if (reduceMotion()) {
        cards.forEach((c) => c.deal.setValue(1));
        front.setValue(1); flip.setValue(1); setChosen(1); reveal();
        return;
      }
      await play(Animated.stagger(90, cards.map((c) => Animated.spring(c.deal, { toValue: 1, useNativeDriver: true, speed: 13, bounciness: 6 }))));
      // at[i] = plek van kaart i; steeds wisselen er twee van plek, elke keer een ander paar
      const at = [-1, 0, 1];
      let last = -1;
      for (let n = 0; n < SWAPS; n++) {
        const still = (last + 1 + Math.floor(Math.random() * 2)) % 3;
        last = still;
        const [a, b] = [0, 1, 2].filter((i) => i !== still);
        [at[a], at[b]] = [at[b], at[a]];
        tick();
        // Rustig beginnen, in het midden snel, op het eind weer rustiger
        const duration = n === 0 || n === SWAPS - 1 ? 300 : 215;
        const half = (i: number, toValue: number) => Animated.sequence([
          Animated.timing(cards[i].hop, { toValue, duration: duration / 2, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(cards[i].hop, { toValue: 0, duration: duration / 2, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]);
        await play(Animated.parallel([
          ...[a, b].map((i) => Animated.timing(cards[i].slot, { toValue: at[i], duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true })),
          half(a, 1), half(b, -1),
        ]));
      }
      setChosen(at.indexOf(0));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      await play(Animated.spring(front, { toValue: 1, useNativeDriver: true, speed: 9, bounciness: 5, restSpeedThreshold: 1, restDisplacementThreshold: 0.01 }));
      await play(Animated.timing(flip, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }));
      reveal();
    })().catch(() => {});
    return () => { stopped = true; [front, flip, calm, ...cards.flatMap((c) => [c.slot, c.hop, c.deal])].forEach((v) => v.stopAnimation()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = (autoplay: boolean) => router.push({ pathname: '/detail', params: { key: stash(pick.subject), ...(autoplay ? { autoplay: '1' } : {}) } });
  const poster = tmdbImage(pick.subject.tmdb?.posterPath, 'w500') ?? pick.posterURL;
  const apart = Math.min(130, (width - 24 - CARD.width * SMALL) / 2);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <View style={{ height: CARD.height, alignItems: 'center' }}>
          {cards.map((c, i) => {
            const mine = i === chosen;
            const x = c.slot.interpolate({ inputRange: [-1, 1], outputRange: [-apart, apart] });
            // De andere twee schuiven iets opzij en kantelen achter de gekozen kaart
            const aside = c.slot.interpolate({ inputRange: [-1, 0, 1], outputRange: [-10, 0, 10] });
            const lean = c.slot.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-7deg', '0deg', '7deg'] });
            const small = c.hop.interpolate({ inputRange: [-1, 0, 1], outputRange: [SMALL * 0.92, SMALL, SMALL * 1.08] });
            return (
              <Animated.View key={i} style={[{ position: 'absolute', width: CARD.width, height: CARD.height, zIndex: mine ? 2 : 1 }, styles.shadow, {
                opacity: mine ? 1 : front.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55], extrapolate: 'clamp' }),
                transform: [
                  { translateX: mine ? x : Animated.add(x, Animated.multiply(aside, front)) },
                  { translateY: Animated.add(c.hop.interpolate({ inputRange: [-1, 1], outputRange: [30, -30] }), c.deal.interpolate({ inputRange: [0, 1], outputRange: [560, 0] })) },
                  ...(chosen === undefined || mine ? [] : [{ rotate: lean }]),
                  { scale: mine ? front.interpolate({ inputRange: [0, 1], outputRange: [SMALL, 1] }) : small },
                ],
              }]}>
                {mine ? (
                  <>
                    <Animated.View style={[StyleSheet.absoluteFill, { opacity: flip.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0] }), transform: [{ perspective: 1100 }, { rotateY: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '90deg'] }) }] }]}><Back /></Animated.View>
                    <Animated.View style={[StyleSheet.absoluteFill, { opacity: flip.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: [0, 0, 1, 1] }), transform: [{ perspective: 1100 }, { rotateY: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-90deg', '-90deg', '0deg'] }) }] }]}>
                      <Pressable disabled={!done} onPress={() => open(false)} accessibilityRole="button" accessibilityLabel={pick.title} style={[{ flex: 1, backgroundColor: Theme.card }, styles.face]}>
                        <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" />
                      </Pressable>
                    </Animated.View>
                  </>
                ) : <Back />}
              </Animated.View>
            );
          })}
        </View>
        <Animated.View style={{ height: 84, marginTop: 30, paddingHorizontal: 24, alignItems: 'center', gap: 6, opacity: calm }}>
          <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#fff', fontSize: 26, fontWeight: '700', textAlign: 'center' }}>{done ? pick.title : ''}</Text>
          <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.72)', fontSize: 16 }}>{meta}</Text>
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12, height: 58, marginHorizontal: Theme.pad, marginBottom: insets.bottom + 14 }}>
        {done ? (
          <>
            <View style={{ flex: 1 }}><WhiteButton icon="play" label="Afspelen" onPress={() => open(true)} /></View>
            <Bouncy onPress={onAgain} accessibilityRole="button" accessibilityLabel="Nog een keer" style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}><Ionicons name="refresh" size={25} color="#fff" /></Bouncy>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { borderRadius: 24, overflow: 'hidden' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 12 } },
});
