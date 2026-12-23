import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo, type ReactNode, useCallback, useState, useRef } from 'react';
import { Animated, Easing, FlatList, Modal, Pressable, ScrollView, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaCategory, PosterItem, Ratings } from '@/lib/types';
import { stash, subjectAvailable } from '@/lib/utils';
import { usePoster, usePosterTitle } from '@/lib/posters';
import { useScore } from '@/lib/scores';
import { usePrefs } from '@/lib/prefs';
import { avatarSource } from '@/lib/avatars';
import { type Profile, profileColor, useMarks, useSettings } from '@/state/AppState';
import { Bouncy, Dot, FadeIn, Pop, PopIn, reduceMotion } from './motion';
import { useHoldMenu } from './HoldMenu';
import { PosterMenu } from './PosterMenu';
import { Theme } from './theme';

type GlassModule = typeof import('expo-glass-effect');
let glassModule: GlassModule | undefined;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  glassModule = require('expo-glass-effect') as GlassModule;
} catch {
  glassModule = undefined;
}
const liquidGlass = (() => {
  try {
    return !!glassModule?.isLiquidGlassAvailable();
  } catch {
    return false;
  }
})();

/** Glazen capsule: echte Liquid Glass op iOS 26, anders een blur zoals in het ontwerp. */
export function Glass({ children, style, radius = 999, clear }: { children: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; /** Zonder kleur: de pagina schijnt er meer doorheen */ clear?: boolean }) {
  if (liquidGlass && glassModule) {
    const { GlassView } = glassModule;
    return (
      <GlassView glassEffectStyle="regular" isInteractive={!clear} colorScheme="dark" tintColor={clear ? undefined : 'rgba(70,76,60,0.35)'} style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }, style]}>
      <BlurView intensity={clear ? 28 : 40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: clear ? 'rgba(255,255,255,0.09)' : 'rgba(60,64,55,0.35)' }]} />
      {children}
    </View>
  );
}

/** Wazige, getinte achtergrond op basis van de huidige artwork. */
export function AmbientBackground({ url }: { url?: string }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Theme.background }]} />
      {url ? (
        <Image source={url} style={[StyleSheet.absoluteFill, { opacity: 0.45 }]} contentFit="cover" blurRadius={60} transition={700} />
      ) : null}
      <LinearGradient colors={['rgba(19,20,18,0.05)', 'rgba(19,20,18,0.6)', Theme.background]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

export function TitleLogo({ logoURL, title, maxWidth = 300, maxHeight = 110, align = 'center' }: {
  logoURL?: string; title: string; maxWidth?: number; maxHeight?: number; align?: 'center' | 'left';
}) {
  if (logoURL) {
    return (
      <Image
        source={logoURL}
        style={{ width: maxWidth, height: maxHeight }}
        contentFit="contain"
        contentPosition={align === 'left' ? 'left center' : 'center'}
        transition={250}
      />
    );
  }
  return (
    <Text numberOfLines={2} adjustsFontSizeToFit style={{
      color: '#fff', fontSize: 36, fontWeight: '900', letterSpacing: -0.5, textAlign: align === 'left' ? 'left' : 'center', maxWidth,
      textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 10,
    }}>
      {title}
    </Text>
  );
}

function Avatar({ size = 38, image }: { size?: number; image?: string | null }) {
  const settings = useSettings();
  const profileImage = image === undefined ? settings.profileImage : image ?? undefined;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      {profileImage ? (
        <Image source={avatarSource(profileImage)} style={{ width: size, height: size }} contentFit="cover" />
      ) : (
        <LinearGradient colors={['#5C6B4D', '#232821']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="person" size={size * 0.48} color="rgba(255,255,255,0.85)" />
        </LinearGradient>
      )}
    </View>
  );
}

const MENU = { width: 250, title: 34, row: 44, line: 9, pad: 7 };

/** Zoeken en profiel rechtsboven. Tik op je profiel en de knop groeit uit tot het menu om te wisselen; bij sluiten krimpt hij weer terug. */
export function TopActionsBar() {
  const settings = useSettings();
  const { height: screenH } = useWindowDimensions();
  const bar = useRef<any>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  /** Het menu staat er: dan kan de knop eronder weg zonder flits */
  const [over, setOver] = useState(false);
  const v = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  const open = () => bar.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
    if (!width) return;
    Haptics.selectionAsync().catch(() => {});
    closing.current = false;
    v.setValue(0);
    setAnchor({ x, y, width, height });
  });
  const grow = () => {
    setOver(true);
    // Breedte en hoogte veranderen echt mee, zodat het glas niet vervormt; dat kan alleen zonder native driver
    Animated.spring(v, { toValue: 1, useNativeDriver: false, speed: reduceMotion() ? 1000 : 17, bounciness: reduceMotion() ? 0 : 5 }).start();
  };
  const close = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(v, { toValue: 0, duration: reduceMotion() ? 0 : 240, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: false }).start(() => {
      setOver(false);
      setTimeout(() => { setAnchor(undefined); if (then) setTimeout(then, 60); }, 40);
    });
  };

  const full = MENU.pad * 2 + MENU.title + settings.profiles.length * MENU.row + MENU.line + MENU.row;
  const tall = anchor ? Math.min(full, screenH - anchor.y - 120) : full;
  const between = (from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const face = (
    <>
      <View style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={25} color="#fff" /></View>
      <ProfileAvatar size={30} profile={settings.activeProfile} index={settings.profiles.indexOf(settings.activeProfile)} />
    </>
  );
  const row = (key: string, icon: ReactNode, label: string, press: () => void, checked = false) => (
    <Pressable key={key} onPress={press} accessibilityRole="button" accessibilityState={{ selected: checked }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, height: MENU.row, backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
      <View style={{ width: 25, alignItems: 'center' }}>{icon}</View>
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, flex: 1 }}>{label}</Text>
      {checked ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}
    </Pressable>
  );
  return (
    <View ref={bar} collapsable={false} style={{ width: 106, height: 46 }}>
      {over ? null : (
        <Glass style={styles.bar}>
          <Pressable onPress={() => router.push('/search')} hitSlop={8} accessibilityLabel="Zoeken" style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="search" size={25} color="#fff" />
          </Pressable>
          <Pressable onPress={() => (settings.showWhoOnStart ? open() : router.navigate('/settings'))} hitSlop={8} accessibilityLabel={`Profiel: ${settings.activeProfile.name}`}>
            <ProfileAvatar size={30} profile={settings.activeProfile} index={settings.profiles.indexOf(settings.activeProfile)} />
          </Pressable>
        </Glass>
      )}
      <Modal visible={!!anchor} transparent animationType="none" onShow={grow} onRequestClose={() => close()}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Sluiten" />
        {anchor ? (
          <Animated.View style={{ position: 'absolute', top: anchor.y, left: between(anchor.x, anchor.x + anchor.width - MENU.width), width: between(anchor.width, MENU.width), height: between(anchor.height, tall) }}>
            <Glass clear radius={34} style={{ flex: 1 }}>
              {/* Wat er op de knop stond, verdwijnt meteen; de namen komen erna */}
              <Animated.View pointerEvents="none" style={[styles.bar, { position: 'absolute', right: 0, top: 0, opacity: v.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>{face}</Animated.View>
              <Animated.View style={{ position: 'absolute', right: 0, top: 0, width: MENU.width, height: tall, paddingVertical: MENU.pad, opacity: v.interpolate({ inputRange: [0.35, 0.85], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
                <ScrollView scrollEnabled={tall < full} showsVerticalScrollIndicator={false}>
                  <Text style={{ height: MENU.title, color: 'rgba(255,255,255,0.55)', fontSize: 13.5, fontWeight: '500', paddingHorizontal: 24, paddingTop: 11 }}>Profielen</Text>
                  {settings.profiles.map((p, i) => row(p.id, <ProfileAvatar size={25} profile={p} index={i} />, p.name, () => close(() => settings.selectProfile(p.id)), p.id === settings.activeProfileID))}
                  <View style={{ height: MENU.line, justifyContent: 'center', marginHorizontal: 24 }}><View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.25)' }} /></View>
                  {row('manage', <Ionicons name="people-outline" size={20} color="#fff" />, 'Profielen beheren', () => close(() => router.push({ pathname: '/settings-page', params: { page: 'profielen' } })))}
                </ScrollView>
              </Animated.View>
            </Glass>
          </Animated.View>
        ) : null}
      </Modal>
    </View>
  );
}

/** Rond profielplaatje: foto, of de eerste letter op de profielkleur. */
export function ProfileAvatar({ profile, index = 0, size = 38 }: { profile: Profile; index?: number; size?: number }) {
  if (profile.image) return <Avatar size={size} image={profile.image} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: profileColor(profile, index), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: size * 0.4, fontWeight: '600' }}>{(profile.name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

export function ScreenHeader({ title, top }: { title: string; top: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Theme.pad, paddingTop: top + 6, paddingBottom: 8 }}>
      <Text style={{ color: '#fff', fontSize: 34, fontWeight: '700' }}>{title}</Text>
      <TopActionsBar />
    </View>
  );
}

// MARK: Beoordelingen

function RatingChip({ label, popcorn, color, value }: { label?: string; popcorn?: boolean; color: string; value: string }) {
  return (
    <View style={styles.chip}>
      {popcorn ? <MaterialCommunityIcons name="popcorn" size={17} color={color} /> : <Text style={[styles.chipLabel, { color }]}>{label}</Text>}
      <Text style={styles.chipValue}>{value}</Text>
    </View>
  );
}

/** Hoeveel scores er op de slide en de infopagina staan: past naast elkaar op één regel */
const MAX_SCORES = 3;
/** De belangrijkste scores; ontbreekt er een, dan schuift de volgende bron op. */
export function RatingChips({ ratings: r }: { ratings: Ratings }) {
  const chips = [
    r.imdb ? { label: 'IMDb', color: Theme.imdb, value: r.imdb.toFixed(1) } : undefined,
    r.tmdb ? { label: 'TMDB', color: Theme.tmdb, value: r.tmdb.toFixed(1) } : undefined,
    r.rottenTomatoes ? { label: 'RT', color: Theme.rottenTomatoes, value: `${r.rottenTomatoes}%` } : undefined,
    r.popcorn ? { label: 'Popcorn', popcorn: true, color: Theme.popcorn, value: `${r.popcorn}%` } : undefined,
    r.metacritic ? { label: 'MC', color: '#FFCC34', value: `${r.metacritic}` } : undefined,
    r.letterboxd ? { label: 'LB', color: '#00C030', value: r.letterboxd.toFixed(1) } : undefined,
    r.trakt ? { label: 'Trakt', color: '#ED1C24', value: `${r.trakt}%` } : undefined,
  ].filter((c) => !!c).slice(0, MAX_SCORES);
  if (!chips.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      {chips.map((c) => <RatingChip key={c.label} {...c} />)}
    </View>
  );
}

export function PageDots({ count, index }: { count: number; index: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
      {Array.from({ length: count }).map((_, i) => (
        <Dot key={i} active={i === index} />
      ))}
    </View>
  );
}

export function SectionHeader({ title, onPress }: { title: string; onPress?: () => void }) {
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Theme.pad }}>
      <Text style={{ color: '#fff', fontSize: 21, fontWeight: '600' }}>{title}</Text>
      {onPress ? <Ionicons name="chevron-forward" size={20} color="#fff" /> : null}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{content}</Pressable> : content;
}

export function ProgressBar({ value, height = 5 }: { value: number; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(2, value * 100)}%`, height, backgroundColor: '#fff', borderRadius: height / 2 }} />
    </View>
  );
}

// MARK: Posters

/** Zolang het zoekscherm open is, openen detail- en lijstpagina's schermvullend (geen kaartje). */
let searchDepth = 0;
export const setSearchOpen = (open: boolean) => { searchDepth = Math.max(0, searchDepth + (open ? 1 : -1)); };
export const fullParam = () => (searchDepth > 0 ? { full: '1' } : {});

export function openDetail(item: PosterItem | { subject: PosterItem['subject'] }) {
  router.push({ pathname: '/detail', params: { key: stash(item.subject), ...fullParam() } });
}

export function openList(title: string, items: PosterItem[], hideHeart = false, /** Vanuit de balk met mappen: laten overvloeien */ flow = false) {
  router.push({ pathname: '/list', params: { title, key: stash(items), ...(hideHeart ? { hideHeart: '1' } : {}), ...(flow ? { flow: '1' } : {}), ...fullParam() } });
}

export const PosterCard = memo(function PosterCard({ item, width = Theme.posterWidth, dimsUnavailable = false, hideHeart = false }: { item: PosterItem; width?: number; dimsUnavailable?: boolean; /** In Favorieten is een hartje overbodig */ hideHeart?: boolean }) {
  const { favorites, watched } = useMarks();
  const { showPosterTitles } = useSettings();
  const poster = usePoster(item);
  const displayTitle = usePosterTitle(item, showPosterTitles);
  const isFavorite = !hideHeart && favorites.has(item.id);
  const { posterScore } = usePrefs();
  const isWatched = watched.has(item.id);
  const frame = useRef<any>(null);
  const score = useScore(item, posterScore, frame);
  const menu = useHoldMenu(frame);
  const box = { width, aspectRatio: 2 / 3, borderRadius: Theme.posterRadius, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' } as const;
  const face = (
    <>
        {poster ? (
          <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={item.id} />
        ) : poster === undefined ? null : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 10 }}>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{item.title}</Text>
          </View>
        )}
        <View style={{ position: 'absolute', top: 6, left: 9, gap: 2, alignItems: 'flex-start' }}>
          {/* Hartje onder het trending-nummer */}
          {item.rank ? <Text style={styles.rank}>{item.rank}</Text> : null}
          <Pop on={isFavorite}>{isFavorite ? <Ionicons name="heart" size={18} color="#fff" style={styles.shadow} /> : null}</Pop>
        </View>
        {score ? (
          <View style={{ position: 'absolute', right: 6, top: 6, height: 20, borderRadius: 10, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.6)' }}>
            {posterScore === 'rt' ? <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 9.5, fontWeight: '800' }}>RT</Text> : <Ionicons name="star" size={9} color="#fff" />}
            <Text style={{ color: '#fff', fontSize: 11.5, fontWeight: '700' }}>{score}</Text>
          </View>
        ) : null}
        {isWatched ? (
          <View style={{ position: 'absolute', right: 6, bottom: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={11} color="#fff" />
          </View>
        ) : null}
    </>
  );
  // Ingedrukt houden tilt de poster met zijn titel op
  const card = (
    <>
      <View style={box}>{face}</View>
      {showPosterTitles ? (
        <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 13, fontWeight: '500', marginTop: 6 }}>{displayTitle}</Text>
      ) : null}
    </>
  );
  return (
    <Bouncy onPress={() => openDetail(item)} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" style={{ width, opacity: dimsUnavailable && !subjectAvailable(item.subject) ? 0.55 : 1 }}>
      <View ref={frame} collapsable={false} style={{ width, opacity: menu.anchor ? 0 : 1 }}>{card}</View>
      {menu.anchor ? <PosterMenu anchor={menu.anchor} item={item} poster={<View style={{ width }}>{card}</View>} onClose={menu.close} /> : null}
    </Bouncy>
  );
});

interface RowProps { title: string; items: PosterItem[]; onSeeAll?: () => void; dimsUnavailable?: boolean; hideHeart?: boolean; /** De pagina laat de rij zelf al binnenkomen */ still?: boolean }
const ROW_GAP = 12;
const ROW_STEP = Theme.posterWidth + ROW_GAP;
const rowLayout = (_: unknown, index: number) => ({ length: ROW_STEP, offset: Theme.pad + ROW_STEP * index, index });
const rowStyle = { paddingHorizontal: Theme.pad, gap: ROW_GAP };
const posterID = (i: PosterItem) => i.id;
/** Rij posters. Alleen wat (bijna) in beeld is wordt opgebouwd, en alleen opnieuw als de titels zelf veranderen. */
export const PosterRow = memo(function PosterRow({ title, items, onSeeAll, dimsUnavailable, hideHeart, still }: RowProps) {
  const renderItem = useCallback(({ item }: { item: PosterItem }) => <PosterCard item={item} dimsUnavailable={dimsUnavailable} hideHeart={hideHeart} />, [dimsUnavailable, hideHeart]);
  if (!items.length) return null;
  const Frame = still ? View : FadeIn;
  return (
    <Frame style={{ gap: 12 }}>
      <SectionHeader title={title} onPress={onSeeAll} />
      <FlatList horizontal data={items} renderItem={renderItem} keyExtractor={posterID} getItemLayout={rowLayout} showsHorizontalScrollIndicator={false}
        contentContainerStyle={rowStyle} initialNumToRender={5} maxToRenderPerBatch={6} windowSize={5} />
    </Frame>
  );
  // De knop "alles" hoort bij de titels: verandert alleen die functie, dan hoeft de rij niet opnieuw
}, (a, b) => a.title === b.title && a.items === b.items && a.dimsUnavailable === b.dimsUnavailable && a.hideHeart === b.hideHeart && a.still === b.still && !a.onSeeAll === !b.onSeeAll);

// MARK: Categorieën

export const FAVORITES_ID = '__favorites__';

export function CategoryChips({ categories, selection, onSelect, includeFavorites = true }: {
  categories: MediaCategory[]; selection?: string; onSelect(id?: string): void; includeFavorites?: boolean;
}) {
  const chip = (title: string, id?: string, icon?: keyof typeof Ionicons.glyphMap) => {
    const selected = selection === id;
    return (
      <Pressable key={id ?? 'all'} onPress={() => onSelect(id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: selected ? '#fff' : Theme.chip }}>
        {icon ? <Ionicons name={icon} size={12} color={selected ? '#000' : '#fff'} /> : null}
        <Text numberOfLines={1} style={{ color: selected ? '#000' : '#fff', fontSize: 14, fontWeight: '600' }}>{title}</Text>
      </Pressable>
    );
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: Theme.pad, gap: 8 }}>
      {chip('Alles')}
      {includeFavorites ? chip('Favorieten', FAVORITES_ID, 'heart') : null}
      {categories.map((c) => chip(c.name, c.id))}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: Theme.card, borderRadius: 16, padding: 16 }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  bar: { width: 106, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 14, paddingRight: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.10)' },
  chipLabel: { fontSize: 13, fontWeight: '900' },
  chipValue: { color: '#fff', fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rank: { color: '#fff', fontSize: 30, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.65)', textShadowRadius: 6 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4 },
});

/** Paginakop zonder balk: titel in het midden en een glazen terugknop, scrolt mee met de pagina. */
export function PageHeader({ title, top, onBack }: { title: string; top: number; onBack?: () => void }) {
  return (
    <View style={{ paddingTop: top + 6, paddingHorizontal: Theme.pad, paddingBottom: 14 }}>
      <View style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontSize: 20, fontWeight: '700', maxWidth: '65%' }}>{title}</Text>
        <Pressable onPress={onBack ?? (() => router.back())} style={{ position: 'absolute', left: 0 }} accessibilityLabel="Terug">
          <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={24} color="#fff" style={{ marginLeft: -2 }} />
          </Glass>
        </Pressable>
      </View>
    </View>
  );
}

export interface MenuAnchor { x: number; y: number; width: number; height: number }

/** Glazen keuzemenu dat bij de knop openklapt (zoals een iOS-contextmenu). */
export function GlassMenu({ anchor, options, selected, title, cover, align = 'left', width = 210, onSelect, onClose }: {
  anchor?: MenuAnchor; options: { value: string; label: string; destructive?: boolean; disabled?: boolean; icon?: ReactNode }[]; selected?: string;
  /** Kopje boven de keuzes */
  title?: string;
  /** Over de knop heen openen in plaats van eronder */
  cover?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: number;
  onSelect(value: string): void; onClose(): void;
}) {
  const insets = useSafeAreaInsets();
  const { height: screenH, width: screenW } = useWindowDimensions();
  if (!anchor) return null;
  const rowH = 36;
  const listH = Math.min(options.length * rowH, screenH * 0.55);
  const menuH = listH + 16 + (title ? 26 : 0);
  const below = cover ? anchor.y : anchor.y + anchor.height + 6;
  const top = below + menuH > screenH - insets.bottom - 10 ? Math.max(insets.top + 8, anchor.y - menuH - 6) : below;
  const wanted = align === 'right' ? anchor.x + anchor.width - width : align === 'center' ? anchor.x + (anchor.width - width) / 2 : anchor.x;
  const left = Math.max(16, Math.min(wanted, screenW - width - 16));
  return (
    <Modal visible transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Sluiten" />
      <PopIn origin={`${Math.round(Math.max(0, Math.min(width, anchor.x + anchor.width / 2 - left)))}px ${top < anchor.y ? '100%' : '0%'}`}
        style={{ position: 'absolute', top, left, width, borderRadius: 24, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' }}>
        <Glass style={{ paddingVertical: 8, borderRadius: 24 }}>
          {title ? <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12.5, fontWeight: '500', height: 26, paddingTop: 5, paddingHorizontal: 16 }}>{title}</Text> : null}
          <ScrollView style={{ height: listH }} scrollEnabled={options.length * rowH > listH} showsVerticalScrollIndicator={false}>
            {options.map((o) => (
              <Pressable key={o.value} disabled={o.disabled} onPress={() => { onSelect(o.value); onClose(); }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', height: rowH, paddingHorizontal: 16, opacity: o.disabled ? 0.35 : 1, backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
                <View style={{ width: o.icon ? 29 : 24 }}>{o.value === selected ? <Ionicons name="checkmark" size={16} color="#fff" /> : o.icon ?? null}</View>
                <Text numberOfLines={1} style={{ flex: 1, color: o.destructive ? '#FF6B5E' : '#fff', fontSize: 14.5 }}>{o.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Glass>
      </PopIn>
    </Modal>
  );
}
