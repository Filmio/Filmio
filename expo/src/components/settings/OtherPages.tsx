import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Theme } from '@/components/theme';
import { openSettingsPage, SettingsCard, SettingsRow } from '@/components/settingsUI';
import { linkStatus, ServiceRow } from '@/components/settings/ServiceRow';
import { simklLink, simklReady } from '@/lib/simkl';
import { mdbSync, simklSync, traktSync } from '@/lib/syncs';
import { traktLink, traktReady } from '@/lib/trakt';
import { clearCache, megabytes, readStorage, type StorageInfo } from '@/lib/storageInfo';
import { useSettings } from '@/state/AppState';

/** Wat ruimte inneemt, van wit naar grijs: dezelfde tint in de balk en voor de naam */
const PARTS: { id: string; label: string; shade: string; size(i: StorageInfo): number }[] = [
  { id: 'downloads', label: 'Downloads', shade: 'rgba(255,255,255,1)', size: (i) => i.downloads },
  { id: 'images', label: 'Afbeeldingen', shade: 'rgba(255,255,255,0.64)', size: (i) => i.images },
  { id: 'library', label: 'Bibliotheek', shade: 'rgba(255,255,255,0.45)', size: (i) => i.library },
  { id: 'info', label: 'Filminfo', shade: 'rgba(255,255,255,0.31)', size: (i) => i.info },
  { id: 'rest', label: 'Tijdelijk', shade: 'rgba(255,255,255,0.2)', size: (i) => i.web + i.other },
];

export function StoragePage() {
  const [info, setInfo] = useState<StorageInfo>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 4000); return () => clearTimeout(t); }, [done]);
  // Ook na het verwijderen van downloads klopt het dan weer als je terugkomt
  useFocusEffect(useCallback(() => { let alive = true; readStorage().then((x) => { if (alive) setInfo(x); }).catch(() => {}); return () => { alive = false; }; }, []));
  const total = info ? PARTS.reduce((n, p) => n + p.size(info), 0) : 0;
  const clear = async () => {
    setBusy(true);
    setDone(false);
    const ok = await clearCache().then(() => true).catch(() => false);
    const now = await readStorage().catch(() => undefined);
    if (now) setInfo(now);
    setBusy(false);
    if (ok) { setDone(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
  };
  return (
    <>
      <SettingsCard title="In gebruik">
        <View style={{ paddingHorizontal: 18, paddingTop: 13, paddingBottom: 18, gap: 15 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={{ color: '#fff', fontSize: 36, fontWeight: '700', letterSpacing: -0.8 }}>{info ? megabytes(total) : '…'}</Text>
            {info?.free ? <Text style={{ color: Theme.secondaryText, fontSize: 16 }}>{`${megabytes(info.free)} vrij`}</Text> : null}
          </View>
          <View accessible={false} style={{ flexDirection: 'row', gap: 3, height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: total ? 'transparent' : 'rgba(255,255,255,0.12)' }}>
            {info ? PARTS.filter((p) => p.size(info) > 0).map((p) => <View key={p.id} style={{ flexGrow: p.size(info) / total, flexBasis: 0, minWidth: 9, backgroundColor: p.shade }} />) : null}
          </View>
        </View>
        {PARTS.map((p, i) => {
          const size = info ? megabytes(p.size(info)) : '…';
          const open = p.id === 'downloads' ? () => openSettingsPage('downloads') : undefined;
          return (
            <Pressable key={p.id} disabled={!open} onPress={open} accessibilityRole={open ? 'button' : 'text'} accessibilityLabel={`${p.label}, ${size}`} style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: i ? 43 : 18, marginRight: 18 }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 18 }}>
                <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: p.shade, marginRight: 14 }} />
                <Text style={{ color: '#fff', fontSize: 18, flex: 1 }}>{p.label}</Text>
                <Text style={{ color: Theme.secondaryText, fontSize: 17, fontVariant: ['tabular-nums'] }}>{size}</Text>
                {open ? <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" style={{ marginLeft: 5, marginRight: -6 }} /> : null}
              </View>
            </Pressable>
          );
        })}
      </SettingsCard>
      <SettingsCard>
        <SettingsRow icon={{ ion: done ? 'checkmark-circle-outline' : 'trash-bin-outline' }} label={busy ? 'Cache wordt gewist…' : done ? 'Cache gewist' : 'Cache wissen'} value={info && !busy && !done ? megabytes(info.images + info.info) : undefined} destructive chevron={false} last onPress={busy ? undefined : clear} />
      </SettingsCard>
    </>
  );
}

export function WatchStatePage() {
  const { mdblistKey, activeProfileID } = useSettings();
  const trakt = traktLink.useLink(activeProfileID);
  const simkl = simklLink.useLink(activeProfileID);
  const list = [
    { id: 'mdblist' as const, linked: !!mdblistKey, sync: mdbSync.useStatus(), ready: true },
    { id: 'trakt' as const, linked: !!trakt.link, sync: traktSync.useStatus(), ready: traktReady },
    { id: 'simkl' as const, linked: !!simkl.link, sync: simklSync.useStatus(), ready: simklReady },
  ];
  const linked = list.filter((x) => x.linked);
  const others = list.filter((x) => !x.linked);
  return (
    <>
      {linked.length ? (
        <SettingsCard title="Gekoppeld">
          {linked.map(({ id, sync }, i) => { const { text, dot } = linkStatus(sync, sync.busy); return <ServiceRow key={id} service={id} status={text} dot={dot} onPress={() => openSettingsPage(id)} last={i === linked.length - 1} />; })}
        </SettingsCard>
      ) : null}
      {others.length ? (
        <SettingsCard title={linked.length ? 'Meer diensten' : 'Diensten'}>
          {others.map(({ id, ready }, i) => (ready ? <ServiceRow key={id} service={id} status="Niet gekoppeld" onPress={() => openSettingsPage(id)} last={i === others.length - 1} /> : <ServiceRow key={id} service={id} soon last={i === others.length - 1} />))}
        </SettingsCard>
      ) : null}
    </>
  );
}
