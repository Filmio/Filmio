import { useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { reduceMotion } from './motion';

const TURN = 900;

/** Laadicoon van de app: een dunne ring met een draaiend lichter boogje. */
export function Loader({ size = 24, color = '#fff', style }: { size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: reduceMotion() ? TURN * 2 : TURN, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const ring: ViewStyle = { ...StyleSheet.absoluteFill, borderRadius: size / 2, borderWidth: size < 60 ? 2.5 : 3 };
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Laden" style={[{ alignSelf: 'center', width: size, height: size }, style]}>
      <View style={[ring, { borderColor: color, opacity: 0.22 }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
        <View style={[ring, { borderColor: 'transparent', borderTopColor: color, opacity: 0.85 }]} />
        <View style={[ring, { borderColor: 'transparent', borderRightColor: color, opacity: 0.45 }]} />
      </Animated.View>
    </View>
  );
}
