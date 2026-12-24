import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsField, SettingsRow, SettingsScreen } from '@/components/settingsUI';
import { keepForSetup } from '@/lib/firstSetup';
import { checkPlaylist } from '@/lib/playlist';
import type { PlaylistKind } from '@/lib/types';
import { NEW_PROFILE_NAME, useLibrary, useSettings } from '@/state/AppState';

/** Xtream- of M3U-account toevoegen, in de stijl van de instellingen. */
export default function AddPlaylistScreen() {
  const params = useLocalSearchParams<{ kind?: PlaylistKind }>();
  const library = useLibrary();
  const settings = useSettings();
  /** Eerste keer openen: eerst nog het profiel instellen, daarna pas laden */
  const first = library.playlists.length === 0 && settings.profiles.length === 1 && settings.profiles[0].name === NEW_PROFILE_NAME;
  const [kind, setKind] = useState<PlaylistKind>(params.kind ?? 'xtream');
  const [name, setName] = useState('');
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const valid = server.trim().length > 0 && (kind === 'm3u' || (username.trim().length > 0 && password.length > 0));

  const connect = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(undefined);
    let host = kind === 'xtream' ? 'Xtream' : 'M3U';
    const m = server.trim().match(/^(?:https?:\/\/)?([^/:?#]+)/i);
    if (m) host = m[1];
    try {
      const playlist = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: name.trim() || host,
        kind,
        server: server.trim(),
        username: username.trim(),
      };
      if (first) {
        await checkPlaylist(kind, playlist.server, playlist.username, password);
        keepForSetup(playlist, password);
        setBusy(false);
        router.push({ pathname: '/new-profile', params: { setup: '1' } });
        return;
      }
      await library.addPlaylist(playlist, password);
      setBusy(false);
      if (library.playlists.length === 0) router.replace('/');
      else if (router.canGoBack()) router.dismissTo({ pathname: '/settings-page', params: { page: 'verbindingen' } });
      else router.replace('/');
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <SettingsScreen ownKeyboard title={params.kind ? (kind === 'xtream' ? 'Xtream toevoegen' : 'M3U toevoegen') : 'Account toevoegen'} showBack>
        {!params.kind ? (
          <View style={{ flexDirection: 'row', padding: 3, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)' }}>
            {(['xtream', 'm3u'] as const).map((k) => (
              <Pressable key={k} onPress={() => setKind(k)} style={{ flex: 1, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === k ? 'rgba(255,255,255,0.22)' : 'transparent' }}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>{k === 'xtream' ? 'Xtream' : 'M3U'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <SettingsCard footer={kind === 'xtream' ? 'Je wachtwoord wordt veilig in de iOS-sleutelhanger bewaard.' : 'Plak de volledige link naar je .m3u- of .m3u8-bestand.'}>
          <SettingsField placeholder="Naam (optioneel)" value={name} onChangeText={setName} autoCapitalize="words" />
          {kind === 'xtream' ? (
            <>
              <SettingsField placeholder="Server-URL, bijv. http://server.tv:8080" value={server} onChangeText={setServer} keyboardType="url" />
              <SettingsField placeholder="Gebruikersnaam" value={username} onChangeText={setUsername} textContentType="username" />
              <SettingsField placeholder="Wachtwoord" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" last />
            </>
          ) : (
            <SettingsField placeholder="M3U-URL" value={server} onChangeText={setServer} keyboardType="url" multiline last />
          )}
        </SettingsCard>

        {error ? (
          <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,169,77,0.12)' }}>
            <Ionicons name="warning" size={20} color="#FFA94D" />
            <Text style={{ color: '#FFA94D', flex: 1 }}>{error}</Text>
          </View>
        ) : null}

        <SettingsCard>
          <SettingsRow icon={{ ion: first ? 'arrow-forward-circle-outline' : 'checkmark-circle-outline' }} label={first ? (busy ? 'Controleren…' : 'Volgende') : busy ? 'Verbinden en laden…' : 'Verbinden'} chevron={false} last
            right={busy ? <Loader /> : null} onPress={valid && !busy ? connect : undefined} />
        </SettingsCard>
      </SettingsScreen>
    </KeyboardAvoidingView>
  );
}
