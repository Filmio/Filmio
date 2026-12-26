import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent, PanResponder, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { LIVE_TOP } from '@/components/live/parts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '@/components/theme';
import { type LiveGroup, setFolderHidden, setFolderOrder } from '@/lib/live';

export const ROW = 60;
const EDGE = 90;

export interface Scroller { offset(): number; by(delta: number): void }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const makeScroller = (scroll: RefObject<any>, y: RefObject<number>, size: RefObject<{ content: number; view: number }>): Scroller => ({
  offset: () => y.current,
  by: (delta) => {
    const next = Math.max(0, Math.min(size.current.content - size.current.view, y.current + delta));
    if (next === y.current) return;
    y.current = next;
    scroll.current?.scrollTo({ y: next, animated: false });
  },
});

/** Mappen verslepen aan de greep rechts; bij de rand scrolt de lijst vanzelf mee. */
export function ReorderFolders({ groups, offset: y }: { groups: LiveGroup[]; offset: RefObject<number> }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scroll = useRef<any>(null);
  const [start] = useState(() => ({ x: 0, y: y.current }));
  const size = useRef({ content: 0, view: 0 });
  const [dragging, setDragging] = useState(false);
  const scroller = useRef(makeScroller(scroll, y, size)).current;
  const hidden = groups.flatMap((g) => g.folders.filter((f) => f.hidden));

  return (
    <ScrollView ref={scroll} scrollEnabled={!dragging} contentOffset={start} scrollEventThrottle={16} onScroll={(e) => { if (!dragging) y.current = Math.max(0, e.nativeEvent.contentOffset.y); }}
      onContentSizeChange={(_, h) => { size.current.content = h; }} onLayout={(e) => { size.current.view = e.nativeEvent.layout.height; }}
      contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}>
      {groups.map((g, i) => (
        <View key={g.playlistID}>
          {i ? <Text numberOfLines={1} style={{ color: '#fff', fontSize: 24, fontWeight: '700', paddingHorizontal: Theme.pad, paddingTop: 26, paddingBottom: 6 }}>{g.name}</Text> : null}
          <DragList folders={g.folders.filter((f) => !f.hidden)} scroller={scroller} onDragging={setDragging}
            onChange={(keys) => setFolderOrder(g.playlistID, [...keys, ...g.folders.filter((f) => f.hidden).map((f) => f.key)])} />
        </View>
      ))}
      {hidden.length ? (
        <View>
          <Text style={{ color: Theme.secondaryText, fontSize: 15, fontWeight: '600', paddingHorizontal: Theme.pad, paddingTop: 24, paddingBottom: 6 }}>Verborgen</Text>
          {hidden.map((f) => (
            <View key={f.key} style={{ height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 15 }}>
              <Ionicons name="folder" size={23} color="rgba(255,255,255,0.3)" />
              <Text numberOfLines={1} style={{ flex: 1, color: 'rgba(255,255,255,0.5)', fontSize: 19 }}>{f.name}</Text>
              <Pressable onPress={() => setFolderHidden(f.key, false)} hitSlop={10} accessibilityLabel={`${f.name} tonen`}>
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Tonen</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

export function DragList<T extends { key: string; name: string }>({ folders, scroller, locked, renderContent, onDragging, onChange }: {
  folders: T[]; scroller: Scroller;
  /** Geen greep tonen (bv. tijdens zoeken) */
  locked?: boolean;
  /** Eigen inhoud links van de greep; standaard een map-icoon met de naam */
  renderContent?(folder: T): ReactNode; onDragging(v: boolean): void; onChange(keys: string[]): void }) {
  const insets = useSafeAreaInsets();
  const screenH = useWindowDimensions().height;
  const source = folders.map((f) => f.key);
  const signature = source.join('\n');
  const [active, setActive] = useState<string>();
  const order = useRef(source);
  const tops = useRef(new Map<string, Animated.Value>()).current;
  source.forEach((k, i) => { if (!tops.has(k)) tops.set(k, new Animated.Value(i * ROW)); });

  const settle = (except?: string) => order.current.forEach((k, i) => {
    if (k !== except) Animated.timing(tops.get(k)!, { toValue: i * ROW, duration: 170, useNativeDriver: true }).start();
  });
  // Lijst van buitenaf gewijzigd (bv. een map weer zichtbaar gemaakt)
  useEffect(() => {
    order.current = source;
    settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const drag = useRef({ key: '', startTop: 0, startPage: 0, startOffset: 0, page: 0, timer: undefined as ReturnType<typeof setInterval> | undefined }).current;
  useEffect(() => () => clearInterval(drag.timer), [drag]);

  const place = () => {
    const max = (order.current.length - 1) * ROW;
    const top = Math.max(0, Math.min(max, drag.startTop + drag.page - drag.startPage + scroller.offset() - drag.startOffset));
    tops.get(drag.key)!.setValue(top);
    const target = Math.round(top / ROW);
    const at = order.current.indexOf(drag.key);
    if (target === at) return;
    const next = order.current.filter((k) => k !== drag.key);
    next.splice(target, 0, drag.key);
    order.current = next;
    Haptics.selectionAsync().catch(() => {});
    settle(drag.key);
  };
  const start = (key: string, e: GestureResponderEvent) => {
    Object.assign(drag, { key, startTop: order.current.indexOf(key) * ROW, startPage: e.nativeEvent.pageY, page: e.nativeEvent.pageY, startOffset: scroller.offset() });
    setActive(key);
    onDragging(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    clearInterval(drag.timer);
    drag.timer = setInterval(() => {
      const top = insets.top + LIVE_TOP + 54 + EDGE - drag.page;
      const bottom = drag.page - (screenH - Theme.tabBarSpace - EDGE / 2);
      const speed = top > 0 ? -Math.min(16, 3 + top / 6) : bottom > 0 ? Math.min(16, 3 + bottom / 6) : 0;
      // Pas scrollen als je echt sleept, niet bij alleen aanraken
      if (speed && Math.abs(drag.page - drag.startPage) > 8) { scroller.by(speed); place(); }
    }, 16);
  };
  const end = () => {
    clearInterval(drag.timer);
    setActive(undefined);
    onDragging(false);
    settle();
    if (order.current.join('\n') !== signature) onChange(order.current);
  };

  return (
    <View style={{ height: folders.length * ROW }}>
      {folders.map((f) => (
        <DragRow key={f.key} name={f.name} content={renderContent?.(f)} locked={locked} top={tops.get(f.key)!} active={active === f.key} onStart={(e) => start(f.key, e)} onMove={(e) => { drag.page = e.nativeEvent.pageY; place(); }} onEnd={end} />
      ))}
    </View>
  );
}

function DragRow({ name, content, locked, top, active, ...handlers }: {
  name: string; content?: ReactNode; locked?: boolean; top: Animated.Value; active: boolean;
  onStart(e: GestureResponderEvent): void; onMove(e: GestureResponderEvent): void; onEnd(): void;
}) {
  const latest = useRef(handlers);
  latest.current = handlers;
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => latest.current.onStart(e),
    onPanResponderMove: (e) => latest.current.onMove(e),
    onPanResponderRelease: () => latest.current.onEnd(),
    onPanResponderTerminate: () => latest.current.onEnd(),
  })).current;
  return (
    <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: ROW, zIndex: active ? 2 : 0, transform: [{ translateY: top }] }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: active ? 10 : 18, marginHorizontal: active ? 8 : 0, borderRadius: 14, backgroundColor: active ? '#3d4754' : 'transparent' }}>
        {content ?? (
          <>
            <View style={{ width: 37 }}><Ionicons name="folder" size={23} color="rgba(255,255,255,0.6)" /></View>
            <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 19 }}>{name}</Text>
          </>
        )}
        {locked ? <View style={{ width: 18 }} /> : <View {...pan.panHandlers} accessibilityLabel={`${name} verslepen`} style={{ width: 64, height: ROW, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="reorder-three" size={26} color="rgba(255,255,255,0.5)" />
        </View>}
      </View>
    </Animated.View>
  );
}
