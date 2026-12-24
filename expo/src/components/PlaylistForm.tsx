import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { SettingsField } from '@/components/settingsUI';
import { Segments } from '@/components/SetupStep';
import type { Playlist, PlaylistKind } from '@/lib/types';

/** De gegevens van een nieuwe playlist invullen: gebruikt bij de eerste keer, bij een nieuw profiel en in Instellingen. */
export function usePlaylistForm(startKind: PlaylistKind = 'xtream') {
  const [kind, setKind] = useState<PlaylistKind>(startKind);
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const valid = server.trim().length > 0 && (kind === 'm3u' || (username.trim().length > 0 && password.length > 0));

  /** Probeert de playlist met wat er is ingevuld; gaat er iets mis, dan staat de reden in `warning`. */
  const connect = async (submit: (playlist: Playlist, password: string) => Promise<void>, name = '') => {
    if (!valid || busy) return;
    setBusy(true);
    setError(undefined);
    const host = server.trim().match(/^(?:https?:\/\/)?([^/:?#]+)/i)?.[1] ?? (kind === 'xtream' ? 'Xtream' : 'M3U');
    try {
      await submit({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: name.trim() || host, kind, server: server.trim(), username: username.trim() }, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return {
    kind, valid, busy, connect,
    kinds: <Segments value={kind} options={[{ value: 'xtream', label: 'Xtream' }, { value: 'm3u', label: 'M3U' }]} onChange={setKind} />,
    fields: kind === 'xtream' ? (
      <>
        <SettingsField placeholder="Server-URL, bijv. http://server.tv:8080" value={server} onChangeText={setServer} keyboardType="url" />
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
