import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibrary, useRefreshStatus } from '@/state/AppState';

/** Dunne ring met een draaiend lichter boogje, zoals in het ontwerp. */
export function RingSpinner({ size = 24 }: { size?: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const ring = { width: size, height: size, borderRadius: size / 2, borderWidth: 2.5 };
  return (
    <View style={{ width: size, height: size }}>
      <View style={[ring, { borderColor: 'rgba(255,255,255,0.22)' }]} />
      <Animated.View style={[StyleSheet.absoluteFill, ring, {
        borderColor: 'transparent', borderTopColor: 'rgba(255,255,255,0.85)', borderRightColor: 'rgba(255,255,255,0.45)',
        transform: [{ rotate }],
      }]} />
    </View>
  );
}

/**
 * Eén cijfer dat omhoog in beeld rolt als het verandert. Wisselt een cijfer heel snel
 * (snelle download), dan wordt het zonder animatie getoond zodat het niet hapert.
 */
function RollingDigit({ char, style }: { char: string; style: object }) {
  const anim = useRef(new Animated.Value(1)).current;
  const lastChange = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const now = Date.now();
    const fast = now - lastChange.current < 140;
    lastChange.current = now;
    anim.stopAnimation();
    if (fast) { anim.setValue(1); return; }
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [char, anim]);
  return (
    <Animated.Text style={[style, {
      opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
      transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
    }]}>{char}</Animated.Text>
  );
}

function RollingNumber({ value, style }: { value: string; style: object }) {
  const chars = value.split('');
  return (
    <View style={{ flexDirection: 'row' }}>
      {chars.map((c, i) => <RollingDigit key={`${chars.length - i}`} char={c} style={style} />)}
    </View>
  );
}

/**
 * Getoond percentage loopt vloeiend naar het echte percentage. Hoe groter de achterstand,
 * hoe sneller het telt: is de playlist snel klaar, dan telt de teller ook snel door.
 */
function useSmoothPercent(target: number | undefined, resetKey: string) {
  const [shown, setShown] = useState(target ?? 0);
  const targetRef = useRef(target ?? 0);
  const value = useRef(target ?? 0);
  targetRef.current = target ?? 0;
  useEffect(() => { value.current = 0; setShown(0); }, [resetKey]);
  const goalNow = target ?? 0;
  useEffect(() => {
    if (value.current === goalNow && !resetKey) return;
    let frame = 0;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = (now - last) / 1000;
      last = now;
      const goal = targetRef.current;
      if (value.current < goal) {
        // Snelheid groeit met de achterstand: minimaal 15%/s, bij grote achterstand veel sneller.
        const speed = Math.max(15, (goal - value.current) * 4);
        value.current = Math.min(goal, value.current + speed * dt);
      } else if (value.current > goal) {
        value.current = goal;
      }
      const rounded = Math.floor(value.current);
      setShown((cur) => (cur === rounded ? cur : rounded));
      // Bijgeteld: stoppen tot er een nieuw percentage komt
      if (value.current !== targetRef.current) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [goalNow, resetKey]);
  return target === undefined ? undefined : shown;
}

/** Melding boven de tabbalk met de voortgang van het vernieuwen van de playlist. */
export function RefreshToast({ overTabBar = true, lift = 0 }: { overTabBar?: boolean; /** Ruimte voor de balk van Chromecast */ lift?: number } = {}) {
  const library = useLibrary();
  const activeStatus = useRefreshStatus();
  const { homeReady, bootRefresh } = library;
  // Bij het openen: laadmelding tot de startpagina helemaal klaar is.
  const current = activeStatus ?? (!homeReady && bootRefresh ? { title: 'Bijgewerkte inhoud ophalen', detail: 'Inhoud laden', percent: undefined, notice: undefined } : undefined);
  const insets = useSafeAreaInsets();
  const visible = !!current;
  // Laatste melding vasthouden, zodat de balk ook netjes weg kan schuiven
  const [last, setLast] = useState(current);
  useEffect(() => { if (current) setLast(current); }, [current?.title, current?.detail, current?.percent, current?.notice]);
  const refreshStatus = current ?? last;

  // Foutmelding wegvegen: opzij of omlaag
  const drag = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const dismiss = useRef(library.dismissNotice);
  dismiss.current = library.dismissNotice;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || g.dy > 8,
    onPanResponderMove: (_, g) => drag.setValue({ x: g.dx, y: Math.max(0, g.dy) }),
    onPanResponderRelease: (_, g) => {
      const back = () => Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
      if (Math.abs(g.dx) > 80 || Math.abs(g.vx) > 0.8) {
        Animated.timing(drag, { toValue: { x: Math.sign(g.dx) * 500, y: 0 }, duration: 180, useNativeDriver: false }).start(() => dismiss.current());
      } else if (g.dy > 30 || g.vy > 0.8) dismiss.current();
      else back();
    },
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start(),
  }), [drag]);

  // Opkomen: eerst even het scherm laten verschijnen, dan van achter de tabbalk omhoog schuiven
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) drag.setValue({ x: 0, y: 0 });
    const animation = visible
      ? Animated.spring(pop, { toValue: 1, delay: 350, stiffness: 190, damping: 22, mass: 1, useNativeDriver: true })
      : Animated.timing(pop, { toValue: 0, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true });
    animation.start(({ finished }) => { if (finished && !visible) setLast(undefined); });
    return () => animation.stop();
  }, [visible, pop, drag]);
  const opacity = pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const translateY = pop.interpolate({ inputRange: [0, 1], outputRange: [72, 0] });
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  const percent = useSmoothPercent(refreshStatus?.percent, refreshStatus?.detail ?? '');

  if (!refreshStatus) return null;
  const notice = refreshStatus.notice;
  const action = notice?.action;
  const act = () => {
    library.dismissNotice();
    if (action?.type === 'retry') library.retryPlaylists(action.ids);
    else if (action?.type === 'account') router.navigate({ pathname: '/account', params: { id: action.id } });
  };
  const subtitle = { color: 'rgba(255,255,255,0.6)', fontSize: 15 };
  return (
    <Animated.View pointerEvents={notice && visible ? 'box-none' : 'none'} style={{ position: 'absolute', left: 16, right: 16, alignItems: 'center', bottom: insets.bottom + (overTabBar ? 64 : 0) + lift, opacity, transform: [{ translateY }, { scale }] }}>
      <Animated.View {...(notice ? pan.panHandlers : {})} style={{
        transform: drag.getTranslateTransform(),
        maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 16, paddingLeft: 20, paddingRight: action ? 12 : 24, paddingVertical: 13,
        borderRadius: 999, backgroundColor: 'rgba(30,30,32,0.94)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)',
        shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
      }}>
        {notice ? <MaterialCommunityIcons name={notice.icon} size={24} color={notice.tone === 'error' ? '#FF7A6E' : '#FFA94D'} /> : <RingSpinner />}
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{refreshStatus.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 1 }}>
            <Text numberOfLines={1} style={[subtitle, { flexShrink: 1 }]}>
              {refreshStatus.detail}{refreshStatus.percent !== undefined ? ' · ' : ''}
            </Text>
            {percent !== undefined ? (
              <>
                <RollingNumber value={String(percent)} style={[subtitle, { fontVariant: ['tabular-nums'] }]} />
                <Text style={subtitle}>%</Text>
              </>
            ) : null}
          </View>
        </View>
        {action ? (
          <Pressable onPress={act} hitSlop={10} accessibilityRole="button"
            style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.16)', borderRadius: 17, paddingHorizontal: 14, height: 34, justifyContent: 'center' })}>
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{action.type === 'retry' ? 'Opnieuw' : 'Bekijk'}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}
