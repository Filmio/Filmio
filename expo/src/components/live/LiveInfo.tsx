import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Bouncy, FadeIn, Pop } from '@/components/motion';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { ButtonGlass, GlassBack, ProgressBar } from '@/components/ui';
import { nowAndNext } from '@/lib/epg';
import { reminderKey, useReminders } from '@/lib/reminders';
import type { Channel, Programme } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';
import { LivePreview } from './LivePreview';
import { ChannelLogo, clock, elapsed, timeRange } from './parts';
import { remind } from './remind';

/** Rechts naast de lijst op een iPad: de zender in het klein, wat er nu is en wat erna komt. */
export function LiveInfo({ channel, now, playing, onOpen }: { channel: Channel; now: number; /** Aangetikt in de lijst: dan speelt hij hier */ playing: boolean; onOpen(): void }) {
  const library = useLibrary();
  const reminders = useReminders();
  const { favorites, toggleFavorite } = useUserData();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => setStatus('loading'), [playing]);
  const kept = channel.epgID ? library.epg[channel.epgID] : undefined;
  // Staat er in de tv-gids van de app niets voor nu, dan bij de aanbieder zelf kijken
  const [asked, setAsked] = useState<Programme[]>();
  const missing = !nowAndNext(kept, now).now;
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    const t = setTimeout(() => { library.channelGuide(channel).then((l) => { if (alive && l.length) setAsked(l); }).catch(() => {}); }, 700);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel.id, missing]);
  const programmes = (missing && asked) || kept;
  const current = nowAndNext(programmes, now).now;
  const later = (programmes ?? []).filter((p) => p.start > now).slice(0, 12);
  const favorite = favorites.has(channel.id);
  return (
    <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
      <Bouncy to={0.98} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${channel.name} op het hele scherm`}
        style={{ aspectRatio: 16 / 9, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.38)' }}>
        {playing && status === 'error' ? null : <ChannelLogo url={channel.logoURL} name={channel.name} width={150} height={86} />}
        {playing ? <LivePreview channel={channel} onStatus={setStatus} /> : null}
        {playing && status === 'loading' ? <View style={styles.center}><Loader size={34} /></View> : null}
        {playing && status === 'error' ? <View style={[styles.center, { backgroundColor: 'rgba(0,0,0,0.55)' }]}><Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Deze zender speelt nu niet</Text></View> : null}
        <View style={{ position: 'absolute', right: 12, bottom: 12 }}>
          <ButtonGlass style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={playing ? 'expand' : 'play'} size={19} color="#fff" /></ButtonGlass>
        </View>
      </Bouncy>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, paddingHorizontal: 4 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ color: '#fff', fontSize: 22, fontWeight: '700' }}>{current?.title ?? channel.name}</Text>
          <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 15, marginTop: 3 }}>{current ? `${channel.name} · ${timeRange(current)}` : 'Geen programma-informatie'}</Text>
        </View>
        <Pressable onPress={() => toggleFavorite(channel.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={favorite ? 'Verwijderen uit favorieten' : 'Toevoegen aan favorieten'}>
          <Pop on={favorite}><Ionicons name={favorite ? 'heart' : 'heart-outline'} size={26} color="#fff" /></Pop>
        </Pressable>
      </View>
      {current ? <View style={{ marginTop: 12, paddingHorizontal: 4 }}><ProgressBar value={elapsed(current, now)} height={4} /></View> : null}
      {current?.desc ? <Text numberOfLines={5} style={{ color: 'rgba(255,255,255,0.7)', fontSize: 15, lineHeight: 20, marginTop: 12, paddingHorizontal: 4 }}>{current.desc}</Text> : null}
      {later.length ? (
        <FadeIn distance={12} style={{ marginTop: 24 }}>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 10, paddingHorizontal: 4 }}>Hierna</Text>
          <View style={{ borderRadius: 24, overflow: 'hidden' }}>
            <GlassBack radius={24} dim={0.07} blur={25} />
            {later.map((p, i) => {
              const key = reminderKey(channel.key ?? channel.id, p.start);
              const set = !!reminders[key];
              return (
                <View key={p.start} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 17, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: 'rgba(255,255,255,0.14)' }}>
                  <Text style={{ width: 48, color: Theme.secondaryText, fontSize: 15, fontVariant: ['tabular-nums'] }}>{clock(p.start)}</Text>
                  <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 16, fontWeight: '600' }}>{p.title}</Text>
                  <Pressable onPress={() => { remind(key, p, channel.name); }} accessibilityRole="button" accessibilityLabel={`${set ? 'Herinnering verwijderen' : 'Herinnering instellen'}: ${p.title}`} style={{ width: 50, height: 52, alignItems: 'center', justifyContent: 'center' }}>
                    <Pop on={set}><Ionicons name={set ? 'notifications' : 'notifications-outline'} size={20} color="#fff" /></Pop>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </FadeIn>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ center: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center' } });
