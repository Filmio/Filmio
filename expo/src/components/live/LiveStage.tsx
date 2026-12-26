import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Bouncy, FadeIn, Pop } from '@/components/motion';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { ButtonGlass, GlassMenu, type MenuAnchor, ProgressBar } from '@/components/ui';
import { nowAndNext } from '@/lib/epg';
import { reminderKey, useReminders } from '@/lib/reminders';
import type { Channel, Programme } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';
import { LivePreview, LiveTag } from './LivePreview';
import { ChannelLogo, clock, elapsed, timeRange } from './parts';
import { remind } from './remind';

/** Zo groot is het beeld rechtsboven */
const pictureWidth = (width: number) => Math.min(512, (width - Theme.pad * 3) * 0.47);
const stageHeight = (width: number) => pictureWidth(width) * 9 / 16;

/** Boven de lijst en de tv-gids op een iPad: links de zender en wat er is, rechts het beeld. */
export function LiveStage({ channel, start, now, playing, onPicture, onWatch }: {
  channel: Channel; /** Een programma van later, gekozen in de tv-gids */ start?: number; now: number; /** De zender speelt hier in het klein */ playing: boolean;
  onPicture(): void; /** Op het hele scherm */ onWatch(): void;
}) {
  const { width } = useWindowDimensions();
  const library = useLibrary();
  const reminders = useReminders();
  const { favorites, toggleFavorite } = useUserData();
  const kept = channel.epgID ? library.epg[channel.epgID] : undefined;
  // Staat er in de tv-gids van de app niets voor nu, dan bij de aanbieder zelf kijken
  const [asked, setAsked] = useState<{ id: string; list: Programme[] }>();
  const missing = !nowAndNext(kept, now).now;
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    const t = setTimeout(() => { library.channelGuide(channel).then((list) => { if (alive && list.length) setAsked({ id: channel.id, list }); }).catch(() => {}); }, 700);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel.id, missing]);
  const programmes = (missing && asked?.id === channel.id ? asked.list : undefined) ?? kept ?? [];
  const chosen = start ? programmes.find((p) => p.start === start && p.start > now) : undefined;
  const programme = chosen ?? nowAndNext(programmes, now).now;
  const later = programmes.filter((p) => p.start > now).slice(0, 7);
  const favorite = favorites.has(channel.id);
  const keyOf = (p: Programme) => reminderKey(channel.key ?? channel.id, p.start);
  const set = chosen ? !!reminders[keyOf(chosen)] : later.some((p) => reminders[keyOf(p)]);
  const [menu, setMenu] = useState<MenuAnchor>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bell = useRef<any>(null);
  // Van wat er nu is, valt niets te herinneren: dan kiezen uit wat erna komt
  const ring = () => { if (chosen) remind(keyOf(chosen), chosen, channel.name); else bell.current?.measureInWindow((x: number, y: number, w: number, h: number) => setMenu({ x, y, width: w, height: h })); };
  const minutes = programme ? Math.max(1, Math.ceil((programme.stop - now) / 60_000)) : 0;
  const day = chosen && new Date(chosen.start).getDate() !== new Date(now).getDate() ? `${new Date(chosen.start).toLocaleDateString('nl-NL', { weekday: 'long' })} ` : '';
  const picture = pictureWidth(width);
  const height = stageHeight(width);
  const tight = height < 240;
  return (
    <View style={{ height, flexDirection: 'row', gap: Theme.pad, paddingHorizontal: Theme.pad }}>
      <FadeIn key={`${channel.id}|${programme?.start}`} distance={8} style={{ flex: 1, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <ChannelLogo url={channel.logoURL} name={channel.name} width={tight ? 62 : 80} height={tight ? 42 : 54} />
          <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 18, fontWeight: '600' }}>{channel.name}</Text>
        </View>
        <Text numberOfLines={tight ? 1 : 2} style={{ color: '#fff', fontSize: tight ? 23 : 30, lineHeight: tight ? 28 : 36, fontWeight: '800', marginTop: tight ? 8 : 12 }}>{programme?.title ?? 'Geen programma-informatie'}</Text>
        {programme ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 5 }}>
            <Text style={styles.time}>{day}{timeRange(programme)}</Text>
            {chosen ? null : <View style={{ flex: 1, maxWidth: 190 }}><ProgressBar value={elapsed(programme, now)} height={4} /></View>}
            {chosen ? null : <Text style={styles.time}>nog {minutes} min</Text>}
          </View>
        ) : null}
        {programme?.desc ? <Text numberOfLines={tight ? 1 : 2} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 15, lineHeight: 20, marginTop: tight ? 7 : 11 }}>{programme.desc}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: tight ? 11 : 16 }}>
          <Bouncy onPress={onWatch} accessibilityRole="button" accessibilityLabel={`${channel.name} kijken op het hele scherm`} style={{ height: 46, borderRadius: 23, paddingHorizontal: 21, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#fff' }}>
            <Ionicons name="play" size={18} color="#000" />
            <Text style={{ color: '#000', fontSize: 17, fontWeight: '700' }}>Kijken</Text>
          </Bouncy>
          {chosen || later.length ? <View ref={bell} collapsable={false}><Round on={set} label={chosen ? (set ? 'Herinnering verwijderen' : 'Herinnering instellen') : 'Herinnering voor een volgend programma'} onPress={ring}><Ionicons name={set ? 'notifications' : 'notifications-outline'} size={21} color="#fff" /></Round></View> : null}
          <Round on={favorite} label={favorite ? 'Verwijderen uit favorieten' : 'Toevoegen aan favorieten'} onPress={() => toggleFavorite(channel.id)}><Ionicons name={favorite ? 'heart' : 'heart-outline'} size={22} color="#fff" /></Round>
        </View>
      </FadeIn>
      <Bouncy to={0.98} onPress={onPicture} accessibilityRole="button" accessibilityLabel={playing ? `${channel.name} op het hele scherm` : `${channel.name} hier afspelen`}
        style={{ width: picture, height, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.38)' }}>
        <ChannelLogo url={channel.logoURL} name={channel.name} width={150} height={86} />
        {playing ? <LivePreview key={channel.id} channel={channel} /> : null}
        {playing ? <View style={{ position: 'absolute', left: 14, top: 14 }}><LiveTag /></View> : null}
        <View style={{ position: 'absolute', right: 12, bottom: 12 }}>
          <ButtonGlass style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={playing ? 'expand' : 'play'} size={19} color="#fff" /></ButtonGlass>
        </View>
      </Bouncy>
      <GlassMenu anchor={menu} width={310} title="Herinnering" onClose={() => setMenu(undefined)} onSelect={(v) => { const p = later.find((x) => String(x.start) === v); if (p) remind(keyOf(p), p, channel.name); }}
        options={later.map((p) => ({ value: String(p.start), label: `${clock(p.start)}  ${p.title}`, icon: <Ionicons name={reminders[keyOf(p)] ? 'notifications' : 'notifications-outline'} size={17} color="#fff" /> }))} />
    </View>
  );
}

const Round = ({ on, label, onPress, children }: { on: boolean; label: string; onPress(): void; children: ReactNode }) => (
  <Bouncy onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}><Pop on={on}>{children}</Pop></Bouncy>
);

const styles = StyleSheet.create({ time: { color: Theme.secondaryText, fontSize: 15.5, fontVariant: ['tabular-nums'] } });
