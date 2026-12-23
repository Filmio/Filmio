import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Bouncy, FadeIn } from '@/components/motion';
import { SettingsCard } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { ProgressBar } from '@/components/ui';
import { type Download, localFile, removeDownload, startDownload, useDownloads } from '@/lib/downloads';
import { play } from '@/lib/player';
import { megabytes } from '@/lib/storageInfo';
import { posterFromSeries } from '@/lib/utils';
import { useLibrary, useUserData } from '@/state/AppState';

const active = (d: Download) => d.state === 'busy' || d.state === 'wait';
const total = (list: Download[]) => list.reduce((n, d) => n + d.bytes, 0);

/** Downloads (ontwerp C): bovenaan groot wat nu binnenkomt, daaronder wat klaar is. */
export function DownloadsPage() {
  const list = useDownloads();
  const library = useLibrary();
  const { progress } = useUserData();
  const [editing, setEditing] = useState(false);
  const [unfolded, setUnfolded] = useState<string>();

  const watch = (d: Download) => { const file = localFile(d.id); if (file) play({ ...d.request, url: file, startAt: progress[d.id]?.position ?? 0 }); };
  const ask = (items: Download[], name: string) => {
    const stop = items.every(active);
    Alert.alert(stop ? 'Download stoppen?' : items.length > 1 ? `${items.length} downloads verwijderen?` : 'Download verwijderen?', name, [
      { text: 'Annuleren', style: 'cancel' }, { text: stop ? 'Stoppen' : 'Verwijderen', style: 'destructive', onPress: () => items.forEach((d) => removeDownload(d.id)) },
    ]);
  };
  const label = (d: Download) => [d.request.title, d.request.subtitle].filter(Boolean).join(' · ');

  if (!list.length) {
    return (
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 130 }}>
        <Ionicons name="download-outline" size={54} color="rgba(255,255,255,0.35)" />
        <Text style={{ color: '#fff', fontSize: 21, fontWeight: '700' }}>Geen downloads</Text>
      </View>
    );
  }

  const busy = list.find((d) => d.state === 'busy');
  // De oudste in de wachtrij is als eerste aan de beurt
  const waiting = list.filter((d) => d.state === 'wait').reverse();
  const failed = list.filter((d) => d.state === 'failed');
  const ready = list.filter((d) => d.state === 'done');
  // Afleveringen van dezelfde serie bij elkaar
  const groups = new Map<string, Download[]>();
  for (const d of ready) { const k = d.request.seriesID ?? d.id; groups.set(k, [...(groups.get(k) ?? []), d]); }

  const seriesArt = (id: string) => { const x = library.series.find((s) => s.id === id); return x ? posterFromSeries(x).posterURL : undefined; };
  const heading = (title: string, right?: string, press?: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 6, paddingBottom: 10 }}>
      <Text style={{ flex: 1, color: '#fff', fontSize: 20, fontWeight: '700' }}>{title}</Text>
      {right ? <Pressable onPress={press} disabled={!press} hitSlop={12} accessibilityRole="button"><Text style={{ color: press ? '#fff' : Theme.secondaryText, fontSize: 16, fontWeight: press ? '600' : '400' }}>{right}</Text></Pressable> : null}
    </View>
  );
  const row = (d: Download, o: { title: string; sub: string; warn?: boolean; art?: string; icon: keyof typeof Ionicons.glyphMap; onPress(): void; remove: Download[]; cross?: boolean; last: boolean; indent?: boolean }) => {
    const seen = d.state === 'done' && progress[d.id]?.duration ? progress[d.id].position / progress[d.id].duration : 0;
    return (
      <View key={d.id + (o.indent ? '-e' : '')}>
        <Pressable onPress={o.onPress} onLongPress={() => ask(o.remove, o.title)} accessibilityLabel={`${o.title}, ${o.sub}`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: o.indent ? 34 : 14, paddingRight: 16, paddingVertical: 9, opacity: pressed ? 0.6 : 1 })}>
          {editing ? <Pressable onPress={() => ask(o.remove, o.title)} hitSlop={12} accessibilityLabel={`${o.title} verwijderen`}><Ionicons name="remove-circle" size={25} color="#FF6B5E" /></Pressable> : null}
          <View style={{ width: o.indent ? 84 : 92, height: o.indent ? 48 : 58, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
            {o.art ? <Image source={o.art} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="film-outline" size={22} color="rgba(255,255,255,0.4)" />}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>{o.title}</Text>
            <Text numberOfLines={2} style={{ color: o.warn ? '#FFA94D' : 'rgba(255,255,255,0.58)', fontSize: 14 }}>{o.sub}</Text>
            {seen > 0.01 && o.icon === 'play' ? <ProgressBar value={Math.min(1, seen)} height={3} /> : null}
          </View>
          {o.cross
            ? <Pressable onPress={() => removeDownload(d.id)} hitSlop={12} accessibilityLabel={`${o.title} stoppen`}><Ionicons name="close" size={23} color="rgba(255,255,255,0.7)" /></Pressable>
            : <Ionicons name={o.icon} size={22} color="rgba(255,255,255,0.8)" />}
        </Pressable>
        {o.last ? null : <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 120, marginRight: 18 }} />}
      </View>
    );
  };

  return (
    <>
      {busy ? (
        <FadeIn distance={10}>
          <View style={{ height: 230, borderRadius: 30, overflow: 'hidden', backgroundColor: '#34506B' }}>
            {busy.request.imageURL ? <Image source={busy.request.imageURL} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
            <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0.1)', 'rgba(0,0,0,0.85)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
            <View style={{ flex: 1, padding: 18, justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(0,0,0,0.5)' }}><Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>Wordt gedownload</Text></View>
                <Bouncy onPress={() => removeDownload(busy.id)} accessibilityLabel="Download stoppen" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }}><Ionicons name="close" size={22} color="#fff" /></Bouncy>
              </View>
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 24, fontWeight: '700' }}>{busy.request.title}</Text>
                    <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 15 }}>
                      {[busy.request.subtitle, busy.progress > 0 ? `${megabytes(busy.bytes)} van ${megabytes(busy.bytes / busy.progress)}` : megabytes(busy.bytes)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {busy.progress > 0 ? <Text style={{ color: '#fff', fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{Math.round(busy.progress * 100)}%</Text> : null}
                </View>
                {busy.progress > 0 ? <ProgressBar value={busy.progress} height={5} /> : null}
              </View>
            </View>
          </View>
        </FadeIn>
      ) : null}

      {waiting.length ? (
        <View>
          {heading('In de wachtrij', `${waiting.length}`)}
          <SettingsCard>{waiting.map((d, i) => row(d, { title: d.request.title, sub: d.request.subtitle ?? 'Film', art: d.request.imageURL, icon: 'close', cross: true, onPress: () => ask([d], label(d)), remove: [d], last: i === waiting.length - 1 }))}</SettingsCard>
        </View>
      ) : null}

      {failed.length ? (
        <View>
          {heading('Niet gelukt', ready.length ? undefined : editing ? 'Klaar' : 'Wijzig', () => setEditing(!editing))}
          <SettingsCard>{failed.map((d, i) => row(d, { title: d.request.title, sub: [d.request.subtitle, 'Tik om opnieuw te proberen'].filter(Boolean).join(' · '), warn: true, art: d.request.imageURL, icon: 'refresh', onPress: () => startDownload(d.request), remove: [d], last: i === failed.length - 1 }))}</SettingsCard>
        </View>
      ) : null}

      {ready.length ? (
        <View>
          {heading(`Klaar om te kijken · ${megabytes(total(ready))}`, editing ? 'Klaar' : 'Wijzig', () => setEditing(!editing))}
            <SettingsCard>
              {[...groups].map(([key, items], g) => {
                const lastGroup = g === groups.size - 1;
                const d = items[0];
                if (!d.request.seriesID) return row(d, { title: d.request.title, sub: `${d.request.archive ? d.request.subtitle : 'Film'} · ${megabytes(d.bytes)}`, art: d.request.imageURL, icon: 'play', onPress: () => watch(d), remove: [d], last: lastGroup });
                if (items.length === 1) return row(d, { title: d.request.title, sub: [d.request.subtitle, megabytes(d.bytes)].filter(Boolean).join(' · '), art: d.request.imageURL, icon: 'play', onPress: () => watch(d), remove: [d], last: lastGroup });
                const open = unfolded === key;
                const sorted = [...items].sort((a, b) => (a.request.subtitle ?? '').localeCompare(b.request.subtitle ?? '', 'nl', { numeric: true }));
                return (
                  <View key={key}>
                    {row(d, { title: d.request.title, sub: `${items.length} afleveringen · ${megabytes(total(items))}`, art: seriesArt(key) ?? d.request.imageURL, icon: open ? 'chevron-down' : 'chevron-forward', onPress: () => setUnfolded(open ? undefined : key), remove: items, last: lastGroup && !open })}
                    {open ? sorted.map((e, i) => row(e, { title: e.request.subtitle ?? e.request.title, sub: megabytes(e.bytes), art: e.request.imageURL, icon: 'play', onPress: () => watch(e), remove: [e], indent: true, last: lastGroup && i === sorted.length - 1 })) : null}
                  </View>
                );
              })}
            </SettingsCard>
        </View>
      ) : null}
    </>
  );
}
