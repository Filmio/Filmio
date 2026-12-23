import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PopIn, reduceMotion } from './motion';
import { Glass, type MenuAnchor } from './ui';

const HEAD = 56;
/** Poster: rustige ondergrond. Zender: smal en langwerpig, van puur glas zoals de andere menu's, met de pagina erachter maar licht gedimd */
const LOOKS = {
  calm: { row: 40, tall: 40, pad: 12, width: 284, dim: 0.62, front: 'rgba(46,48,42,0.62)', back: 'rgba(46,48,42,0.35)', left: 24, icon: 28, gap: 12, font: 16, arrow: 17, right: 22 },
  glass: { row: 43, tall: 58, pad: 14, width: 236, dim: 0.25, front: 'transparent', back: 'transparent', left: 24, icon: 24, gap: 11, font: 15.5, arrow: 15, right: 22 },
} as const;
/** Zoveel steekt een kaartje onder het volgende uit */
const PEEK = 11;
/** Langere lijsten (andere bronnen) scrollen binnen het menu */
const MAX_ROWS = 7.5;
interface HoldOption {
  id: string; label: string; icon: ReactNode; checked?: boolean; disabled?: boolean;
  /** Klein en gedimd achter de naam */
  note?: string;
  /** Naam over twee regels */
  tall?: boolean;
  /** Opent dit submenu */
  to?: string;
  onPress?(): void;
}
/** Het eerste menu heet 'main' */
export type HoldLevels = Record<string, { title?: string; icon?: ReactNode; options: HoldOption[] }>;

interface Measurable { measureInWindow(done: (x: number, y: number, width: number, height: number) => void): void }
/** Opent het menu op de plek van wat je ingedrukt houdt. */
export function useHoldMenu(frame: RefObject<Measurable | null>) {
  const [anchor, setAnchor] = useState<MenuAnchor>();
  return {
    anchor,
    close: () => setAnchor(undefined),
    open: () => frame.current?.measureInWindow((x, y, width, height) => {
      if (!width || !height) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setAnchor({ x, y, width, height });
    }),
  };
}

/**
 * Menu als je iets ingedrukt houdt: dat licht op, de rest van de pagina wordt donker.
 * Submenu's liggen als kaartjes over elkaar; tik op de kop om terug te gaan.
 */
export function HoldMenu({ anchor, preview, levels, look = 'calm', shrink, cover, onClose }: {
  anchor: MenuAnchor;
  /** Wat je ingedrukt houdt, boven het donker */
  preview: ReactNode;
  levels: HoldLevels;
  look?: keyof typeof LOOKS;
  /** Iets kleiner in plaats van groter, voor regels over de hele breedte */
  shrink?: number;
  /** Pagina die het menu vervangt, in hetzelfde venster */
  cover?: ReactNode;
  onClose(): void;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [stack, setStack] = useState(['main']);
  const go = (level: string) => { Haptics.selectionAsync().catch(() => {}); setStack((s) => [...s, level]); };
  const lift = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current;
  useEffect(() => { Animated.spring(lift, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start(); }, [lift]);

  const L = LOOKS[look];
  const rowsOf = (l: string) => Math.min(levels[l].options.length, l === 'main' ? 99 : MAX_ROWS);
  const heightOf = (l: string) => rowsOf(l) * L.row + (l === 'main' ? levels[l].options.filter((o) => o.tall).length * (L.tall - L.row) : 0) + L.pad * 2 + (levels[l].title ? HEAD : 0);
  const grow = shrink ?? Math.min(1.1, (screenW - 16) / anchor.width);
  const extra = anchor.height * (Math.max(1, grow) - 1) / 2;
  const tallest = Math.max(...stack.map((l, i) => heightOf(l) + i * PEEK));
  const topSpace = anchor.y - extra - 12 - insets.top - 8;
  const above = topSpace >= heightOf('main') || topSpace >= screenH - insets.bottom - (anchor.y + anchor.height + extra + 12);
  // Boven de poster hangt het menu aan zijn onderkant, eronder aan zijn bovenkant; nooit buiten beeld
  const bottomEdge = Math.max(anchor.y - extra - 12, insets.top + 8 + tallest);
  const topEdge = Math.min(anchor.y + anchor.height + extra + 12, screenH - insets.bottom - 8 - tallest);
  const left = Math.max(16, Math.min(anchor.x, screenW - L.width - 16));
  const place = (level: string, i: number) => {
    const h = heightOf(level);
    return { height: h, top: above ? bottomEdge - i * PEEK - h : topEdge + i * PEEK };
  };
  const originX = Math.round(Math.max(0, Math.min(L.width, anchor.x + anchor.width / 2 - left)));
  // De poster schuift iets opzij als hij anders buiten beeld groeit
  const side = anchor.width * (Math.max(1, grow) - 1) / 2;
  const nudge = shrink ? 0 : Math.max(0, 8 - (anchor.x - side)) - Math.max(0, anchor.x + anchor.width + side - (screenW - 8));

  return (
    <Modal visible transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      {cover ?? (<>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${L.dim})` }]} onPress={onClose} accessibilityLabel="Sluiten" />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height,
        transform: [{ translateX: lift.interpolate({ inputRange: [0, 1], outputRange: [0, nudge] }) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, grow] }) }] }}>{preview}</Animated.View>
      {stack.map((level, i) => {
        const front = i === stack.length - 1;
        const { title, icon: head, options } = levels[level];
        const inset = (stack.length - 1 - i) * 9;
        const spot = place(level, i);
        return (
          <PopIn key={level} origin={`${originX}px ${above ? '100%' : '0%'}`} style={{ position: 'absolute', left: left + inset, width: L.width - inset * 2, ...spot }}>
            <Glass radius={32} style={{ flex: 1, paddingVertical: L.pad }}>
              {/* Onder posters donkerder, zodat de tekst op elke poster leesbaar blijft */}
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: front ? L.front : L.back }]} />
              {front ? (
                <>
                  {title ? (
                    <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); setStack((s) => s.slice(0, -1)); }} accessibilityRole="button" accessibilityLabel={`${title}, terug`} style={{ height: HEAD - 8, marginBottom: 8, marginHorizontal: 22, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)', paddingBottom: 6 }}>
                      <View style={{ width: 36 }}>{head}</View>
                      <Text style={{ flex: 1, color: '#fff', fontSize: 16.5, fontWeight: '700' }}>{title}</Text>
                      <Ionicons name="chevron-down" size={18} color="#fff" />
                    </Pressable>
                  ) : null}
                  <ScrollView scrollEnabled={options.length > rowsOf(level)} showsVerticalScrollIndicator={false}>
                  {options.map((o) => (
                    <Pressable key={o.id} disabled={o.disabled} onPress={() => (o.to ? go(o.to) : o.onPress?.())} accessibilityRole="button" accessibilityState={{ disabled: !!o.disabled, ...(o.checked !== undefined ? { checked: o.checked } : {}) }} accessibilityLabel={o.label}
                      style={({ pressed }) => ({ height: o.tall ? L.tall : L.row, flexDirection: 'row', alignItems: 'center', paddingLeft: title ? 14 : L.left, paddingRight: L.right, opacity: o.disabled ? 0.35 : 1, backgroundColor: pressed ? 'rgba(255,255,255,0.09)' : 'transparent' })}>
                      {title ? <View style={{ width: 24 }}>{o.checked ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}</View> : null}
                      <View style={{ width: L.icon, alignItems: 'center', marginRight: L.gap }}>{o.icon}</View>
                      <Text numberOfLines={o.tall ? 2 : 1} style={{ flex: 1, color: '#fff', fontSize: L.font }}>{o.label}</Text>
                      {o.note ? <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13, marginLeft: 8, maxWidth: 90 }}>{o.note}</Text> : null}
                      {o.to ? <Ionicons name="chevron-forward" size={L.arrow} color="#fff" /> : null}
                    </Pressable>
                  ))}
                  </ScrollView>
                </>
              ) : null}
            </Glass>
          </PopIn>
        );
      })}
      </>)}
    </Modal>
  );
}
