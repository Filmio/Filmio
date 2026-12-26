import { router } from 'expo-router';
import { KIND_ICONS } from '@/components/PlaylistForm';
import { SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';

/** Account toevoegen: kies het soort verbinding. */
export default function AddAccountScreen() {
  return (
    <SettingsScreen title="Account toevoegen" showBack>
      <SettingsCard title="Playlist">
        <SettingsRow icon={KIND_ICONS.xtream} label="Xtream" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'xtream' } })} />
        <SettingsRow icon={KIND_ICONS.m3u} label="M3U" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'm3u' } })} last />
      </SettingsCard>
      <SettingsCard title="Mediaserver">
        <SettingsRow icon={KIND_ICONS.jellyfin} label="Jellyfin" onPress={() => router.push({ pathname: '/add-playlist', params: { kind: 'jellyfin' } })} last />
      </SettingsCard>
    </SettingsScreen>
  );
}
