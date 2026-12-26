import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo, type ReactNode, useCallback, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaCategory, PosterItem, Ratings } from '@/lib/types';
import { stash, subjectAvailable, tmdbYear } from '@/lib/utils';
import { usePoster, usePosterTitle } from '@/lib/posters';
import { useScore } from '@/lib/scores';
import { usePrefs } from '@/lib/prefs';
import { avatarSource } from '@/lib/avatars';
import { type Profile, profileColor, useSettings, useWatched } from '@/state/AppState';
import { Bouncy, Dot, FadeIn, PopIn } from './motion';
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

/** Glazen capsule: echte Liquid Glass op iOS 26 en later, anders een blur zoals in het ontwerp. Geef het glas geen eigen kleur:
 *  dan volgt het niet meer wat je op je iPhone kiest bij Instellingen → Weergave → Liquid Glass. */
export function Glass({ children, style, radius = 999, clear }: { children: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; /** Zonder kleur: de pagina schijnt er meer doorheen */ clear?: boolean }) {
  if (liquidGlass && glassModule) {
    const { GlassView } = glassModule;
    return (
      <GlassView glassEffectStyle="regular" isInteractive={!clear} colorScheme="dark" style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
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

/** Knoppen in de speler: helder glas, zodat het beeld erdoorheen schijnt. Ook in het voorbeeld bij Knoppenvolgorde. */
export function ButtonGlass({ children, style, radius = 999 }: { children: ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  if (liquidGlass && glassModule) {
    const { GlassView } = glassModule;
    return <GlassView glassEffectStyle="clear" isInteractive colorScheme="dark" style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>{children}</GlassView>;
  }
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.34)' }, style]}>
      <BlurView intensity={16} tint="default" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.12)']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/** Glas als achtergrond van een kaart, tegel of paneel; volgt net als de knoppen de keuze op je iPhone. */
export function GlassBack({ radius, dim = 0.08, blur = 30 }: { radius: number; /** Zonder Liquid Glass: hoe licht en hoe wazig */ dim?: number; blur?: number }) {
  if (liquidGlass && glassModule) {
    const { GlassView } = glassModule;
    return <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme="dark" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} />;
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <BlurView intensity={blur} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(255,255,255,${dim})` }]} />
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

/** Rond profielplaatje: foto, of de eerste letter op de profielkleur. */
export function ProfileAvatar({ profile, index = 0, size = 38 }: { profile: Profile; index?: number; size?: number }) {
  if (profile.image) return <Avatar size={size} image={profile.image} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: profileColor(profile, index), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: size * 0.4, fontWeight: '600' }}>{(profile.name.trim()[0] ?? '?').toUpperCase()}</Text>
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

export function SectionHeader({ title, onPress, arrow = !!onPress }: { title: string; onPress?: () => void; arrow?: boolean }) {
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Theme.pad }}>
      <Text style={{ color: '#fff', fontSize: 21, fontWeight: '600' }}>{title}</Text>
      {arrow ? <Ionicons name="chevron-forward" size={20} color="#fff" /> : null}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{content}</Pressable> : content;
}

/** Kop van Omdat je keek: de titel waar het om gaat, met zijn poster. */
export function LeadHeader({ title, poster, onPress }: { title: string; poster: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={`Omdat je ${title} keek`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Theme.pad }}>
      <Image source={poster} style={{ width: 40, height: 60, borderRadius: 7, backgroundColor: Theme.card }} contentFit="cover" />
      <View style={{ flex: 1 }}>
        <Text style={{ color: Theme.secondaryText, fontSize: 15 }}>Omdat je keek</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, color: '#fff', fontSize: 21, fontWeight: '600' }}>{title}</Text>
          <Ionicons name="chevron-forward" size={20} color="#fff" />
        </View>
      </View>
    </Pressable>
  );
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

export function openList(title: string, items: PosterItem[], /** Vanuit de balk met mappen: laten overvloeien */ flow = false) {
  router.push({ pathname: '/list', params: { title, key: stash(items), ...(flow ? { flow: '1' } : {}), ...fullParam() } });
}

/** Geen poster, niet bij de metadata en niet in de playlist: popcorn op glas met de titel en het jaar. */
function NoPoster({ item, width }: { item: PosterItem; width: number }) {
  const year = item.subject.movie?.year ?? item.subject.series?.year ?? tmdbYear(item.subject.tmdb);
  const round = Math.round(width * 0.5);
  const font = Math.max(12, Math.min(17, Math.round(width * 0.105)));
  return (
    <LinearGradient colors={['rgba(255,255,255,0.19)', 'rgba(255,255,255,0.06)']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }}
      style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, borderRadius: Theme.posterRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.24)' }]}>
      <View style={{ width: round, height: round, borderRadius: round / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.13)', marginBottom: Math.round(width * 0.09) }}>
        <MaterialCommunityIcons name="popcorn" size={Math.round(round * 0.58)} color="#fff" />
      </View>
      <Text numberOfLines={3} style={{ color: '#fff', fontSize: font, lineHeight: Math.round(font * 1.25), fontWeight: '700', textAlign: 'center' }}>{item.title}</Text>
      {year ? <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: font - 1, marginTop: 3 }}>{year}</Text> : null}
    </LinearGradient>
  );
}

const SCORE_NAMES = { none: '', imdb: 'IMDb', tmdb: 'TMDB', rt: 'RT' };
/** Vinkje rechtsboven: op een aflevering en op de poster van een film of serie die je helemaal hebt gezien. */
export const SeenBadge = ({ inset = 8 }: { inset?: number }) => (
  <View style={{ position: 'absolute', right: inset, top: inset, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name="checkmark" size={16} color="#fff" />
  </View>
);

/** Alleen het uiterlijk van een poster */
export const PosterFace = ({ image, rank, title }: { image?: string; rank?: number; title?: string }) => (
  <View style={{ width: Theme.posterWidth }}>
    <View style={{ aspectRatio: 2 / 3, borderRadius: Theme.posterRadius, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' }}>
      {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      {rank ? <Text style={[styles.rank, { position: 'absolute', top: 6, left: 9 }]}>{rank}</Text> : null}
    </View>
    {title ? <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 13, fontWeight: '500', marginTop: 6, textAlign: 'center' }}>{title}</Text> : null}
  </View>
);

export const PosterCard = memo(function PosterCard({ item, width = Theme.posterWidth, dimsUnavailable = false }: { item: PosterItem; width?: number; dimsUnavailable?: boolean; }) {
  const watched = useWatched();
  const { showPosterTitles } = useSettings();
  /** Playlists verwijzen vaak naar een plaatje dat niet meer bestaat: dan het volgende proberen */
  const [broken, setBroken] = useState<string[]>([]);
  const poster = usePoster(item, broken);
  const displayTitle = usePosterTitle(item, showPosterTitles);
  const { posterScore } = usePrefs();
  const isWatched = watched.has(item.id);
  const frame = useRef<any>(null);
  const score = useScore(item, posterScore, frame);
  const menu = useHoldMenu(frame);
  const box = { width, aspectRatio: 2 / 3, borderRadius: Theme.posterRadius, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' } as const;
  const face = (
    <>
        {poster ? (
          <Image source={poster} onError={() => setBroken((b) => (b.includes(poster) ? b : [...b, poster]))} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={item.id} />
        ) : poster === undefined ? null : <NoPoster item={item} width={width} />}
        {item.rank ? <Text style={[styles.rank, { position: 'absolute', top: 6, left: 9 }]}>{item.rank}</Text> : null}
        {score ? (
          <View style={{ position: 'absolute', left: 6, bottom: 6, height: 20, borderRadius: 10, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.6)' }}>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 9.5, fontWeight: '800' }}>{SCORE_NAMES[posterScore]}</Text>
            <Text style={{ color: '#fff', fontSize: 11.5, fontWeight: '700' }}>{score}</Text>
          </View>
        ) : null}
        {isWatched ? <SeenBadge inset={6} /> : null}
    </>
  );
  // Ingedrukt houden tilt de poster met zijn titel op
  const card = (
    <>
      <View style={box}>{face}</View>
      {showPosterTitles ? (
        <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 13, fontWeight: '500', marginTop: 6, textAlign: 'center' }}>{displayTitle}</Text>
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

interface RowProps { title: string; /** Omdat je keek: poster van die titel in de kop */ lead?: string; items: PosterItem[]; onSeeAll?: () => void; dimsUnavailable?: boolean; /** De pagina laat de rij zelf al binnenkomen */ still?: boolean }
const ROW_GAP = 12;
const ROW_STEP = Theme.posterWidth + ROW_GAP;
const rowLayout = (_: unknown, index: number) => ({ length: ROW_STEP, offset: Theme.pad + ROW_STEP * index, index });
const rowStyle = { paddingHorizontal: Theme.pad, gap: ROW_GAP };
const posterID = (i: PosterItem) => i.id;
/** Rij posters. Alleen wat (bijna) in beeld is wordt opgebouwd, en alleen opnieuw als de titels zelf veranderen. */
export const PosterRow = memo(function PosterRow({ title, lead, items, onSeeAll, dimsUnavailable, still }: RowProps) {
  const renderItem = useCallback(({ item }: { item: PosterItem }) => <PosterCard item={item} dimsUnavailable={dimsUnavailable} />, [dimsUnavailable]);
  if (!items.length) return null;
  const Frame = still ? View : FadeIn;
  return (
    <Frame style={{ gap: 12 }}>
      {lead ? <LeadHeader title={title} poster={lead} onPress={onSeeAll} /> : <SectionHeader title={title} onPress={onSeeAll} />}
      <FlatList horizontal data={items} renderItem={renderItem} keyExtractor={posterID} getItemLayout={rowLayout} showsHorizontalScrollIndicator={false}
        contentContainerStyle={rowStyle} initialNumToRender={5} maxToRenderPerBatch={6} windowSize={5} />
    </Frame>
  );
  // De knop "alles" hoort bij de titels: verandert alleen die functie, dan hoeft de rij niet opnieuw
}, (a, b) => a.title === b.title && a.lead === b.lead && a.items === b.items && a.dimsUnavailable === b.dimsUnavailable && a.still === b.still && !a.onSeeAll === !b.onSeeAll);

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
