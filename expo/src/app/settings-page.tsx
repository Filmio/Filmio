import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentType, useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { AboutPage, PrivacyPage, SourcesPage } from '@/components/settings/AboutPages';
import { ContentPage, LayoutPages } from '@/components/settings/ContentPages';
import { LabelsPage, LookPage, TabsPage, ThemePage } from '@/components/settings/LookPages';
import { DownloadsPage } from '@/components/settings/DownloadsPage';
import { MdbListPage } from '@/components/settings/MdbListPage';
import { NotificationsPage } from '@/components/settings/NotificationsPage';
import { ServiceSoon } from '@/components/settings/ServiceCard';
import { StoragePage, WatchStatePage } from '@/components/settings/OtherPages';
import { ButtonsPage, LanguagePage, PicturePage, PlayerPage, SubtitlesPage } from '@/components/settings/PlayerPages';
import type { AccountInfo, Playlist } from '@/lib/types';
import { SettingsCard, SettingsRow, SettingsScreen, SettingsSwitch } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { ProfileAvatar } from '@/components/ui';
import { type Profile, useLibrary, useSettings } from '@/state/AppState';

const PAGES: Record<string, [title: string, page: ComponentType]> = {
  verbindingen: ['Verbindingen', Connections], inhoud: ['Inhoud', ContentPage], overzicht: ['Overzicht bewerken', LayoutPages],
  downloads: ['Downloads', DownloadsPage], opslag: ['Opslag', StoragePage],
  speler: ['Speler', PlayerPage], beeld: ['Beeld', PicturePage], knoppen: ['Knoppenvolgorde', ButtonsPage], ondertitels: ['Ondertitels', SubtitlesPage],
  kijkstatus: ['Kijkstatus', WatchStatePage], mdblist: ['MDBList', MdbListPage], trakt: ['Trakt', () => <ServiceSoon service="trakt" />], simkl: ['Simkl', () => <ServiceSoon service="simkl" />], profielen: ['Profielen', Profiles],
  uiterlijk: ['Uiterlijk', LookPage], thema: ['Kleurthema', ThemePage], tabbalk: ['Tabbalk indelen', TabsPage], labels: ['Zenderlabels en categorieën verbergen', LabelsPage], meldingen: ['Meldingen', NotificationsPage],
  taal: ['Taal', LanguagePage], groepen: ['Groepen', ComingSoon], premium: ['Watchtivo Premium', ComingSoon], over: ['', AboutPage], privacy: ['Privacy', PrivacyPage], bronnen: ['Bronnen en licenties', SourcesPage],
};
const LANGUAGE_TITLES: Record<string, string> = { audioLang: 'Audiotaal', subtitleLang: 'Ondertiteltaal', metaLang: 'Metadata-taal' };

export default function SettingsPage() {
  const { page = '', key = '' } = useLocalSearchParams<{ page: string; key?: string }>();
  const [title, Page] = PAGES[page] ?? ['Instellingen', ComingSoon];
  return <SettingsScreen title={LANGUAGE_TITLES[key] ?? title} showBack><Page /></SettingsScreen>;
}

/** Statusregel per account, bv. "● Online · 0 van 1 in gebruik" of "● Online · Alleen VOD". */
export function accountStatusLine(p: Playlist, info: AccountInfo | null | undefined) {
  if (p.enabled === false) return 'Uitgeschakeld';
  const parts: string[] = [];
  if (info === undefined) parts.push('● Controleren…');
  else if (info === null) parts.push('● Offline');
  else parts.push(info.status && !/active/i.test(info.status) ? `● ${info.status}` : '● Online');
  if (p.showLive === false && p.showVOD !== false) parts.push('Alleen VOD');
  else if (p.showVOD === false && p.showLive !== false) parts.push('Alleen live tv');
  else if (p.showVOD === false && p.showLive === false) parts.push('Niets zichtbaar');
  else if (info?.maxConnections !== undefined) parts.push(`${info.activeConnections ?? 0} van ${info.maxConnections} in gebruik`);
  else if (p.kind === 'm3u') parts.push('M3U');
  return parts.join(' · ');
}

function Connections() {
  const library = useLibrary();
  const [infos, setInfos] = useState<Record<string, AccountInfo | null>>({});
  useEffect(() => {
    let alive = true;
    for (const p of library.playlists) {
      if (p.kind !== 'xtream') { setInfos((prev) => ({ ...prev, [p.id]: library.playlistSnapshot(p.id) ? {} : null })); continue; }
      library.accountInfo(p).then((info) => alive && setInfos((prev) => ({ ...prev, [p.id]: info })))
        .catch(() => alive && setInfos((prev) => ({ ...prev, [p.id]: null })));
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.playlists]);

  return (
    <>
      <SettingsCard title="Accounts">
        {library.playlists.map((p) => (
          <SettingsRow key={p.id} icon={{ ion: 'person-circle-outline' }} label={p.name} subtitle={accountStatusLine(p, infos[p.id])}
            onPress={() => router.push({ pathname: '/account', params: { id: p.id } })} />
        ))}
        <SettingsRow icon={{ ion: 'add-circle-outline' }} label="Account toevoegen" onPress={() => router.push('/add-account')} last />
      </SettingsCard>
    </>
  );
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
        <SettingsRow label="Profielen inschakelen" chevron={false} last onPress={() => settings.setShowWhoOnStart(!settings.showWhoOnStart)}
          right={<SettingsSwitch value={settings.showWhoOnStart} onValueChange={settings.setShowWhoOnStart} />} />
      </SettingsCard>
      {settings.showWhoOnStart ? (
        <>
      <SettingsCard title="Profielen" footer="Elk profiel heeft eigen playlists, instellingen, Verder kijken, Mijn lijst en Favorieten. Tik op een profiel om het te bewerken.">
        {settings.profiles.map((p, i) => (
          <Pressable key={p.id} onPress={() => router.push({ pathname: '/new-profile', params: { id: p.id } })} onLongPress={() => manage(p)} style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingHorizontal: 18 }}>
              <ProfileAvatar size={42} profile={p} index={i} />
              <Text numberOfLines={1} style={{ color: '#fff', fontSize: 19, flex: 1 }}>{p.name}</Text>
              {p.id === settings.activeProfileID ? <Text style={{ color: Theme.secondaryText, fontSize: 16 }}>Actief</Text> : null}
              <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.4)" />
            </View>
            {i < settings.profiles.length - 1 ? <View style={{ height: 0.5, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 74, marginRight: 18 }} /> : null}
          </Pressable>
        ))}
      </SettingsCard>
      <SettingsCard>
        <SettingsRow icon={{ ion: 'person-add-outline' }} label="Profiel toevoegen" chevron={false} last
          onPress={() => router.push('/new-profile')} />
      </SettingsCard>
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
