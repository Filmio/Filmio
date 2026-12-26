import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PopIn } from '@/components/motion';
import { Glass, type MenuAnchor } from '@/components/ui';

export type MCI = keyof typeof MaterialCommunityIcons.glyphMap;
export interface MenuItem {
  key: string;
  label: string;
  icon?: MCI;
  /** Klein en gedimd achter de naam */
  note?: string;
  noteIcon?: MCI;
  checked?: boolean;
  /** Gedimd: nu niet te gebruiken (met onPress volgt dan een uitleg) */
  dimmed?: boolean;
  onPress?(): void;
  /** Kopje boven een groep regels */
  heading?: boolean;
  /** Breder menu: er staat veel achter de namen */
  wide?: boolean;
  /** Menu open laten na het tikken (aan/uit-knoppen) */
  stay?: boolean;
  items?: MenuItem[];
  /** Het onderdeel wordt geopend: nu pas ophalen wat erin staat */
  onOpen?(): void;
}

const ROW = 36;
const WIDTH = 244;
const WIDE = 330;

function Panel({ items, title, icon, top, onBack, onOpen, onDone, style, dim, wide }: {
  items: MenuItem[]; title?: string; icon?: MCI; top: number; onBack?(): void; onOpen(key: string): void; onDone(): void; style: object; dim?: boolean; wide?: boolean;
}) {
  const checks = items.some((i) => i.checked !== undefined);
  const icons = items.some((i) => i.icon);
  // Heeft geen enkele regel allebei, dan staan het vinkje en het icoon op dezelfde plek
  const shared = checks && icons && !items.some((i) => i.icon && i.checked !== undefined);
  const height = items.length * ROW;
  const max = top - (title ? 48 : 0) - 16;
  // Lange lijst: meteen bij de gekozen regel beginnen, behalve als er bovenaan iets te openen is
  const chosen = items.findIndex((i) => i.checked);
  const [start] = useState(() => (height > max && chosen > 3 && !items[0].items ? Math.min(height - max, (chosen - 2) * ROW) : 0));
  return (
    <PopIn origin={'top' in style ? '20% 0%' : '100% 100%'} style={[{ position: 'absolute' }, style]}>
      <Glass radius={28} style={{ paddingVertical: 8 }}>
        {title ? (
          <Pressable onPress={onBack} accessibilityLabel={`${title}, terug`} style={{ height: 42, flexDirection: 'row', alignItems: 'center', gap: 11, marginHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.22)', marginBottom: 4 }}>
            {icon ? <MaterialCommunityIcons name={icon} size={20} color="#fff" /> : null}
            <Text style={{ flex: 1, color: '#fff', fontSize: 15, fontWeight: '700' }}>{title}</Text>
            <Ionicons name="chevron-down" size={16} color="#fff" />
          </Pressable>
        ) : null}
        <ScrollView contentOffset={{ x: 0, y: start }} style={{ height: Math.min(height, max) }} scrollEnabled={height > max} showsVerticalScrollIndicator={false}>
          {items.map((i) => i.heading ? (
            <View key={i.key} accessibilityRole="header" style={{ height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 6 }}>
              <View style={{ width: 29 }}>{i.icon ? <MaterialCommunityIcons name={i.icon} size={17} color="rgba(255,255,255,0.55)" /> : null}</View>
              <Text numberOfLines={1} style={{ flex: 1, color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: '600' }}>{i.label}</Text>
            </View>
          ) : (
            <Pressable key={i.key} disabled={dim} accessibilityRole="button" accessibilityState={{ checked: i.checked, disabled: i.dimmed }}
              onPress={() => { if (i.items) onOpen(i.key); else { i.onPress?.(); if (!i.stay) onDone(); } }}
              style={({ pressed }) => ({ height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, opacity: dim ? 0.45 : i.dimmed ? 0.35 : 1, backgroundColor: pressed ? 'rgba(255,255,255,0.1)' : 'transparent' })}>
              {checks && !(shared && i.icon) ? <View style={{ width: shared ? 29 : 24 }}>{i.checked ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}</View> : null}
              {icons && (!shared || i.icon) ? <View style={{ width: 29 }}>{i.icon ? <MaterialCommunityIcons name={i.icon} size={17} color="#fff" /> : null}</View> : null}
              <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 14.5 }}>{i.label}</Text>
              {i.note ? <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12.5, marginLeft: 8, maxWidth: wide ? 175 : 90 }}>{i.note}</Text> : null}
              {i.noteIcon ? <MaterialCommunityIcons name={i.noteIcon} size={14} color="rgba(255,255,255,0.55)" style={{ marginLeft: 4 }} /> : null}
              {i.items ? <Ionicons name="chevron-forward" size={15} color="rgba(255,255,255,0.8)" /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </Glass>
    </PopIn>
  );
}

/** Glazen menu in de speler. Een regel met een pijltje opent een tweede menu over het eerste heen. */
export function PlayerMenu({ items, anchor, onClose }: { items: MenuItem[]; anchor: MenuAnchor; onClose(): void }) {
  const [path, setPath] = useState<string[]>([]);
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  // Ook bij een knop aan de linkerkant (Chromecast) helemaal in beeld blijven
  const rightOf = (w: number) => Math.min(screenW - insets.left - 12 - w, Math.max(insets.right + 12, screenW - anchor.x - anchor.width - 40));
  // Past het menu niet boven de knop (liggend), dan lager laten beginnen
  const bottom = Math.max(16, Math.min(screenH - anchor.y - anchor.height, screenH - Math.max(insets.top, 16) - (Math.min(items.length, screenH < 500 ? 8.5 : items.length) * ROW + 16)));
  // Nooit tot tegen de bovenrand; liggend blijft het menu lager, zodat het beeld zichtbaar blijft
  const edge = Math.max(insets.top, 16);
  const top = Math.min(screenH - bottom - edge, screenH < 500 ? 8 * ROW + ROW / 2 + 16 : screenH);
  // Knop bovenin (Chromecast): het menu eronder, zodat de knop zelf vrij blijft
  const below = anchor.y < 140 ? anchor.y + anchor.height + 12 : undefined;
  const place = (lift: number, w = WIDTH) => (below === undefined ? { right: rightOf(w), bottom: bottom + lift } : { left: Math.max(insets.left + 12, Math.min(anchor.x - 60, screenW - insets.right - 12 - w)), top: below + lift });
  const room = below === undefined ? top : screenH - below - Math.max(insets.bottom, 16);
  // Het geopende onderdeel steeds opnieuw opzoeken, zodat vinkjes kloppen
  let open: MenuItem | undefined;
  let list = items;
  for (const key of path) { open = list.find((i) => i.key === key); list = open?.items ?? []; }
  const go = (key: string) => { list.find((i) => i.key === key)?.onOpen?.(); setPath((p) => [...p, key]); };
  const width = open?.wide ? Math.min(WIDE, screenW - insets.left - insets.right - 24) : WIDTH;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Menu sluiten" />
      <Panel items={items} top={room} onOpen={go} onDone={onClose} dim={!!open} style={{ ...place(0), width: 232 }} />
      {open ? <Panel key={path.join('/')} items={list} title={open.label} icon={open.icon} top={room - 12} onBack={() => setPath((p) => p.slice(0, -1))} onOpen={go} onDone={onClose} wide={open.wide} style={{ ...place(12, width), width }} /> : null}
    </View>
  );
}
