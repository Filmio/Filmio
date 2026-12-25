import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsField, SwitchRow } from '@/components/settingsUI';
import { Segments } from '@/components/SetupStep';
import type { Playlist, PlaylistKind } from '@/lib/types';

export const KIND_NAMES: Record<PlaylistKind, string> = { xtream: 'Xtream', m3u: 'M3U', jellyfin: 'Jellyfin' };

/** Wat er met de favorieten en kijkvoortgang van een Jellyfin-account gebeurt: bij toevoegen en bij bewerken. */
export function ServerOptions({ value, onChange }: { value: Pick<Playlist, 'favoritesIn' | 'favoritesOut' | 'syncProgress'>; onChange(patch: Partial<Playlist>): void }) {
  return (
    <>
      <SettingsCard title="Favorieten">
        <SwitchRow label="Favorieten van de server overnemen" value={value.favoritesIn !== false} onChange={(favoritesIn) => onChange({ favoritesIn })} />
        <SwitchRow label="Favorieten uit Watchtivo op de server zetten" value={value.favoritesOut === true} onChange={(favoritesOut) => onChange({ favoritesOut })} last />
      </SettingsCard>
      <SettingsCard>
        <SwitchRow label="Kijkvoortgang synchroniseren" value={value.syncProgress !== false} onChange={(syncProgress) => onChange({ syncProgress })} last />
      </SettingsCard>
    </>
  );
}

/** De gegevens van een nieuwe playlist invullen: gebruikt bij de eerste keer, bij een nieuw profiel en in Instellingen. */
export function usePlaylistForm(startKind: PlaylistKind = 'xtream') {
  const [kind, setKind] = useState<PlaylistKind>(startKind);
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  /** Alleen bij Jellyfin */
  const [options, setOptions] = useState<Partial<Playlist>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const valid = server.trim().length > 0 && (kind === 'm3u' || (username.trim().length > 0 && (kind === 'jellyfin' || password.length > 0)));

  /** Probeert de playlist met wat er is ingevuld; gaat er iets mis, dan staat de reden in `warning`. */
  const connect = async (submit: (playlist: Playlist, password: string) => Promise<void>, name = '') => {
    if (!valid || busy) return;
    setBusy(true);
    setError(undefined);
    const host = server.trim().match(/^(?:https?:\/\/)?([^/:?#]+)/i)?.[1] ?? KIND_NAMES[kind];
    try {
      await submit({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: name.trim() || host, kind, server: server.trim(), username: username.trim(), ...(kind === 'jellyfin' ? { showLive: false, ...options } : {}) }, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return {
    kind, valid, busy, connect,
    kinds: <Segments value={kind} options={[{ value: 'xtream', label: 'Xtream' }, { value: 'm3u', label: 'M3U' }, { value: 'jellyfin', label: 'Jellyfin' }]} onChange={setKind} />,
    options: kind === 'jellyfin' ? <ServerOptions value={options} onChange={(patch) => setOptions((o) => ({ ...o, ...patch }))} /> : null,
    fields: kind !== 'm3u' ? (
      <>
        <SettingsField placeholder={kind === 'jellyfin' ? 'Server-URL, bijv. http://server:8096' : 'Server-URL, bijv. http://server.tv:8080'} value={server} onChangeText={setServer} keyboardType="url" />
        <SettingsField placeholder="Gebruikersnaam" value={username} onChangeText={setUsername} textContentType="username" />
        <SettingsField placeholder="Wachtwoord" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" last />
      </>
    ) : (
      <SettingsField placeholder="M3U-URL" value={server} onChangeText={setServer} keyboardType="url" multiline last />
    ),
    warning: error ? (
      <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,169,77,0.12)' }}>
        <Ionicons name="warning" size={20} color="#FFA94D" />
        <Text style={{ color: '#FFA94D', flex: 1 }}>{error}</Text>
      </View>
    ) : null,
  };
}
