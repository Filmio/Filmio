import { useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { View } from 'react-native';
import { InfoRow, openSettingsPage, SettingsCard, SettingsRow } from '@/components/settingsUI';
import { GREEN, Pill, RED, ServiceCard } from '@/components/settings/ServiceCard';
import { useSyncStatus } from '@/lib/mdbSync';
import { clearCache, megabytes, readStorage, type StorageInfo } from '@/lib/storageInfo';
import { useSettings } from '@/state/AppState';

export function StoragePage() {
  const [info, setInfo] = useState<StorageInfo>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 4000); return () => clearTimeout(t); }, [done]);
  useEffect(() => { let alive = true; readStorage().then((x) => { if (alive) setInfo(x); }).catch(() => {}); return () => { alive = false; }; }, []);
  const show = (n?: number) => (n === undefined ? '…' : megabytes(n));
  const total = info ? info.images + info.info + info.web + info.other : undefined;
  const clear = async () => {
    setBusy(true);
    setDone(false);
    const ok = await clearCache().then(() => true).catch(() => false);
    setInfo(await readStorage().catch(() => undefined));
    setBusy(false);
    if (ok) { setDone(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
  };
  return (
    <>
      <SettingsCard>
        <SettingsRow icon={{ ion: done ? 'checkmark-circle-outline' : 'trash-bin-outline' }} label={busy ? 'Cache wordt gewist…' : done ? 'Cache gewist' : 'Cache wissen'} destructive chevron={false} last onPress={busy ? undefined : clear} />
      </SettingsCard>
      <SettingsCard title="Cache-inhoud">
        <InfoRow label="Totaal" value={show(total)} />
        <InfoRow label="Afbeeldingen" subtitle="Posters, achtergronden en logo's" value={show(info?.images)} />
        <InfoRow label="Film- en serie-info" subtitle="Beschrijvingen, scores en bronnen" value={show(info?.info)} />
        <InfoRow label="Webverzoeken" subtitle="Tijdelijk bewaarde serverantwoorden" value={show(info?.web)} />
        <InfoRow label="Overig" subtitle="Overige tijdelijke bestanden" value={show(info?.other)} last />
      </SettingsCard>
      <SettingsCard title="Blijft bewaard">
        <InfoRow label="Bibliotheek" subtitle="Zenders, films, series en gids" value={show(info?.library)} />
        <InfoRow label="Downloads" value={show(info?.downloads)} last />
      </SettingsCard>
    </>
  );
}

export function WatchStatePage() {
  const { mdblistKey } = useSettings();
  const sync = useSyncStatus();
  const linked = !!mdblistKey;
  return (
    <View style={{ gap: 14 }}>
      <ServiceCard service="mdblist" onPress={() => openSettingsPage('mdblist')} status={!linked ? 'Niet gekoppeld' : sync.busy ? 'Wordt bijgewerkt…' : sync.error ?? 'Gekoppeld'}
        dot={!linked ? undefined : sync.busy ? '#FFD60A' : sync.error ? RED : GREEN}>
        <View style={{ alignItems: 'flex-end' }}><Pill label={linked ? 'Beheren' : 'Koppelen'} /></View>
      </ServiceCard>
      {(['trakt', 'simkl'] as const).map((x) => (
        <ServiceCard key={x} service={x} status="Niet gekoppeld" onPress={() => openSettingsPage(x)}>
          <View style={{ alignItems: 'flex-end' }}><Pill label="Binnenkort" quiet /></View>
        </ServiceCard>
      ))}
    </View>
  );
}
