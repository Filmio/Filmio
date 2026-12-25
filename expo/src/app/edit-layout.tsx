import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DragGrid } from '@/components/DragGrid';
import { makeScroller } from '@/components/live/ReorderFolders';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Loader } from '@/components/Loader';
import { LayoutIntro } from '@/components/LayoutIntro';
import { HoldMenu } from '@/components/HoldMenu';
import { useAmbientURL } from '@/components/settingsUI';
import type { MenuAnchor } from '@/components/ui';
import { GENRE_ROWS } from '@/lib/discover';
import { defaultLayout, FIXED_ROWS, inOrder, layoutIntroSeen, type LayoutGroup, needsLayoutIntro, rowOn, saveLayout, usePageLayout } from '@/lib/layout';
import { useDownloads } from '@/lib/downloads';
import { type FoundService, useServices } from '@/lib/services';
import { setServiceImage, setServiceTitle, useServiceImages, useUntitledServices } from '@/lib/serviceArt';
import { discoverRaw, trendingOrEmpty } from '@/lib/tmdb';
import { tmdbImage } from '@/lib/utils';
import type { TMDBItem } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';

type Group = LayoutGroup;
type Kind = 'movie' | 'series' | 'all';
interface Tile { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; load: () => Promise<TMDBItem[]>; /** Diensten hebben hun beeld al */ image?: string }

const TABS: { group: Group; title: string }[] = [
  { group: 'fixed', title: 'Algemeen' },
  { group: 'genres', title: 'Categorieën' },
  { group: 'providers', title: 'Diensten' },
];

/** Afbeeldingen per tegel blijven bewaard zolang de app open is. */
const imageCache = new Map<string, string | null>();
const CACHE_VERSION = 3;

function tilesFor(kind: Kind, group: Group, services: FoundService[]): Tile[] {
  const media = kind === 'series' ? 'series' : 'movie';
  if (group === 'fixed') {
    // Streamingdiensten niet: die rij staat er zodra je bij Diensten iets kiest
    return FIXED_ROWS.filter((r) => r.id !== 'services' && (!r.only || kind === 'all' || r.only === kind)).map((r) => ({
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
  return services.map((s) => ({ key: s.id, label: s.title, icon: 'tv-outline' as const, load: async () => [] as TMDBItem[], image: s.images[0] }));
}

interface LiveInfo { text: string; progress?: number }

/** Live inhoud voor de tegels onder Algemeen (ontwerp A3). */
function useFixedInfo(kind: Kind): Record<string, LiveInfo> {
  const library = useLibrary();
  const userData = useUserData();
  const ready = useDownloads().filter((d) => d.state === 'done' && !d.request.archive && (kind === 'all' || d.request.kind === kind)).length;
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
      newEpisodes: { text: 'Van series die je volgt' },
      because: { text: 'Wat hierop lijkt' },
      surprise: { text: 'Laat de kaarten kiezen' },
      topRated: { text: 'De beste scores' },
      short: { text: 'Tot 1,5 uur' },
      collections: { text: 'Alle delen bij elkaar' },
      downloads: { text: ready ? `${ready} klaar` : 'Nog leeg' },
      favorites: { text: favs ? plural(favs, 'titel', 'titels') : 'Nog leeg' },
    };
  }, [kind, library, userData.continueWatching, userData.favorites, trendingCount, ready, wantMovies, wantSeries]);
}

/** De eerste keer (bij Films of Series) eerst een indeling kiezen, daarna altijd meteen Bewerken. */
export default function EditLayoutScreen() {
  const { kind = 'movie' } = useLocalSearchParams<{ kind: Kind }>();
  const [intro, setIntro] = useState<boolean>();
  useEffect(() => { needsLayoutIntro().then(setIntro).catch(() => setIntro(false)); }, []);
  if (intro === undefined) return <View style={{ flex: 1, backgroundColor: '#1a1b18' }} />;
  return intro ? <LayoutIntro kind={kind} onDone={() => { layoutIntroSeen(); setIntro(false); }} /> : <EditLayout kind={kind} />;
}

/** "Bewerken" (ontwerp C): tabbladen met tegels met een beeld; tik om een rij aan of uit te zetten, houd vast om hem te verschuiven. */
function EditLayout({ kind }: { kind: Kind }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ambient = useAmbientURL();
  const layout = usePageLayout(kind) ?? defaultLayout(kind);
  const [tab, setTab] = useState<Group>('genres');
  const order = layout.order?.[tab];
  const services = useServices(kind, true);
  const tiles = useMemo(() => inOrder(tilesFor(kind, tab, services.list), (t) => t.key, order), [kind, tab, order, services.list]);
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
    if (tab !== 'genres') return;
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

  // Diensten staan samen in één rij: uit die rij kies je welke je wilt zien. Staat de rij uit, dan is er nog geen gekozen
  const servicesOn = rowOn(layout, 'services');
  const values: Record<string, boolean> = tab === 'providers' ? Object.fromEntries(tiles.map((t) => [t.key, servicesOn && layout.providers[t.key] !== false])) : layout[tab];
  const saveServices = (next: Record<string, boolean>) => {
    const on = Object.values(next).some(Boolean);
    // Alleen onthouden wat uit staat: wat de app later herkent, komt er dan vanzelf bij
    saveLayout(kind, { ...layout, fixed: { ...layout.fixed, services: on }, providers: on ? Object.fromEntries(Object.entries(next).filter(([, v]) => !v)) : {} });
  };
  const onCount = tiles.filter((t) => values[t.key]).length;
  const allOn = onCount === tiles.length;

  const toggle = (key: string) => {
    Haptics.selectionAsync().catch(() => {});
    const next = { ...values, [key]: !values[key] };
    if (tab === 'providers') saveServices(next); else saveLayout(kind, { ...layout, [tab]: next });
  };
  const toggleAll = () => {
    const next = { ...values, ...Object.fromEntries(tiles.map((t) => [t.key, !allOn])) };
    if (tab === 'providers') saveServices(next); else saveLayout(kind, { ...layout, [tab]: next });
  };

  const own = useServiceImages();
  const untitled = useUntitledServices();
  const [menu, setMenu] = useState<{ id: string; anchor: MenuAnchor }>();
  // Eerst het menu weg: iOS opent niets boven een venster dat nog sluit
  const change = (id: string, photo: boolean) => {
    setMenu(undefined);
    setTimeout(async () => {
      try {
        const picked = photo ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 }) : undefined;
        if (photo && !picked?.assets?.[0]) return;
        await setServiceImage(id, picked?.assets?.[0].uri);
      } catch {
        Alert.alert('Foto niet gelukt', 'Deze foto kon niet worden bewaard. Probeer het nog een keer of kies een andere.');
      }
    }, photo ? 350 : 0);
  };

  const contentWidth = Math.min(width, 720) - 32;
  const columns = contentWidth > 520 ? 3 : 2;
  const tileWidth = (contentWidth - (columns - 1) * 12) / columns;

  const tile = (t: Tile) => {
    const on = !!values[t.key];
    const url = (tab === 'providers' ? own[t.key] ?? t.image : undefined) ?? images[`${CACHE_VERSION}-${kind}-${tab}-${t.key}`];
    // Zonder beeld blijft de naam staan, anders weet je niet welke dienst het is
    const named = tab !== 'providers' || !untitled.has(t.key) || !url;
    if (tab === 'fixed') {
      const info = fixedInfo[t.key];
      return (
        <View style={[styles.tile, { padding: 14, justifyContent: 'space-between', opacity: on ? 1 : 0.5 }]}>
          <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.08)' }]} />
          <Ionicons name={t.icon} size={28} color="#fff" />
          <View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{t.label}</Text>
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
        {named ? <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']} style={StyleSheet.absoluteFill} /> : null}
        <View style={{ position: 'absolute', top: 8, right: 8 }}>
          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? '#fff' : 'rgba(255,255,255,0.7)'} />
        </View>
        {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring]} /> : null}
        {named ? <Text numberOfLines={1} style={{ position: 'absolute', left: 10, right: 10, bottom: 8, color: on ? '#fff' : 'rgba(255,255,255,0.6)', fontSize: 16, fontWeight: '700' }}>{t.label}</Text> : null}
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
        {tab === 'providers' && !tiles.length ? (
          <View style={{ alignItems: 'center', gap: 14, paddingTop: 70 }}>
            {services.searching ? <Loader size={34} /> : <Ionicons name="tv-outline" size={44} color="rgba(255,255,255,0.35)" />}
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16, textAlign: 'center' }}>{services.searching ? 'Diensten zoeken in je playlist' : 'Geen diensten in je playlist gevonden'}</Text>
          </View>
        ) : null}
        {tiles.length ? <DragGrid key={`${kind}-${tab}-${columns}-${Math.round(tileWidth)}`} ids={tiles.map((t) => t.key)} fixed={tiles[0]?.key === 'continue' ? 1 : 0} columns={columns} width={tileWidth} height={tileWidth * 0.62} gap={12} radius={16}
          scroller={scroller} onDragging={setDragging} onTap={toggle} onMenu={tab === 'providers' ? (id, anchor) => setMenu({ id, anchor }) : undefined} checked={(key) => !!values[key]} label={(key) => [byKey.get(key)?.label, tab === 'fixed' ? fixedInfo[key]?.text : undefined].filter(Boolean).join(', ')}
          onChange={(keys) => saveLayout(kind, { ...layout, order: { ...layout.order, [tab]: keys } })} render={(key) => tile(byKey.get(key)!)} /> : null}
      </ScrollView>
      {menu && byKey.has(menu.id) ? (
        <HoldMenu anchor={menu.anchor} preview={tile(byKey.get(menu.id)!)} onClose={() => setMenu(undefined)} levels={{
          main: { options: [{ id: 'edit', label: 'Bewerken', icon: <Ionicons name="create-outline" size={21} color="#fff" />, to: 'edit' }] },
          edit: { title: 'Bewerken', icon: <Ionicons name="create-outline" size={21} color="#fff" />, options: [
            { id: 'photo', label: own[menu.id] ? 'Andere foto kiezen' : 'Eigen foto kiezen', icon: <Ionicons name="image-outline" size={21} color="#fff" />, checked: !!own[menu.id], onPress: () => change(menu.id, true) },
            { id: 'auto', label: 'Wisselende beelden', icon: <Ionicons name="film-outline" size={21} color="#fff" />, checked: !own[menu.id], onPress: () => change(menu.id, false) },
            { id: 'title', label: 'Titel tonen', icon: <Text style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>Aa</Text>, checked: !untitled.has(menu.id), onPress: () => { Haptics.selectionAsync().catch(() => {}); setServiceTitle(menu.id, untitled.has(menu.id)); } },
          ] },
        }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  ring: { borderRadius: 16, borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
});
