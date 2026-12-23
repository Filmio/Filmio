import { TabEnter } from '@/components/TabEnter';
import { openSettingsPage, SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';

export default function SettingsTab() {
  return (
    <TabEnter tab="settings">
    <SettingsScreen title="Instellingen" enter>
      <SettingsCard title="Media">
        <SettingsRow icon={{ ion: 'link-outline' }} label="Verbindingen" subtitle="Playlists toevoegen en beheren" onPress={() => openSettingsPage('verbindingen')} />
        <SettingsRow icon={{ ion: 'sync-outline' }} label="Inhoud" subtitle="Vernieuwen, tv-gids en sorteren" onPress={() => openSettingsPage('inhoud')} />
        <SettingsRow icon={{ ion: 'arrow-down-circle-outline' }} label="Downloads" subtitle="Titels offline bekijken" onPress={() => openSettingsPage('downloads')} />
        <SettingsRow icon={{ mci: 'harddisk' }} label="Opslag" subtitle="Cache en gebruikte ruimte" onPress={() => openSettingsPage('opslag')} last />
      </SettingsCard>

      <SettingsCard title="Afspeelopties">
        <SettingsRow icon={{ ion: 'tv-outline' }} label="Speler" subtitle="Talen, bronnen, spoelen en intro's" onPress={() => openSettingsPage('speler')} />
        <SettingsRow icon={{ ion: 'chatbox-ellipses-outline' }} label="Ondertitels" subtitle="Lettertype, kleur en positie" onPress={() => openSettingsPage('ondertitels')} />
        <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Kijkstatus" subtitle="Bekeken en voortgang" onPress={() => openSettingsPage('kijkstatus')} last />
      </SettingsCard>

      <SettingsCard title="Personalisatie">
        <SettingsRow icon={{ ion: 'people' }} label="Profielen" subtitle="Wie kijkt er?" onPress={() => openSettingsPage('profielen')} />
        <SettingsRow icon={{ ion: 'color-wand-outline' }} label="Uiterlijk" subtitle="Thema, tabbalk en posters" onPress={() => openSettingsPage('uiterlijk')} />
        <SettingsRow icon={{ ion: 'grid-outline' }} label="Groepen" subtitle="Je eigen verzamelingen" onPress={() => openSettingsPage('groepen')} />
        <SettingsRow icon={{ ion: 'notifications-outline' }} label="Meldingen" subtitle="Herinneringen en nieuwe afleveringen" onPress={() => openSettingsPage('meldingen')} last />
      </SettingsCard>

      <SettingsCard>
        <SettingsRow icon={{ mci: 'crown' }} label="Watchtivo Premium" subtitle="Extra functies" onPress={() => openSettingsPage('premium')} />
        <SettingsRow icon={{ ion: 'information-circle-outline' }} label="Over" subtitle="Versie en informatie" onPress={() => openSettingsPage('over')} last />
      </SettingsCard>
    </SettingsScreen>
    </TabEnter>
  );
}
