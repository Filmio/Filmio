import { useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { InfoRow, openSettingsPage, SettingsCard, SettingsRow } from '@/components/settingsUI';
import { linkStatus, ServiceRow } from '@/components/settings/ServiceRow';
import { simklLink, simklReady } from '@/lib/simkl';
import { mdbSync, simklSync, traktSync } from '@/lib/syncs';
import { traktLink, traktReady } from '@/lib/trakt';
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
