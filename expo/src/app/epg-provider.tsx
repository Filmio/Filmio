import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { BigButton } from '@/components/settings/LinkedService';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsScreen, SwitchRow } from '@/components/settingsUI';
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
      <SettingsCard>
        <SwitchRow icon={{ ion: 'power-outline' }} label="Ingeschakeld" value={enabled} onChange={setEnabled} last />
      </SettingsCard>
      <BigButton label="Opslaan" light onPress={save} />
    </SettingsScreen>
  );
}
