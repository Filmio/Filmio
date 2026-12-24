import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, View, type ViewStyle } from 'react-native';
import { reduceMotion } from './motion';

const STEPS = 12;
const inputRange = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);

/** Laat lege vakjes rustig lichter en donkerder worden zolang er iets geladen wordt. */
export function Breathe({ turn = 0, style, children }: { /** Plaats in de lijst: elke regel ademt iets later dan die erboven */ turn?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const time = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(time, { toValue: 1, duration: reduceMotion() ? 3200 : 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [time]);
  const opacity = time.interpolate({ inputRange, outputRange: inputRange.map((t) => 0.65 - 0.35 * Math.cos((t - turn * 0.16) * 2 * Math.PI)) });
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

/** Leeg vakje op de plek waar straks tekst of een knop komt. */
export function Blank({ width, height }: { width: number; height: number }) {
  return <View style={{ width, height, borderRadius: Math.min(height / 2, width === height ? 99 : 7), backgroundColor: 'rgba(255,255,255,0.18)' }} />;
}
