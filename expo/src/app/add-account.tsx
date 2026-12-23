import { router } from 'expo-router';
import { SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';

/** Account toevoegen: kies het soort verbinding. Later komen hier meer integraties bij. */
export default function AddAccountScreen() {
  return (
    <SettingsScreen title="Account toevoegen" showBack>
      <SettingsCard title="IPTV">
        <SettingsRow icon={{ ion: 'person-circle-outline' }} label="Xtream" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'xtream' } })} />
        <SettingsRow icon={{ ion: 'list-outline' }} label="M3U" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'm3u' } })} last />
      </SettingsCard>
    </SettingsScreen>
  );
}
