import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reduceMotion } from '@/components/motion';
import { Text } from '@/components/Text';

export interface PauseInfo { logoURL?: string; /** Jaar, genre en duur, of seizoen en aflevering */ line?: string; plot?: string }

const left = (seconds: number) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours ? `nog ${hours} u${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `nog ${minutes} min`;
};

/** Staat een film of aflevering een poosje op pauze, dan wordt het beeld donker met links het logo en waar het over gaat. */
export function PauseScreen({ show, paused, title, load, remaining, landscape }: {
  show: boolean; /** Op pauze: alvast ophalen, zodat alles er staat als het scherm verschijnt */ paused: boolean; title: string; load(): Promise<PauseInfo>; /** Seconden */ remaining: number; landscape: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState<PauseInfo>();
  const [noLogo, setNoLogo] = useState(false);
  const asked = useRef(false);
  useEffect(() => {
    if (!paused || asked.current) return;
    asked.current = true;
    load().then((next) => { setInfo(next); if (next.logoURL) Image.prefetch(next.logoURL).catch(() => {}); }).catch(() => { asked.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  // Rustig opkomen, en bij hervatten meteen weg
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(shown, { toValue: show ? 1 : 0, duration: show ? 900 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [show, shown]);
  const translateY = shown.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion() ? 0 : 18, 0] });
  const logo = noLogo ? undefined : info?.logoURL;

  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden={!show} importantForAccessibility={show ? 'auto' : 'no-hide-descendants'} style={[StyleSheet.absoluteFill, { opacity: shown }]}>
      {landscape
        ? <LinearGradient colors={['rgba(0,0,0,0.88)', 'rgba(0,0,0,0.66)', 'rgba(0,0,0,0.25)']} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        : <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.92)']} locations={[0, 0.45, 0.8]} style={StyleSheet.absoluteFill} />}
      <Animated.View style={{ position: 'absolute', left: insets.left + 28, right: landscape ? '46%' : insets.right + 28, bottom: insets.bottom + (landscape ? 26 : 40), gap: 12, transform: [{ translateY }] }}>
        {logo ? <Image source={logo} onError={() => setNoLogo(true)} accessibilityLabel={title} style={{ width: 280, maxWidth: '100%', height: 100, marginBottom: 2 }} contentFit="contain" contentPosition="left bottom" />
          : <Text numberOfLines={2} style={{ color: '#fff', fontSize: 34, lineHeight: 39, fontWeight: '800' }}>{title}</Text>}
        {info?.line ? <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '600' }}>{info.line}</Text> : null}
        {info?.plot ? <Text numberOfLines={landscape ? 5 : 8} style={{ color: 'rgba(255,255,255,0.9)', fontSize: 15.5, lineHeight: 22 }}>{info.plot}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Ionicons name="pause" size={14} color="rgba(255,255,255,0.8)" />
          <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 13, fontWeight: '600' }}>{`Gepauzeerd · ${left(remaining)}`}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
