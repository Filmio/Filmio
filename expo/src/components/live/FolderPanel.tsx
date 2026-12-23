import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import { askFolderName, FOLDER_MENU } from '@/components/folderMenu';
import { reduceMotion } from '@/components/motion';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { GlassMenu, type MenuAnchor } from '@/components/ui';
import { type LiveFolder, type LiveGroup, renameFolder, setFolderHidden } from '@/lib/live';

type IconName = keyof typeof Ionicons.glyphMap;
type Item =
  | { type: 'fixed'; key: string; name: string; icon: IconName }
  | { type: 'folder'; key: string; folder: LiveFolder }
  | { type: 'line'; key: string }
  | { type: 'title'; key: string; name: string };
/** Vaste hoogtes, zodat de lijst meteen bij de geopende map kan beginnen */
const HEIGHT = { fixed: 48, folder: 60, line: 17, title: 46 } as const;

/** Mappen links van de zenders. De achtergrond van de pagina loopt eronder door. */
export const FolderPanel = memo(function FolderPanel({ groups, favorites, selected, onSelect, onMove }: {
  groups: LiveGroup[]; favorites: boolean; selected: string; onSelect(id: string): void; onMove(): void;
}) {
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; folder: LiveFolder }>();
  const list = useRef<FlatList<Item>>(null);
  const items = useMemo<Item[]>(() => [
    ...(favorites ? [{ type: 'fixed' as const, key: 'favorites', name: 'Favorieten', icon: 'heart' as const }] : []),
    { type: 'fixed', key: 'recent', name: 'Recent bekeken', icon: 'time' },
    { type: 'fixed', key: 'added', name: 'Toegevoegd', icon: 'sparkles' },
    { type: 'line', key: 'line' },
    ...groups.flatMap((g, i) => [
      ...(i ? [{ type: 'title' as const, key: `title-${g.playlistID}`, name: g.name }] : []),
      ...g.folders.filter((f) => !f.hidden).map((folder) => ({ type: 'folder' as const, key: folder.key, folder })),
    ]),
  ], [groups, favorites]);
  const offsets = useMemo(() => { let y = 6; return items.map((i) => { const at = y; y += HEIGHT[i.type]; return at; }); }, [items]);
  const hiddenOnly = !items.some((i) => i.type === 'folder') && groups.some((g) => g.folders.length);

  // Staat er een andere map open dan je hier aantikte (bij het openen van de app), dan die in beeld zetten
  const shown = useRef('');
  useEffect(() => {
    const at = items.findIndex((i) => i.key === selected);
    if (shown.current === selected || at < 0) return;
    shown.current = selected;
    requestAnimationFrame(() => list.current?.scrollToOffset({ offset: offsets[at] > 420 ? offsets[at] - 220 : 0, animated: false }));
  }, [items, offsets, selected]);
  const pick = useCallback((id: string) => { shown.current = id; onSelect(id); }, [onSelect]);

  const hold = useCallback((folder: LiveFolder, e: GestureResponderEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setMenu({ folder, anchor: { x: 24, y: e.nativeEvent.pageY, width: 0, height: 8 } });
  }, []);
  const choose = (action: string) => {
    const folder = menu?.folder;
    if (!folder) return;
    if (action === 'hide') setFolderHidden(folder.key, true);
    else if (action === 'reset') renameFolder(folder.key, undefined);
    else if (action === 'move') onMove();
    // Even wachten tot het menu dicht is, anders opent iOS het invoervenster niet
    else if (action === 'rename') setTimeout(() => askFolderName(folder), 400);
  };

  return (
    <View style={{ flex: 1, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: 'rgba(255,255,255,0.16)' }}>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(i) => i.key}
        extraData={selected}
        getItemLayout={(_, index) => ({ length: HEIGHT[items[index]?.type ?? 'folder'], offset: offsets[index] ?? 0, index })}
        initialNumToRender={16}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 6, paddingBottom: Theme.tabBarSpace }}
        ListFooterComponent={hiddenOnly ? (
          <Pressable onPress={onMove} style={{ padding: 16 }}>
            <Text style={{ color: Theme.secondaryText, fontSize: 13 }}>Alle mappen zijn verborgen.</Text>
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600', marginTop: 6 }}>Mappen tonen</Text>
          </Pressable>
        ) : undefined}
        renderItem={({ item }) => {
          if (item.type === 'line') return <View style={{ height: HEIGHT.line, justifyContent: 'center', paddingHorizontal: 16 }}><View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)' }} /></View>;
          if (item.type === 'title') return <Text numberOfLines={1} style={{ height: HEIGHT.title, paddingTop: 20, paddingHorizontal: 16, color: '#fff', fontSize: 15, fontWeight: '700' }}>{item.name}</Text>;
          if (item.type === 'fixed') return <PanelRow id={item.key} name={item.name} icon={item.icon} height={HEIGHT.fixed} selected={selected === item.key} onSelect={pick} />;
          return <PanelRow id={item.key} name={item.folder.name} count={item.folder.channels.length} height={HEIGHT.folder} selected={selected === item.key} onSelect={pick} folder={item.folder} onHold={hold} />;
        }}
      />
      <GlassMenu anchor={menu?.anchor} title="Bewerken" onClose={() => setMenu(undefined)} onSelect={choose} options={FOLDER_MENU} />
    </View>
  );
});

const PanelRow = memo(function PanelRow({ id, name, icon, count, height, selected, onSelect, folder, onHold }: {
  id: string; name: string; icon?: IconName; count?: number; height: number; selected: boolean; onSelect(id: string): void;
  folder?: LiveFolder; onHold?(folder: LiveFolder, e: GestureResponderEvent): void;
}) {
  // De geopende map komt als wit vlak op
  const pop = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    if (selected) Animated.spring(pop, { toValue: 1, speed: 20, bounciness: reduceMotion() ? 0 : 9, useNativeDriver: true }).start();
    else Animated.timing(pop, { toValue: 0, duration: 130, useNativeDriver: true }).start();
  }, [selected, pop]);
  const scale = useMemo(() => pop.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }), [pop]);
  const opacity = useMemo(() => pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), [pop]);
  const color = selected ? '#111' : 'rgba(255,255,255,0.78)';
  return (
    <Pressable onPress={() => onSelect(id)} onLongPress={folder && onHold ? (e) => onHold(folder, e) : undefined} delayLongPress={350}
      accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={count === undefined ? name : `${name}, ${count} zenders`} accessibilityHint={folder ? 'Houd ingedrukt om te bewerken' : undefined}
      style={({ pressed }) => ({ height, paddingVertical: 3, paddingHorizontal: 7, opacity: pressed && !selected ? 0.55 : 1 })}>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 3, bottom: 3, left: 7, right: 7, borderRadius: 16, backgroundColor: '#fff', opacity, transform: [{ scale }] }} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9 }}>
        {icon ? <Ionicons name={icon} size={16} color={color} /> : null}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ color, fontSize: 14, lineHeight: 17, fontWeight: selected ? '700' : '500' }}>{name}</Text>
          {count === undefined ? null : <Text numberOfLines={1} style={{ color: selected ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.48)', fontSize: 11.5, lineHeight: 15 }}>{count} {count === 1 ? 'zender' : 'zenders'}</Text>}
        </View>
      </View>
    </Pressable>
  );
});
