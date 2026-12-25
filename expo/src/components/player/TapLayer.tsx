import Ionicons from '@expo/vector-icons/Ionicons';
import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { reduceMotion } from '@/components/motion';
import { Text } from '@/components/Text';
import { Glass } from '@/components/ui';

type Side = -1 | 1;

/** Komt de tweede tik binnen deze tijd, dan is het dubbel tikken */
const DOUBLE = 260;
/** Daarna spoelt elke volgende tik meteen verder, zolang je blijft tikken */
const CHAIN = 700;
/** Zo breed zijn de kanten waar je dubbel kunt tikken; in het midden staat de pauzeknop */
const ZONE = 0.4;

export interface SkipFlashHandle { show(side: Side, total: number): void }

/** Drie pijltjes die na elkaar oplichten, in de richting waarin je spoelt. */
function Arrows({ back, run }: { back: boolean; run: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion()) { v.setValue(1); return; }
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 480, easing: Easing.linear, useNativeDriver: true }).start();
  }, [run, v]);
  return (
    <View style={{ flexDirection: 'row' }}>
      {[0, 1, 2].map((i) => {
        const at = (back ? 2 - i : i) * 0.22;
        return (
          <Animated.View key={i} style={{ marginLeft: i ? -13 : 0, opacity: v.interpolate({ inputRange: [at, at + 0.22, at + 0.5, 1.01], outputRange: [0.25, 1, 0.75, 0.75], extrapolate: 'clamp' }) }}>
            <Ionicons name={back ? 'chevron-back' : 'chevron-forward'} size={23} color="#fff" />
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Glazen pil aan de kant waar je tikt, met hoeveel je spoelt. Hij groeit en krimpt: glas kan er niet tegen om te vervagen. */
export function SkipFlash({ ref }: { ref: Ref<SkipFlashHandle> }) {
  const { width } = useWindowDimensions();
  const [flash, setFlash] = useState<{ side: Side; total: number; run: number }>();
  const size = useRef(new Animated.Value(0.6)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  const hiding = useRef<ReturnType<typeof setTimeout>>(undefined);
  const visible = useRef<Side>(undefined);
  useEffect(() => () => clearTimeout(hiding.current), []);
  useImperativeHandle(ref, () => ({
    show: (side, total) => {
      clearTimeout(hiding.current);
      setFlash((f) => ({ side, total, run: (f?.run ?? 0) + 1 }));
      size.stopAnimation();
      const calm = reduceMotion();
      if (visible.current !== side) size.setValue(calm ? 1 : 0.6);
      visible.current = side;
      if (!calm) {
        Animated.spring(size, { toValue: 1, useNativeDriver: true, speed: 26, bounciness: 9 }).start();
        nudge.setValue(0);
        Animated.sequence([
          Animated.timing(nudge, { toValue: side, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.spring(nudge, { toValue: 0, damping: 14, stiffness: 180, mass: 0.7, useNativeDriver: true }),
        ]).start();
      }
      hiding.current = setTimeout(() => {
        const gone = () => { visible.current = undefined; setFlash(undefined); };
        if (calm) gone();
        else Animated.timing(size, { toValue: 0.01, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished) gone(); });
      }, CHAIN);
    },
  }), [size, nudge]);
  if (!flash) return null;
  const back = flash.side === -1;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, width: width * ZONE, alignItems: 'center', justifyContent: 'center' }, back ? { left: 0 } : { right: 0 }]}>
      <Animated.View style={{ transform: [{ translateX: nudge.interpolate({ inputRange: [-1, 1], outputRange: [-12, 12] }) }, { scale: size }] }}>
        <Glass style={{ height: 54, paddingHorizontal: 20, flexDirection: back ? 'row' : 'row-reverse', alignItems: 'center', gap: 12 }}>
          <Arrows back={back} run={flash.run} />
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{`${flash.total} s`}</Text>
        </Glass>
      </Animated.View>
    </View>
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
      flash.current?.show(side, total);
      onSkip(side * step);
      return;
    }
    waiting.current = { side, timer: setTimeout(() => { waiting.current = undefined; latest.current(); }, DOUBLE) };
  };
  return <Pressable style={StyleSheet.absoluteFill} onPress={(e) => press(e.nativeEvent.pageX)} accessibilityLabel={label} />;
}
