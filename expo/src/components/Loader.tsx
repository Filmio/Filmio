import { useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, View, type ViewStyle } from 'react-native';
import { reduceMotion } from './motion';

const DURATION = 1800;
const STEPS = 12;

/** Drie ringen op dezelfde klok, elk een derde later. Per ring: hoe ver hij is (0 = klein in het midden, 1 = uitgedijd en weg). */
const RINGS = [0, 1, 2].map((ring) => {
  const shift = ring / 3;
  // Hier begint de ring opnieuw: vlak ervoor is hij klaar, precies erop weer klein
  const restart = 1 - shift;
  const points: [number, number][] = [[restart - 0.0001, 1]];
  if (ring) points.push([restart, 0]);
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    if (Math.abs(t - restart) > 0.001) points.push([t, (t + shift) % 1]);
  }
  if (!ring) points.push([1, 1]);
  points.sort((a, b) => a[0] - b[0]);
  // Snel weg uit het midden en rustig uitlopen
  const far = points.map(([, v]) => 1 - (1 - v) ** 2);
  return { inputRange: points.map(([t]) => t), scale: far.map((f) => 0.12 + 0.88 * f), opacity: points.map(([, v]) => 1 - v) };
});

/** Laadicoon van de app: ringen die vanuit het midden uitdijen en vervagen. */
export function Loader({ size = 26, color = '#fff', style }: { size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const time = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(time, { toValue: 1, duration: reduceMotion() ? DURATION * 2 : DURATION, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [time]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Laden" style={[{ alignSelf: 'center', width: size, height: size }, style]}>
      {RINGS.map(({ inputRange, scale, opacity }, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: size < 40 ? 3 : size * 0.055, borderColor: color,
          opacity: time.interpolate({ inputRange, outputRange: opacity }), transform: [{ scale: time.interpolate({ inputRange, outputRange: scale }) }],
        }} />
      ))}
    </View>
  );
}
