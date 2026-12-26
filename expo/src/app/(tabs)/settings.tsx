import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurredBackdrop } from '@/components/MediaHome';
import { FadeIn } from '@/components/motion';
import { Rise, TabEnter } from '@/components/TabEnter';
import { openSettingsPage, setSettingsPane, SettingsCard, type SettingsIcon, SettingsRow, SettingsScreen, useAmbientURL } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { TAB_TOP, useRoom } from '@/lib/pad';
import { PAGES } from '../settings-page';

const GROUPS: { title: string; rows: { icon: SettingsIcon; label: string; subtitle: string; page: string }[] }[] = [
  { title: 'Bibliotheek', rows: [
    { icon: { ion: 'link-outline' }, label: 'Bronnen', subtitle: 'Playlists en mediaservers', page: 'verbindingen' },
    { icon: { ion: 'sync-outline' }, label: 'Inhoud', subtitle: 'Titels, metadata en vernieuwen', page: 'inhoud' },
    { icon: { ion: 'radio-outline' }, label: 'Live tv', subtitle: 'Weergave, sorteren en terugspoelen', page: 'livetv' },
    { icon: { ion: 'arrow-down-circle-outline' }, label: 'Downloads', subtitle: 'Films, afleveringen en opslag', page: 'downloads' },
  ] },
  { title: 'Afspelen', rows: [
    { icon: { ion: 'tv-outline' }, label: 'Videospeler', subtitle: "Versies, besturing en intro's", page: 'speler' },
    { icon: { ion: 'chatbox-ellipses-outline' }, label: 'Ondertiteling', subtitle: 'Taal, lettertype en kleur', page: 'ondertitels' },
    { icon: { ion: 'checkmark-circle-outline' }, label: 'Tracking', subtitle: 'Kijkgeschiedenis en voortgang', page: 'kijkstatus' },
  ] },
  { title: 'Persoonlijk', rows: [
    { icon: { ion: 'color-wand-outline' }, label: 'Weergave', subtitle: 'Thema, tabbalk en posters', page: 'uiterlijk' },
    { icon: { ion: 'notifications-outline' }, label: 'Meldingen', subtitle: "Programma's en nieuwe afleveringen", page: 'meldingen' },
  ] },
  { title: 'App', rows: [{ icon: { ion: 'information-circle-outline' }, label: 'Over', subtitle: 'Versie en updates', page: 'over' }] },
];

export default function SettingsTab() {
  const { wide } = useRoom();
  return <TabEnter tab="settings">{wide ? <Columns /> : <SettingsScreen title="Instellingen" enter><Groups onPress={openSettingsPage} /></SettingsScreen>}</TabEnter>;
}

const Groups = ({ chosen, onPress }: { chosen?: string; onPress(page: string): void }) => GROUPS.map((g) => (
  <SettingsCard key={g.title} title={g.title}>
    {g.rows.map(({ page, ...row }, i) => <SettingsRow key={page} {...row} chosen={chosen === page} chevron={!chosen} onPress={() => onPress(page)} last={i === g.rows.length - 1} />)}
  </SettingsCard>
));

/** Op een iPad: links alle onderdelen, rechts meteen wat erin staat. */
function Columns() {
  const insets = useSafeAreaInsets();
  const ambient = useAmbientURL();
  const focused = useIsFocused();
  /** Van het gekozen onderdeel tot de pagina die nu open is */
  const [path, setPath] = useState(['verbindingen']);
  const pane = useMemo(() => ({ open: (page: string) => setPath((p) => [...p, page]), back: () => setPath((p) => (p.length > 1 ? p.slice(0, -1) : p)) }), []);
  useEffect(() => {
    if (!focused) return;
    setSettingsPane(pane);
    return () => setSettingsPane(undefined);
  }, [focused, pane]);
  const page = path[path.length - 1];
  const [title, Page] = PAGES[page];
  const paddingTop = insets.top + TAB_TOP + 20;
  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      <Rise style={{ flex: 1, flexDirection: 'row', gap: Theme.pad, paddingHorizontal: Theme.pad }}>
        <ScrollView style={{ width: 350, flexGrow: 0 }} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop, paddingBottom: 40, gap: 24 }}>
          <Groups chosen={path[0]} onPress={(p) => setPath([p])} />
        </ScrollView>
        <ScrollView key={path.join('/')} style={{ flex: 1 }} automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ paddingTop, paddingBottom: 60, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
          <FadeIn distance={14} style={{ gap: 28 }}>
            {title || path.length > 1 ? (
              <View style={{ height: 44, marginBottom: -10, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {path.length > 1 ? (
                  <Pressable onPress={pane.back} accessibilityRole="button" accessibilityLabel="Terug">
                    <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="chevron-back" size={24} color="#fff" style={{ marginLeft: -2 }} /></Glass>
                  </Pressable>
                ) : null}
                <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, color: '#fff', fontSize: 26, fontWeight: '700', paddingLeft: path.length > 1 ? 0 : 6 }}>{title}</Text>
              </View>
            ) : null}
            <Page />
          </FadeIn>
        </ScrollView>
      </Rise>
    </View>
  );
}
