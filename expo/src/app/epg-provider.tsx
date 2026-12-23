import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsRow, SettingsScreen, SettingsSwitch } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { useLibrary } from '@/state/AppState';

/** Provider-EPG aan- of uitzetten (eigen scherm, zoals het ontwerp). */
export default function EPGProviderScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const library = useLibrary();
  const playlist = library.playlists.find((p) => p.id === id);
  const [enabled, setEnabled] = useState(playlist?.epgProvider !== false);

  if (!playlist) return <SettingsScreen title="Provider" showBack><Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Account niet gevonden.</Text></SettingsScreen>;

  const save = async () => {
    const changed = enabled !== (playlist.epgProvider !== false);
    await library.updatePlaylist({ ...playlist, epgProvider: enabled });
    router.back();
    if (changed) library.refreshEPG();
  };

  return (
    <SettingsScreen title="Provider" showBack>
      <SettingsCard title="Instellingen">
        <SettingsRow label="Ingeschakeld" chevron={false} last
          right={<SettingsSwitch value={enabled} onValueChange={setEnabled} />} />
      </SettingsCard>
      <SettingsCard>
        <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Opslaan" chevron={false} onPress={save} last />
      </SettingsCard>
    </SettingsScreen>
  );
}
