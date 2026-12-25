import { router } from 'expo-router';
import { JELLYFIN_ICON } from '@/components/PlaylistForm';
import { SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';

/** Account toevoegen: kies het soort verbinding. */
export default function AddAccountScreen() {
  return (
    <SettingsScreen title="Account toevoegen" showBack>
      <SettingsCard title="IPTV">
        <SettingsRow icon={{ ion: 'person-circle-outline' }} label="Xtream" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'xtream' } })} />
        <SettingsRow icon={{ ion: 'list-outline' }} label="M3U" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'm3u' } })} last />
      </SettingsCard>
      <SettingsCard title="Mediaserver">
        <SettingsRow icon={JELLYFIN_ICON} label="Jellyfin" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'jellyfin' } })} last />
      </SettingsCard>
    </SettingsScreen>
  );
}
