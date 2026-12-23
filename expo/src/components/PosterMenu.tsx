import FontAwesome from '@expo/vector-icons/FontAwesome';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setPrefs, usePrefs } from '@/lib/prefs';
import { isFinished, type PosterItem } from '@/lib/types';
import { stash, subjectAvailable } from '@/lib/utils';
import { useLibrary, useSettings, useUserData } from '@/state/AppState';
import { PopIn, reduceMotion } from './motion';
import { fullParam, Glass, type MenuAnchor } from './ui';

const ROW = 40;
const HEAD = 56;
const PAD = 12;
const WIDTH = 284;
/** Zoveel steekt een kaartje onder het volgende uit */
const PEEK = 11;
type Level = 'main' | 'layout' | 'score';
interface Option { id: string; label: string; icon: ReactNode; checked?: boolean; more?: boolean; disabled?: boolean; onPress(): void }

const icon = (name: keyof typeof Ionicons.glyphMap) => <Ionicons name={name} size={21} color="#fff" />;

interface Measurable { measureInWindow(done: (x: number, y: number, width: number, height: number) => void): void }
/** Opent het menu op de plek van de poster die je ingedrukt houdt. */
export function usePosterMenu(frame: RefObject<Measurable | null>) {
  const [anchor, setAnchor] = useState<MenuAnchor>();
  return {
    anchor,
    close: () => setAnchor(undefined),
    open: () => frame.current?.measureInWindow((x, y, width, height) => {
      if (!width || !height) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setAnchor({ x, y, width, height });
    }),
  };
}

/**
 * Menu als je een poster ingedrukt houdt: de poster licht op, de rest van de pagina wordt donker.
 * Submenu's (Lay-out, Score) liggen als kaartjes over elkaar; tik op de kop om terug te gaan.
 */
export function PosterMenu({ anchor, item, poster, onPlay, resuming, noLayout, onClose }: {
  anchor: MenuAnchor; item: PosterItem;
  /** De poster zelf, die boven het donker uitkomt */
  poster: ReactNode;
  /** Eigen manier van afspelen (Verder kijken); anders via de infopagina */
  onPlay?(): void;
  resuming?: boolean;
  /** Lay-out hoort alleen bij posters */
  noLayout?: boolean;
  onClose(): void;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const user = useUserData();
  const library = useLibrary();
  const settings = useSettings();
  const { posterScore } = usePrefs();
  const [stack, setStack] = useState<Level[]>(['main']);
  const lift = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current;
  useEffect(() => { Animated.spring(lift, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start(); }, [lift]);

  const { series } = item.subject;
  const favorite = user.favorites.has(item.id);
  const watched = user.watched.has(item.id);
  const own = series ? Object.values(user.progress).filter((p) => p.seriesID === series.id) : user.progress[item.id] ? [user.progress[item.id]] : [];
  const latest = [...own].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const halfway = resuming ?? (!!latest && !isFinished(latest) && latest.position > 20);
  const available = !!onPlay || subjectAvailable(item.subject);

  const then = (action: () => void) => () => { onClose(); action(); };
  const go = (level: Level) => () => { Haptics.selectionAsync().catch(() => {}); setStack((s) => [...s, level]); };
  // Eerst het menu weg, dan pas de volgende pagina: iOS opent niets boven een venster dat nog sluit
  const openPage = (autoplay: boolean) => { const key = stash(item.subject); setTimeout(() => router.push({ pathname: '/detail', params: { key, ...(autoplay ? { autoplay: '1' } : {}), ...fullParam() } }), 260); };
  const wipe = () => {
    user.resetHistory([item.id], series?.id);
    // Losse vinkjes bij afleveringen horen er ook bij
    if (series) library.episodes(series).then((list) => user.resetHistory(list.map((e) => e.id))).catch(() => {});
  };

  const levels: Record<Level, { title?: string; icon?: ReactNode; options: Option[] }> = {
    main: { options: [
      available
        ? { id: 'play', label: halfway ? 'Verder kijken' : watched ? 'Opnieuw kijken' : 'Afspelen', icon: icon('play-outline'), onPress: then(() => (onPlay ? setTimeout(onPlay, 260) : openPage(true))) }
        : { id: 'info', label: 'Bekijk info', icon: icon('information-circle-outline'), onPress: then(() => openPage(false)) },
      { id: 'favorite', label: favorite ? 'Verwijder uit favorieten' : 'Voeg toe aan favorieten', icon: icon(favorite ? 'heart' : 'heart-outline'), onPress: then(() => user.toggleFavorite(item.id)) },
      { id: 'watched', label: watched ? 'Als niet bekeken markeren' : 'Als bekeken markeren', icon: icon(watched ? 'eye' : 'eye-outline'), onPress: then(() => { Haptics.selectionAsync().catch(() => {}); user.toggleWatched(item.id); }) },
      { id: 'reset', label: 'Reset kijkhistorie', icon: icon('eye-off-outline'), disabled: !own.length && !watched, onPress: then(wipe) },
      ...(noLayout ? [] : [{ id: 'layout', label: 'Lay-out', icon: <MaterialCommunityIcons name="view-dashboard-outline" size={22} color="#fff" />, more: true, onPress: go('layout') }]),
    ] },
    layout: { title: 'Lay-out', icon: <MaterialCommunityIcons name="view-dashboard-outline" size={22} color="#fff" />, options: [
      { id: 'title', label: 'Titel tonen', icon: <Text style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>Aa</Text>, checked: settings.showPosterTitles, onPress: () => { Haptics.selectionAsync().catch(() => {}); settings.setShowPosterTitles(!settings.showPosterTitles); } },
      { id: 'score', label: 'Score', icon: icon('star-outline'), more: true, onPress: go('score') },
    ] },
    score: { title: 'Score', icon: icon('star-outline'), options: ([
      ['none', 'Geen', icon('ban-outline')], ['tmdb', 'TMDB', icon('film-outline')],
      ['imdb', 'IMDb', <FontAwesome key="i" name="imdb" size={21} color="#fff" />], ['rt', 'Rotten Tomatoes', icon('nutrition-outline')],
    ] as const).map(([id, label, node]) => ({ id, label, icon: node, checked: posterScore === id, onPress: () => { Haptics.selectionAsync().catch(() => {}); setPrefs({ posterScore: id }); } })) },
  };

  const heightOf = (l: Level) => levels[l].options.length * ROW + PAD * 2 + (levels[l].title ? HEAD : 0);
  const grow = Math.min(1.1, (screenW - 16) / anchor.width);
  const extra = anchor.height * (grow - 1) / 2;
  const tallest = Math.max(...stack.map((l, i) => heightOf(l) + i * PEEK));
  const topSpace = anchor.y - extra - 12 - insets.top - 8;
  const above = topSpace >= heightOf('main') || topSpace >= screenH - insets.bottom - (anchor.y + anchor.height + extra + 12);
  // Boven de poster hangt het menu aan zijn onderkant, eronder aan zijn bovenkant; nooit buiten beeld
  const bottomEdge = Math.max(anchor.y - extra - 12, insets.top + 8 + tallest);
  const topEdge = Math.min(anchor.y + anchor.height + extra + 12, screenH - insets.bottom - 8 - tallest);
  const left = Math.max(16, Math.min(anchor.x, screenW - WIDTH - 16));
  const place = (level: Level, i: number) => {
    const h = heightOf(level);
    return { height: h, top: above ? bottomEdge - i * PEEK - h : topEdge + i * PEEK };
  };
  const originX = Math.round(Math.max(0, Math.min(WIDTH, anchor.x + anchor.width / 2 - left)));
  // De poster schuift iets opzij als hij anders buiten beeld groeit
  const side = anchor.width * (grow - 1) / 2;
  const nudge = Math.max(0, 8 - (anchor.x - side)) - Math.max(0, anchor.x + anchor.width + side - (screenW - 8));

  return (
    <Modal visible transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.62)' }]} onPress={onClose} accessibilityLabel="Sluiten" />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height,
        transform: [{ translateX: lift.interpolate({ inputRange: [0, 1], outputRange: [0, nudge] }) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, grow] }) }] }}>{poster}</Animated.View>
      {stack.map((level, i) => {
        const front = i === stack.length - 1;
        const { title, icon: head, options } = levels[level];
        const inset = (stack.length - 1 - i) * 9;
        const spot = place(level, i);
        return (
          <PopIn key={level} origin={`${originX}px ${above ? '100%' : '0%'}`} style={{ position: 'absolute', left: left + inset, width: WIDTH - inset * 2, ...spot }}>
            <Glass radius={32} style={{ flex: 1, paddingVertical: PAD }}>
              {/* Rustige ondergrond, zodat de tekst op elke poster leesbaar blijft */}
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: front ? 'rgba(46,48,42,0.62)' : 'rgba(46,48,42,0.35)' }]} />
              {front ? (
                <>
                  {title ? (
                    <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); setStack((s) => s.slice(0, -1)); }} accessibilityRole="button" accessibilityLabel={`${title}, terug`} style={{ height: HEAD - 8, marginBottom: 8, marginHorizontal: 22, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)', paddingBottom: 6 }}>
                      <View style={{ width: 36 }}>{head}</View>
                      <Text style={{ flex: 1, color: '#fff', fontSize: 16.5, fontWeight: '700' }}>{title}</Text>
                      <Ionicons name="chevron-down" size={18} color="#fff" />
                    </Pressable>
                  ) : null}
                  {options.map((o) => (
                    <Pressable key={o.id} disabled={o.disabled} onPress={o.onPress} accessibilityRole="button" accessibilityState={{ disabled: !!o.disabled, ...(o.checked !== undefined ? { checked: o.checked } : {}) }} accessibilityLabel={o.label}
                      style={({ pressed }) => ({ height: ROW, flexDirection: 'row', alignItems: 'center', paddingLeft: title ? 14 : 24, paddingRight: 22, opacity: o.disabled ? 0.35 : 1, backgroundColor: pressed ? 'rgba(255,255,255,0.09)' : 'transparent' })}>
                      {title ? <View style={{ width: 24 }}>{o.checked ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}</View> : null}
                      <View style={{ width: 28, alignItems: 'center', marginRight: 12 }}>{o.icon}</View>
                      <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 16 }}>{o.label}</Text>
                      {o.more ? <Ionicons name="chevron-forward" size={17} color="#fff" /> : null}
                    </Pressable>
                  ))}
                </>
              ) : null}
            </Glass>
          </PopIn>
        );
      })}
    </Modal>
  );
}
