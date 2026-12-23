import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { canReplay } from '@/lib/catchup';
import { BACK, type EPG } from '@/lib/epg';
import { useLogoHue } from '@/lib/logoColor';
import { playChannel } from '@/lib/player';
import type { Channel, Programme } from '@/lib/types';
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
const STEP = 200;

const floorHalf = (ms: number) => Math.floor(ms / HALF_HOUR) * HALF_HOUR;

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
  const [picked, setPicked] = useState<{ channel: Channel; programme: Programme }>();
  const pick = useCallback((channel: Channel, programme: Programme) => { Haptics.selectionAsync().catch(() => {}); setPicked({ channel, programme }); }, []);
  const [initialX] = useState(() => (floorHalf(Date.now() - HALF_HOUR) - origin) * PX);
  const scrollX = useRef(new Animated.Value(initialX)).current;
  const shift = useMemo(() => Animated.multiply(scrollX, -1), [scrollX]);
  const [bucket, setBucket] = useState(Math.floor(initialX / STEP));
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: true,
    listener: (e: { nativeEvent: { contentOffset: { x: number } } }) => setBucket(Math.floor(e.nativeEvent.contentOffset.x / STEP)),
  }), [scrollX]);

  const slots = useMemo(() => Array.from({ length: Math.round(track / SLOT) }, (_, i) => origin + i * HALF_HOUR), [origin, track]);
  const day = new Date(origin + (bucket * STEP + SLOT / 2) / PX).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric' });

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Animated.ScrollView ref={scroller} horizontal
        // Altijd bij "nu" beginnen, ook als de beginstand niet wordt overgenomen
        onContentSizeChange={() => { if (!placed.current) { placed.current = true; scroller.current?.scrollTo({ x: initialX, animated: false }); } }}
        onScroll={onScroll} scrollEventThrottle={16} contentOffset={{ x: initialX, y: 0 }} directionalLockEnabled
        bounces={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ width: FIRST + track }}>
        <View style={{ width: FIRST + track, height }}>
          <Animated.View style={{ width, height: 42, transform: [{ translateX: scrollX }] }}>
            <Text style={[styles.hour, { position: 'absolute', left: 12, color: 'rgba(255,255,255,0.7)' }]}>{day}</Text>
            <View style={{ position: 'absolute', left: FIRST - 4, right: 0, height: 42, overflow: 'hidden' }}>
              <Animated.View style={{ width: track, height: 42, marginLeft: 4, transform: [{ translateX: shift }] }}>
                {slots.map((t, i) => <Text key={t} style={[styles.hour, { position: 'absolute', left: i * SLOT }]}>{clock(t)}</Text>)}
              </Animated.View>
            </View>
          </Animated.View>
          {height > 0 ? (
            <FlatList
              data={channels}
              extraData={picked}
              style={{ height: height - 42 }}
              keyExtractor={(c, i) => `${c.id}-${i}`}
              getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
              initialNumToRender={10}
              maxToRenderPerBatch={6}
              windowSize={5}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
              renderItem={({ item }) => (
                <GuideRow channel={item} programmes={item.epgID ? epg[item.epgID] : undefined} now={now} origin={origin} width={width} bucket={bucket} scrollX={scrollX} shift={shift} track={track} picked={picked?.channel === item ? picked.programme.start : undefined} onPick={pick} />
              )}
            />
          ) : null}
        </View>
      </Animated.ScrollView>
      {picked ? <ReplaySheet channel={picked.channel} programme={picked.programme} now={now} onClose={() => setPicked(undefined)} /> : null}
    </View>
  );
}

const GuideRow = memo(function GuideRow({ channel, programmes, now, origin, width, bucket, scrollX, shift, track, picked, onPick }: {
  channel: Channel; programmes?: Programme[]; now: number; origin: number; width: number; bucket: number;
  scrollX: Animated.Value; shift: Animated.AnimatedMultiplication; track: number;
  /** Begintijd van het programma dat je hebt aangetikt */ picked?: number; onPick(channel: Channel, programme: Programme): void;
}) {
  const hue = useLogoHue(channel.logoURL);
  const color = (s: number, l: number) => (hue === null ? `hsl(45, 5%, ${l}%)` : `hsl(${hue}, ${s}%, ${l}%)`);
  // Alleen blokken in en vlak naast het beeld tekenen
  const from = bucket * STEP - 300;
  const to = (bucket + 1) * STEP + width + 300;
  const blocks = (programmes ?? [])
    .map((p) => {
      const left = Math.max(0, (p.start - origin) * PX);
      return { p, left, width: Math.min(track, (p.stop - origin) * PX) - left - 3 };
    })
    .filter((b) => b.width > 1 && b.left < to && b.left + b.width > from);

  return (
    <Pressable onPress={() => playChannel(channel)} accessibilityLabel={`${channel.name} afspelen`} style={{ height: ROW, width: FIRST + track }}>
      <Animated.View style={{ width, height: CELL, transform: [{ translateX: scrollX }] }}>
        <View style={{ position: 'absolute', left: CLIP, right: 0, height: CELL, overflow: 'hidden' }}>
          <Animated.View style={{ width: track, height: CELL, marginLeft: FIRST - CLIP, transform: [{ translateX: shift }] }}>
            {programmes?.length ? blocks.map(({ p, left, width: w }) => {
              const past = p.stop <= now;
              const current = !past && p.start <= now;
              const wide = w > 130;
              const back = past && canReplay(channel, p, now);
              // Terug te kijken: het blok zelf is een knop; op de rest van de rij tikken zet de zender aan
              const Block = back ? Pressable : View;
              return (
                <Block key={`${p.start}-${left}`} {...(back ? { onPress: () => onPick(channel, p), accessibilityRole: 'button' as const, accessibilityLabel: `${p.title}, ${timeRange(p)}, terugkijken` } : {})} style={[styles.block, { left, width: w, backgroundColor: past ? color(30, 24) : current ? color(24, 15) : 'rgba(255,255,255,0.09)', opacity: past && !back ? 0.6 : 1 }, picked === p.start && { borderWidth: 2, borderColor: '#fff' }]}>
                  {current ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.max(0, (now - origin) * PX - left), backgroundColor: color(38, 27) }} /> : null}
                  {w > 30 ? (
                    // De tekst van lange programma's blijft in beeld als het begin al voorbij is
                    <Animated.View style={[styles.text, { width: w - 14 }, wide ? { transform: [{ translateX: scrollX.interpolate({ inputRange: [left, left + w - 120], outputRange: [0, w - 120], extrapolate: 'clamp' }) }] } : null]}>
                      {current ? <Text numberOfLines={1} style={styles.small}>{channel.name}</Text> : null}
                      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: current ? '600' : '400' }}>{p.title}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: wide ? 4 : 3 }}>
                        {back ? <MaterialCommunityIcons name="history" size={wide ? 15 : 13} color="#fff" /> : null}
                        <Text numberOfLines={1} style={[styles.small, { flexShrink: 1 }, back && { color: 'rgba(255,255,255,0.85)' }, back && !wide && { fontSize: 12.5, letterSpacing: -0.2 }]}>{timeRange(p)}</Text>
                      </View>
                    </Animated.View>
                  ) : null}
                </Block>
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
        <View style={{ position: 'absolute', left: 5, width: CLIP, height: CELL, borderRadius: 8, backgroundColor: color(18, 13), alignItems: 'center', justifyContent: 'center' }}>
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
