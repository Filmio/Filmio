import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';

export interface BlackoutHandle { /** Klaar zodra het beeld helemaal donker is */ close(): Promise<void>; /** true = het beeld is weer helemaal te zien */ open(): Promise<boolean> }

/** Zo lang duurt het donker worden, in ms */
export const CLOSING = 380;
const OPENING = 700;
/** Duurt het laden langer dan dit, dan komt het laadicoon erbij */
const PATIENCE = 2500;

/** Zwart over het beeld, onder de bediening: het beeld gaat rustig weg en komt terug zodra het nieuwe er is. */
export function Blackout({ ref, line, title, waiting, quiet }: {
  ref: Ref<BlackoutHandle>; /** Bv. "S1: E3" */ line?: string; title?: string; /** Het nieuwe beeld is er nog niet */ waiting: boolean; /** Titel weg: de bediening staat in beeld */ quiet: boolean;
}) {
  const dark = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  useImperativeHandle(ref, () => ({
    close: () => new Promise((done) => {
      text.setValue(0);
      Animated.timing(dark, { toValue: 1, duration: CLOSING, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
        Animated.timing(text, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        done();
      });
    }),
    open: () => new Promise((done) => {
      Animated.timing(text, { toValue: 0, duration: 350, useNativeDriver: true }).start();
      Animated.timing(dark, { toValue: 0, duration: OPENING, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => done(finished));
    }),
  }), [dark, text]);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!waiting) return;
    const t = setTimeout(() => setLate(true), PATIENCE);
    return () => clearTimeout(t);
  }, [waiting]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: dark, alignItems: 'center', justifyContent: 'center' }]}>
      {!quiet && title ? (
        <Animated.View accessibilityLiveRegion="polite" style={{ alignItems: 'center', paddingHorizontal: 40, opacity: text, transform: [{ scale: text.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
          {line ? <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 16, fontWeight: '500' }}>{line}</Text> : null}
          <Text numberOfLines={2} style={{ color: '#fff', fontSize: 28, fontWeight: '800', textAlign: 'center', marginTop: 3 }}>{title}</Text>
        </Animated.View>
      ) : null}
      {late && !quiet ? <View style={title ? { position: 'absolute', top: '50%', marginTop: 62 } : undefined}><Loader size={title ? 30 : 42} /></View> : null}
    </Animated.View>
  );
}
