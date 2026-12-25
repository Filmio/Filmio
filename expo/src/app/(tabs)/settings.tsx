import { TabEnter } from '@/components/TabEnter';
import { openSettingsPage, SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';

export default function SettingsTab() {
  return (
    <TabEnter tab="settings">
    <SettingsScreen title="Instellingen" enter>
      <SettingsCard title="Bibliotheek">
        <SettingsRow icon={{ ion: 'link-outline' }} label="Verbonden bronnen" subtitle="Playlists en mediaservers" onPress={() => openSettingsPage('verbindingen')} />
        <SettingsRow icon={{ ion: 'sync-outline' }} label="Synchroniseren" subtitle="Titels, zenders en tv-gids" onPress={() => openSettingsPage('inhoud')} />
        <SettingsRow icon={{ ion: 'arrow-down-circle-outline' }} label="Gedownload" subtitle="Films en afleveringen op je iPhone" onPress={() => openSettingsPage('downloads')} />
        <SettingsRow icon={{ mci: 'harddisk' }} label="Opslagbeheer" subtitle="Cache en gebruikte ruimte" onPress={() => openSettingsPage('opslag')} last />
      </SettingsCard>

      <SettingsCard title="Afspelen">
        <SettingsRow icon={{ ion: 'tv-outline' }} label="Videospeler" subtitle="Talen, versies en intro's" onPress={() => openSettingsPage('speler')} />
        <SettingsRow icon={{ ion: 'chatbox-ellipses-outline' }} label="Ondertiteling" subtitle="Lettertype, kleur en positie" onPress={() => openSettingsPage('ondertitels')} />
        <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Kijkvoortgang" subtitle="Trakt, Simkl en MDBList" onPress={() => openSettingsPage('kijkstatus')} last />
      </SettingsCard>

      <SettingsCard title="Persoonlijk">
        <SettingsRow icon={{ ion: 'color-wand-outline' }} label="Weergave" subtitle="Thema, tabbalk en posters" onPress={() => openSettingsPage('uiterlijk')} />
        <SettingsRow icon={{ ion: 'notifications-outline' }} label="Herinneringen" subtitle="Programma's en nieuwe afleveringen" onPress={() => openSettingsPage('meldingen')} last />
      </SettingsCard>

      <SettingsCard>
        <SettingsRow icon={{ mci: 'crown' }} label="Premium" subtitle="Extra functies" onPress={() => openSettingsPage('premium')} />
        <SettingsRow icon={{ ion: 'information-circle-outline' }} label="App-informatie" subtitle="Versie en updates" onPress={() => openSettingsPage('over')} last />
      </SettingsCard>
    </SettingsScreen>
    </TabEnter>
  );
}
