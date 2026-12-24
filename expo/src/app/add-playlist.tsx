import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView } from 'react-native';
import { Loader } from '@/components/Loader';
import { usePlaylistForm } from '@/components/PlaylistForm';
import { SettingsCard, SettingsField, SettingsRow, SettingsScreen } from '@/components/settingsUI';
import { SetupStep } from '@/components/SetupStep';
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
  const [name, setName] = useState('');
  const form = usePlaylistForm(params.kind);

  if (first) return (
    <SetupStep step={1} total={5} from={0} title="Voeg je playlist toe" button="Verbinden" disabled={!form.valid} busy={form.busy}
      onNext={() => form.connect(async (playlist, password) => {
        await checkPlaylist(playlist.kind, playlist.server, playlist.username, password);
        keepForSetup(playlist, password);
        router.push({ pathname: '/new-profile', params: { setup: '1' } });
      })}>
      {form.kinds}
      <SettingsCard>{form.fields}</SettingsCard>
      {form.warning}
    </SetupStep>
  );

  const add = () => form.connect(async (playlist, password) => {
    await library.addPlaylist(playlist, password);
    if (library.playlists.length === 0) router.replace('/');
    else if (router.canGoBack()) router.dismissTo({ pathname: '/settings-page', params: { page: 'verbindingen' } });
    else router.replace('/');
  }, name);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <SettingsScreen ownKeyboard title={params.kind ? (form.kind === 'xtream' ? 'Xtream toevoegen' : 'M3U toevoegen') : 'Account toevoegen'} showBack>
        {params.kind ? null : form.kinds}

        <SettingsCard footer={form.kind === 'xtream' ? 'Je wachtwoord wordt veilig in de iOS-sleutelhanger bewaard.' : 'Plak de volledige link naar je .m3u- of .m3u8-bestand.'}>
          <SettingsField placeholder="Naam (optioneel)" value={name} onChangeText={setName} autoCapitalize="words" />
          {form.fields}
        </SettingsCard>

        {form.warning}

        <SettingsCard>
          <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label={form.busy ? 'Verbinden en laden…' : 'Verbinden'} chevron={false} last
            right={form.busy ? <Loader /> : null} onPress={form.valid && !form.busy ? add : undefined} />
        </SettingsCard>
      </SettingsScreen>
    </KeyboardAvoidingView>
  );
}
