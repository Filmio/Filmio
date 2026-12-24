import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { reduceMotion } from '@/components/motion';
import { Text } from '@/components/Text';
import { SkipIcon } from './Controls';

type Side = -1 | 1;

/** Komt de tweede tik binnen deze tijd, dan is het dubbel tikken */
const DOUBLE = 260;
/** Daarna spoelt elke volgende tik meteen verder, zolang je blijft tikken */
const CHAIN = 700;
/** Zo breed zijn de kanten waar je dubbel kunt tikken; in het midden staat de pauzeknop */
const ZONE = 0.4;

export interface SkipFlashHandle { show(side: Side, step: number, total: number): void }

/** Laat aan de kant waar je tikt even zien hoeveel je spoelt. */
export function SkipFlash({ ref }: { ref: Ref<SkipFlashHandle> }) {
  const { width } = useWindowDimensions();
  const [flash, setFlash] = useState<{ side: Side; step: number; total: number }>();
  const shown = useRef(new Animated.Value(0)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  useImperativeHandle(ref, () => ({
    show: (side, step, total) => {
      setFlash({ side, step, total });
      shown.stopAnimation();
      Animated.sequence([
        Animated.timing(shown, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.delay(CHAIN - 150),
        Animated.timing(shown, { toValue: 0, duration: 240, useNativeDriver: true }),
      ]).start();
      if (reduceMotion()) return;
      nudge.setValue(0);
      Animated.sequence([
        Animated.timing(nudge, { toValue: side, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(nudge, { toValue: 0, damping: 14, stiffness: 180, mass: 0.7, useNativeDriver: true }),
      ]).start();
    },
  }), [shown, nudge]);
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, width: width * ZONE, alignItems: 'center', justifyContent: 'center', opacity: shown }, flash?.side === 1 ? { right: 0 } : { left: 0 }]}>
      {flash ? (
        <Animated.View style={{ alignItems: 'center', transform: [{ translateX: nudge.interpolate({ inputRange: [-1, 1], outputRange: [-14, 14] }) }] }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}><SkipIcon step={flash.step} back={flash.side === -1} size={48} /></View>
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 8, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 }}>{flash.total} seconden</Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** Het beeld zelf. Eén tik toont of verbergt de bediening; dubbel tikken links spoelt terug en rechts vooruit, net als de knoppen. */
export function TapLayer({ label, back, forward, flash, onTap, onSkip }: {
  label: string; /** Seconden per keer; undefined = kan nu niet */ back?: number; forward?: number; flash: RefObject<SkipFlashHandle | null>; onTap(): void; onSkip(seconds: number): void;
}) {
  const { width } = useWindowDimensions();
  const latest = useRef(onTap);
  latest.current = onTap;
  const waiting = useRef<{ side: Side; timer: ReturnType<typeof setTimeout> }>(undefined);
  const chain = useRef<{ side: Side; total: number; at: number }>(undefined);
  useEffect(() => () => clearTimeout(waiting.current?.timer), []);

  const press = (x: number) => {
    const side: Side | undefined = x < width * ZONE ? -1 : x > width * (1 - ZONE) ? 1 : undefined;
    const step = side === -1 ? back : side === 1 ? forward : undefined;
    const first = waiting.current;
    clearTimeout(first?.timer);
    waiting.current = undefined;
    const going = chain.current && chain.current.side === side && Date.now() - chain.current.at < CHAIN ? chain.current : undefined;
    // Aan het begin of bij live: verder spoelen kan niet meer, maar doortikken moet de bediening niet laten knipperen
    if (!side || !step) { if (going) going.at = Date.now(); else latest.current(); return; }
    if (going || first?.side === side) {
      const total = (going?.total ?? 0) + step;
      chain.current = { side, total, at: Date.now() };
      flash.current?.show(side, step, total);
      onSkip(side * step);
      return;
    }
    waiting.current = { side, timer: setTimeout(() => { waiting.current = undefined; latest.current(); }, DOUBLE) };
  };
  return <Pressable style={StyleSheet.absoluteFill} onPress={(e) => press(e.nativeEvent.pageX)} accessibilityLabel={label} />;
}
