import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { Bouncy } from '@/components/motion';
import { Theme } from '@/components/theme';
import { Glass, type MenuAnchor } from '@/components/ui';
import type { LiveView } from '@/lib/live';
import { playChannel } from '@/lib/player';
import { getPrefs, usePrefs } from '@/lib/prefs';
import { useUserData } from '@/state/AppState';
import * as Haptics from 'expo-haptics';
import type { Channel, Programme } from '@/lib/types';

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

/** Kop met terugknop links, titel in het midden (tikken gaat ook terug) en een knop rechts. */
export function LiveHeader({ title, chevron, right }: { title: string; chevron?: boolean; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, paddingHorizontal: Theme.pad, height: insets.top + 54 }}>
      <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 46 }}>
          <RoundButton label="Terug" onPress={() => router.back()}><Ionicons name="chevron-back" size={25} color="#fff" style={{ marginLeft: -3 }} /></RoundButton>
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={`${title}, terug naar alle mappen`} onPress={() => router.back()}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pressed ? 0.6 : 1, maxWidth: '100%' })}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 19, fontWeight: '600', flexShrink: 1 }}>{title}</Text>
            {chevron ? <Ionicons name="chevron-forward" size={17} color="rgba(255,255,255,0.6)" /> : null}
          </Pressable>
        </View>
        <View style={{ width: 46 }}>{right}</View>
      </View>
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

/** Beeldkwaliteit die in de naam van de zender staat. */
export function streamBadge(name: string): string | undefined {
  const n = name.toUpperCase();
  const quality = /\b(8K|4320P)\b/.test(n) ? '8K' : /\b(4K|UHD|2160P)\b/.test(n) ? '4K' : /\b(FHD|1080P?)\b/.test(n) ? 'FHD' : /\b(HD|720P)\b/.test(n) ? 'HD' : /\bSD\b/.test(n) ? 'SD' : undefined;
  const codec = /\b(HEVC|H\.?265)\b/.test(n) ? 'HEVC' : undefined;
  return [quality, codec].filter(Boolean).join(' · ') || undefined;
}

function ChannelName({ channel, size, line, style }: { channel: Channel; size: number; line: number; style?: object }) {
  const { streamBadge: badge } = usePrefs();
  const { favorites } = useUserData();
  const info = badge ? streamBadge(channel.raw ?? channel.name) : undefined;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 7 }, style]}>
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: size, lineHeight: line, fontWeight: '600', flexShrink: 1 }}>{channel.name}</Text>
      {favorites.has(channel.id) ? <Ionicons name="heart" size={size * 0.68} color="#F0524C" /> : null}
      {info ? <View style={{ borderRadius: 5, paddingHorizontal: 5, height: 17, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}><Text style={{ color: '#fff', fontSize: 10.5, fontWeight: '700' }}>{info}</Text></View> : null}
    </View>
  );
}
/** Zender ingedrukt houden: favoriet aan of uit. */
function useHoldFavorite(id: string) {
  const { toggleFavorite } = useUserData();
  return () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); toggleFavorite(id); };
}

function Bar({ value, height }: { value: number; height: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
      <View style={{ width: `${value * 100}%`, height, backgroundColor: '#fff' }} />
    </View>
  );
}

export const LIST_ROW = 98;

export const ChannelListRow = memo(function ChannelListRow({ channel, programme, now }: { channel: Channel; programme?: Programme; now: number }) {
  const hold = useHoldFavorite(channel.id);
  const { hideChannelNames } = usePrefs();
  return (
    <Pressable onPress={() => playChannel(channel)} onLongPress={hold} accessibilityHint="Houd ingedrukt voor favoriet" accessibilityLabel={`${channel.name}${programme ? `, ${programme.title}` : ''}`}
      style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: 'rgba(255,255,255,0.07)' }]}>
      <ChannelLogo url={channel.logoURL} name={channel.name} width={58} height={42} />
      <View style={{ flex: 1, height: LIST_ROW, justifyContent: programme && !hideChannelNames ? 'flex-start' : 'center', paddingTop: programme && !hideChannelNames ? 10 : 0 }}>
        {hideChannelNames && channel.logoURL ? null : <ChannelName channel={channel} size={19} line={26} />}
        <Text numberOfLines={1} style={{ color: programme ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)', fontSize: 16, lineHeight: 21 }}>{programme?.title ?? 'Geen programma-informatie'}</Text>
        {programme ? (
          <>
            <Text style={styles.time}>{timeRange(programme)}</Text>
            <View style={{ marginTop: 8 }}><Bar value={elapsed(programme, now)} height={3} /></View>
          </>
        ) : null}
      </View>
    </Pressable>
  );
});

export const GRID_GAP = 13;

export const ChannelGridCard = memo(function ChannelGridCard({ channel, programme, now, width }: { channel: Channel; programme?: Programme; now: number; width: number }) {
  const hold = useHoldFavorite(channel.id);
  const { hideChannelNames } = usePrefs();
  return (
    <Bouncy onPress={() => playChannel(channel)} onLongPress={hold} accessibilityHint="Houd ingedrukt voor favoriet" accessibilityLabel={`${channel.name}${programme ? `, ${programme.title}` : ''}`} style={{ width, height: 183 }}>
      <View style={{ height: 123, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
        <ChannelLogo url={channel.logoURL} name={channel.name} width={104} height={62} />
        {programme ? <View style={{ position: 'absolute', left: 8, right: 8, bottom: 7 }}><Bar value={elapsed(programme, now)} height={4} /></View> : null}
      </View>
      {hideChannelNames && channel.logoURL ? <View style={{ height: 8 }} /> : <ChannelName channel={channel} size={17} line={22} style={{ marginTop: 8 }} />}
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13.5, lineHeight: 18 }}>{programme?.title ?? ' '}</Text>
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
  listRow: { height: LIST_ROW, flexDirection: 'row', alignItems: 'center', gap: 16, paddingLeft: 18, paddingRight: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.16)' },
  time: { color: 'rgba(255,255,255,0.45)', fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
});
