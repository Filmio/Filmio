import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { memo, type RefObject, startTransition, useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Animated, FlatList, type GestureResponderEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import type { MenuAnchor } from '@/components/ui';
import { canReplay } from '@/lib/catchup';
import { BACK, type EPG } from '@/lib/epg';
import { isPad } from '@/lib/pad';
import { playChannel } from '@/lib/player';
import type { Channel, Programme } from '@/lib/types';
import { ChannelMenu } from './ChannelMenu';
import { ChannelLogo, clock, timeRange } from './parts';
import { ReplaySheet } from './ReplaySheet';

const HALF_HOUR = 30 * 60_000;
const SLOT = isPad ? 200 : 138; // breedte van een half uur
const PX = SLOT / HALF_HOUR;
/** Na nu */
const AHEAD = 18 * 3600_000;
const ROW = 78;
const CELL = 73;
/** Hoogte van de tijdbalk */
const BAR = 42;
/** Pas na zoveel schuiven worden er nieuwe blokken getekend, met ruim een half scherm marge aan beide kanten */
const STEP = 400;
const MARGIN = 250;

const floorHalf = (ms: number) => Math.floor(ms / HALF_HOUR) * HALF_HOUR;

interface Picked { channel: Channel; programme?: Programme }
interface Held extends Picked { anchor: MenuAnchor }

/** Tv-gids: logo's blijven links staan, de tijdbalk en programma's schuiven samen opzij. */
export function Guide({ channels, epg, now, opened, list, chosen, onPick }: { /** Wat er boven de gids te zien is, met de begintijd van het programma */ chosen?: { id: string; start?: number }; /** Aantikken kiest, in plaats van meteen op het hele scherm af te spelen */ onPick?(channel: Channel, programme?: Programme): void; channels: Channel[]; epg: EPG; now: number; /** Verandert elke keer dat je Live opent */ opened: number; /** Om naar boven te kunnen gaan */ list: Ref<FlatList<Channel>> }) {
  const { width } = useWindowDimensions();
  /** Links van deze lijn staan het logo en, met genoeg ruimte, de naam; programma's schuiven eronder door. */
  const clip = onPick ? 208 : 90;
  const start = clip + 3;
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

  // Elke keer dat je Live opent weer bij de rode lijn, ook als je eerder naar gisteren of morgen schoof
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const x = (floorHalf(Date.now() - HALF_HOUR) - origin) * PX;
    scroller.current?.scrollTo({ x, animated: false });
    at.current = x;
    setBucket(Math.floor(x / STEP));
  }, [opened, origin]);

  const [replay, setReplay] = useState<Picked>();
  const [held, setHeld] = useState<Held>();
  const onReplay = useCallback((channel: Channel, programme: Programme) => setReplay({ channel, programme }), []);
  const onHold = useCallback((h: Held) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setHeld(h); }, []);
  const minute = Math.floor(now / 60_000) * 60_000;
  const renderItem = useCallback(({ item }: { item: Channel }) => (
    <GuideRow channel={item} programmes={item.epgID ? epg[item.epgID] : undefined} now={minute} origin={origin} width={width} bucket={bucket} at={at} scrollX={scrollX} shift={shift} track={track} clip={clip} mark={chosen?.id === item.id ? chosen.start ?? 0 : undefined} onPick={onPick} onReplay={onReplay} onHold={onHold} />
  ), [epg, minute, origin, width, bucket, scrollX, shift, track, clip, chosen, onPick, onReplay, onHold]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Animated.ScrollView ref={scroller} horizontal
        // Altijd bij "nu" beginnen, ook als de beginstand niet wordt overgenomen
        onContentSizeChange={() => { if (!placed.current) { placed.current = true; scroller.current?.scrollTo({ x: initialX, animated: false }); } }}
        onScroll={onScroll} scrollEventThrottle={16} contentOffset={{ x: initialX, y: 0 }} directionalLockEnabled
        bounces={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ width: start + track }}>
        <View style={{ width: start + track, height }}>
          <TimeBar origin={origin} track={track} width={width} bucket={bucket} now={minute} clip={clip} scrollX={scrollX} shift={shift} />
          {height > 0 ? (
            <FlatList
              ref={list}
              data={channels}
              style={{ height: height - BAR }}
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
          <NowLine now={minute} origin={origin} track={track} width={width} clip={clip} scrollX={scrollX} shift={shift} />
        </View>
      </Animated.ScrollView>
      {replay?.programme ? <ReplaySheet channel={replay.channel} programme={replay.programme} now={now} onClose={() => setReplay(undefined)} /> : null}
      {held ? (
        <ChannelMenu anchor={held.anchor} channel={held.channel} programme={held.programme} now={now} onClose={() => setHeld(undefined)}
          preview={(
            <View style={{ width: held.anchor.width, height: CELL, borderRadius: 9, overflow: 'hidden', backgroundColor: '#3a4143', justifyContent: 'center', alignItems: held.programme ? undefined : 'center', paddingHorizontal: 9 }}>
              {held.programme ? <Info programme={held.programme} back={canReplay(held.channel, held.programme, now)} tight={held.anchor.width < 155} strong={held.programme.start <= now && held.programme.stop > now} /> : <ChannelLogo url={held.channel.logoURL} name={held.channel.name} width={70} height={44} />}
            </View>
          )} />
      ) : null}
    </View>
  );
}

const RED = '#FF453A';

/** Rode streep op dit moment, met de tijd erboven. Schuift net als de programma's achter de logo's door. */
const NowLine = memo(function NowLine({ now, origin, track, width, clip, scrollX, shift }: { clip: number; now: number; origin: number; track: number; width: number; scrollX: Animated.Value; shift: Animated.AnimatedMultiplication }) {
  const x = (now - origin) * PX;
  return (
    <Animated.View pointerEvents="none" accessible accessibilityLabel={`Nu ${clock(now)}`} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, transform: [{ translateX: scrollX }] }}>
      <View style={{ position: 'absolute', left: clip, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}>
        <Animated.View style={{ width: track, height: '100%', marginLeft: 3, transform: [{ translateX: shift }] }}>
          <View style={{ position: 'absolute', left: x - 1, top: 20, bottom: 0, width: 2, backgroundColor: RED }} />
          <View style={{ position: 'absolute', left: x - PILL / 2, top: 1, width: PILL, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: RED }}>
            <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{clock(now)}</Text>
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
});
const PILL = 50;

function dayName(ms: number, now: number): string {
  const d = new Date(ms);
  const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? 'Vandaag' : days === -1 ? 'Gisteren' : days === 1 ? 'Morgen' : d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric' });
}

/** Dag links, daarnaast de halve uren die in beeld zijn. */
const TimeBar = memo(function TimeBar({ origin, track, width, bucket, now, clip, scrollX, shift }: { clip: number; origin: number; track: number; width: number; bucket: number; now: number; scrollX: Animated.Value; shift: Animated.AnimatedMultiplication }) {
  const first = Math.max(0, Math.floor((bucket * STEP - MARGIN) / SLOT));
  const last = Math.min(Math.round(track / SLOT), Math.ceil(((bucket + 1) * STEP + width + MARGIN) / SLOT));
  const day = dayName(origin + (bucket * STEP + SLOT / 2) / PX, now);
  // Een tijd die onder het rode vakje valt, wordt gedimd
  const nowX = (now - origin) * PX;
  return (
    <Animated.View style={{ width, height: BAR, transform: [{ translateX: scrollX }] }}>
      <Text style={[styles.hour, { position: 'absolute', left: clip > 90 ? Theme.pad : 10, top: 5, fontSize: 15, color: 'rgba(255,255,255,0.7)' }]}>{day}</Text>
      <View style={{ position: 'absolute', left: clip, right: 0, height: BAR, overflow: 'hidden' }}>
        <Animated.View style={{ width: track, height: BAR, marginLeft: 3, transform: [{ translateX: shift }] }}>
          {Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i).map((i) => <Text key={i} style={[styles.hour, { position: 'absolute', left: i * SLOT }, nowX + PILL / 2 > i * SLOT - 2 && nowX - PILL / 2 < i * SLOT + 48 && { opacity: 0.2 }]}>{clock(origin + i * HALF_HOUR)}</Text>)}
        </Animated.View>
      </View>
    </Animated.View>
  );
});

/** Titel en tijd in een blok; met een klokje als je het kunt terugkijken. */
function Info({ programme: p, strong, back, tight, short, dark }: { /** Zwart op wit: dit is gekozen */ dark?: boolean; /** Alleen de begintijd, als er te weinig ruimte is */ short?: boolean; programme: Programme; /** Wat er nu is, staat vet */ strong: boolean; back: boolean; tight: boolean }) {
  return (
    <>
      <Text numberOfLines={1} style={{ color: dark ? '#111' : '#fff', fontSize: 17.5, lineHeight: 23, fontWeight: strong || dark ? '700' : '500' }}>{p.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tight ? 3 : 4 }}>
        {back ? <MaterialCommunityIcons name="history" size={tight ? 14 : 16.5} color={dark ? '#111' : '#fff'} /> : null}
        <Text numberOfLines={1} style={[styles.small, { flexShrink: 1 }, back && { color: 'rgba(255,255,255,0.85)' }, back && tight && { fontSize: 13.8, letterSpacing: -0.2 }, dark && { color: 'rgba(0,0,0,0.6)' }]}>{short ? clock(p.start) : timeRange(p)}</Text>
      </View>
    </>
  );
}

const GuideRow = memo(function GuideRow({ channel, programmes, now, origin, width, bucket, at, scrollX, shift, track, clip, mark, onPick, onReplay, onHold }: {
  clip: number; /** Deze zender is gekozen: begintijd van het programma, 0 = wat er nu is */ mark?: number; onPick?(channel: Channel, programme?: Programme): void;
  channel: Channel; programmes?: Programme[]; now: number; origin: number; width: number; bucket: number; at: RefObject<number>;
  scrollX: Animated.Value; shift: Animated.AnimatedMultiplication; track: number;
  onReplay(channel: Channel, programme: Programme): void; onHold(held: Held): void;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = useRef<any>(null);
  const first = clip + 3;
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
    const x = e.nativeEvent.pageX - first + at.current;
    return e.nativeEvent.pageX < clip ? undefined : placed.find((b) => x >= b.left && x < b.left + b.width + 3);
  };
  const press = (e: GestureResponderEvent) => {
    Haptics.selectionAsync().catch(() => {});
    const hit = under(e);
    if (hit && canReplay(channel, hit.p, now)) onReplay(channel, hit.p);
    else if (onPick) onPick(channel, hit && hit.p.start > now ? hit.p : undefined);
    else playChannel(channel);
  };
  const hold = (e: GestureResponderEvent) => {
    const hit = under(e);
    row.current?.measureInWindow((_: number, y: number) => {
      const x = hit ? Math.max(first, first + hit.left - at.current) : 5;
      const end = hit ? Math.min(width - 4, first + hit.left + hit.width - at.current) : clip;
      onHold({ channel, programme: hit?.p, anchor: { x, y, width: Math.max(40, end - x), height: CELL } });
    });
  };

  return (
    <Pressable ref={row} onPress={press} onLongPress={hold} delayLongPress={350} accessibilityLabel={`${channel.name} afspelen`} accessibilityHint="Houd ingedrukt voor meer keuzes" style={({ pressed }) => ({ height: ROW, width: first + track, opacity: pressed ? 0.7 : 1 })}>
      <Animated.View pointerEvents="none" style={{ width, height: CELL, transform: [{ translateX: scrollX }] }}>
        <View style={{ position: 'absolute', left: clip, right: 0, height: CELL, overflow: 'hidden' }}>
          <Animated.View style={{ width: track, height: CELL, marginLeft: 3, transform: [{ translateX: shift }] }}>
            {placed.length ? blocks.map(({ p, left, width: w }) => {
              const past = p.stop <= now;
              const current = !past && p.start <= now;
              const back = past && canReplay(channel, p, now);
              const dark = mark !== undefined && (mark ? p.start === mark : current);
              // De tekst van lange programma's blijft in beeld als het begin al voorbij is; alleen nodig bij de linkerrand
              const sticky = w > 155 && left < (bucket + 1) * STEP + MARGIN && left + w > bucket * STEP - MARGIN;
              return (
                <View key={`${p.start}-${left}`} style={[styles.block, { left, width: w, backgroundColor: dark ? '#fff' : current ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)', opacity: past ? (back ? 0.8 : 0.5) : 1 }]}>
                  {w > 30 ? (
                    <Animated.View style={[styles.text, { width: w - 19 }, sticky ? { transform: [{ translateX: scrollX.interpolate({ inputRange: [left, left + w - 140], outputRange: [0, w - 140], extrapolate: 'clamp' }) }] } : null]}>
                      <Info programme={p} dark={dark} strong={current} back={back} tight={w <= 155} short={w < (back ? 128 : 114)} />
                    </Animated.View>
                  ) : null}
                </View>
              );
            }) : (
              <View style={[styles.block, { left: 0, width: track, backgroundColor: mark === undefined ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.2)' }]}>
                <Animated.View style={[styles.text, { width: width - first - 24, transform: [{ translateX: scrollX }] }]}>
                  <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17.5, lineHeight: 23 }}>{channel.name}</Text>
                  <Text numberOfLines={1} style={styles.small}>Geen programma-informatie</Text>
                </Animated.View>
              </View>
            )}
          </Animated.View>
        </View>
        <View style={{ position: 'absolute', left: clip > 90 ? Theme.pad : 4, width: clip > 90 ? clip - Theme.pad - 8 : clip - 8, height: CELL, flexDirection: 'row', gap: 11, alignItems: 'center', justifyContent: clip > 90 ? 'flex-start' : 'center' }}>
          <ChannelLogo url={channel.logoURL} name={channel.name} width={70} height={44} />
          {clip > 90 ? <Text numberOfLines={2} style={{ flex: 1, color: '#fff', fontSize: 15.5, lineHeight: 19, fontWeight: '600' }}>{channel.name}</Text> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  hour: { top: 4, color: 'rgba(255,255,255,0.92)', fontSize: 16.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  block: { position: 'absolute', top: 0, height: CELL, borderRadius: 12, overflow: 'hidden' },
  text: { position: 'absolute', left: 11, top: 0, bottom: 0, justifyContent: 'center' },
  small: { color: 'rgba(255,255,255,0.6)', fontSize: 14.5, lineHeight: 19, fontVariant: ['tabular-nums'] },
});
