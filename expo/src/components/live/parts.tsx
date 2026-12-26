import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FolderButton } from '@/components/FolderPanel';
import { useHoldMenu } from '@/components/HoldMenu';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { Bouncy } from '@/components/motion';
import { Theme } from '@/components/theme';
import { Glass, type MenuAnchor } from '@/components/ui';
import type { LiveView } from '@/lib/live';
import { isPad } from '@/lib/pad';
import { playChannel } from '@/lib/player';
import { getPrefs, usePrefs } from '@/lib/prefs';
import { useUserData } from '@/state/AppState';
import type { Channel, Programme } from '@/lib/types';
import { ChannelMenu } from './ChannelMenu';

/** Huidige tijd, elke 30 seconden bijgewerkt en meteen als je de app weer opent. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30_000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return now;
}

const two = (n: number) => String(n).padStart(2, '0');
/** Tijd volgens Instellingen → Uiterlijk → Tijdnotatie. */
export const clock = (ms: number) => { const d = new Date(ms); const h = d.getHours(); return getPrefs().clock === '12' ? `${h % 12 || 12}:${two(d.getMinutes())} ${h < 12 ? 'am' : 'pm'}` : `${two(h)}:${two(d.getMinutes())}`; };
export const timeRange = (p: Programme) => `${clock(p.start)} – ${clock(p.stop)}`;
export const elapsed = (p: Programme, now: number) => Math.min(1, Math.max(0, (now - p.start) / (p.stop - p.start)));

export function LiveScreen({ children }: { children: ReactNode }) {
  const ambient = useAmbientURL();
  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      {children}
    </View>
  );
}

export function RoundButton({ onPress, label, children }: { onPress(anchor: MenuAnchor): void; label: string; children: ReactNode }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const press = () => ref.current?.measureInWindow((x: number, y: number, width: number, height: number) => onPress({ x, y, width, height }));
  const box = { width: 46, height: 44, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Pressable ref={ref} onPress={press} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Glass style={box}>{children}</Glass>
    </Pressable>
  );
}

/** Zoeken en de weergave kiezen */
function LiveTools({ view, onSearch, onView }: { view?: LiveView; onSearch?(): void; onView?(anchor: MenuAnchor): void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pill = useRef<any>(null);
  const openViews = () => pill.current?.measureInWindow((x: number, y: number, width: number, height: number) => onView?.({ x, y, width, height }));
  return (
    <View ref={pill} collapsable={false}>
      <Glass style={{ width: 90, height: 44, flexDirection: 'row' }}>
        <Pressable onPress={onSearch} accessibilityRole="button" accessibilityLabel="Zenders zoeken" style={styles.half}><Ionicons name="search" size={21} color="#fff" /></Pressable>
        <Pressable onPress={openViews} accessibilityRole="button" accessibilityLabel="Weergave kiezen" style={styles.half}><ViewIcon view={view ?? 'list'} size={23} /></Pressable>
      </Glass>
    </View>
  );
}

/** Zoveel hoger is de kop van Live op een iPad: de naam van de map staat daar onder de knoppen */
export const LIVE_TOP = isPad ? 44 : 0;

/** Kop: links de drie streepjes voor de mappen, in het midden de map, rechts zoeken en de weergave. */
export function LiveHeader({ title, bare, open, aside, view, right, onMenu, onBack, onTitle, onSearch, onView }: {
  title: string; /** Alleen de knoppen, zonder de naam van de map eronder */ bare?: boolean; open?: boolean; /** De knoppen rechts schuiven opzij voor de balk met mappen */ aside?: Animated.AnimatedInterpolation<number>; view?: LiveView; right?: ReactNode;
  onMenu?(): void; /** In plaats van de drie streepjes: terug */ onBack?(): void; onTitle?(): void; onSearch?(): void; onView?(anchor: MenuAnchor): void;
}) {
  const insets = useSafeAreaInsets();
  const name = (
    <Pressable disabled={!onTitle} hitSlop={12} accessibilityRole={onTitle ? 'button' : 'header'} accessibilityLabel={onTitle ? `${title}, ${onBack ? 'terug' : 'mappen'}` : title} onPress={onTitle}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1, maxWidth: '100%' })}>
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: isPad ? 25 : 20, fontWeight: isPad ? '700' : '600', flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
  /** Met de mappen open geen titel, net als bij Films en Series */
  const hide = { opacity: open ? 0 : 1, pointerEvents: open ? 'none' : 'auto' } as const;
  return (
    // Boven de balk met mappen, zodat de drie streepjes te zien blijven
    <View pointerEvents="box-none" style={{ zIndex: 2, paddingTop: insets.top + 5, paddingHorizontal: Theme.pad, height: insets.top + (bare ? 0 : LIVE_TOP) + 58 }}>
      <View pointerEvents="box-none" style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {/* Even breed als de knoppen rechts, zodat de titel echt in het midden staat */}
        <View style={{ width: 90 }}>
          {onMenu ? (
            <FolderButton open={!!open} onPress={onMenu} />
          ) : onBack ? (
            <View style={{ alignSelf: 'flex-start' }}><RoundButton label="Terug" onPress={onBack}><Ionicons name="chevron-back" size={25} color="#fff" style={{ marginLeft: -3 }} /></RoundButton></View>
          ) : null}
        </View>
        {/* Op een iPad staat hier de tabbalk; de titel komt dan eronder */}
        <View style={[{ flex: 1, alignItems: 'center' }, hide]} accessibilityElementsHidden={open}>{isPad ? null : name}</View>
        <Animated.View style={{ width: 90, alignItems: 'flex-end', transform: aside ? [{ translateX: aside }] : [] }}>
          {right ?? <LiveTools view={view} onSearch={onSearch} onView={onView} />}
        </Animated.View>
      </View>
      {isPad && !bare ? <View style={[{ height: LIVE_TOP, marginTop: 6, justifyContent: 'center', alignItems: 'flex-start' }, hide]} accessibilityElementsHidden={open}>{name}</View> : null}
    </View>
  );
}

export function ViewIcon({ view, size }: { view: LiveView; size: number }) {
  if (view === 'guide') {
    const line = size > 22 ? 2 : 1.5;
    const rule = { position: 'absolute', backgroundColor: '#fff' } as const;
    const h = size * 0.8;
    return (
      <View style={{ width: size, height: h, borderWidth: line, borderColor: '#fff', borderRadius: size * 0.16 }}>
        <View style={[rule, { left: 0, right: 0, top: h / 3 - line, height: line }]} />
        <View style={[rule, { left: 0, right: 0, top: (h * 2) / 3 - line * 1.3, height: line }]} />
        <View style={[rule, { top: 0, bottom: 0, left: size / 2 - line * 1.5, width: line }]} />
      </View>
    );
  }
  return <Ionicons name={view === 'grid' ? 'grid-outline' : 'list'} size={view === 'grid' ? size * 0.92 : size} color="#fff" />;
}

/** Alleen het zenderlogo, zonder vlak erachter; zonder logo de zendernaam. */
export const ChannelLogo = memo(function ChannelLogo({ url, name, width, height }: { url?: string; name: string; width: number; height: number }) {
  const [failed, setFailed] = useState<string>();
  const { rawLogos } = usePrefs();
  return (
    // Uit: het logo op een zacht vlak, zodat donkere logo's beter leesbaar zijn
    <View style={[{ width, height, alignItems: 'center', justifyContent: 'center' }, rawLogos || !url ? null : { borderRadius: 8, padding: 4, backgroundColor: 'rgba(255,255,255,0.14)' }]}>
      {url && failed !== url ? (
        <Image source={url} style={{ width: '100%', height: '100%' }} contentFit="contain" recyclingKey={url} onError={() => setFailed(url)} />
      ) : (
        <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.8)', fontSize: width > 80 ? 14 : 11, fontWeight: '700', textAlign: 'center' }}>{name}</Text>
      )}
    </View>
  );
});

/** Beeldkwaliteit die in de naam van de zender staat, om bronnen uit elkaar te houden. */
export function streamBadge(name: string): string | undefined {
  const n = name.toUpperCase();
  const quality = /\b(8K|4320P)\b/.test(n) ? '8K' : /\b(4K|UHD|2160P)\b/.test(n) ? '4K' : /\b(FHD|1080P?)\b/.test(n) ? 'FHD' : /\b(HD|720P)\b/.test(n) ? 'HD' : /\bSD\b/.test(n) ? 'SD' : undefined;
  const codec = /\b(HEVC|H\.?265)\b/.test(n) ? 'HEVC' : undefined;
  return [quality, codec].filter(Boolean).join(' · ') || undefined;
}

function ChannelName({ channel, size, line, style }: { channel: Channel; size: number; line: number; style?: object }) {
  const { favorites } = useUserData();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 7 }, style]}>
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: size, lineHeight: line, fontWeight: '600', flexShrink: 1 }}>{channel.name}</Text>
      {favorites.has(channel.id) ? <Ionicons name="heart" size={size * 0.68} color="#fff" /> : null}
    </View>
  );
}
function Bar({ value, height }: { value: number; height: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
      <View style={{ width: `${value * 100}%`, height, backgroundColor: '#fff' }} />
    </View>
  );
}

export const LIST_ROW = 90;

/** Zender in de lijst: de naam groot, met daaronder het programma van nu, de tijd en hoever het is. */
export const ChannelListRow = memo(function ChannelListRow({ channel, programme, now, chosen, onPress = playChannel }: { channel: Channel; programme?: Programme; now: number; /** Als kaart, op een iPad: staat hij erboven in beeld? */ chosen?: boolean; onPress?(channel: Channel): void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const frame = useRef<any>(null);
  const menu = useHoldMenu(frame);
  const { hideChannelNames } = usePrefs();
  const nameless = hideChannelNames && !!channel.logoURL;
  const card = chosen === undefined ? undefined : [styles.card, chosen && { backgroundColor: 'rgba(255,255,255,0.2)' }];
  const content = (
    <>
      <ChannelLogo url={channel.logoURL} name={channel.name} width={58} height={44} />
      <View style={[styles.listText, card && { height: 76, borderBottomWidth: 0 }]}>
        {programme ? (
          <>
            {nameless ? <Text numberOfLines={1} style={{ color: '#fff', fontSize: 18.5, lineHeight: 24, fontWeight: '600' }}>{programme.title}</Text> : <ChannelName channel={channel} size={18.5} line={24} />}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {nameless ? null : <Text numberOfLines={1} style={{ flexShrink: 1, color: 'rgba(255,255,255,0.72)', fontSize: 15, lineHeight: 20 }}>{programme.title}</Text>}
              <Text numberOfLines={1} style={styles.time}>{timeRange(programme)}</Text>
            </View>
            <View style={{ marginTop: 6 }}><Bar value={elapsed(programme, now)} height={3} /></View>
          </>
        ) : (
          <>
            {nameless ? null : <ChannelName channel={channel} size={18.5} line={24} />}
            <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.45)', fontSize: 15, lineHeight: 20 }}>Geen programma-informatie</Text>
          </>
        )}
      </View>
    </>
  );
  return (
    <>
      <Pressable ref={frame} onPress={() => onPress(channel)} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" accessibilityLabel={`${channel.name}${programme ? `, ${programme.title}` : ''}`}
        style={({ pressed }) => [styles.listRow, card, pressed && { backgroundColor: card ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.07)' }, menu.anchor && { opacity: 0 }]}>
        {content}
      </Pressable>
      {menu.anchor ? <ChannelMenu anchor={menu.anchor} channel={channel} now={now} shrink={0.96} preview={<View style={[styles.listRow, card]}>{content}</View>} onClose={menu.close} /> : null}
    </>
  );
});

export const GRID_GAP = 13;

export const ChannelGridCard = memo(function ChannelGridCard({ channel, programme, now, width }: { channel: Channel; programme?: Programme; now: number; width: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const frame = useRef<any>(null);
  const menu = useHoldMenu(frame);
  const { hideChannelNames } = usePrefs();
  const content = (
    <>
      <View style={{ height: 123, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
        <ChannelLogo url={channel.logoURL} name={channel.name} width={104} height={62} />
        {programme ? <View style={{ position: 'absolute', left: 8, right: 8, bottom: 7 }}><Bar value={elapsed(programme, now)} height={4} /></View> : null}
      </View>
      {hideChannelNames && channel.logoURL ? <View style={{ height: 8 }} /> : <ChannelName channel={channel} size={18.5} line={24} style={{ marginTop: 8 }} />}
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.5)', fontSize: 15, lineHeight: 20 }}>{programme?.title ?? ' '}</Text>
    </>
  );
  return (
    <Bouncy onPress={() => playChannel(channel)} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" accessibilityLabel={`${channel.name}${programme ? `, ${programme.title}` : ''}`} style={{ width, height: 188 }}>
      <View ref={frame} collapsable={false} style={{ height: 188, opacity: menu.anchor ? 0 : 1 }}>{content}</View>
      {menu.anchor ? <ChannelMenu anchor={menu.anchor} channel={channel} now={now} preview={<View style={{ width }}>{content}</View>} onClose={menu.close} /> : null}
    </Bouncy>
  );
});

export function LiveEmpty({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, marginTop: 90, paddingHorizontal: 36 }}>
      <Ionicons name={icon} size={40} color={Theme.secondaryText} />
      <Text style={{ color: '#fff', fontSize: 18, fontWeight: '600', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: Theme.secondaryText, fontSize: 15, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  listRow: { height: LIST_ROW, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: isPad ? 22 : 14 },
  card: { height: 76, paddingLeft: 14, borderRadius: 22, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)' },
  listText: { flex: 1, height: LIST_ROW, justifyContent: 'center', paddingRight: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.13)' },
  time: { color: 'rgba(255,255,255,0.5)', fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
});
