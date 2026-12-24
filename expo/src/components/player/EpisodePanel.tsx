import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reduceMotion } from '@/components/motion';
import { ButtonGlass, GlassMenu, type MenuAnchor } from '@/components/ui';
import { type SeasonEpisode, seasonEpisodes } from '@/lib/tmdb';
import type { Episode } from '@/lib/types';
import { episodeDisplayTitle } from '@/lib/utils';

const GAP = 14;

interface Props {
  episodes: Episode[];
  currentID: string;
  watched: Set<string>;
  progress: Record<string, { position: number; duration: number } | undefined>;
  /** Waar je nu bent in de aflevering die speelt */
  now: { position: number; duration: number };
  /** Voor afleveringen zonder eigen beeld */
  fallback?: string;
  /** Nummer van de serie bij TMDB, voor beelden en titels */
  tmdb(): Promise<number | undefined>;
  onPick(e: Episode): void;
  onClose(): void;
}

/** Afleveringen kiezen zonder de speler te sluiten: een strook met beelden onderin. */
export function EpisodePanel({ episodes, currentID, watched, progress, now, fallback, tmdb, onPick, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const seasons = useMemo(() => [...new Set(episodes.map((e) => e.season))].sort((a, b) => a - b), [episodes]);
  const [season, setSeason] = useState(() => episodes.find((e) => e.id === currentID)?.season ?? seasons[0]);
  const [meta, setMeta] = useState<SeasonEpisode[]>([]);
  const [menu, setMenu] = useState<MenuAnchor>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const button = useRef<any>(null);
  const list = useMemo(() => episodes.filter((e) => e.season === season), [episodes, season]);
  const card = screen > 600 ? 200 : 176;
  const side = Math.max(insets.left, insets.right) + 24;
  // De aflevering die speelt staat als tweede in beeld, zodat je ook de vorige ziet
  const start = Math.max(0, list.findIndex((e) => e.id === currentID) - 1);

  const lookup = useRef(tmdb);
  useEffect(() => {
    let alive = true;
    setMeta([]);
    lookup.current().then((id) => (id ? seasonEpisodes(id, season) : [])).then((m) => { if (alive) setMeta(m); }).catch(() => {});
    return () => { alive = false; };
  }, [season]);

  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(shown, { toValue: 1, duration: reduceMotion() ? 0 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [shown]);
  const close = () => Animated.timing(shown, { toValue: 0, duration: reduceMotion() ? 0 : 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(onClose);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Sluiten" />
      <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [70, 0] }) }] }}>
        <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(0,0,0,0.72)', 'rgba(0,0,0,0.9)']} locations={[0, 0.42, 1]} style={[StyleSheet.absoluteFill, { top: -70 }]} />
        <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: side, marginBottom: 14 }}>
          <Pressable ref={button} disabled={seasons.length < 2} accessibilityRole="button" accessibilityLabel={`Seizoen ${season}, ander seizoen kiezen`}
            onPress={() => button.current?.measureInWindow((x: number, y: number, width: number, height: number) => setMenu({ x, y, width, height }))}>
            <ButtonGlass style={{ height: 40, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 17 }}>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Seizoen {season}</Text>
              {seasons.length > 1 ? <Ionicons name="chevron-down" size={16} color="#fff" /> : null}
            </ButtonGlass>
          </Pressable>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Afleveringen sluiten">
            <ButtonGlass style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={23} color="#fff" /></ButtonGlass>
          </Pressable>
        </View>
        <FlatList key={`${season}-${card}`} horizontal data={list} keyExtractor={(e) => e.id} showsHorizontalScrollIndicator={false} initialScrollIndex={start} extraData={meta}
          getItemLayout={(_, index) => ({ length: card + GAP, offset: (card + GAP) * index, index })}
          contentContainerStyle={{ paddingHorizontal: side, gap: GAP, paddingTop: 3, paddingBottom: Math.max(insets.bottom, 14) + 4 }}
          renderItem={({ item }) => {
            const info = meta.find((m) => m.number === item.number);
            const current = item.id === currentID;
            const at = current ? now : progress[item.id];
            const part = at && at.duration > 0 ? Math.min(1, at.position / at.duration) : 0;
            const done = !current && (watched.has(item.id) || part > 0.93);
            const minutes = Math.round((item.duration ?? (info?.runtime ? info.runtime * 60 : 0)) / 60);
            const left = at ? Math.round((at.duration - at.position) / 60) : 0;
            const title = info?.name ?? episodeDisplayTitle(item.title, item.number);
            return (
              <Pressable onPress={() => (current ? close() : onPick(item))} accessibilityRole="button" accessibilityState={{ selected: current }} accessibilityLabel={`Aflevering ${item.number}, ${title}${done ? ', bekeken' : ''}`}
                style={({ pressed }) => ({ width: card, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ height: Math.round(card * 0.5625), borderRadius: 17, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' }}>
                  <Image source={info?.stillURL ?? item.imageURL ?? fallback} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={item.id} />
                  {current ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' }]}><MaterialCommunityIcons name="equalizer" size={28} color="#fff" /></View> : null}
                  {done ? <View style={{ position: 'absolute', right: 8, top: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' }}><Ionicons name="checkmark" size={15} color="#fff" /></View> : null}
                  {!done && part > 0.01 ? <View style={{ position: 'absolute', left: 10, right: 10, bottom: 9, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' }}><View style={{ width: `${part * 100}%`, height: 4, borderRadius: 2, backgroundColor: '#fff' }} /></View> : null}
                  {current ? <View style={[StyleSheet.absoluteFill, { borderRadius: 17, borderWidth: 2.5, borderColor: '#fff' }]} /> : null}
                </View>
                <Text numberOfLines={1} style={{ color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 9 }}>{item.number}. {title}</Text>
                <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.62)', fontSize: 13, marginTop: 2 }}>{[current ? 'Nu bezig' : undefined, !done && part > 0.01 && left > 0 ? `${current ? 'nog' : 'Nog'} ${left} min` : !current && minutes ? `${minutes} min` : undefined].filter(Boolean).join(' · ')}</Text>
              </Pressable>
            );
          }} />
      </Animated.View>
      <GlassMenu anchor={menu} onClose={() => setMenu(undefined)} width={180} selected={String(season)} options={seasons.map((s) => ({ value: String(s), label: `Seizoen ${s}` }))} onSelect={(v) => setSeason(Number(v))} />
    </View>
  );
}
