import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DragGrid } from '@/components/DragGrid';
import { makeScroller } from '@/components/live/ReorderFolders';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { GENRE_ROWS, PROVIDER_ROWS } from '@/lib/discover';
import { defaultLayout, FIXED_ROWS, inOrder, type LayoutGroup, saveLayout, usePageLayout } from '@/lib/layout';
import { discoverRaw, trendingOrEmpty } from '@/lib/tmdb';
import { tmdbImage } from '@/lib/utils';
import type { TMDBItem } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';

type Group = LayoutGroup;
type Kind = 'movie' | 'series' | 'all';
interface Tile { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; load: () => Promise<TMDBItem[]> }

const TABS: { group: Group; title: string }[] = [
  { group: 'fixed', title: 'Algemeen' },
  { group: 'genres', title: 'Categorieën' },
  { group: 'providers', title: 'Diensten' },
];

/** Afbeeldingen per tegel blijven bewaard zolang de app open is. */
const imageCache = new Map<string, string | null>();
const CACHE_VERSION = 3;

function tilesFor(kind: Kind, group: Group): Tile[] {
  const media = kind === 'series' ? 'series' : 'movie';
  if (group === 'fixed') {
    return FIXED_ROWS.filter((r) => !r.only || kind === 'all' || r.only === kind).map((r) => ({
      key: r.id, label: r.title, icon: r.icon as keyof typeof Ionicons.glyphMap,
      load: async () => [] as TMDBItem[],
    }));
  }
  if (group === 'genres') {
    return GENRE_ROWS.filter((g) => (kind === 'all' ? true : kind === 'movie' ? g.movieGenre : g.tvGenre)).map((g) => ({
      key: g.title, label: g.title, icon: 'pricetag-outline' as const,
      load: () => discoverRaw(g.movieGenre && media === 'movie' ? 'movie' : 'series', { with_genres: String(g.movieGenre && media === 'movie' ? g.movieGenre : g.tvGenre), sort_by: 'popularity.desc', 'vote_count.gte': '200' }),
    }));
  }
  return PROVIDER_ROWS.map((p) => ({
    key: p.id, label: p.title, icon: 'tv-outline' as const,
    load: async () => {
      const nl = await discoverRaw(media, { with_watch_providers: p.providerID, watch_region: 'NL', sort_by: 'popularity.desc' });
      // Geen beeld in NL? Val terug op het aanbod in de VS, alleen voor de tegel.
      return nl.some((x) => x.backdropPath) ? nl : discoverRaw(media, { with_watch_providers: p.providerID, watch_region: 'US', sort_by: 'popularity.desc' });
    },
  }));
}

interface LiveInfo { text: string; progress?: number }

/** Live inhoud voor de tegels onder Algemeen (ontwerp A3). */
function useFixedInfo(kind: Kind): Record<string, LiveInfo> {
  const library = useLibrary();
  const userData = useUserData();
  const [trendingCount, setTrendingCount] = useState<{ movies: number; series: number } | undefined>();
  const wantMovies = kind !== 'series';
  const wantSeries = kind !== 'movie';

  useEffect(() => {
    let alive = true;
    (async () => {
      const [m, t] = await Promise.all([
        wantMovies ? trendingOrEmpty('movie') : Promise.resolve([] as TMDBItem[]),
        wantSeries ? trendingOrEmpty('series') : Promise.resolve([] as TMDBItem[]),
      ]);
      const n = { movies: m.filter((x) => library.matchMovie(x)).length, series: t.filter((x) => library.matchSeries(x)).length };
      if (alive) setTrendingCount(n);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, library.snapshot]);

  return useMemo(() => {
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const cw = userData.continueWatching.filter((p) => kind === 'all' || (kind === 'movie' ? p.kind === 'movie' : p.kind !== 'movie'));
    const first = cw[0];
    const items = [...(wantMovies ? library.movies : []), ...(wantSeries ? library.series : [])];
    const now = Date.now();
    const recentInfo = (list: { added?: number }[], total: number): LiveInfo => {
      const today = list.filter((x) => x.added && now - x.added < 864e5).length;
      const week = list.filter((x) => x.added && now - x.added < 7 * 864e5).length;
      return { text: today ? `+${today} vandaag` : week ? `+${week} deze week` : plural(total, 'titel', 'titels') };
    };
    const favIDs = new Set(items.map((x) => x.id));
    const favs = [...userData.favorites].filter((id) => favIDs.has(id)).length;
    return {
      continue: cw.length
        ? { text: `${cw.length} bezig`, progress: first && first.duration > 0 ? Math.min(1, first.position / first.duration) : undefined }
        : { text: 'Niets bezig' },
      trending: { text: trendingCount === undefined ? 'Laden…' : `${trendingCount.movies + trendingCount.series} in je playlist` },
      recentMovies: recentInfo(library.movies, library.recentMovies.length),
      recentSeries: recentInfo(library.series, library.recentSeries.length),
      favorites: { text: favs ? plural(favs, 'titel', 'titels') : 'Nog leeg' },
    };
  }, [kind, library, userData.continueWatching, userData.favorites, trendingCount, wantMovies, wantSeries]);
}

/** "Bewerken" (ontwerp C): tabbladen met tegels met een beeld; tik om een rij aan of uit te zetten, houd vast om hem te verschuiven. */
export default function EditLayoutScreen() {
  const { kind = 'movie' } = useLocalSearchParams<{ kind: Kind }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ambient = useAmbientURL();
  const layout = usePageLayout(kind) ?? defaultLayout(kind);
  const [tab, setTab] = useState<Group>('genres');
  const order = layout.order?.[tab];
  const tiles = useMemo(() => inOrder(tilesFor(kind, tab), (t) => t.key, order), [kind, tab, order]);
  const byKey = useMemo(() => new Map(tiles.map((t) => [t.key, t])), [tiles]);
  const [images, setImages] = useState<Record<string, string | null>>({});
  const fixedInfo = useFixedInfo(kind);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scroll = useRef<any>(null);
  const y = useRef(0);
  const size = useRef({ content: 0, view: 0 });
  const scroller = useRef(makeScroller(scroll, y, size)).current;
  const [dragging, setDragging] = useState(false);

  // Laad per tegel een eigen achtergrond (geen dubbele beelden binnen een tabblad)
  useEffect(() => {
    let cancelled = false;
    const used = new Set<string>();
    if (tab === 'fixed') return;
    (async () => {
      for (const t of tiles) {
        const cacheKey = `${CACHE_VERSION}-${kind}-${tab}-${t.key}`;
        let url = imageCache.get(cacheKey);
        if (url === undefined) {
          const items = await t.load().catch(() => [] as TMDBItem[]);
          const pick = items.find((x) => x.backdropPath && !used.has(x.backdropPath));
          url = tmdbImage(pick?.backdropPath, 'w780') ?? null;
          imageCache.set(cacheKey, url);
        }
        if (url) used.add(`/${url.split('/').pop()}`);
        if (cancelled) return;
        setImages((prev) => ({ ...prev, [cacheKey]: url ?? null }));
      }
    })();
    return () => { cancelled = true; };
  }, [kind, tab, tiles]);

  const values = layout[tab];
  const onCount = tiles.filter((t) => values[t.key]).length;
  const allOn = onCount === tiles.length;

  const toggle = (key: string) => {
    Haptics.selectionAsync().catch(() => {});
    saveLayout(kind, { ...layout, [tab]: { ...values, [key]: !values[key] } });
  };
  const toggleAll = () =>
    saveLayout(kind, { ...layout, [tab]: { ...values, ...Object.fromEntries(tiles.map((t) => [t.key, !allOn])) } });

  const contentWidth = Math.min(width, 720) - 32;
  const columns = contentWidth > 520 ? 3 : 2;
  const tileWidth = (contentWidth - (columns - 1) * 12) / columns;

  const tile = (t: Tile) => {
    const on = !!values[t.key];
    const url = images[`${CACHE_VERSION}-${kind}-${tab}-${t.key}`];
    if (tab === 'fixed') {
      const info = fixedInfo[t.key];
      return (
        <View style={[styles.tile, { padding: 14, justifyContent: 'space-between', opacity: on ? 1 : 0.5 }]}>
          <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.08)' }]} />
          <Ionicons name={t.icon} size={28} color="#fff" />
          <View>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{t.label}</Text>
            <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 }}>{info?.text}</Text>
            {info?.progress !== undefined ? (
              <View style={{ height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)', marginTop: 6, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(info.progress * 100)}%`, height: '100%', backgroundColor: '#fff' }} />
              </View>
            ) : null}
          </View>
          <View style={{ position: 'absolute', top: 10, right: 10 }}>
            <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color="#fff" />
          </View>
          {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderColor: 'rgba(255,255,255,0.55)' }]} /> : null}
        </View>
      );
    }
    return (
      <View style={styles.tile}>
        {url ? (
          <Image source={{ uri: url }} style={[StyleSheet.absoluteFill, { opacity: on ? 1 : 0.35, transform: [{ scale: 1.12 }] }]} contentFit="cover" transition={250} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }]}>
            <Ionicons name={t.icon} size={28} color="rgba(255,255,255,0.35)" />
          </View>
        )}
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'absolute', top: 8, right: 8 }}>
          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? '#fff' : 'rgba(255,255,255,0.7)'} />
        </View>
        {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring]} /> : null}
        <Text numberOfLines={1} style={{ position: 'absolute', left: 10, right: 10, bottom: 8, color: on ? '#fff' : 'rgba(255,255,255,0.6)', fontSize: 16, fontWeight: '700' }}>{t.label}</Text>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#1a1b18' }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      <ScrollView ref={scroll} scrollEnabled={!dragging} scrollEventThrottle={16} onScroll={(e) => { if (!dragging) y.current = Math.max(0, e.nativeEvent.contentOffset.y); }}
        onContentSizeChange={(_, h) => { size.current.content = h; }} onLayout={(e) => { size.current.view = e.nativeEvent.layout.height; }}
        contentContainerStyle={{ paddingTop: insets.top + 4, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        {/* Kop: titel, witte vink en tabbladen, één geheel met de pagina (geen balk) */}
        <View style={{ height: 68, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>{kind === 'all' ? 'Start' : kind === 'movie' ? 'Films' : 'Series'}</Text>
          <Pressable onPress={() => router.back()} accessibilityLabel="Gereed"
            style={{ position: 'absolute', right: 0, top: 8, width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={30} color="#000" />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 18, padding: 3, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)' }}>
          {TABS.map((t) => {
            const active = t.group === tab;
            return (
              <Pressable key={t.group} onPress={() => setTab(t.group)} style={{ flex: 1, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? 'rgba(255,255,255,0.22)' : 'transparent' }}>
                <Text style={{ color: active ? '#fff' : 'rgba(255,255,255,0.65)', fontSize: 15, fontWeight: active ? '700' : '500' }}>{t.title}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, flex: 1 }}>{onCount} van {tiles.length} zichtbaar</Text>
          <Pressable onPress={toggleAll} hitSlop={8}>
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{allOn ? 'Alles verbergen' : 'Alles tonen'}</Text>
          </Pressable>
        </View>
        <DragGrid key={`${kind}-${tab}-${columns}-${Math.round(tileWidth)}`} ids={tiles.map((t) => t.key)} fixed={tiles[0]?.key === 'continue' ? 1 : 0} columns={columns} width={tileWidth} height={tileWidth * 0.62} gap={12} radius={16}
          scroller={scroller} onDragging={setDragging} onTap={toggle} checked={(key) => !!values[key]} label={(key) => [byKey.get(key)?.label, tab === 'fixed' ? fixedInfo[key]?.text : undefined].filter(Boolean).join(', ')}
          onChange={(keys) => saveLayout(kind, { ...layout, order: { ...layout.order, [tab]: keys } })} render={(key) => tile(byKey.get(key)!)} />
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  ring: { borderRadius: 16, borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
});
