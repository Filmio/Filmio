import * as Haptics from 'expo-haptics';
import { type ReactNode, useRef, useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';

/**
 * Knoppen naast elkaar die je naar links of rechts kunt slepen.
 * Met onRemove haal je een knop weg door hem omlaag te slepen.
 */
export function DragRow({ ids, size, height, render, locked, onChange, onRemove }: {
  ids: string[]; size: number; height: number; render(id: string, dragging: boolean): ReactNode; locked?(id: string): boolean; onChange(ids: string[]): void; onRemove?(id: string): void;
}) {
  const [drag, setDrag] = useState<{ id: string; order: string[] }>();
  const order = drag?.order ?? ids;
  return (
    <View style={{ width: size * order.length, height }}>
      {ids.map((id) => (
        <DragItem key={id} id={id} size={size} height={height} index={order.indexOf(id)} order={order} active={drag?.id === id} locked={!!locked?.(id)}
          lastIndex={() => { const i = order.findIndex((x) => locked?.(x)); return i < 0 ? order.length - 1 : i - 1; }}
          onDrag={(next) => setDrag({ id, order: next })}
          onDrop={(removed) => {
            const next = drag?.order ?? ids;
            setDrag(undefined);
            if (removed && onRemove) onRemove(id); else if (next.join() !== ids.join()) onChange(next);
          }}>
          {render(id, drag?.id === id)}
        </DragItem>
      ))}
    </View>
  );
}

function DragItem({ id, size, height, index, order, active, locked, lastIndex, onDrag, onDrop, children }: {
  id: string; size: number; height: number; index: number; order: string[]; active: boolean; locked: boolean; lastIndex(): number;
  onDrag(order: string[]): void; onDrop(removed: boolean): void; children: ReactNode;
}) {
  const x = useRef(new Animated.Value(index * size)).current;
  const y = useRef(new Animated.Value(0)).current;
  const start = useRef(0);
  const latest = useRef({ index, order, size, lastIndex, onDrag, onDrop });
  latest.current = { index, order, size, lastIndex, onDrag, onDrop };
  const placed = useRef(index * size);
  if (!active && placed.current !== index * size) {
    placed.current = index * size;
    Animated.spring(x, { toValue: placed.current, useNativeDriver: false, speed: 20, bounciness: 6 }).start();
  }
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      const c = latest.current;
      start.current = c.index * c.size;
      placed.current = -1;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      c.onDrag(c.order);
    },
    onPanResponderMove: (_, g) => {
      const c = latest.current;
      x.setValue(start.current + g.dx);
      y.setValue(Math.max(0, g.dy) * 0.9);
      const to = Math.max(0, Math.min(c.lastIndex(), Math.round((start.current + g.dx) / c.size)));
      if (to !== c.index) {
        const next = c.order.filter((k) => k !== id);
        next.splice(to, 0, id);
        Haptics.selectionAsync().catch(() => {});
        c.onDrag(next);
      }
    },
    onPanResponderRelease: (_, g) => { Animated.spring(y, { toValue: 0, useNativeDriver: false }).start(); latest.current.onDrop(g.dy > 55); },
    onPanResponderTerminate: () => { Animated.spring(y, { toValue: 0, useNativeDriver: false }).start(); latest.current.onDrop(false); },
  })).current;
  return (
    <Animated.View {...(locked ? {} : pan.panHandlers)} accessibilityHint={locked ? undefined : 'Sleep om te verplaatsen'}
      style={{ position: 'absolute', width: size, height, alignItems: 'center', justifyContent: 'center', zIndex: active ? 2 : 0, transform: [{ translateX: x }, { translateY: y }, { scale: active ? 1.12 : 1 }] }}>
      {children}
    </Animated.View>
  );
}
