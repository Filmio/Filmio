import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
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
import { metaLine, stash, tmdbBackdrop, tmdbYear } from '@/lib/utils';
import { useLibrary, useUserData } from '@/state/AppState';

const TIMES = [{ id: 'short', title: 'Tot 1,5 uur', minutes: 90 }, { id: 'medium', title: 'Tot 2 uur', minutes: 120 }, { id: 'any', title: 'Maakt niet uit', minutes: undefined }];
const KINDS = [{ id: 'movie', title: 'Film' }, { id: 'series', title: 'Serie' }, { id: 'all', title: 'Allebei' }] as const;
type Kind = (typeof KINDS)[number]['id'];

const CARD = { width: 214, height: 321, gap: 20 };
/** Zoveel posters schieten er voorbij voordat het rad stopt */
const TURNS = 16;
const SPIN = 3400;

/** Verras me: eerst een paar vragen, dan kiest het posterrad iets uit je eigen playlist. */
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
  /** Zodra het rad stilstaat, kleurt de pagina mee met de keuze */
  const [backdrop, setBackdrop] = useState<string>();
  const [wheel, setWheel] = useState<{ cards: PosterItem[]; run: number }>();
  /** Alles wat bij je keuze past; wat al is geweest, komt achteraan */
  const pool = useRef<PosterItem[]>([]);

  const spin = () => {
    const all = pool.current;
    // De laatste is de keuze; daarvoor loopt de rest voorbij
    const [pick, ...rest] = all;
    pool.current = [...rest, pick];
    const others = rest.length ? rest : [pick];
    const cards = [...Array.from({ length: TURNS }, (_, i) => others[(others.length - 1 - (i % others.length))]), pick, others[0], others[Math.min(1, others.length - 1)]];
    setWheel((w) => ({ cards, run: (w?.run ?? 0) + 1 }));
  };
  const start = async () => {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusy(true);
    const found = await resolveSurprise(kind === 'all' ? ['movie', 'series'] : [kind], MOODS.find((m) => m.id === mood)!, kind === 'series' ? undefined : TIMES.find((t) => t.id === time)!.minutes, library, (id) => watched.has(id) || !!progress[id]).catch(() => []);
    setBusy(false);
    if (!found.length) { Alert.alert('Niets gevonden', 'Er staat niets in je playlist dat hierbij past. Kies iets anders.'); return; }
    pool.current = found;
    spin();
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
      <BlurredBackdrop url={(wheel && backdrop) || ambient} heroHeight={700} />
      <View style={{ height: insets.top + 60, paddingTop: insets.top + 6, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700' }}>Verras me</Text>
        <Pressable onPress={() => (wheel ? setWheel(undefined) : router.back())} accessibilityRole="button" accessibilityLabel={wheel ? 'Terug naar de vragen' : 'Sluiten'} style={{ position: 'absolute', left: Theme.pad, top: insets.top + 8 }}>
          <Glass style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={wheel ? 'chevron-back' : 'close'} size={25} color="#fff" /></Glass>
        </Pressable>
      </View>
      {wheel ? <Wheel key={wheel.run} cards={wheel.cards} onAgain={spin} onStop={setBackdrop} /> : (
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

/** Posters die voorbijschieten en langzaam stilvallen op de keuze. */
function Wheel({ cards, onAgain, onStop }: { cards: PosterItem[]; onAgain(): void; onStop(backdrop?: string): void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pick = cards[TURNS];
  const at = useRef(new Animated.Value(0)).current;
  const calm = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const [meta, setMeta] = useState('');
  useEffect(() => {
    const { tmdb } = pick.subject;
    if (!tmdb) return;
    let alive = true;
    const year = tmdbYear(tmdb);
    detailsOrUndefined(tmdb).then((d) => { if (alive) setMeta(metaLine(year, d, tmdb.mediaType)); }).catch(() => {});
    return () => { alive = false; };
  }, [pick]);
  useEffect(() => {
    const still = reduceMotion();
    // Een tikje bij elke poster die langs het midden komt
    let last = 0;
    const id = at.addListener(({ value }) => { const now = Math.round(value); if (now !== last) { last = now; Haptics.selectionAsync().catch(() => {}); } });
    Animated.timing(at, { toValue: TURNS, duration: still ? 0 : SPIN, easing: Easing.out(Easing.poly(4)), useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      setDone(true);
      onStop(tmdbBackdrop(pick.subject.tmdb));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(calm, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 9 }).start();
    });
    return () => { at.removeListener(id); at.stopAnimation(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, calm]);

  const step = CARD.width + CARD.gap;
  const open = (autoplay: boolean) => router.push({ pathname: '/detail', params: { key: stash(pick.subject), ...(autoplay ? { autoplay: '1' } : {}) } });
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Animated.View style={{ height: CARD.height, flexDirection: 'row', gap: CARD.gap, paddingLeft: (width - CARD.width) / 2, transform: [{ translateX: at.interpolate({ inputRange: [0, TURNS], outputRange: [0, -step * TURNS] }) }] }}>
          {cards.map((c, i) => (
            <Animated.View key={i} style={{ width: CARD.width, height: CARD.height, opacity: i === TURNS ? 1 : calm.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4], extrapolate: 'clamp' }), transform: [{ scale: i === TURNS ? calm.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) : 1 }] }}>
              <Pressable disabled={!done || i !== TURNS} onPress={() => open(false)} accessibilityRole="button" accessibilityLabel={c.title} style={{ flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: Theme.card }}>
                <Image source={c.posterURL} style={StyleSheet.absoluteFill} contentFit="cover" />
                {done && i === TURNS ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 24, borderWidth: 3, borderColor: '#fff' }]} /> : null}
              </Pressable>
            </Animated.View>
          ))}
        </Animated.View>
        <Animated.View style={{ height: 84, marginTop: 30, paddingHorizontal: 24, alignItems: 'center', gap: 6, opacity: calm }}>
          <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#fff', fontSize: 26, fontWeight: '700', textAlign: 'center' }}>{pick.title}</Text>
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
