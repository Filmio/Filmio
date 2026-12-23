import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { type Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FolderButton, FolderPanel, type PanelButton, PICK_DELAY, slidePanel, SlidingPanel, useClosedAfterLeaving } from '@/components/FolderPanel';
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
    slidePanel(progress, next);
    setOpen(next);
  }, [progress]);
  const close = useCallback(() => toggle(false), [toggle]);
  useClosedAfterLeaving(kind === 'movie' ? 'films' : 'series', open, progress, setOpen);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <SlidingPanel open={open} width={width} progress={progress} onClose={close}>
        <DrawerFolders kind={kind} onFixed={onFixed} />
      </SlidingPanel>
      <View style={{ position: 'absolute', top: insets.top + 5, left: Theme.pad }}>
        <FolderButton open={open} onPress={() => { Haptics.selectionAsync().catch(() => {}); toggle(!open); }} />
      </View>
    </View>
  );
});

/** Weet niet of de balk open is, zodat de lijst bij openen en sluiten niet opnieuw wordt opgebouwd. */
const DrawerFolders = memo(function DrawerFolders({ kind, onFixed }: { kind: 'movie' | 'series'; onFixed(id: FixedFolder): void }) {
  const groups = useMediaGroups(kind, useLibrary());
  const { fixed, unit } = KINDS[kind];
  const [picked, setPicked] = useState('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const select = useCallback((id: string) => {
    Haptics.selectionAsync().catch(() => {});
    timers.current.forEach(clearTimeout);
    // Eerst licht je keuze op, dan vloeit de pagina eroverheen. De balk blijft zolang staan: één beweging tegelijk
    setPicked(id);
    timers.current = [
      setTimeout(() => {
        if (KINDS[kind].fixed.some((b) => b.key === id)) onFixed(id as FixedFolder);
        else router.push({ pathname: '/browse', params: { kind, folder: id } });
      }, PICK_DELAY),
      setTimeout(() => setPicked(''), PICK_DELAY + 700),
    ];
  }, [kind, onFixed]);
  const move = useCallback(() => { setTimeout(() => router.push({ pathname: '/edit-content', params: { tab: kind } }), 300); }, [kind]);
  return <FolderPanel groups={groups} fixed={fixed} unit={unit} selected={picked} onSelect={select} onMove={move} />;
});
