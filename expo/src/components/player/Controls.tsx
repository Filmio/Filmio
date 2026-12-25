import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { VideoAirPlayButton } from 'expo-video';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChannelLogo, clock, elapsed } from '@/components/live/parts';
import { ButtonGlass, Glass, type MenuAnchor } from '@/components/ui';
import { type ToolID, usePref } from '@/lib/prefs';
import { nowAndNext } from '@/lib/epg';
import type { Mark } from '@/lib/segments';
import type { Programme } from '@/lib/types';
import { ToolIcon } from './icons';
import type { MCI } from './Menu';

/** 4:02 of 1:04:02 */
function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

function Clock() {
  const read = () => clock(Date.now());
  const [time, setTime] = useState(read);
  useEffect(() => { const t = setInterval(() => setTime(read()), 5000); return () => clearInterval(t); }, []);
  return <Text style={[styles.time, { color: 'rgba(255,255,255,0.85)' }]}>{time}</Text>;
}

/** Pictogram in een glazen balk; geeft zijn plek door zodat een menu erbij kan openen. */
function BarButton({ label, onPress, children }: { label: string; onPress(anchor: MenuAnchor): void; children: ReactNode }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  return (
    <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={label}
      onPress={() => ref.current?.measureInWindow((x: number, y: number, width: number, height: number) => onPress({ x, y, width, height }))}
      style={({ pressed }) => ({ width: 44, height: 47, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
      {children}
    </Pressable>
  );
}

function RoundButton({ size, label, onPress, children }: { size: number; label: string; onPress(): void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}>
      <ButtonGlass style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{children}</ButtonGlass>
    </Pressable>
  );
}

/** Breedte van het venstertje met het hoofdstuk */
const BUBBLE = 230;

/** Tijdbalk: sleep of tik om naar een ander moment te gaan. */
function Scrubber({ position, duration, from, marks = [], onScrub, onSeek }: { position: number; duration: number; /** Hoofdstukken: streepjes in de balk, met de naam erboven als je sleept */ marks?: Mark[]; /** Begintijd van een uitzending: dan staan er kloktijden onder de balk */ from?: number; onScrub(active: boolean): void; onSeek(seconds: number): void }) {
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number>();
  const live = useRef({ width: 0, duration: 0, startX: 0, value: 0, onScrub, onSeek });
  Object.assign(live.current, { width, duration, onScrub, onSeek });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const c = live.current;
      c.startX = e.nativeEvent.locationX;
      c.value = Math.min(1, Math.max(0, c.startX / (c.width || 1)));
      setDrag(c.value);
      c.onScrub(true);
    },
    onPanResponderMove: (_, g) => {
      const c = live.current;
      c.value = Math.min(1, Math.max(0, (c.startX + g.dx) / (c.width || 1)));
      setDrag(c.value);
    },
    onPanResponderRelease: () => { const c = live.current; c.onSeek(c.value * c.duration); setDrag(undefined); c.onScrub(false); },
    onPanResponderTerminate: () => { setDrag(undefined); live.current.onScrub(false); },
  })).current;

  const fraction = drag ?? (duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0);
  const shown = drag !== undefined ? drag * duration : position;
  const x = fraction * width;
  const chapter = marks.length ? marks.reduce((best, m, i) => (m.start <= shown ? i : best), 0) : -1;
  // Een tikje bij elk hoofdstuk waar je langs sleept
  const dragging = drag !== undefined;
  const passed = useRef(chapter);
  useEffect(() => {
    if (dragging && passed.current !== chapter && chapter >= 0) Haptics.selectionAsync().catch(() => {});
    passed.current = chapter;
  }, [chapter, dragging]);
  return (
    <View>
      <View {...pan.panHandlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} hitSlop={{ top: 8, bottom: 8 }} style={{ height: 24, justifyContent: 'center' }}
        accessibilityRole="adjustable" accessibilityLabel="Tijdbalk" accessibilityValue={{ text: `${formatTime(shown)} van ${formatTime(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => onSeek(position + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}>
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.24)', overflow: 'hidden' }}>
          <LinearGradient colors={['rgba(255,255,255,0.4)', '#fff']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: x, height: 6 }} />
          {marks.slice(1).map((m) => <View key={m.start} style={{ position: 'absolute', left: (m.start / duration) * width - 1.5, width: 3, height: 6, backgroundColor: 'rgba(0,0,0,0.65)' }} />)}
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, Math.min(width - 3, x - 1.5)), width: 3, height: drag !== undefined ? 24 : 18, borderRadius: 1.5, backgroundColor: '#fff' }} />
      </View>
      {dragging && chapter >= 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 54, width: BUBBLE, left: Math.max(0, Math.min(width - BUBBLE, x - BUBBLE / 2)), alignItems: 'center' }}>
          <Glass radius={18} style={{ paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center' }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 15.5, fontWeight: '700' }}>{marks[chapter].title}</Text>
            <Text numberOfLines={1} style={[styles.time, { marginTop: 3, maxWidth: BUBBLE - 36, color: 'rgba(255,255,255,0.7)' }]}>{[marks[chapter].name, formatTime(shown)].filter(Boolean).join(' · ')}</Text>
          </Glass>
        </View>
      ) : null}
      <View pointerEvents="none" style={{ height: 18, marginTop: 1 }}>
        {from === undefined ? (
          <>
            <Text style={[styles.time, { position: 'absolute', width: 80, textAlign: 'center', left: Math.max(-14, Math.min(width - 146, x - 40)) }]}>{formatTime(shown)}</Text>
            <Text style={[styles.time, { position: 'absolute', right: 0 }]}>-{formatTime(duration - shown)}</Text>
          </>
        ) : (
          <>
            {x > 78 ? <Text style={[styles.time, { position: 'absolute', left: 0 }]}>{clock(from)}</Text> : null}
            <Text style={[styles.time, { position: 'absolute', width: 80, textAlign: x > 78 ? 'center' : 'left', color: '#fff', left: x > 78 ? Math.min(width - 60, x - 40) : 0 }]}>{clock(from + shown * 1000)}</Text>
          </>
        )}
      </View>
    </View>
  );
}

const icon = (name: MCI, size = 24) => <MaterialCommunityIcons name={name} size={size} color="#fff" />;
const SIDE = 24;

/** Rond pijltje met het aantal seconden erin. */
function SkipIcon({ step, back, size }: { step: number; back: boolean; size: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: back ? -1 : 1 }, { rotate: '-90deg' }] }]}><MaterialCommunityIcons name="reload" size={size} color="#fff" /></View>
      <Text style={{ color: '#fff', fontSize: size * 0.31, fontWeight: '800', marginTop: 2 }}>{step}</Text>
    </View>
  );
}

/** Bovenbalk: sluiten (of klein venster), vergrendelen, Chromecast, AirPlay en de klok. */
export function TopBar({ casting, onLeave, onShrink, onLock, onCast }: { casting: boolean; onLeave(): void; /** Live tv: verder in een klein venster, in plaats van sluiten */ onShrink?(): void; onLock(): void; onCast(anchor: MenuAnchor): void }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: insets.left + SIDE, right: insets.right + SIDE, flexDirection: 'row', alignItems: 'center' }}>
      {onShrink ? <RoundButton size={47} label="Klein venster" onPress={onShrink}><SymbolView name="pip.enter" size={25} weight="medium" tintColor="#fff" resizeMode="scaleAspectFit" fallback={icon('picture-in-picture-bottom-right', 25)} /></RoundButton>
        : <RoundButton size={47} label="Sluiten" onPress={onLeave}><Ionicons name="close" size={26} color="#fff" /></RoundButton>}
      <ButtonGlass style={{ flexDirection: 'row', marginLeft: 14, paddingHorizontal: 3 }}>
        <BarButton label="Bediening vergrendelen" onPress={onLock}><Ionicons name="lock-open-outline" size={22} color="#fff" /></BarButton>
        <BarButton label="Chromecast" onPress={onCast}>{casting ? <MaterialCommunityIcons name="cast-connected" size={23} color="#7FB2FF" /> : icon('cast', 23)}</BarButton>
        {Platform.OS === 'ios'
          ? <View style={{ width: 44, height: 47, alignItems: 'center', justifyContent: 'center' }}><VideoAirPlayButton tint="#fff" activeTint="#7FB2FF" style={{ width: 34, height: 34 }} /></View>
          : <BarButton label="AirPlay" onPress={() => {}}>{icon('cast-variant', 22)}</BarButton>}
      </ButtonGlass>
      <View style={{ flex: 1 }} />
      <Clock />
    </View>
  );
}

/** Knoppen in het midden. Bij live tv ook vorige/volgende zender, en springen per 15 seconden. */
export function CenterButtons({ playing, loading, live, back, forward, canForward = true, canBack = true, showSkip = true, onToggle, onSkip, onPrevious, onNext }: {
  playing: boolean; loading: boolean; live: boolean; back: number; forward: number; canForward?: boolean; canBack?: boolean; showSkip?: boolean;
  onToggle(): void; onSkip(seconds: number): void; onPrevious?(): void; onNext?(): void;
}) {
  const insets = useSafeAreaInsets();
  const small = live ? 44 : 50;
  const skip = (direction: 1 | -1) => {
    const off = direction === 1 ? !canForward : !canBack;
    const step = direction === 1 ? forward : back;
    return (
      <View style={{ opacity: !showSkip ? 0 : off ? 0.35 : 1 }} pointerEvents={showSkip && !off ? 'auto' : 'none'}>
        <RoundButton size={small} label={`${step} seconden ${direction === 1 ? 'vooruit' : 'terug'}`} onPress={() => onSkip(direction * step)}>
          <SkipIcon step={step} back={direction === -1} size={live ? 28 : 31} />
        </RoundButton>
      </View>
    );
  };
  const zap = (name: 'play-skip-back' | 'play-skip-forward', label: string, onPress?: () => void) => (
    <View style={{ opacity: onPress ? 1 : 0.35 }} pointerEvents={onPress ? 'auto' : 'none'}>
      <RoundButton size={small} label={label} onPress={onPress ?? (() => {})}><Ionicons name={name} size={21} color="#fff" /></RoundButton>
    </View>
  );
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top, bottom: insets.bottom, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: live ? 14 : 20 }}>
      {live ? zap('play-skip-back', 'Vorige zender', onPrevious) : null}
      {skip(-1)}
      {loading ? <View style={{ width: 64, height: 64 }} /> : (
        <RoundButton size={64} label={playing ? 'Pauzeren' : 'Afspelen'} onPress={onToggle}><Ionicons name={playing ? 'pause' : 'play'} size={33} color="#fff" style={playing ? undefined : { marginLeft: 4 }} /></RoundButton>
      )}
      {skip(1)}
      {live ? zap('play-skip-forward', 'Volgende zender', onNext) : null}
    </View>
  );
}

export interface ToolProps {
  landscape: boolean;
  onEpisodes?(): void;
  onSubtitles(a: MenuAnchor): void;
  onAudio(a: MenuAnchor): void;
  onMore(a: MenuAnchor): void;
  onRotate(): void;
}

function Tools({ landscape, onEpisodes, onSubtitles, onAudio, onMore, onRotate }: ToolProps) {
  // Volgorde uit Instellingen → Speler → Knoppenvolgorde
  const order = usePref('tools');
  const buttons: Record<ToolID, ReactNode> = {
    // Alleen bij een serie
    episodes: onEpisodes ? <BarButton key="episodes" label="Afleveringen" onPress={onEpisodes}><ToolIcon id="episodes" /></BarButton> : null,
    subtitles: <BarButton key="subtitles" label="Ondertiteling" onPress={onSubtitles}><ToolIcon id="subtitles" /></BarButton>,
    audio: <BarButton key="audio" label="Geluid" onPress={onAudio}><ToolIcon id="audio" /></BarButton>,
    more: <BarButton key="more" label="Meer opties" onPress={onMore}><ToolIcon id="more" /></BarButton>,
    rotate: (
      <BarButton key="rotate" label={landscape ? 'Rechtop' : 'Volledig scherm'} onPress={onRotate}>
        <ToolIcon id={landscape ? 'collapse' : 'rotate'} />
      </BarButton>
    ),
  };
  return (
    <ButtonGlass style={{ flexDirection: 'row', paddingHorizontal: 3 }}>
      {order.map((id) => buttons[id])}
    </ButtonGlass>
  );
}

function Bottom({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: insets.left + SIDE, right: insets.right + SIDE, bottom: Math.max(insets.bottom - 13, 10) }}>{children}</View>;
}

/** Zo veel hoger staan de knoppen als je rechtop een aflevering kijkt */
export const EPISODE_LINE = 27;

/** Onderkant voor films en series: logo, knoppen en tijdbalk. Bij een serie staat de aflevering onder het logo. */
export function VodBottom({ title, logo, subtitle, position, duration, marks, onSeek, onScrub, ...tools }: ToolProps & {
  title: string; /** Logo van de film of serie; zolang dat er niet is, staat de naam er */ logo?: string; subtitle?: string; position: number; duration: number; marks: Mark[]; onSeek(seconds: number): void; onScrub(active: boolean): void;
}) {
  const [broken, setBroken] = useState<string>();
  const { landscape } = tools;
  const line = subtitle ? <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 19, fontWeight: '600' }}>{subtitle}</Text> : null;
  return (
    <Bottom>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14 }}>
        <View pointerEvents="none" style={{ flex: 1, minHeight: 47, justifyContent: 'center', gap: landscape ? 6 : 0 }}>
          {logo && logo !== broken ? <Image source={logo} onError={() => setBroken(logo)} accessibilityLabel={title} transition={200} style={{ width: '100%', maxWidth: 210, height: landscape ? 54 : 47 }} contentFit="contain" contentPosition="left bottom" />
            : <Text numberOfLines={1} style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>{title}</Text>}
          {landscape ? line : null}
        </View>
        <Tools {...tools} />
      </View>
      {/* Rechtop is er naast de knoppen te weinig plek: dan over de hele breedte */}
      {line && !landscape ? <View pointerEvents="none" style={{ marginTop: EPISODE_LINE - 19 }}>{line}</View> : null}
      <View style={{ height: 14 }} pointerEvents="none" />
      <Scrubber position={position} duration={duration} marks={marks} onSeek={onSeek} onScrub={onScrub} />
    </Bottom>
  );
}

/** Ruimte voor "❚❚ -0:34 20:15" onder de balk */
const LATE = 150;
const MAIN = 0.79; // breedte van het huidige programma in de balk

/** Zender, programma met omschrijving en de knoppen; daaronder de balk. */
function ChannelBottom({ name, logo, day, current, children, ...tools }: ToolProps & { name: string; logo?: string; day?: string; current?: Programme; children: ReactNode }) {
  const wide = tools.landscape;
  const text = (
    <View style={{ flex: 1 }} pointerEvents="none">
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 14, lineHeight: 19, fontWeight: '500' }}>{current?.title ?? 'Geen programma-informatie'}</Text>
      {current?.desc ? <Text numberOfLines={wide ? 2 : 1} style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 18 }}>{current.desc}</Text> : null}
    </View>
  );
  const channel = (
    <View pointerEvents="none" style={{ flex: wide ? 1 : undefined, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <ChannelLogo url={logo} name={name} width={54} height={34} />
      <Text numberOfLines={1} style={{ flexShrink: 1, color: '#fff', fontSize: 18, fontWeight: '700' }}>{name}</Text>
      {day ? <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '500', marginLeft: -4 }}>{day}</Text> : null}
    </View>
  );
  return (
    <Bottom>
      {wide ? (
        <>
          <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 }}>{channel}<Tools {...tools} /></View>
          <View style={{ flexDirection: 'row' }} pointerEvents="none">{text}</View>
        </>
      ) : (
        <>
          {channel}
          <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>{text}<Tools {...tools} /></View>
        </>
      )}
      {children}
    </Bottom>
  );
}

/** Onderkant bij terugkijken: net als live, met het programma van toen en het programma dat erna kwam. In de balk kun je spoelen. */
export function ArchiveBottom({ name, logo, programme, programmes, position, onSeek, onScrub, ...tools }: ToolProps & {
  name: string; logo?: string; programme: Programme; /** Tv-gids van de zender, zodra die er is */ programmes?: Programme[]; position: number; onSeek(seconds: number): void; onScrub(active: boolean): void;
}) {
  // De opname loopt iets langer door: dan is het volgende programma al begonnen
  const seen = programme.start + position * 1000;
  const found = nowAndNext(programmes, seen);
  const current = found.now ?? programme;
  const next = found.next ?? programmes?.find((p) => p.start >= current.stop);
  const offset = (current.start - programme.start) / 1000;
  const today = new Date().setHours(0, 0, 0, 0);
  const ago = Math.round((today - new Date(programme.start).setHours(0, 0, 0, 0)) / 864e5);
  const day = ago === 0 ? 'Vandaag' : ago === 1 ? 'Gisteren' : new Date(programme.start).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <ChannelBottom name={name} logo={logo} day={day} current={current} {...tools}>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        <View style={{ flex: MAIN }}>
          <Scrubber position={Math.max(0, position - offset)} duration={(current.stop - current.start) / 1000} from={current.start} onSeek={(s) => onSeek(offset + s)} onScrub={onScrub} />
        </View>
        <View pointerEvents="none" style={{ flex: 1 - MAIN }}>
          <View style={{ height: 24, justifyContent: 'center' }}><View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.24)' }} /></View>
          <Text numberOfLines={1} style={[styles.time, { marginTop: 1 }]}>{clock(next?.start ?? current.stop)}{next ? `  ${next.title}` : ''}</Text>
        </View>
      </View>
    </ChannelBottom>
  );
}

/** Onderkant voor live tv: zender, programma met omschrijving, en de balk met het volgende programma erachter. */
export function LiveBottom({ name, logo, now, behind, paused, programmes, ...tools }: ToolProps & {
  name: string; logo?: string; now: number; /** Zoveel seconden loop je achter; leeg als je live kijkt */ behind?: number; paused?: boolean; programmes?: Programme[];
}) {
  const late = behind !== undefined;
  /** Het moment dat je op het scherm ziet: bij een pauze blijft dat staan terwijl live doorloopt */
  const live = late ? Date.now() : now;
  const seen = live - (behind ?? 0) * 1000;
  const { now: current, next } = nowAndNext(programmes, seen);
  const [width, setWidth] = useState(0);
  const main = width * MAIN - 8;
  const x = current ? elapsed(current, seen) * main : 0;
  const edge = current && late ? elapsed(current, live) * main : 0;
  // De huidige tijd alleen tonen als hij niet over de tijden ernaast valt
  const showNow = !!current && x > 90 && x < main - 34;
  return (
    <ChannelBottom name={name} logo={logo} current={current} {...tools}>
      <View pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ width: Math.max(0, main), height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.24)', overflow: 'hidden' }}>
            {/* Lichter grijs: wat er live al is geweest maar jij nog niet hebt gezien */}
            <View style={{ position: 'absolute', width: edge, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.38)' }} />
            <View style={{ width: x, height: 5, borderRadius: 3, backgroundColor: '#fff' }} />
          </View>
          <View style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.24)' }} />
        </View>
        <View style={{ height: 18, marginTop: 7 }}>
          {current ? <Text style={[styles.time, { position: 'absolute', left: 0 }]}>{clock(current.start)}</Text> : null}
          {late && width ? (
            <View accessibilityLabel={`${paused ? 'Gepauzeerd, ' : ''}${formatTime(behind)} achter op live`} style={{ position: 'absolute', left: current ? Math.max(48, Math.min(main - LATE, x - LATE / 2)) : 0, width: LATE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {paused ? <Ionicons name="pause" size={14} color="#fff" /> : <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' }} />}
              <Text style={[styles.time, { color: '#fff' }]}>-{formatTime(behind)}</Text>
              <Text style={[styles.time, { color: 'rgba(255,255,255,0.5)' }]}>{clock(seen)}</Text>
            </View>
          ) : showNow ? (
            <View style={{ position: 'absolute', left: x - 26, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#E5484D' }} />
              <Text style={styles.time}>{clock(now)}</Text>
            </View>
          ) : null}
          {next ? <Text numberOfLines={1} style={[styles.time, { position: 'absolute', left: main + 8, right: 0 }]}>{clock(next.start)}  {next.title}</Text> : null}
        </View>
      </View>
    </ChannelBottom>
  );
}

const styles = StyleSheet.create({
  time: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
