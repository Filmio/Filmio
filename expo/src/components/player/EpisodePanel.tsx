import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from '@/components/ui';
import type { Episode } from '@/lib/types';
import { episodeDisplayTitle } from '@/lib/utils';

const ROW = 58;

/** Afleveringen kiezen zonder de speler te sluiten. */
export function EpisodePanel({ episodes, currentID, watched, onPick, onClose }: { episodes: Episode[]; currentID: string; watched: Set<string>; onPick(e: Episode): void; onClose(): void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const seasons = useMemo(() => [...new Set(episodes.map((e) => e.season))].sort((a, b) => a - b), [episodes]);
  const [season, setSeason] = useState(() => episodes.find((e) => e.id === currentID)?.season ?? seasons[0]);
  const list = episodes.filter((e) => e.season === season);
  const panelWidth = Math.min(380, width - 32);
  const listHeight = Math.min(list.length * ROW, height * 0.6 - 60);
  const start = Math.max(0, list.findIndex((e) => e.id === currentID));
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Sluiten" />
      <View style={{ position: 'absolute', right: insets.right + 16, bottom: insets.bottom + 16, width: panelWidth }}>
        <Glass radius={26} style={{ paddingVertical: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8, paddingBottom: 8 }}>
            {seasons.map((s) => (
              <Pressable key={s} onPress={() => setSeason(s)} style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: s === season ? '#fff' : 'rgba(255,255,255,0.12)' }}>
                <Text style={{ color: s === season ? '#000' : '#fff', fontSize: 14, fontWeight: '600' }}>Seizoen {s}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <FlatList key={season} data={list} style={{ height: listHeight }} keyExtractor={(e) => e.id} initialScrollIndex={start} getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
            renderItem={({ item }) => {
              const current = item.id === currentID;
              return (
                <Pressable onPress={() => onPick(item)} style={({ pressed }) => ({ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, backgroundColor: current || pressed ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
                  <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, width: 26, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{item.number}</Text>
                  <Text numberOfLines={2} style={{ flex: 1, color: '#fff', fontSize: 15, fontWeight: current ? '700' : '400' }}>{episodeDisplayTitle(item.title, item.number)}</Text>
                  {current ? <Ionicons name="play" size={16} color="#fff" /> : watched.has(item.id) ? <Ionicons name="checkmark" size={17} color="rgba(255,255,255,0.6)" /> : null}
                </Pressable>
              );
            }} />
        </Glass>
      </View>
    </View>
  );
}
