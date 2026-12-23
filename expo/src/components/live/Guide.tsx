import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { memo, type RefObject, startTransition, useCallback, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, type GestureResponderEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import type { MenuAnchor } from '@/components/ui';
import { canReplay } from '@/lib/catchup';
import { BACK, type EPG } from '@/lib/epg';
import { useLogoHue } from '@/lib/logoColor';
import { playChannel } from '@/lib/player';
import type { Channel, Programme } from '@/lib/types';
import { ChannelMenu } from './ChannelMenu';
import { ChannelLogo, clock, timeRange } from './parts';
import { ReplaySheet } from './ReplaySheet';

const HALF_HOUR = 30 * 60_000;
const SLOT = 116; // breedte van een half uur
const PX = SLOT / HALF_HOUR;
/** Na nu */
const AHEAD = 18 * 3600_000;
const ROW = 86;
const CELL = 78;
/** Links van deze lijn staat het logo; programma's schuiven eronder door. */
const CLIP = 87;
const FIRST = 95;
/** Pas na zoveel schuiven worden er nieuwe blokken getekend, met ruim een half scherm marge aan beide kanten */
const STEP = 400;
const MARGIN = 250;

const floorHalf = (ms: number) => Math.floor(ms / HALF_HOUR) * HALF_HOUR;

interface Picked { channel: Channel; programme?: Programme }
interface Held extends Picked { anchor: MenuAnchor; hue: number | null }

/** Tv-gids: logo's blijven links staan, de tijdbalk en programma's schuiven samen opzij. */
export function Guide({ channels, epg, now }: { channels: Channel[]; epg: EPG; now: number }) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scroller = useRef<any>(null);
  const placed = useRef(false);
  // Kun je een zender terugkijken, dan gaat de gids een dag terug
  const [origin] = useState(() => floorHalf(Date.now()) - (channels.some((c) => c.catchup) ? BACK.replay : BACK.normal));
  const [track] = useState(() => (floorHalf(Date.now()) + AHEAD - origin) * PX);
  const [initialX] = useState(() => (floorHalf(Date.now() - HALF_HOUR) - origin) * PX);
  const scrollX = useRef(new Animated.Value(initialX)).current;
  const shift = useMemo(() => Animated.multiply(scrollX, -1), [scrollX]);
  /** Waar de gids nu staat, om te weten welk programma je aantikt */
  const at = useRef(initialX);
  const [bucket, setBucket] = useState(Math.floor(initialX / STEP));
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: true,
    listener: (e: { nativeEvent: { contentOffset: { x: number } } }) => {
      const last = Math.floor(at.current / STEP);
      at.current = e.nativeEvent.contentOffset.x;
      const next = Math.floor(at.current / STEP);
      // Tijdens het schuiven gaat de beweging voor; nieuwe blokken komen er tussendoor bij
      if (next !== last) startTransition(() => setBucket(next));
    },
  }), [scrollX]);

  const [replay, setReplay] = useState<Picked>();
  const [held, setHeld] = useState<Held>();
  const onReplay = useCallback((channel: Channel, programme: Programme) => { Haptics.selectionAsync().catch(() => {}); setReplay({ channel, programme }); }, []);
  const onHold = useCallback((h: Held) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setHeld(h); }, []);
  const minute = Math.floor(now / 60_000) * 60_000;
  const renderItem = useCallback(({ item }: { item: Channel }) => (
    <GuideRow channel={item} programmes={item.epgID ? epg[item.epgID] : undefined} now={minute} origin={origin} width={width} bucket={bucket} at={at} scrollX={scrollX} shift={shift} track={track} onReplay={onReplay} onHold={onHold} />
  ), [epg, minute, origin, width, bucket, scrollX, shift, track, onReplay, onHold]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Animated.ScrollView ref={scroller} horizontal
        // Altijd bij "nu" beginnen, ook als de beginstand niet wordt overgenomen
        onContentSizeChange={() => { if (!placed.current) { placed.current = true; scroller.current?.scrollTo({ x: initialX, animated: false }); } }}
        onScroll={onScroll} scrollEventThrottle={16} contentOffset={{ x: initialX, y: 0 }} directionalLockEnabled
        bounces={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ width: FIRST + track }}>
        <View style={{ width: FIRST + track, height }}>
          <TimeBar origin={origin} track={track} width={width} bucket={bucket} scrollX={scrollX} shift={shift} />
          {height > 0 ? (
            <FlatList
              data={channels}
              style={{ height: height - 42 }}
              keyExtractor={(c, i) => `${c.id}-${i}`}
              getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
              initialNumToRender={Math.ceil(height / ROW)}
              maxToRenderPerBatch={5}
              windowSize={3}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
              renderItem={renderItem}
            />
          ) : null}
        </View>
      </Animated.ScrollView>
      {replay?.programme ? <ReplaySheet channel={replay.channel} programme={replay.programme} now={now} onClose={() => setReplay(undefined)} /> : null}
      {held ? (
        <ChannelMenu anchor={held.anchor} channel={held.channel} programme={held.programme} now={now} onClose={() => setHeld(undefined)}
          preview={(
            <View style={{ width: held.anchor.width, height: CELL, borderRadius: 9, overflow: 'hidden', backgroundColor: tint(held.hue, 24, 20), justifyContent: 'center', alignItems: held.programme ? undefined : 'center', paddingHorizontal: 9 }}>
              {held.programme ? <Info programme={held.programme} back={canReplay(held.channel, held.programme, now)} tight={held.anchor.width < 125} /> : <ChannelLogo url={held.channel.logoURL} name={held.channel.name} width={64} height={44} />}
            </View>
          )} />
      ) : null}
    </View>
  );
}

const tint = (hue: number | null, s: number, l: number) => (hue === null ? `hsl(45, 5%, ${l}%)` : `hsl(${hue}, ${s}%, ${l}%)`);

/** Dag links, daarnaast de halve uren die in beeld zijn. */
const TimeBar = memo(function TimeBar({ origin, track, width, bucket, scrollX, shift }: { origin: number; track: number; width: number; bucket: number; scrollX: Animated.Value; shift: Animated.AnimatedMultiplication }) {
  const first = Math.max(0, Math.floor((bucket * STEP - MARGIN) / SLOT));
  const last = Math.min(Math.round(track / SLOT), Math.ceil(((bucket + 1) * STEP + width + MARGIN) / SLOT));
  const day = new Date(origin + (bucket * STEP + SLOT / 2) / PX).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric' });
  return (
    <Animated.View style={{ width, height: 42, transform: [{ translateX: scrollX }] }}>
      <Text style={[styles.hour, { position: 'absolute', left: 12, color: 'rgba(255,255,255,0.7)' }]}>{day}</Text>
      <View style={{ position: 'absolute', left: FIRST - 4, right: 0, height: 42, overflow: 'hidden' }}>
        <Animated.View style={{ width: track, height: 42, marginLeft: 4, transform: [{ translateX: shift }] }}>
          {Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i).map((i) => <Text key={i} style={[styles.hour, { position: 'absolute', left: i * SLOT }]}>{clock(origin + i * HALF_HOUR)}</Text>)}
        </Animated.View>
      </View>
    </Animated.View>
  );
});

/** Titel en tijd in een blok; met een klokje als je het kunt terugkijken. */
function Info({ programme: p, channel, back, tight }: { programme: Programme; /** Zendernaam erboven bij wat er nu is */ channel?: string; back: boolean; tight: boolean }) {
  return (
    <>
      {channel ? <Text numberOfLines={1} style={styles.small}>{channel}</Text> : null}
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: channel ? '600' : '400' }}>{p.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tight ? 3 : 4 }}>
        {back ? <MaterialCommunityIcons name="history" size={tight ? 13 : 15} color="#fff" /> : null}
        <Text numberOfLines={1} style={[styles.small, { flexShrink: 1 }, back && { color: 'rgba(255,255,255,0.85)' }, back && tight && { fontSize: 12.5, letterSpacing: -0.2 }]}>{timeRange(p)}</Text>
      </View>
    </>
  );
}

const GuideRow = memo(function GuideRow({ channel, programmes, now, origin, width, bucket, at, scrollX, shift, track, onReplay, onHold }: {
  channel: Channel; programmes?: Programme[]; now: number; origin: number; width: number; bucket: number; at: RefObject<number>;
  scrollX: Animated.Value; shift: Animated.AnimatedMultiplication; track: number;
  onReplay(channel: Channel, programme: Programme): void; onHold(held: Held): void;
}) {
  const hue = useLogoHue(channel.logoURL);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = useRef<any>(null);
  const placed = useMemo(() => (programmes ?? []).map((p) => {
    const left = Math.max(0, (p.start - origin) * PX);
    return { p, left, width: Math.min(track, (p.stop - origin) * PX) - left - 3 };
  }).filter((b) => b.width > 1), [programmes, origin, track]);
  // Alleen blokken in en vlak naast het beeld tekenen
  const from = bucket * STEP - MARGIN;
  const to = (bucket + 1) * STEP + width + MARGIN;
  const blocks = placed.filter((b) => b.left < to && b.left + b.width > from);

  // Eén knop per rij in plaats van per blok: dat scheelt honderden knoppen. De plek van je vinger bepaalt het programma
  const under = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.pageX - FIRST + at.current;
    return e.nativeEvent.pageX < CLIP ? undefined : placed.find((b) => x >= b.left && x < b.left + b.width + 3);
  };
  const press = (e: GestureResponderEvent) => {
    const hit = under(e);
    if (hit && canReplay(channel, hit.p, now)) onReplay(channel, hit.p); else playChannel(channel);
  };
  const hold = (e: GestureResponderEvent) => {
    const hit = under(e);
    row.current?.measureInWindow((_: number, y: number) => {
      const x = hit ? Math.max(CLIP + 4, FIRST + hit.left - at.current) : 5;
      const end = hit ? Math.min(width - 4, FIRST + hit.left + hit.width - at.current) : CLIP;
      onHold({ channel, programme: hit?.p, hue, anchor: { x, y, width: Math.max(40, end - x), height: CELL } });
    });
  };

  return (
    <Pressable ref={row} onPress={press} onLongPress={hold} delayLongPress={350} accessibilityLabel={`${channel.name} afspelen`} accessibilityHint="Houd ingedrukt voor meer keuzes" style={{ height: ROW, width: FIRST + track }}>
      <Animated.View pointerEvents="none" style={{ width, height: CELL, transform: [{ translateX: scrollX }] }}>
        <View style={{ position: 'absolute', left: CLIP, right: 0, height: CELL, overflow: 'hidden' }}>
          <Animated.View style={{ width: track, height: CELL, marginLeft: FIRST - CLIP, transform: [{ translateX: shift }] }}>
            {placed.length ? blocks.map(({ p, left, width: w }) => {
              const past = p.stop <= now;
              const current = !past && p.start <= now;
              const back = past && canReplay(channel, p, now);
              // De tekst van lange programma's blijft in beeld als het begin al voorbij is; alleen nodig bij de linkerrand
              const sticky = w > 130 && left < (bucket + 1) * STEP + MARGIN && left + w > bucket * STEP - MARGIN;
              return (
                <View key={`${p.start}-${left}`} style={[styles.block, { left, width: w, backgroundColor: past ? tint(hue, 30, 24) : current ? tint(hue, 24, 15) : 'rgba(255,255,255,0.09)', opacity: past && !back ? 0.6 : 1 }]}>
                  {current ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.max(0, (now - origin) * PX - left), backgroundColor: tint(hue, 38, 27) }} /> : null}
                  {w > 30 ? (
                    <Animated.View style={[styles.text, { width: w - 14 }, sticky ? { transform: [{ translateX: scrollX.interpolate({ inputRange: [left, left + w - 120], outputRange: [0, w - 120], extrapolate: 'clamp' }) }] } : null]}>
                      <Info programme={p} channel={current ? channel.name : undefined} back={back} tight={w <= 130} />
                    </Animated.View>
                  ) : null}
                </View>
              );
            }) : (
              <View style={[styles.block, { left: 0, width: track, backgroundColor: 'rgba(255,255,255,0.06)' }]}>
                <Animated.View style={[styles.text, { width: width - FIRST - 24, transform: [{ translateX: scrollX }] }]}>
                  <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, lineHeight: 20 }}>{channel.name}</Text>
                  <Text numberOfLines={1} style={styles.small}>Geen programma-informatie</Text>
                </Animated.View>
              </View>
            )}
          </Animated.View>
        </View>
        <View style={{ position: 'absolute', left: 5, width: CLIP, height: CELL, borderRadius: 8, backgroundColor: tint(hue, 18, 13), alignItems: 'center', justifyContent: 'center' }}>
          <ChannelLogo url={channel.logoURL} name={channel.name} width={64} height={44} />
        </View>
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  hour: { top: 4, color: 'rgba(255,255,255,0.92)', fontSize: 15.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  block: { position: 'absolute', top: 0, height: CELL, borderRadius: 7, overflow: 'hidden' },
  text: { position: 'absolute', left: 8, bottom: 9 },
  small: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
});
