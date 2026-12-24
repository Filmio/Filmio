import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { getActiveTab, subscribeTab } from '@/lib/activeTab';
import { FadeIn, reduceMotion } from './motion';
import { profileArriving } from './ProfileIntro';

/**
 * Binnenkomst van een tabblad: de kop staat meteen stil in beeld, de inhoud verschijnt en schuift zacht omhoog.
 * Er loopt per tabblad één klok van 0 tot TOTAL milliseconden; elk blok volgt daarvan zijn eigen stukje.
 */
const TOTAL = 1000;
interface Clock { value: Animated.Value; startedAt: number }
const ClockContext = createContext<Clock | null>(null);

export function TabEnter({ tab, children }: { tab: string; children: ReactNode }) {
  const clock = useRef<Clock>({ value: new Animated.Value(0), startedAt: 0 }).current;
  useEffect(() => {
    let was = false;
    const check = () => {
      const now = getActiveTab() === tab;
      if (now === was) return;
      was = now;
      clock.value.stopAnimation();
      clock.value.setValue(0);
      if (!now) { clock.startedAt = 0; return; }
      clock.startedAt = Date.now();
      // Net een profiel gekozen: de pagina staat dan nog achter het beeld en moet er meteen helemaal zijn
      if (profileArriving()) { clock.value.setValue(TOTAL); return; }
      Animated.timing(clock.value, { toValue: TOTAL, duration: TOTAL, easing: Easing.linear, useNativeDriver: true }).start();
    };
    check();
    const stop = subscribeTab(check);
    // Vangnet: weet de app niet welk tabblad open is, dan de inhoud toch tonen
    const safety = setTimeout(() => { if (!getActiveTab()) clock.value.setValue(TOTAL); }, 1500);
    return () => { stop(); clearTimeout(safety); };
  }, [tab, clock]);
  return <ClockContext.Provider value={clock}>{children}</ClockContext.Provider>;
}

const STEPS = 10;
/** Verloop als vaste punten, want de telefoon rekent de animatie zelf uit en kent geen eigen verloop */
function curve(value: Animated.Value, start: number, duration: number, from: number, to: number, ease: (t: number) => number) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    inputRange.push(start + (duration * i) / STEPS);
    outputRange.push(from + (to - from) * ease(i / STEPS));
  }
  return value.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

type Mode = 'list' | 'row' | 'fade';
const MODES = {
  /** Lijsten (Live, Instellingen) */
  list: { start: 0, duration: 500, distance: 24, ease: Easing.out(Easing.quad) },
  /** Rijen met posters, na elkaar */
  row: { start: 100, duration: 550, distance: 40, ease: Easing.out(Easing.cubic) },
  /** De grote slide: alleen vervagen */
  fade: { start: 0, duration: 600, distance: 0, ease: Easing.inOut(Easing.quad) },
} as const;

/** Blok dat meebeweegt met de binnenkomst van het tabblad. Komt het later pas, dan verschijnt het op zichzelf. */
export function Rise({ mode = 'list', index = 0, style, children }: { mode?: Mode; /** Plek in de volgorde: elke volgende rij komt iets later */ index?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const clock = useContext(ClockContext);
  const [late] = useState(() => !!clock?.startedAt && Date.now() - clock.startedAt > TOTAL);
  const order = Math.min(index, 4);
  const motion = useMemo(() => {
    if (!clock) return undefined;
    const { start, duration, distance, ease } = MODES[mode];
    const begin = start + order * 80;
    const opacity = curve(clock.value, begin, duration, 0, 1, ease);
    return distance && !reduceMotion() ? { opacity, transform: [{ translateY: curve(clock.value, begin, duration, distance, 0, ease) }] } : { opacity };
  }, [clock, mode, order]);
  return <Animated.View style={[style, motion]}>{late ? <FadeIn style={style}>{children}</FadeIn> : children}</Animated.View>;
}
