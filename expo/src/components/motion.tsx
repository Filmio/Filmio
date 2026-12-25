import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

/** Staat "Verminder beweging" aan in iOS? Dan blijven overgangen rustig. */
let reduced = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduced = v; }).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { reduced = v; });
export const reduceMotion = () => reduced;

/** Wacht tot het toestel even niets te doen heeft: een paar beeldjes op rij zonder vertraging. Een beweging die dan begint, hapert niet. */
export async function smooth(maxWait: number, frames = 6) {
  const began = Date.now();
  let last = began;
  for (let good = 0; good < frames && Date.now() - began < maxWait;) {
    await new Promise(requestAnimationFrame);
    const now = Date.now();
    good = now - last < 30 ? good + 1 : 0;
    last = now;
  }
}

/** Knop, poster of tegel die zacht meeveert als je hem aanraakt. */
export function Bouncy({ children, style, outerStyle, to = 0.95, ...props }: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode; style?: StyleProp<ViewStyle>; outerStyle?: StyleProp<ViewStyle>; to?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (toValue: number, bounciness: number) => Animated.spring(scale, { toValue: reduced ? 1 : toValue, useNativeDriver: true, speed: 38, bounciness }).start();
  return (
    <Pressable {...props} style={outerStyle} onPressIn={(e) => { spring(to, 0); props.onPressIn?.(e); }} onPressOut={(e) => { spring(1, 9); props.onPressOut?.(e); }}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Inhoud die zacht omhoog in beeld komt. Met delay komen blokken na elkaar binnen. */
export function FadeIn({ children, delay = 0, distance = 24, style }: { children: ReactNode; delay?: number; distance?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 500, delay: reduced ? 0 : delay, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [v, delay]);
  const move = useMemo(() => v.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : distance, 0] }), [v, distance]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: move }] }]}>{children}</Animated.View>;
}

/** Menu dat vanuit de knop openveert. Geen doorzichtigheid, want daar kan het glas van iOS niet tegen. */
export function PopIn({ children, style, origin }: { children: ReactNode; style?: StyleProp<ViewStyle>; origin: string }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0.82)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 7 }).start(); }, [v]);
  return <Animated.View style={[style, { transformOrigin: origin, transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

/** Pictogram dat even opspringt als het verandert (hartje, vinkje). */
export function Pop({ children, on }: { children: ReactNode; on: boolean }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduced) return;
    v.setValue(on ? 0.55 : 0.85);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 18 }).start();
  }, [on, v]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}

/** Bolletje onder de slide dat soepel breder en smaller wordt. */
export function Dot({ active }: { active: boolean }) {
  const v = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => { Animated.timing(v, { toValue: active ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [active, v]);
  return <Animated.View style={{ height: 6, borderRadius: 3, width: v.interpolate({ inputRange: [0, 1], outputRange: [6, 18] }), backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: ['rgba(255,255,255,0.32)', 'rgba(255,255,255,1)'] }) }} />;
}
