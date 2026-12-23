import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo, type ReactNode, useCallback, useMemo, useState } from 'react';
import { Animated, Easing, FlatList, type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askFolderName, FOLDER_MENU } from '@/components/folderMenu';
import { Theme } from '@/components/theme';
import { Glass, GlassMenu, type MenuAnchor } from '@/components/ui';
import { type MediaFolder, renameFolder, setFolderHidden, useMediaGroups } from '@/lib/live';
import { useLibrary } from '@/state/AppState';

const GRAY = 'rgba(255,255,255,0.6)';
type MCI = keyof typeof MaterialCommunityIcons.glyphMap;
export type FixedFolder = 'all' | 'continue' | 'trending' | 'favorites';
type Item = { type: 'folder'; key: string; folder: MediaFolder } | { type: 'title'; key: string; name: string };

function DrawerButton({ open, onPress }: { open: boolean; onPress(): void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={open ? 'Mappen sluiten' : 'Mappen openen'} accessibilityState={{ expanded: open }}>
      <Glass style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="menu" size={27} color="#fff" /></Glass>
    </Pressable>
  );
}

/**
 * Knop met drie streepjes en het paneel. Houdt zelf bij of het open is: zo hoeft de pagina eronder
 * (slideshow en alle rijen) niet mee te rekenen en schuift het paneel soepel.
 */
export const FolderDrawerHost = memo(function FolderDrawerHost({ kind, width, progress, onFixed }: { kind: 'movie' | 'series'; width: number; progress: Animated.Value; onFixed(id: FixedFolder): void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const toggle = useCallback((next: boolean) => {
    // De telefoon beweegt het paneel zelf; de app hoeft ondertussen niets uit te rekenen
    Animated.timing(progress, { toValue: next ? 1 : 0, duration: next ? 340 : 260, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start();
    setOpen(next);
  }, [progress]);
  const close = useCallback(() => toggle(false), [toggle]);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {open ? <Pressable style={[StyleSheet.absoluteFill, { left: width }]} onPress={close} accessibilityLabel="Mappen sluiten" /> : null}
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-width - HAZE, 0] }) }] }}>
        <DrawerShade width={width} />
        <DrawerFolders kind={kind} onFixed={onFixed} onClose={close} />
      </Animated.View>
      <View style={{ position: 'absolute', top: insets.top + 4, left: Theme.pad }}>
        <DrawerButton open={open} onPress={() => toggle(!open)} />
      </View>
    </View>
  );
});

/** Paneel links op Films en Series: vaste onderdelen en daaronder alle mappen uit de playlist. Weet niet of het open is, zodat het bij openen en sluiten niet opnieuw wordt opgebouwd. */
const DrawerFolders = memo(function DrawerFolders({ kind, onFixed, onClose }: { kind: 'movie' | 'series'; onFixed(id: FixedFolder): void; onClose(): void }) {
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const groups = useMediaGroups(kind, library);
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; folder: MediaFolder }>();

  const items = useMemo<Item[]>(() => groups.flatMap((g, i) => [
    ...(i ? [{ type: 'title' as const, key: g.playlistID, name: g.name }] : []),
    ...g.folders.filter((f) => !f.hidden).map((folder) => ({ type: 'folder' as const, key: folder.key, folder })),
  ]), [groups]);

  const hold = (folder: MediaFolder, e: GestureResponderEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setMenu({ folder, anchor: { x: 54, y: e.nativeEvent.pageY, width: 0, height: 8 } });
  };
  const choose = (action: string) => {
    const folder = menu?.folder;
    if (!folder) return;
    if (action === 'hide') setFolderHidden(folder.key, true);
    else if (action === 'reset') renameFolder(folder.key, undefined);
    else if (action === 'rename') setTimeout(() => askFolderName(folder), 400);
    else setTimeout(() => router.push({ pathname: '/edit-content', params: { tab: kind } }), 300);
  };

  const fixed: [FixedFolder, string, MCI][] = [
    ['all', kind === 'movie' ? 'Alle films' : 'Alle series', 'dots-grid'],
    ['continue', 'Verder Kijken', 'history'], ['trending', 'Trending', 'fire'], ['favorites', 'Favorieten', 'heart'],
  ];
  return (
    <View style={{ flex: 1 }}>
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 23, fontWeight: '700', marginTop: insets.top + 70, marginBottom: 14, paddingHorizontal: Theme.pad }}>{groups[0]?.name ?? library.activePlaylist?.name ?? 'Playlist'}</Text>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        initialNumToRender={16}
        windowSize={7}
        indicatorStyle="white"
        contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
        ListHeaderComponent={
          <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.18)' }}>
            {fixed.map(([id, label, icon]) => (
              <Row key={id} label={label} icon={<MaterialCommunityIcons name={icon} size={23} color={GRAY} />} onPress={() => { onClose(); onFixed(id); }} />
            ))}
          </View>
        }
        renderItem={({ item }) => (item.type === 'title' ? (
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 20, fontWeight: '700', paddingHorizontal: Theme.pad, paddingTop: 24, paddingBottom: 8 }}>{item.name}</Text>
        ) : (
          <Row label={item.folder.name} icon={<Ionicons name="folder" size={22} color={GRAY} />} onLongPress={(e) => hold(item.folder, e)}
            onPress={() => { onClose(); router.push({ pathname: '/browse', params: { kind, folder: item.folder.key } }); }} />
        ))}
      />
      <GlassMenu anchor={menu?.anchor} title="Bewerken" onClose={() => setMenu(undefined)} onSelect={choose} options={FOLDER_MENU} />
    </View>
  );
});

/** Zoveel loopt de schaduw door over de pagina ernaast */
const HAZE = 170;
/**
 * Donkere ondergrond die aan de zijkant heel geleidelijk overgaat in de pagina. Bewust zonder echte waas:
 * die moet bij elk beeldje opnieuw worden berekend, en daardoor haperde het paneel tijdens het schuiven.
 */
function DrawerShade({ width }: { width: number }) {
  const total = width + HAZE;
  // Vloeiend verloop (geen zichtbare lijn): veel kleine stapjes langs een zachte curve
  const steps = Array.from({ length: 11 }, (_, i) => i / 10);
  // Tot voorbij de rand van de weggeschoven pagina helemaal dicht, zodat je die rand niet ziet
  const from = width + 4;
  return (
    <LinearGradient pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: total }} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
      colors={['rgba(16,17,14,0.93)', ...steps.map((t) => `rgba(16,17,14,${(0.98 * (1 - t * t * (3 - 2 * t))).toFixed(3)})`)] as [string, string, ...string[]]}
      locations={[0, ...steps.map((t) => (from + (total - from) * t) / total)] as [number, number, ...number[]]} />
  );
}

function Row({ label, icon, onPress, onLongPress }: { label: string; icon: ReactNode; onPress(): void; onLongPress?(e: GestureResponderEvent): void }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={350} accessibilityRole="button"
      style={({ pressed }) => ({ height: 48, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 14, backgroundColor: pressed ? 'rgba(255,255,255,0.07)' : 'transparent' })}>
      <View style={{ width: 37 }}>{icon}</View>
      <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 18 }}>{label}</Text>
      <Ionicons name="chevron-forward" size={17} color="rgba(255,255,255,0.45)" />
    </Pressable>
  );
}
