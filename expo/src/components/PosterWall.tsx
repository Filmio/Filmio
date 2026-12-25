import AsyncStorage from '@/lib/store';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { trendingOrEmpty } from '@/lib/tmdb';
import { tmdbPoster } from '@/lib/utils';
import { reduceMotion } from './motion';

const GAP = 11;
const TILT = '-14deg';
const SECONDS = [46, 60, 52, 66]; // elke kolom een eigen tempo
/** Zo lang (ms) doet de wand erover om op gang te komen */
const START = 2500;
const EMPTY = ['#2b332a', '#26302f', '#33302a', '#2a2d36', '#322a2d'];

/**
 * De posters van de vorige keer worden bewaard en staan dus meteen klaar, ook zonder internet.
 * Daarna haalt de app nieuwe op; lukt dat niet (het internet is vlak na het openen vaak nog niet klaar), dan probeert hij het opnieuw.
 */
const SAVED = 'watchtivo.posterWall';
const RETRY = [800, 2000, 4000, 8000];
let known: string[] = [];
const saved = AsyncStorage.getItem(SAVED).then((raw) => {
  const list: unknown = raw ? JSON.parse(raw) : [];
  if (!known.length && Array.isArray(list)) known = list.filter((x): x is string => typeof x === 'string');
}).catch(() => {});
let fresh: Promise<void> | undefined;
async function fetchPosters() {
  for (let i = 0; ; i++) {
    const [movies, shows] = await Promise.all([trendingOrEmpty('movie'), trendingOrEmpty('series')]);
    const out: string[] = [];
    for (let k = 0; k < Math.max(movies.length, shows.length); k++) for (const x of [movies[k], shows[k]]) { const url = tmdbPoster(x); if (url) out.push(url); }
    if (out.length) {
      // Staat er al een wand, dan wisselen de posters niet onder je ogen; de nieuwe zijn voor de volgende keer
      if (!known.length) known = out;
      AsyncStorage.setItem(SAVED, JSON.stringify(out)).catch(() => {});
      Image.prefetch(out, 'disk').catch(() => {});
      return;
    }
    if (i >= RETRY.length) { fresh = undefined; return; }
    await new Promise((done) => setTimeout(done, RETRY[i]));
  }
}

/**
 * Schuine wand met posters van populaire films en series, die langzaam naar beneden schuift.
 * frozen: stil, als één plaatje. Dan hoeft het toestel niet elk beeldje alle posters opnieuw te tekenen terwijl er iets anders beweegt.
 */
export function PosterWall({ frozen = false }: { frozen?: boolean }) {
  const { width, height } = useWindowDimensions();
  const [posters, setPosters] = useState<string[]>(known);
  // Bewaarde posters staan er meteen; alleen als ze nog van internet moeten komen, verschijnen ze zacht
  const [stored, setStored] = useState(known.length > 0);
  useEffect(() => {
    let alive = true;
    const use = () => { if (alive && known.length) setPosters(known); };
    saved.then(() => { if (alive && known.length) setStored(true); use(); fresh ??= fetchPosters(); return fresh; }).then(use);
    return () => { alive = false; };
  }, []);

  const w = Math.min(150, Math.max(112, width * 0.32));
  const h = w * 1.5;
  const columns = Math.ceil((width * 1.5) / (w + GAP)) + 1;
  const rows = Math.ceil((height * 1.35) / (h + GAP));
  return (
    <View pointerEvents="none" shouldRasterizeIOS={frozen} renderToHardwareTextureAndroid={frozen} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: 'absolute', flexDirection: 'row', gap: GAP, left: (width - columns * (w + GAP)) / 2, top: -height * 0.24, transform: [{ rotate: TILT }] }}>
        {Array.from({ length: columns }, (_, c) => (
          <Column key={c} soft={!stored} frozen={frozen} seconds={SECONDS[c % SECONDS.length]} span={rows * (h + GAP)}
            // Elke kolom andere titels; de reeks staat er twee keer, zodat hij zonder sprong doorloopt
            items={Array.from({ length: rows }, (_, r) => ({ url: posters.length ? posters[(c * rows + r) % posters.length] : undefined, color: EMPTY[(c * 3 + r) % EMPTY.length] }))} w={w} h={h} />
        ))}
      </View>
    </View>
  );
}

function Column({ items, seconds, span, w, h, frozen, soft }: { frozen: boolean; soft: boolean; items: { url?: string; color: string }[]; seconds: number; span: number; w: number; h: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const at = useRef(0);
  useEffect(() => {
    if (reduceMotion() || frozen) return;
    let alive = true;
    // Verder vanaf waar hij stond; aan het eind weer vooraan, want de reeks staat er twee keer
    const run = (from: number) => Animated.timing(v, { toValue: 1, duration: seconds * 1000 * (1 - from), easing: Easing.linear, useNativeDriver: true })
      .start(({ finished }) => { if (!finished || !alive) return; v.setValue(0); at.current = 0; run(0); });
    // Rustig op gang komen: na deze aanloop gaat hij precies even hard als daarna
    const lead = at.current + START / (2 * seconds * 1000);
    if (lead >= 1) run(at.current);
    else Animated.timing(v, { toValue: lead, duration: START, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished && alive) run(lead); });
    return () => { alive = false; v.stopAnimation((x) => { at.current = x % 1; }); };
  }, [v, seconds, frozen]);
  return (
    <Animated.View style={{ gap: GAP, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-span, 0] }) }] }}>
      {[...items, ...items].map((p, i) => (
        <View key={i} style={{ width: w, height: h, borderRadius: 14, overflow: 'hidden', backgroundColor: p.color }}>
          {p.url ? <Image source={p.url} style={StyleSheet.absoluteFill} contentFit="cover" transition={soft ? 300 : 0} cachePolicy="memory-disk" /> : null}
        </View>
      ))}
    </Animated.View>
  );
}
