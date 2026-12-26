import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, type GestureResponderEvent, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askFolderName, FOLDER_MENU } from '@/components/folderMenu';
import { Bouncy, reduceMotion } from '@/components/motion';
import { Text, TextInput } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass, GlassMenu, type MenuAnchor } from '@/components/ui';
import { useTabPlace } from '@/lib/activeTab';
import { type MediaFolder, type MediaGroup, renameFolder, setFolderHidden } from '@/lib/live';
import { normalize } from '@/lib/utils';

type IconName = keyof typeof Ionicons.glyphMap;
export interface PanelButton { key: string; name: string; icon: IconName }
type Item =
  | { type: 'tiles'; key: string; tiles: PanelButton[] }
  | { type: 'folder'; key: string; folder: MediaFolder }
  | { type: 'title'; key: string; name: string };
const TILE = 72;
const GAP = 8;
const ROW = 50;
/** Vaste hoogtes, zodat de lijst meteen bij de geopende map kan beginnen */
const heightOf = (i: Item) => (i.type === 'tiles' ? Math.ceil(i.tiles.length / 2) * (TILE + GAP) : i.type === 'folder' ? ROW : 38);

/** Doorzichtig glas voor de knop zolang de mappen open zijn */
const PLATE = { backgroundColor: 'rgba(255,255,255,0.17)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.32)' } as const;

/** De drie streepjes linksboven; met een glazen vlak zolang de mappen open zijn. */
export function FolderButton({ open, onPress }: { open: boolean; onPress(): void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={open ? 'Mappen sluiten' : 'Mappen openen'} accessibilityState={{ expanded: open }} hitSlop={6} style={{ alignSelf: 'flex-start' }}>
      <Glass style={{ width: 46, height: 44, padding: open ? 4 : 0 }}>
        <View style={[{ flex: 1, alignSelf: 'stretch', borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, open ? PLATE : null]}>
          <Ionicons name="menu" size={26} color="#fff" />
        </View>
      </Glass>
    </Pressable>
  );
}

/** Breedte van de balk; ernaast blijft de pagina te zien */
export const panelWidth = (screen: number) => Math.min(300, screen - 84);
/** Zo lang is je keuze te zien voordat de balk dichtschuift */
export const PICK_DELAY = 150;

/** Balken die willen weten dat ze dichtgaan: een zoekwoord is dan niet meer nodig */
const closing = new Set<() => void>();

/** Of er ergens een balk met mappen open is; de tabbalk van de iPad gaat dan even opzij */
let anyOpen = false;
const watchers = new Set<() => void>();
export const panelIsOpen = () => anyOpen;
export const subscribePanel = (l: () => void) => { watchers.add(l); return () => { watchers.delete(l); }; };
const tellOpen = (open: boolean) => { if (anyOpen === open) return; anyOpen = open; watchers.forEach((l) => l()); };

/** De telefoon beweegt de balk zelf; de app hoeft ondertussen niets uit te rekenen. */
export function slidePanel(progress: Animated.Value, open: boolean) {
  tellOpen(open);
  if (!open) { Keyboard.dismiss(); closing.forEach((l) => l()); }
  Animated.timing(progress, { toValue: open ? 1 : 0, duration: reduceMotion() ? 0 : open ? 340 : 300, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start();
}

/** Ga je naar een andere pagina of een ander tabblad, dan is de balk bij terugkomst weer dicht. */
export function useClosedAfterLeaving(tab: string, open: boolean, progress: Animated.Value, setOpen: (open: boolean) => void, elsewhere = false) {
  const place = useTabPlace(tab);
  const where = place === 'here' && elsewhere ? 'covered' : place;
  useEffect(() => {
    if (!open || where === 'here') return;
    const reset = () => { progress.setValue(0); setOpen(false); tellOpen(false); };
    if (where === 'away') return reset();
    // Pas als de nieuwe pagina er helemaal overheen ligt, zodat je de balk niet ziet verspringen
    const timer = setTimeout(reset, 700);
    return () => clearTimeout(timer);
  }, [open, where, progress, setOpen]);
}

/** Zo ver schuiven de knoppen rechtsboven weg: de balk ligt anders half achter ze */
export const asideFor = (progress: Animated.Value) => progress.interpolate({ inputRange: [0, 1], outputRange: [0, 150] });

/** Schuift de balk als donker glas van links over de pagina, die zelf blijft staan; tikken naast de balk sluit hem. Films, Series en Live gebruiken allemaal deze. */
export function SlidingPanel({ open, width, progress, onClose, children }: { open: boolean; width: number; progress: Animated.Value; onClose(): void; children: ReactNode }) {
  const paddingTop = useSafeAreaInsets().top + 58;
  const translateX = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [-width - 2, 0] }), [progress, width]);
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)', opacity: progress }]} />
      {open ? <Pressable style={[StyleSheet.absoluteFill, { left: width }]} onPress={onClose} accessibilityLabel="Mappen sluiten" /> : null}
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width, paddingTop, overflow: 'hidden', borderTopRightRadius: 38, borderBottomRightRadius: 38, transform: [{ translateX }] }}>
        <BlurView intensity={70} tint="dark" style={StyleSheet.absoluteFill} />
        {/* Donker genoeg om de namen ook boven een lichte film te kunnen lezen */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(22,23,21,0.62)', borderTopRightRadius: 38, borderBottomRightRadius: 38, borderWidth: StyleSheet.hairlineWidth, borderLeftWidth: 0, borderColor: 'rgba(255,255,255,0.2)' }]} />
        {children}
      </Animated.View>
    </>
  );
}

/** Balk met mappen aan de linkerkant, voor Films, Series en Live. */
export const FolderPanel = memo(function FolderPanel({ groups, fixed, unit, selected, onSelect, onMove }: {
  groups: MediaGroup[]; /** Vaste knoppen boven de mappen */ fixed: PanelButton[]; /** Wat er in de mappen zit: enkelvoud en meervoud */ unit: readonly [string, string]; selected: string; onSelect(id: string): void; onMove(): void;
}) {
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; folder: MediaFolder }>();
  const list = useRef<FlatList<Item>>(null);
  /** Map die net wordt verborgen */
  const [leaving, setLeaving] = useState<string>();
  const gone = useCallback((key: string) => { setFolderHidden(key, true); }, []);
  const [text, setText] = useState('');
  /** De map die al in beeld staat */
  const shown = useRef('');
  const query = normalize(text);
  useEffect(() => {
    // Pas als de balk weg is, dan zie je de lijst niet verspringen
    let timer: ReturnType<typeof setTimeout>;
    const clear = () => { clearTimeout(timer); timer = setTimeout(() => setText((t) => { if (t) shown.current = ''; return ''; }), 360); };
    closing.add(clear);
    return () => { closing.delete(clear); clearTimeout(timer); };
  }, []);
  const items = useMemo<Item[]>(() => [
    ...(query ? [] : [{ type: 'tiles' as const, key: 'tiles', tiles: fixed }]),
    ...groups.flatMap((g) => {
      const list = g.folders.filter((f) => !f.hidden && (!query || normalize(f.name).includes(query)));
      return list.length ? [{ type: 'title' as const, key: `title-${g.playlistID}`, name: g.name }, ...list.map((folder) => ({ type: 'folder' as const, key: folder.key, folder }))] : [];
    }),
  ], [groups, fixed, query]);
  useEffect(() => { if (leaving && !items.some((i) => i.key === leaving)) setLeaving(undefined); }, [items, leaving]);
  const offsets = useMemo(() => { let y = 0; return items.map((i) => { const at = y; y += heightOf(i); return at; }); }, [items]);
  const hiddenOnly = !query && !items.some((i) => i.type === 'folder') && groups.some((g) => g.folders.length);

  // Staat er een andere map open dan je hier aantikte (bij het openen van de app), dan die in beeld zetten; ook als een zoekwoord weer weg is
  useEffect(() => {
    const at = items.findIndex((i) => i.key === selected);
    if (shown.current === selected || at < 0) return;
    shown.current = selected;
    requestAnimationFrame(() => list.current?.scrollToOffset({ offset: offsets[at] > 420 ? offsets[at] - 220 : 0, animated: false }));
  }, [items, offsets, selected]);
  const pick = useCallback((id: string) => { shown.current = id; onSelect(id); }, [onSelect]);

  const hold = useCallback((folder: MediaFolder, e: GestureResponderEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setMenu({ folder, anchor: { x: 24, y: e.nativeEvent.pageY, width: 0, height: 8 } });
  }, []);
  const choose = (action: string) => {
    const folder = menu?.folder;
    if (!folder) return;
    // Eerst rustig dichtklappen; pas daarna echt verbergen, want dan bouwt de bibliotheek zich opnieuw op
    if (action === 'hide') setTimeout(() => { Haptics.selectionAsync().catch(() => {}); setLeaving(folder.key); }, reduceMotion() ? 0 : 200);
    else if (action === 'reset') renameFolder(folder.key, undefined);
    else if (action === 'move') onMove();
    // Even wachten tot het menu dicht is, anders opent iOS het invoervenster niet
    else if (action === 'rename') setTimeout(() => askFolderName(folder), 400);
  };

  return (
    <View style={{ flex: 1, paddingTop: 8 }}>
      <View style={{ height: 44, marginHorizontal: 14, marginBottom: 12, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.13)', flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 15 }}>
        <Ionicons name="search" size={18} color="rgba(255,255,255,0.6)" />
        <TextInput value={text} onChangeText={setText} placeholder="Map zoeken" placeholderTextColor="rgba(255,255,255,0.55)" keyboardAppearance="dark" autoCorrect={false} returnKeyType="done" clearButtonMode="while-editing" accessibilityLabel="Map zoeken" style={{ flex: 1, height: 44, color: '#fff', fontSize: 16 }} />
      </View>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(i) => i.key}
        extraData={`${selected}|${leaving}`}
        getItemLayout={(_, index) => ({ length: items[index] ? heightOf(items[index]) : ROW, offset: offsets[index] ?? 0, index })}
        initialNumToRender={16}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListFooterComponent={hiddenOnly ? (
          <Pressable onPress={onMove} style={{ padding: 16 }}>
            <Text style={{ color: Theme.secondaryText, fontSize: 15 }}>Alle mappen zijn verborgen.</Text>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 6 }}>Mappen tonen</Text>
          </Pressable>
        ) : query && !items.length ? <Text style={{ color: Theme.secondaryText, fontSize: 15, padding: 18 }}>Geen map gevonden</Text> : undefined}
        renderItem={({ item }) => {
          if (item.type === 'tiles') return <Tiles tiles={item.tiles} selected={selected} onSelect={pick} />;
          if (item.type === 'title') return <Text numberOfLines={1} accessibilityRole="header" style={{ height: 38, paddingTop: 14, paddingHorizontal: 24, color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '700' }}>{item.name}</Text>;
          return <PanelRow id={item.key} name={item.folder.name} count={item.folder.count} unit={unit[item.folder.count === 1 ? 0 : 1]} height={ROW} selected={selected === item.key} onSelect={pick} folder={item.folder} onHold={hold} leaving={leaving === item.key} onGone={gone} />;
        }}
      />
      <GlassMenu anchor={menu?.anchor} title="Bewerken" onClose={() => setMenu(undefined)} onSelect={choose} options={FOLDER_MENU} />
    </View>
  );
});

/** Vaste onderdelen als tegels, twee naast elkaar. */
const Tiles = memo(function Tiles({ tiles, selected, onSelect }: { tiles: PanelButton[]; selected: string; onSelect(id: string): void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: 14 }}>
      {tiles.map((t) => {
        const on = selected === t.key;
        return (
          <Bouncy key={t.key} onPress={() => onSelect(t.key)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t.name} outerStyle={{ flexGrow: 1, width: '45%' }}
            style={{ height: TILE, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 11, justifyContent: 'space-between', backgroundColor: on ? '#fff' : 'rgba(255,255,255,0.13)' }}>
            <Ionicons name={t.icon} size={20} color={on ? '#111' : '#fff'} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? '#111' : '#fff', fontSize: 13.5, fontWeight: '600' }}>{t.name}</Text>
          </Bouncy>
        );
      })}
    </View>
  );
});

const PanelRow = memo(function PanelRow({ id, name, count, unit, height, selected, onSelect, folder, onHold, leaving, onGone }: {
  id: string; name: string; count: number; unit: string; height: number; selected: boolean; onSelect(id: string): void;
  folder: MediaFolder; onHold(folder: MediaFolder, e: GestureResponderEvent): void; /** Wordt net verborgen */ leaving?: boolean; onGone(key: string): void;
}) {
  const fold = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!leaving) { fold.setValue(0); return; }
    // De map schuift weg en vervaagt, en de mappen eronder sluiten aan
    Animated.timing(fold, { toValue: 1, duration: reduceMotion() ? 0 : 420, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }).start(({ finished }) => { if (finished) onGone(id); });
  }, [leaving, fold, id, onGone]);
  const row = (
    <Pressable onPress={() => onSelect(id)} onLongPress={(e) => onHold(folder, e)} delayLongPress={350}
      accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${name}, ${count} ${unit}`} accessibilityHint="Houd ingedrukt om te bewerken"
      style={({ pressed }) => ({ height, paddingVertical: 2, paddingHorizontal: 8, opacity: pressed && !selected ? 0.55 : 1 })}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 18, backgroundColor: selected ? 'rgba(255,255,255,0.18)' : 'transparent' }}>
        <Text numberOfLines={2} style={{ flex: 1, color: '#fff', fontSize: 16.5, lineHeight: 20, fontWeight: selected ? '700' : '500' }}>{name}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14, fontVariant: ['tabular-nums'] }}>{count.toLocaleString('nl-NL')}</Text>
      </View>
    </Pressable>
  );
  if (!leaving) return row;
  return (
    <Animated.View pointerEvents="none" style={{
      overflow: 'hidden', height: fold.interpolate({ inputRange: [0, 0.35, 1], outputRange: [height, height, 0] }), opacity: fold.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }),
      transform: [{ translateX: fold.interpolate({ inputRange: [0, 0.7], outputRange: [0, -90], extrapolate: 'clamp' }) }],
    }}>{row}</Animated.View>
  );
});
