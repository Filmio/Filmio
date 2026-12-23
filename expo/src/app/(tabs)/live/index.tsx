import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { FlatList, type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveEmpty, LiveScreen, RoundButton } from '@/components/live/parts';
import { askFolderName, FOLDER_MENU } from '@/components/folderMenu';
import { ReorderFolders } from '@/components/live/ReorderFolders';
import { Rise } from '@/components/TabEnter';
import { Theme } from '@/components/theme';
import { Glass, GlassMenu, type MenuAnchor } from '@/components/ui';
import { type LiveFolder, renameFolder, setFolderHidden, useLiveGroups, visibleChannels } from '@/lib/live';
import { useLibrary, useUserData } from '@/state/AppState';

const GRAY = 'rgba(255,255,255,0.6)';
type Item = { type: 'folder'; key: string; folder: LiveFolder } | { type: 'title'; key: string; name: string };

const open = (id: string) => router.push({ pathname: '/live/folder', params: { id } });

/** Live: playlistnaam, vaste knoppen en daaronder de mappen van de playlist. */
export default function LiveHome() {
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const groups = useLiveGroups(library.snapshot, library.playlists);
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; folder: LiveFolder }>();
  const [moving, setMoving] = useState(false);
  const { favorites } = useUserData();
  const channels = useMemo(() => visibleChannels(groups), [groups]);
  const hasFavorites = useMemo(() => channels.some((c) => favorites.has(c.id)), [channels, favorites]);
  const offset = useRef(0);
  /** Beginstand van de lijst; verandert alleen na het verplaatsen, zodat scrollen nooit verspringt */
  const [start, setStart] = useState({ x: 0, y: 0 });

  const items = useMemo<Item[]>(() => groups.flatMap((g, i) => [
    ...(i ? [{ type: 'title' as const, key: `title-${g.playlistID}`, name: g.name }] : []),
    ...g.folders.filter((f) => !f.hidden).map((folder) => ({ type: 'folder' as const, key: folder.key, folder })),
  ]), [groups]);
  const anyHidden = groups.some((g) => g.folders.some((f) => f.hidden));
  const anyFolder = items.some((i) => i.type === 'folder');

  const hold = (folder: LiveFolder, e: GestureResponderEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setMenu({ folder, anchor: { x: 54, y: e.nativeEvent.pageY, width: 0, height: 8 } });
  };
  const choose = (action: string) => {
    const folder = menu?.folder;
    if (!folder) return;
    if (action === 'hide') setFolderHidden(folder.key, true);
    else if (action === 'reset') renameFolder(folder.key, undefined);
    else if (action === 'move') setMoving(true);
    else if (action === 'rename') {
      // Even wachten tot het menu dicht is, anders opent iOS het invoervenster niet
      setTimeout(() => askFolderName(folder), 400);
    }
  };

  return (
    <LiveScreen>
      <View style={{ paddingTop: insets.top, height: insets.top + 54, paddingHorizontal: Theme.pad }}>
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 24, fontWeight: '700' }}>{groups[0]?.name ?? 'Live'}</Text>
          {moving ? (
            <Pressable onPress={() => { setStart({ x: 0, y: offset.current }); setMoving(false); }} accessibilityRole="button" hitSlop={6}>
              <Glass style={{ height: 44, padding: 4 }}>
                <View style={{ flex: 1, borderRadius: 18, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: '#fff' }}>
                  <Text style={{ color: '#000', fontSize: 18, fontWeight: '600' }}>Gereed</Text>
                </View>
              </Glass>
            </Pressable>
          ) : (
            <RoundButton label="Zenders zoeken" onPress={() => router.push('/live/search')}><Ionicons name="search" size={24} color="#fff" /></RoundButton>
          )}
        </View>
      </View>
      {moving ? <ReorderFolders groups={groups} header={<RecentRows favorites={hasFavorites} />} offset={offset} /> : (
        <Rise style={{ flex: 1 }}>
        <FlatList
          data={items}
          keyExtractor={(i) => i.key}
          // Na het verplaatsen op dezelfde plek in de lijst verdergaan
          initialNumToRender={18 + Math.ceil(start.y / 54)}
          contentOffset={start}
          scrollEventThrottle={32}
          onScroll={(e) => { offset.current = Math.max(0, e.nativeEvent.contentOffset.y); }}
          contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
          ListHeaderComponent={<RecentRows onOpen={open} favorites={hasFavorites} />}
          ListEmptyComponent={anyHidden ? undefined : <LiveEmpty icon="tv-outline" title="Geen zenders" text="Er staan nog geen zenders in je playlist." />}
          ListFooterComponent={anyHidden && !anyFolder ? (
            <Pressable onPress={() => setMoving(true)} style={{ alignItems: 'center', padding: 40 }}>
              <Text style={{ color: Theme.secondaryText, fontSize: 15 }}>Alle mappen zijn verborgen.</Text>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 8 }}>Mappen tonen</Text>
            </Pressable>
          ) : undefined}
          renderItem={({ item }) => (item.type === 'title' ? (
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 24, fontWeight: '700', paddingHorizontal: Theme.pad, paddingTop: 26, paddingBottom: 6 }}>{item.name}</Text>
          ) : (
            <Row label={item.folder.name} icon={<Ionicons name="folder" size={23} color={GRAY} />} onPress={() => open(item.folder.key)} onLongPress={(e) => hold(item.folder, e)} />
          ))}
        />
        </Rise>
      )}
      <GlassMenu anchor={menu?.anchor} title="Bewerken" onClose={() => setMenu(undefined)} onSelect={choose} options={FOLDER_MENU} />
    </LiveScreen>
  );
}

/** Vaste knoppen bovenaan; tijdens het verplaatsen niet aan te tikken. */
function RecentRows({ onOpen, favorites }: { onOpen?(id: string): void; favorites?: boolean }) {
  return (
    <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.16)' }}>
      <Row label="Recent Bekeken" icon={<MaterialCommunityIcons name="history" size={25} color={GRAY} />} onPress={onOpen && (() => onOpen('recent'))} />
      <Row label="Recent Toegevoegd" icon={<MaterialCommunityIcons name="calendar-plus" size={24} color={GRAY} />} onPress={onOpen && (() => onOpen('added'))} />
      {favorites ? <Row label="Favorieten" icon={<Ionicons name="heart-outline" size={24} color={GRAY} />} onPress={onOpen && (() => onOpen('favorites'))} /> : null}
    </View>
  );
}

function Row({ label, icon, onPress, onLongPress }: { label: string; icon: ReactNode; onPress?(): void; onLongPress?(e: GestureResponderEvent): void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} onLongPress={onLongPress} delayLongPress={350} accessibilityRole="button" accessibilityHint={onLongPress ? 'Houd ingedrukt om te bewerken' : undefined}
      style={({ pressed }) => ({ height: 54, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 14, backgroundColor: pressed ? 'rgba(255,255,255,0.07)' : 'transparent' })}>
      <View style={{ width: 37 }}>{icon}</View>
      <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 19 }}>{label}</Text>
      {onPress ? <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" /> : null}
    </Pressable>
  );
}
