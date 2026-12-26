import { openSettingsPage, SettingsCard } from '@/components/settingsUI';
import { linkStatus, ServiceRow } from '@/components/settings/ServiceRow';
import { simklLink, simklReady } from '@/lib/simkl';
import { mdbSync, simklSync, traktSync } from '@/lib/syncs';
import { traktLink, traktReady } from '@/lib/trakt';
import { useSettings } from '@/state/AppState';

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
