import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { reduceMotion } from './motion';
import { Glass, type MenuAnchor } from './ui';

export const MENU_ROW = 44;
const PAD = 9;

/** Regel in zo'n menu */
export function MorphRow({ icon, label, onPress, checked, chevron, indent }: { icon: ReactNode; label: string; onPress(): void; checked?: boolean; chevron?: keyof typeof Ionicons.glyphMap; indent?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={checked === undefined ? undefined : { selected: checked }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: indent ? 34 : 22, paddingRight: chevron || checked ? 20 : 12, height: MENU_ROW, backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : 'transparent' })}>
      <View style={{ width: 25, alignItems: 'center' }}>{icon}</View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: '#fff', fontSize: 15.5, flex: 1 }}>{label}</Text>
      {checked ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}
      {chevron ? <Ionicons name={chevron} size={16} color="#fff" /> : null}
    </Pressable>
  );
}

/**
 * Glazen knop rechtsboven die uitgroeit tot een menu. Wat erop staat verdwijnt zolang het menu open is; bij sluiten krimpt het weer terug.
 */
export function MorphBar({ width, height, menuWidth = 250, rows, face, children, onClosed }: {
  width: number; height: number; menuWidth?: number;
  /** Inhoud van het menu en hoe hoog die is */
  rows(close: (then?: () => void) => void): { height: number; content: ReactNode };
  /** Wat er op de knop staat, als plaatje tijdens de overgang */
  face: ReactNode;
  /** De knoppen zelf */
  children(open: () => void): ReactNode;
  onClosed?(): void;
}) {
  const { height: screenH } = useWindowDimensions();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bar = useRef<any>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  /** Het menu staat er: dan kan de knop eronder weg zonder flits */
  const [over, setOver] = useState(false);
  const v = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  const open = () => bar.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
    if (!w) return;
    Haptics.selectionAsync().catch(() => {});
    closing.current = false;
    v.setValue(0);
    setAnchor({ x, y, width: w, height: h });
  });
  const grow = () => {
    setOver(true);
    // Breedte en hoogte veranderen echt mee, zodat het glas niet vervormt; dat kan alleen zonder native driver
    Animated.spring(v, { toValue: 1, useNativeDriver: false, speed: reduceMotion() ? 1000 : 17, bounciness: reduceMotion() ? 0 : 5 }).start();
  };
  const close = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(v, { toValue: 0, duration: reduceMotion() ? 0 : 240, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: false }).start(() => {
      setOver(false);
      setTimeout(() => { setAnchor(undefined); onClosed?.(); if (then) setTimeout(then, 60); }, 40);
    });
  };

  const { height: inner, content } = rows(close);
  const full = inner + PAD * 2;
  const tall = anchor ? Math.min(full, screenH - anchor.y - 120) : full;
  // Klapt er in het menu iets open, dan groeit het rustig mee
  const size = useRef(new Animated.Value(tall)).current;
  useEffect(() => {
    if (!anchor) size.setValue(tall); else Animated.spring(size, { toValue: tall, useNativeDriver: false, speed: 20, bounciness: 3 }).start();
  }, [tall, anchor, size]);
  const between = (from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View ref={bar} collapsable={false} style={{ width, height }}>
      {over ? null : <Glass style={{ width, height }}>{children(open)}</Glass>}
      <Modal visible={!!anchor} transparent animationType="none" onShow={grow} onRequestClose={() => close()}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Sluiten" />
        {anchor ? (
          <Animated.View style={{ position: 'absolute', top: anchor.y, left: between(anchor.x, anchor.x + width - menuWidth), width: between(width, menuWidth), height: Animated.add(between(height, 0), Animated.multiply(v, size)) }}>
            <Glass clear radius={34} style={{ flex: 1 }}>
              {/* Iets donkerder, zodat de tekst ook boven een witte knop leesbaar blijft */}
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.3)', opacity: v }]} />
              {/* Wat er op de knop stond, verdwijnt meteen; het menu komt erna */}
              <Animated.View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, width, height, opacity: v.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' }) }}>{face}</Animated.View>
              <Animated.View style={{ position: 'absolute', right: 0, top: 0, width: menuWidth, height: tall, paddingVertical: PAD, opacity: v.interpolate({ inputRange: [0.35, 0.85], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
                <ScrollView scrollEnabled={tall < full} showsVerticalScrollIndicator={false}>{content}</ScrollView>
              </Animated.View>
            </Glass>
          </Animated.View>
        ) : null}
      </Modal>
    </View>
  );
}
