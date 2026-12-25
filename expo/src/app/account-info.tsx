import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import type { AccountInfo } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

const date = (ms?: number) => (ms ? new Date(ms).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '') : '—');
const num = (n?: number) => (n === undefined ? '—' : n.toLocaleString('nl-NL'));
const statusNL = (s?: string) => (!s ? '—' : /active/i.test(s) ? 'Actief' : /expired/i.test(s) ? 'Verlopen' : /banned/i.test(s) ? 'Geblokkeerd' : /disabled/i.test(s) ? 'Uitgeschakeld' : s);

/** Accountgegevens: status, data, verbindingen en aantallen van één playlist. */
export default function AccountInfoScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const library = useLibrary();
  const playlist = library.playlists.find((p) => p.id === id);
  const snap = library.playlistSnapshot(id);
  const [info, setInfo] = useState<AccountInfo | null>();

  useEffect(() => {
    if (!playlist) return;
    library.accountInfo(playlist).then(setInfo).catch(() => setInfo(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!playlist) return <SettingsScreen title="Accountgegevens" showBack><Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Account niet gevonden.</Text></SettingsScreen>;

  const loading = info === undefined && playlist.kind !== 'm3u';
  const rows: [string, string][] = playlist.kind === 'xtream'
    ? [
      ['Status', info === null ? 'Niet bereikbaar' : statusNL(info?.status)],
      ['Aangemaakt op', date(info?.createdAt)],
      ['Verloopt op', info?.expiresAt ? date(info.expiresAt) : info ? 'Onbeperkt' : '—'],
      ['Actieve verbindingen', num(info?.activeConnections)],
      ['Maximum verbindingen', num(info?.maxConnections)],
      ['Uitvoerformaten', info?.formats?.length ? info.formats.join(', ') : '—'],
    ]
    : playlist.kind === 'jellyfin' ? [['Status', info === null ? 'Niet bereikbaar' : statusNL(info?.status)], ['Server', info?.server ?? '—'], ['Versie', info?.version ?? '—'], ['Gebruiker', playlist.username], ['Bijgewerkt', snap ? new Date(snap.loadedAt).toLocaleString('nl-NL') : '—']]
    : [['Type', 'M3U-playlist'], ['Bijgewerkt', snap ? new Date(snap.loadedAt).toLocaleString('nl-NL') : '—']];
  if (playlist.kind !== 'jellyfin') rows.push(['Zenders', num(snap?.channels.length)]);
  rows.push(['Films', num(snap?.movies.length)], ['Series', num(snap?.series.length)]);

  return (
    <SettingsScreen title="Accountgegevens" showBack>
      <SettingsCard title={playlist.name}>
        {rows.map(([label, value], i) => (
          <SettingsRow key={label} label={label} chevron={false} last={i === rows.length - 1}
            right={loading && i < (playlist.kind === 'jellyfin' ? 3 : 6) ? <Loader /> : <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 18, maxWidth: 210, textAlign: 'right' }}>{value}</Text>} />
        ))}
      </SettingsCard>
    </SettingsScreen>
  );
}
