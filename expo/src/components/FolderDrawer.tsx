import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FolderButton, FolderPanel, type PanelButton } from '@/components/FolderPanel';
import { reduceMotion } from '@/components/motion';
import { Theme } from '@/components/theme';
import { useMediaGroups } from '@/lib/live';
import { useLibrary } from '@/state/AppState';

export type FixedFolder = 'all' | 'continue' | 'trending' | 'favorites';
const buttons = (all: string): PanelButton[] => [
  { key: 'all', name: all, icon: 'grid' }, { key: 'continue', name: 'Verder kijken', icon: 'time' },
  { key: 'trending', name: 'Trending', icon: 'flame' }, { key: 'favorites', name: 'Favorieten', icon: 'heart' },
];
const KINDS = {
  movie: { fixed: buttons('Alle films'), unit: ['film', 'films'] },
  series: { fixed: buttons('Alle series'), unit: ['serie', 'series'] },
} as const;

/**
 * Knop met drie streepjes en de balk met mappen. Houdt zelf bij of het open is: zo hoeft de pagina eronder
 * (slideshow en alle rijen) niet mee te rekenen en schuift de balk soepel.
 */
export const FolderDrawerHost = memo(function FolderDrawerHost({ kind, width, progress, onFixed }: { kind: 'movie' | 'series'; width: number; progress: Animated.Value; onFixed(id: FixedFolder): void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const toggle = useCallback((next: boolean) => {
    // De telefoon beweegt de balk zelf; de app hoeft ondertussen niets uit te rekenen
    Animated.timing(progress, { toValue: next ? 1 : 0, duration: reduceMotion() ? 0 : next ? 340 : 300, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start();
    setOpen(next);
  }, [progress]);
  const close = useCallback(() => toggle(false), [toggle]);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {open ? <Pressable style={[StyleSheet.absoluteFill, { left: width }]} onPress={close} accessibilityLabel="Mappen sluiten" /> : null}
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={{ position: 'absolute', top: insets.top + 58, bottom: 0, left: 0, width, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }}>
        <DrawerFolders kind={kind} onFixed={onFixed} onClose={close} />
      </Animated.View>
      <View style={{ position: 'absolute', top: insets.top + 5, left: Theme.pad }}>
        <FolderButton open={open} onPress={() => { Haptics.selectionAsync().catch(() => {}); toggle(!open); }} />
      </View>
    </View>
  );
});

/** Weet niet of de balk open is, zodat de lijst bij openen en sluiten niet opnieuw wordt opgebouwd. */
const DrawerFolders = memo(function DrawerFolders({ kind, onFixed, onClose }: { kind: 'movie' | 'series'; onFixed(id: FixedFolder): void; onClose(): void }) {
  const groups = useMediaGroups(kind, useLibrary());
  const { fixed, unit } = KINDS[kind];
  const [picked, setPicked] = useState('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const select = useCallback((id: string) => {
    Haptics.selectionAsync().catch(() => {});
    timers.current.forEach(clearTimeout);
    // Eerst komt je keuze wit op, dan schuift de balk dicht en opent de pagina
    setPicked(id);
    timers.current = [
      setTimeout(() => {
        onClose();
        if (KINDS[kind].fixed.some((b) => b.key === id)) onFixed(id as FixedFolder);
        else router.push({ pathname: '/browse', params: { kind, folder: id } });
      }, 150),
      setTimeout(() => setPicked(''), 800),
    ];
  }, [kind, onFixed, onClose]);
  const move = useCallback(() => { setTimeout(() => router.push({ pathname: '/edit-content', params: { tab: kind } }), 300); }, [kind]);
  return <FolderPanel groups={groups} fixed={fixed} unit={unit} selected={picked} onSelect={select} onMove={move} />;
});
