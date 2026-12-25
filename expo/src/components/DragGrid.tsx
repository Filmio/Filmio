import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, type GestureResponderEvent, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Scroller } from './live/ReorderFolders';
import { reduceMotion } from './motion';
import type { MenuAnchor } from './ui';

/** Zo lang vasthouden voordat een tegel loskomt; korter is gewoon tikken */
const HOLD = 240;
/** Verder bewogen dan dit: dan scrol je, of sleep je echt */
const SLOP = 8;
/** Opgepakt en zo lang stilgehouden: dan komt het menu, als de tegel dat heeft */
const MENU = 420;
const EDGE = 110;

/**
 * Tegels die je vasthoudt en verschuift, zoals op het beginscherm van je iPhone: de tegel komt omhoog, de rest wiebelt en veert opzij.
 * De eerste `fixed` tegels staan vast: die kun je niet pakken en er kan niets voor.
 */
export function DragGrid({ ids, fixed = 0, columns, width, height, gap, radius, scroller, render, label, checked, onTap, onMenu, onDragging, onChange }: {
  ids: string[]; fixed?: number; columns: number; width: number; height: number; gap: number; radius: number; scroller: Scroller;
  render(id: string): ReactNode; label(id: string): string; checked(id: string): boolean; onTap(id: string): void; /** Vasthouden zonder te verschuiven */ onMenu?(id: string, anchor: MenuAnchor): void; onDragging(v: boolean): void; onChange(ids: string[]): void;
}) {
  const insets = useSafeAreaInsets();
  const screenH = useWindowDimensions().height;
  const slot = (i: number) => ({ x: (i % columns) * (width + gap), y: Math.floor(i / columns) * (height + gap) });
  const signature = ids.join('\n');
  const order = useRef(ids);
  const spots = useRef(new Map<string, Animated.ValueXY>()).current;
  ids.forEach((id, i) => { if (!spots.has(id)) spots.set(id, new Animated.ValueXY(slot(i))); });
  const [active, setActive] = useState<string>();
  /** Vakje waar de tegel terechtkomt */
  const target = useRef(new Animated.ValueXY()).current;
  /** 0 = rust, 1 = er wordt gesleept */
  const lift = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;

  const settle = (except?: string) => order.current.forEach((id, i) => {
    if (id !== except) Animated.spring(spots.get(id)!, { toValue: slot(i), useNativeDriver: true, speed: 15, bounciness: reduceMotion() ? 0 : 7 }).start();
  });
  // Andere volgorde van buitenaf
  useEffect(() => {
    if (order.current.join('\n') === signature) return;
    order.current = ids;
    settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  useEffect(() => {
    if (!active || reduceMotion()) return;
    const loop = Animated.loop(Animated.sequence([1, -1, 0].map((toValue, i) => Animated.timing(shake, { toValue, duration: i === 1 ? 130 : 65, easing: Easing.inOut(Easing.quad), useNativeDriver: true }))));
    loop.start();
    return () => { loop.stop(); shake.setValue(0); };
  }, [active, shake]);

  const drag = useRef({ id: '', from: { x: 0, y: 0 }, start: { x: 0, y: 0 }, offset: 0, at: { x: 0, y: 0 }, timer: undefined as ReturnType<typeof setInterval> | undefined }).current;
  useEffect(() => () => clearInterval(drag.timer), [drag]);

  const move = (id: string, to: number) => {
    const next = order.current.filter((x) => x !== id);
    next.splice(to, 0, id);
    order.current = next;
  };
  const place = () => {
    const x = drag.from.x + drag.at.x - drag.start.x;
    const y = drag.from.y + drag.at.y - drag.start.y + scroller.offset() - drag.offset;
    spots.get(drag.id)!.setValue({ x, y });
    const column = Math.max(0, Math.min(columns - 1, Math.round(x / (width + gap))));
    const row = Math.max(0, Math.round(y / (height + gap)));
    const to = Math.max(fixed, Math.min(order.current.length - 1, row * columns + column));
    if (to === order.current.indexOf(drag.id)) return;
    move(drag.id, to);
    Haptics.selectionAsync().catch(() => {});
    Animated.spring(target, { toValue: slot(to), useNativeDriver: true, speed: 24, bounciness: 0 }).start();
    settle(drag.id);
  };
  const begin = (id: string, start: { x: number; y: number }) => {
    const i = order.current.indexOf(id);
    Object.assign(drag, { id, from: slot(i), start, at: start, offset: scroller.offset() });
    target.setValue(slot(i));
    setActive(id);
    onDragging(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Animated.spring(lift, { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 8 }).start();
    clearInterval(drag.timer);
    drag.timer = setInterval(() => {
      const top = insets.top + EDGE - drag.at.y;
      const bottom = drag.at.y - (screenH - EDGE);
      const speed = top > 0 ? -Math.min(14, 3 + top / 7) : bottom > 0 ? Math.min(14, 3 + bottom / 7) : 0;
      // Pas meescrollen als je echt sleept, niet bij alleen vasthouden
      if (speed && Math.abs(drag.at.y - drag.start.y) > SLOP) { scroller.by(speed); place(); }
    }, 16);
  };
  const end = () => {
    clearInterval(drag.timer);
    onDragging(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    settle();
    // Pas als hij is geland mag hij weer achter de andere tegels
    Animated.timing(lift, { toValue: 0, duration: 190, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished) setActive(undefined); });
    if (order.current.join('\n') !== signature) onChange(order.current);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const root = useRef<any>(null);
  const menu = (id: string) => {
    const at = slot(order.current.indexOf(id));
    root.current?.measureInWindow((x: number, y: number) => onMenu?.(id, { x: x + at.x, y: y + at.y, width, height }));
  };

  return (
    <View ref={root} collapsable={false} style={{ height: Math.ceil(ids.length / columns) * (height + gap) - gap }}>
      {active ? <Animated.View pointerEvents="none" style={{ position: 'absolute', width, height, borderRadius: radius, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.4)', opacity: lift, transform: target.getTranslateTransform() }} /> : null}
      {ids.map((id, i) => {
        const held = active === id;
        const locked = i < fixed;
        const wiggle = Animated.multiply(shake, i % 2 ? lift : Animated.multiply(lift, -1)).interpolate({ inputRange: [-1, 1], outputRange: ['-0.9deg', '0.9deg'] });
        const step = (by: number) => { const to = order.current.indexOf(id) + by; if (!locked && to >= fixed && to < ids.length) { move(id, to); settle(); onChange(order.current); } };
        return (
          <Animated.View key={id} style={[{ position: 'absolute', width, height, zIndex: held ? 2 : 1, borderRadius: radius }, held && styles.held,
            { transform: [...spots.get(id)!.getTranslateTransform(), ...(held ? [{ scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }, { rotate: lift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-2deg'] }) }] : locked ? [] : [{ rotate: wiggle }])] }]}>
            <Tile label={label(id)} checked={checked(id)} onTap={() => onTap(id)} onStep={locked ? undefined : step} onHold={locked ? undefined : (at) => begin(id, at)}
              onMenu={onMenu ? () => menu(id) : undefined} onMove={(at) => { drag.at = at; place(); }} onEnd={end}>{render(id)}</Tile>
          </Animated.View>
        );
      })}
    </View>
  );
}

type Point = { x: number; y: number };
const point = (e: GestureResponderEvent): Point => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });

/** Tikken, scrollen en vasthouden uit elkaar houden. */
function Tile({ children, label, checked, ...handlers }: { children: ReactNode; label: string; checked: boolean; onTap(): void; onStep?(by: number): void; onHold?(at: Point): void; onMenu?(): void; onMove(at: Point): void; onEnd(): void }) {
  const latest = useRef(handlers);
  latest.current = handlers;
  const press = useRef(new Animated.Value(1)).current;
  const touch = useRef({ start: { x: 0, y: 0 }, moved: false, holding: false, dragged: false, timer: undefined as ReturnType<typeof setTimeout> | undefined }).current;
  useEffect(() => () => clearTimeout(touch.timer), [touch]);
  const pan = useRef((() => {
    const squeeze = (toValue: number) => Animated.spring(press, { toValue, useNativeDriver: true, speed: 38, bounciness: 4 }).start();
    const letGo = (menu: boolean) => {
      touch.holding = false;
      touch.moved = true; // loslaten telt hierna niet meer als tik
      latest.current.onEnd();
      if (menu && !touch.dragged) latest.current.onMenu?.();
    };
    const stop = (tap: boolean) => {
      clearTimeout(touch.timer);
      squeeze(1);
      if (touch.holding) letGo(tap); else if (tap && !touch.moved) latest.current.onTap();
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Nog niet opgepakt: dan mag de pagina gewoon scrollen
      onPanResponderTerminationRequest: () => !touch.holding,
      onShouldBlockNativeResponder: () => false,
      onPanResponderGrant: (e) => {
        Object.assign(touch, { start: point(e), moved: false, holding: false, dragged: false });
        squeeze(0.97);
        touch.timer = setTimeout(() => {
          if (touch.moved || !latest.current.onHold) return;
          touch.holding = true;
          squeeze(1);
          latest.current.onHold(touch.start);
          if (latest.current.onMenu) touch.timer = setTimeout(() => letGo(true), MENU);
        }, HOLD);
      },
      onPanResponderMove: (e) => {
        const at = point(e);
        const far = Math.hypot(at.x - touch.start.x, at.y - touch.start.y) > SLOP;
        if (touch.holding) { if (far && !touch.dragged) { touch.dragged = true; clearTimeout(touch.timer); } latest.current.onMove(at); return; }
        if (far) { touch.moved = true; clearTimeout(touch.timer); squeeze(1); }
      },
      onPanResponderRelease: () => stop(true),
      onPanResponderTerminate: () => stop(false),
    });
  })()).current;
  return (
    <Animated.View {...pan.panHandlers} accessible accessibilityRole="switch" accessibilityState={{ checked }} accessibilityLabel={label} accessibilityHint={handlers.onHold ? handlers.onMenu ? 'Houd vast om te bewerken of te verplaatsen' : 'Houd vast om te verplaatsen' : undefined}
      accessibilityActions={[{ name: 'activate' }, ...(handlers.onStep ? [{ name: 'voor', label: 'Naar voren' }, { name: 'na', label: 'Naar achteren' }] : []), ...(handlers.onMenu ? [{ name: 'bewerken', label: 'Bewerken' }] : [])]}
      onAccessibilityAction={(e) => { const a = e.nativeEvent.actionName; if (a === 'activate') handlers.onTap(); else if (a === 'bewerken') handlers.onMenu?.(); else handlers.onStep?.(a === 'voor' ? -1 : 1); }}
      style={{ flex: 1, transform: [{ scale: press }] }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ held: { shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 12 }, elevation: 12 } });
