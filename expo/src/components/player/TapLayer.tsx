import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { reduceMotion } from '@/components/motion';
import { Text } from '@/components/Text';
import { ButtonGlass } from '@/components/ui';
import { SkipIcon } from './Controls';

type Side = -1 | 1;

/** Komt de tweede tik binnen deze tijd, dan is het dubbel tikken */
const DOUBLE = 260;
/** Daarna spoelt elke volgende tik meteen verder, zolang je blijft tikken */
const CHAIN = 700;
/** Zo breed zijn de kanten waar je dubbel kunt tikken; in het midden staat de pauzeknop */
const ZONE = 0.4;

export interface SkipFlashHandle { show(side: Side, total: number, step: number): void }

/** Het pijltje van de knoppen in de speler; bij elke tik draait het een rondje. */
function TurningArrow({ back, step, run }: { back: boolean; step: number; run: number }) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion()) return;
    turn.setValue(0);
    Animated.timing(turn, { toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [run, turn]);
  return <SkipIcon step={step} back={back} size={46} turn={turn} />;
}

/** Glazen ronde knop aan de kant waar je tikt, met eronder hoeveel je al spoelde. Hij groeit en krimpt: glas kan er niet tegen om te vervagen. */
export function SkipFlash({ ref }: { ref: Ref<SkipFlashHandle> }) {
  const { width } = useWindowDimensions();
  const [flash, setFlash] = useState<{ side: Side; total: number; step: number; run: number }>();
  const size = useRef(new Animated.Value(0.6)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  const hiding = useRef<ReturnType<typeof setTimeout>>(undefined);
  const visible = useRef<Side>(undefined);
  useEffect(() => () => clearTimeout(hiding.current), []);
  useImperativeHandle(ref, () => ({
    show: (side, total, step) => {
      clearTimeout(hiding.current);
      setFlash((f) => ({ side, total, step, run: (f?.run ?? 0) + 1 }));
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
        <ButtonGlass style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
          <TurningArrow back={back} step={flash.step} run={flash.run} />
        </ButtonGlass>
        <Text style={{ position: 'absolute', top: 92, left: -30, right: -30, textAlign: 'center', color: '#fff', fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 8 }}>{`${back ? '−' : '+'}${flash.total} s`}</Text>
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
      flash.current?.show(side, total, step);
      onSkip(side * step);
      return;
    }
    waiting.current = { side, timer: setTimeout(() => { waiting.current = undefined; latest.current(); }, DOUBLE) };
  };
  return <Pressable style={StyleSheet.absoluteFill} onPress={(e) => press(e.nativeEvent.pageX)} accessibilityLabel={label} />;
}
