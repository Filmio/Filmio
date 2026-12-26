import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentType } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { SortPage } from '@/components/settings/SortPage';
import { AccountsPage } from '@/components/settings/AccountsPage';
import { AboutPage, SourcesPage } from '@/components/settings/AboutPages';
import { ContentPage, LayoutPages } from '@/components/settings/ContentPages';
import { LabelsPage, LookPage, TabsPage, ThemePage } from '@/components/settings/LookPages';
import { LivePage } from '@/components/settings/LivePage';
import { DownloadsPage } from '@/components/settings/DownloadsPage';
import { MdbListPage } from '@/components/settings/MdbListPage';
import { SimklPage, TraktPage } from '@/components/settings/CodePage';
import { NotificationsPage } from '@/components/settings/NotificationsPage';
import { WatchStatePage } from '@/components/settings/OtherPages';
import { ButtonsPage, LanguagePage, PicturePage, PlayerPage, SubtitlesPage } from '@/components/settings/PlayerPages';
import { SettingsCard, SettingsScreen, SwitchRow } from '@/components/settingsUI';
import { BigButton } from '@/components/settings/LinkedService';
import { Theme } from '@/components/theme';
import { ProfileAvatar } from '@/components/ui';
import { type Profile, useSettings } from '@/state/AppState';

export const PAGES: Record<string, [title: string, page: ComponentType]> = {
  verbindingen: ['Playlists', AccountsPage], inhoud: ['Content & Discovery', ContentPage], livetv: ['Live-tv & EPG', LivePage], overzicht: ['Rijen en volgorde', LayoutPages],
  downloads: ['Downloads', DownloadsPage],
  speler: ['Playback', PlayerPage], beeld: ['Video decoding', PicturePage], knoppen: ['Player-knoppen', ButtonsPage], sorteren: ['Prioriteit', SortPage], ondertitels: ['Subtitles', SubtitlesPage],
  kijkstatus: ['Integrations', WatchStatePage], mdblist: ['MDBList', MdbListPage], trakt: ['Trakt', TraktPage], simkl: ['Simkl', SimklPage], profielen: ['Profielen', Profiles],
  uiterlijk: ['Layout', LookPage], thema: ['Theme', ThemePage], tabbalk: ['Tab bar', TabsPage], labels: ['Labels verwijderen', LabelsPage], meldingen: ['Notifications', NotificationsPage],
  taal: ['Taal', LanguagePage], over: ['', AboutPage], bronnen: ['Bronnen en licenties', SourcesPage],
};
const LANGUAGE_TITLES: Record<string, string> = { audioLang: 'Preferred audio', subtitleLang: 'Preferred language' };

export default function SettingsPage() {
  const { page = '', key = '' } = useLocalSearchParams<{ page: string; key?: string }>();
  const [title, Page] = PAGES[page] ?? ['Instellingen', ComingSoon];
  return <SettingsScreen title={LANGUAGE_TITLES[key] ?? title} showBack><Page /></SettingsScreen>;
}

function Profiles() {
  const settings = useSettings();
  const manage = (p: Profile) => {
    const options = [
      ...(p.id !== settings.activeProfileID ? ['Gebruik dit profiel'] : []),
      'Profiel bewerken',
      'Profiel verwijderen',
      'Annuleren',
    ];
    const handle = (i: number) => {
      const o = options[i];
      if (o === 'Gebruik dit profiel') settings.selectProfile(p.id);
      else if (o === 'Profiel bewerken') router.push({ pathname: '/new-profile', params: { id: p.id } });
      else if (o === 'Profiel verwijderen') {
        Alert.alert('Profiel verwijderen?', `De kijkgegevens, favorieten en lijst van "${p.name}" worden verwijderd.`, [
          { text: 'Annuleren', style: 'cancel' },
          { text: 'Verwijderen', style: 'destructive', onPress: () => settings.removeProfile(p.id) },
        ]);
      }
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ title: p.name, options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: options.indexOf('Profiel verwijderen'), userInterfaceStyle: 'dark' }, handle);
    } else {
      Alert.alert(p.name, undefined, options.map((o, i) => ({ text: o, style: o === 'Annuleren' ? 'cancel' as const : 'default' as const, onPress: () => handle(i) })));
    }
  };
  return (
    <>
      <SettingsCard footer={settings.showWhoOnStart ? undefined : 'Zet aan om meerdere profielen te gebruiken, elk met eigen playlists en instellingen.'}>
        <SwitchRow icon={{ ion: 'people-outline' }} label="Profielen inschakelen" value={settings.showWhoOnStart} onChange={settings.setShowWhoOnStart} last />
      </SettingsCard>
      {settings.showWhoOnStart ? (
        <>
      <SettingsCard title="Profielen" footer="Elk profiel heeft eigen playlists, instellingen, Verder kijken en Favorieten. Tik op een profiel om het te bewerken.">
        {settings.profiles.map((p, i) => (
          <Pressable key={p.id} onPress={() => router.push({ pathname: '/new-profile', params: { id: p.id } })} onLongPress={() => manage(p)} style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingHorizontal: 18 }}>
              <ProfileAvatar size={42} profile={p} index={i} />
              <Text numberOfLines={1} style={{ color: '#fff', fontSize: 18, flex: 1 }}>{p.name}</Text>
              {p.id === settings.activeProfileID ? <Text style={{ color: Theme.secondaryText, fontSize: 16 }}>Actief</Text> : null}
              <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.4)" />
            </View>
            {i < settings.profiles.length - 1 ? <View style={{ height: 0.5, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 74, marginRight: 18 }} /> : null}
          </Pressable>
        ))}
      </SettingsCard>
      <BigButton icon="add" light label="Profiel toevoegen" onPress={() => router.push('/new-profile')} />
        </>
      ) : null}
    </>
  );
}

function ComingSoon() {
  return (
    <SettingsCard>
      <View style={{ alignItems: 'center', gap: 10, padding: 28 }}>
        <Ionicons name="construct-outline" size={40} color={Theme.secondaryText} />
        <Text style={{ color: '#fff', fontSize: 19, fontWeight: '600' }}>Binnenkort beschikbaar</Text>
        <Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Deze instelling wordt in een volgende versie van Watchtivo toegevoegd.</Text>
      </View>
    </SettingsCard>
  );
}
