import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo, type ReactNode, useCallback, useState, useRef } from 'react';
import { FlatList, Modal, Pressable, ScrollView, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaCategory, PosterItem, Ratings } from '@/lib/types';
import { stash, subjectAvailable } from '@/lib/utils';
import { usePoster, usePosterTitle } from '@/lib/posters';
import { useScore } from '@/lib/scores';
import { usePrefs } from '@/lib/prefs';
import { avatarSource } from '@/lib/avatars';
import { type Profile, profileColor, useMarks, useSettings } from '@/state/AppState';
import { Bouncy, Dot, FadeIn, Pop, PopIn } from './motion';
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
export function Glass({ children, style, radius = 999 }: { children: ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  if (liquidGlass && glassModule) {
    const { GlassView } = glassModule;
    return (
      <GlassView glassEffectStyle="regular" isInteractive tintColor="rgba(70,76,60,0.35)" style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(60,64,55,0.35)' }]} />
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

export function TopActionsBar() {
  return (
    <Glass style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 6, paddingVertical: 6, gap: 22 }}>
      <Pressable onPress={() => router.push('/search')} hitSlop={8} accessibilityLabel="Zoeken" style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="search" size={25} color="#fff" />
      </Pressable>
      <ProfileButton />
    </Glass>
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

/** Profielfoto rechtsboven: opent het menu om van profiel te wisselen. */
function ProfileButton() {
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const pick = (id: string) => { settings.selectProfile(id); setOpen(false); };
  return (
    <>
      <Pressable onPress={() => (settings.showWhoOnStart ? setOpen(true) : router.navigate('/settings'))} accessibilityLabel={`Profiel: ${settings.activeProfile.name}`}>
        <ProfileAvatar size={30} profile={settings.activeProfile} index={settings.profiles.indexOf(settings.activeProfile)} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Sluiten" />
        <View style={{ position: 'absolute', top: insets.top + 42, right: 16, width: 210, borderRadius: 26, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' }}>
          <Glass style={{ paddingVertical: 6, borderRadius: 26 }}>
            <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12.5, fontWeight: '500', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 2 }}>Profielen</Text>
            {settings.profiles.map((p) => (
              <Pressable key={p.id} onPress={() => pick(p.id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, height: 38, backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
                <ProfileAvatar size={22} profile={p} index={settings.profiles.indexOf(p)} />
                <Text numberOfLines={1} style={{ color: '#fff', fontSize: 14.5, flex: 1 }}>{p.name}</Text>
                {p.id === settings.activeProfileID ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </Pressable>
            ))}
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.15)', marginHorizontal: 18, marginVertical: 2 }} />
            <Pressable onPress={() => { setOpen(false); router.push({ pathname: '/settings-page', params: { page: 'profielen' } }); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, height: 38, backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
              <View style={{ width: 22, alignItems: 'center' }}><Ionicons name="people-outline" size={17} color="#fff" /></View>
              <Text style={{ color: '#fff', fontSize: 14.5 }}>Profielen beheren</Text>
            </Pressable>
          </Glass>
        </View>
      </Modal>
    </>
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
  return (
    <Bouncy onPress={() => openDetail(item)} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" style={{ width, opacity: dimsUnavailable && !subjectAvailable(item.subject) ? 0.55 : 1 }}>
      <View ref={frame} collapsable={false} style={box}>{face}</View>
      {showPosterTitles ? (
        <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 13, fontWeight: '500', marginTop: 6 }}>{displayTitle}</Text>
      ) : null}
      {menu.anchor ? <PosterMenu anchor={menu.anchor} item={item} poster={<View style={box}>{face}</View>} onClose={menu.close} /> : null}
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
