import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { panelIsOpen, subscribePanel } from '@/components/FolderPanel';
import { reduceMotion } from '@/components/motion';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { pressTab } from '@/lib/activeTab';
import { useRoom } from '@/lib/pad';
import type { TabID } from '@/lib/prefs';
import { TAB_ITEMS } from '@/lib/tabs';

type Item = { id: TabID | 'settings'; label: string; icon: string };
const SETTINGS: Item = { id: 'settings', label: 'Instellingen', icon: 'settings-sharp' };
/** Ongeveer zo breed is een onderdeel met icoon en naam */
const widthOf = (t: Item) => 67 + t.label.length * 8.8;
/** Zoveel plek nemen de knoppen linksboven en rechtsboven in */
const CORNER = Theme.pad + 118;

/** De tabbalk van de iPad: zwevend bovenaan, met icoon en naam. Is het scherm te smal, dan staat hij onderaan. */
export function TopTabs({ tabs, path }: { tabs: TabID[]; path: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { roomy, wide } = useRoom();
  const items: Item[] = [...tabs.map((id) => ({ id, ...TAB_ITEMS[id] })), SETTINGS];
  const first = path.split('/')[1] || 'index';
  // Past niet alles, dan alleen de naam van de pagina waar je bent
  const names = roomy && items.reduce((sum, t) => sum + widthOf(t), 10) < width - CORNER * 2;
  // Rechtop schuiven de mappen half achter de balk langs: dan even weg
  const open = useSyncExternalStore(subscribePanel, panelIsOpen);
  const away = open && !wide;
  const shown = useRef(new Animated.Value(1)).current;
  useEffect(() => { Animated.timing(shown, { toValue: away ? 0 : 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(); }, [away, shown]);
  const go = (id: Item['id']) => {
    Haptics.selectionAsync().catch(() => {});
    const to = id === 'index' ? '/' : `/${id}`;
    if (path === to) pressTab(id); else router.navigate(to as '/films');
  };
  return (
    <Animated.View pointerEvents={away ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 0, right: 0, alignItems: 'center', opacity: shown }, roomy ? { top: insets.top + 3 } : { bottom: Math.max(insets.bottom, 12) }]}>
      <Glass style={{ height: 50, padding: 4, flexDirection: 'row', gap: 2 }}>
        {items.map((t) => <Tab key={t.id} item={t} on={first === t.id} named={names || (roomy && first === t.id)} onPress={() => go(t.id)} />)}
      </Glass>
    </Animated.View>
  );
}

function Tab({ item, on, named, onPress }: { item: Item; on: boolean; named: boolean; onPress(): void }) {
  const lit = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.timing(lit, { toValue: on ? 1 : 0, duration: reduceMotion() ? 0 : on ? 280 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [on, lit]);
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={item.label} style={({ pressed }) => ({ height: 42, borderRadius: 21, paddingHorizontal: 19, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.22)', opacity: lit, transform: [{ scale: lit.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }]} />
      <Ionicons name={item.icon as 'film'} size={19} color="#fff" />
      {named ? <View><Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{item.label}</Text></View> : null}
    </Pressable>
  );
}
