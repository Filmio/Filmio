import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, FlatList, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, elapsed, timeRange } from '@/components/live/parts';
import { remind } from '@/components/live/remind';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { Glass } from '@/components/ui';
import { reminderKey, useReminders } from '@/lib/reminders';
import { canReplay, replayRequest } from '@/lib/catchup';
import type { Channel, PlaybackRequest, Programme } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

const DAY = 864e5;
const dayStart = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** TV-gids van één zender, ook een aantal dagen terug: per dag, met omschrijving, Nu kijken en Herinnering. */
export function ChannelGuide({ channel, name, now, at, onWatch, onReplay, onClose }: { channel: Channel; name: string; now: number; /** Begintijd van de uitzending die je terugkijkt: daar opent de gids */ at?: number; onWatch(): void; /** Uitzending van eerder afspelen */ onReplay(request: PlaybackRequest): void; onClose(): void }) {
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ambient = useAmbientURL();
  const reminders = useReminders();
  // Meteen tonen wat al bekend is; alle dagen volgen zodra het bestand is gelezen
  const known = channel.epgID ? library.epg[channel.epgID] : undefined;
  const [full, setFull] = useState<Programme[]>();
  useEffect(() => {
    let alive = true;
    library.channelGuide(channel).then((list) => { if (alive) setFull(list); }).catch(() => { if (alive) setFull([]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel.id]);
  const list = full?.length ? full : known ?? [];

  const today = dayStart(now);
  // Zeven dagen terug en twee vooruit. Via de datum, want met zomertijd duurt niet elke dag 24 uur
  const days = useMemo(() => {
    if (!list.length) return [];
    return Array.from({ length: 10 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() + i - 7); return d.getTime(); });
  }, [list.length > 0, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = at === undefined ? today : dayStart(at);
  const [day, setDay] = useState(first);
  const label = (d: number) => {
    if (d === today) return 'Vandaag';
    if (Math.round((d - today) / DAY) === 1) return 'Morgen';
    if (Math.round((d - today) / DAY) === -1) return 'Gisteren';
    return new Date(d).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  };
  // Vandaag begint bij nu; wat er al geweest is, klap je open
  const [earlier, setEarlier] = useState(at !== undefined && first === today);
  const shown = useMemo(() => list.filter((p) => (day === today ? (p.stop > now || (earlier && dayStart(p.stop) === today)) && dayStart(p.start) <= today : dayStart(p.start) === day)), [list, day, today, now, earlier]);
  const hasEarlier = day === today && list.some((p) => p.stop <= now && dayStart(p.stop) === today);
  const replay = (p: Programme) => {
    const request = replayRequest(channel, p, `${dayStart(p.start) === today ? '' : `${label(dayStart(p.start))} `}${timeRange(p)}`);
    if (request) { onReplay(request); close(); }
  };
  const [open, setOpen] = useState<number>();
  // Met vorige dagen ervoor staat Vandaag anders buiten beeld
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const strip = useRef<any>(null);
  // Bij terugkijken meteen naar de uitzending die je kijkt
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = useRef<any>(null);
  const watching = at !== undefined && day === first ? shown.findIndex((p) => p.start === at) : -1;
  useEffect(() => {
    if (watching < 1) return;
    const t = setTimeout(() => rows.current?.scrollToIndex({ index: watching, viewOffset: 40, animated: false }), 60);
    return () => clearTimeout(t);
  }, [watching, full]);

  const slide = useRef(new Animated.Value(height)).current;
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [slide]);
  const close = () => Animated.timing(slide, { toValue: height, duration: 230, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(onClose);
  const closeRef = useRef(close);
  closeRef.current = close;
  const [drag] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => slide.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 110 || g.vy > 1) closeRef.current(); else Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }));

  const setReminder = async (p: Programme) => {
    let target: Programme | undefined = p;
    // Al begonnen: herinneren aan de volgende keer dat dit programma komt
    if (p.start <= now) {
      target = list.find((x) => x.start > now && x.title === p.title);
      if (!target) { Alert.alert('Al begonnen', `"${p.title}" is al bezig en komt niet meer terug in de tv-gids van deze zender.`); return; }
    }
    const result = await remind(reminderKey(channel.key ?? channel.id, target.start), target, name);
    if (result === 'on' && target !== p) Alert.alert('Herinnering ingesteld', `"${p.title}" komt terug op ${new Date(target.start).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })} om ${clock(target.start)}.`);
  };
  const isOn = (p: Programme) => {
    const target = p.start <= now ? list.find((x) => x.start > now && x.title === p.title) : p;
    return !!target && !!reminders[reminderKey(channel.key ?? channel.id, target.start)];
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: slide.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
      <Animated.View style={{ flex: 1, marginTop: Math.max(insets.top, 10), borderTopLeftRadius: 38, borderTopRightRadius: 38, overflow: 'hidden', backgroundColor: '#131412', transform: [{ translateY: slide }] }}>
        <BlurredBackdrop url={ambient} heroHeight={700} />
        <View {...drag.panHandlers} style={{ height: 70, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.18)' }}>
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center', marginHorizontal: insets.left + 74 }}>{name}</Text>
          <Pressable onPress={close} hitSlop={8} accessibilityLabel="TV-gids sluiten" style={{ position: 'absolute', left: insets.left + 16 }}>
            <Glass style={{ width: 45, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={26} color="#fff" /></Glass>
          </Pressable>
        </View>
        {days.length ? (
          <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: insets.left + 16, paddingVertical: 10 }}>
            {days.map((d) => (
              <Pressable key={d} onLayout={d === first ? (e) => strip.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - insets.left - 90), animated: false }) : undefined} onPress={() => { setDay(d); setOpen(undefined); }} accessibilityState={{ selected: d === day }}
                style={{ height: 33, borderRadius: 17, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: d === day ? '#fff' : 'rgba(255,255,255,0.13)' }}>
                <Text style={{ color: d === day ? '#000' : 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: d === day ? '600' : '400' }}>{label(d)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <FlatList
          ref={rows}
          key={`${day}|${!!full}`}
          initialNumToRender={Math.max(10, watching + 8)}
          onScrollToIndexFailed={() => {}}
          data={shown}
          extraData={[open, reminders, now]}
          keyExtractor={(p) => String(p.start)}
          contentContainerStyle={{ paddingHorizontal: insets.left + 16, paddingTop: 6, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={hasEarlier ? (
            <Pressable onPress={() => { setEarlier(!earlier); setOpen(undefined); }} accessibilityRole="button" accessibilityState={{ expanded: earlier }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 10, paddingBottom: 6, opacity: pressed ? 0.6 : 1 })}>
              <Ionicons name={earlier ? 'chevron-up' : 'chevron-down'} size={16} color="rgba(255,255,255,0.7)" />
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14.5, fontWeight: '600' }}>Eerder vandaag</Text>
            </Pressable>
          ) : undefined}
          ListEmptyComponent={full === undefined && !known
            ? <Loader style={{ marginTop: 70 }} />
            : <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 16, textAlign: 'center', marginTop: 70 }}>{list.length ? (full === undefined ? 'Programma’s ophalen…' : day < today ? 'Je aanbieder heeft voor deze dag geen programma’s meer' : 'Voor deze dag zijn nog geen programma’s bekend') : 'Deze zender heeft geen tv-gids'}</Text>}
          renderItem={({ item: p }) => {
            const live = p.start <= now && p.stop > now;
            const expanded = open === p.start;
            const past = p.stop <= now;
            const back = canReplay(channel, p, now);
            const on = expanded && isOn(p);
            return (
              <View style={{ borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' }}>
                <Pressable onPress={() => setOpen(expanded ? undefined : p.start)} accessibilityRole="button" accessibilityState={{ expanded }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingTop: 22, paddingBottom: expanded ? 10 : 22, opacity: pressed ? 0.6 : past && !back ? 0.55 : 1 })}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#fff', fontSize: 16, lineHeight: 21, fontWeight: '600' }}>{p.title}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {live ? <View style={{ height: 17, borderRadius: 9, paddingHorizontal: 7, justifyContent: 'center', backgroundColor: '#DE4B3F' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 0.2 }}>LIVE</Text></View> : null}
                      <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13.5, lineHeight: 20, fontVariant: ['tabular-nums'] }}>{timeRange(p)}</Text>
                      {p.start === at ? <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>Kijk je nu</Text> : null}
                      {back ? <MaterialCommunityIcons name="history" size={16} color="#fff" accessibilityLabel="Terug te kijken" /> : null}
                    </View>
                    {live ? (
                      <View style={{ width: 140, height: 3, borderRadius: 2, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}><View style={{ width: `${elapsed(p, now) * 100}%`, height: 3, backgroundColor: '#fff' }} /></View>
                    ) : null}
                  </View>
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color="rgba(255,255,255,0.45)" />
                </Pressable>
                {expanded ? (
                  <View style={{ paddingBottom: 22, gap: 14 }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14.5, lineHeight: 19 }}>{p.desc ?? 'Geen omschrijving beschikbaar.'}</Text>
                    {back ? <View style={{ flexDirection: 'row' }}><Action icon="play" label="Terugkijken" onPress={() => replay(p)} /></View> : null}
                    {past ? null : (
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        {live ? <Action icon="play" label="Nu kijken" onPress={() => { onWatch(); close(); }} /> : null}
                        <Action icon={on ? 'notifications' : 'notifications-outline'} label={on ? 'Herinnering aan' : 'Herinnering'} onPress={() => setReminder(p)} />
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      </Animated.View>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress(): void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ height: 36, borderRadius: 18, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 15, backgroundColor: pressed ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.16)' })}>
      <Ionicons name={icon} size={16} color="#fff" />
      <Text style={{ color: '#fff', fontSize: 14.5, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
