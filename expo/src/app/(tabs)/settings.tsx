import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurredBackdrop } from '@/components/MediaHome';
import { FadeIn } from '@/components/motion';
import { Rise, TabEnter } from '@/components/TabEnter';
import { BigTitle, openSettingsPage, setSettingsPane, SettingsCard, type SettingsIcon, SettingsRow, SettingsScreen, useAmbientURL } from '@/components/settingsUI';
import { Text, TextInput } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { CURRENT_VERSION } from '@/lib/changelog';
import { useDownloads } from '@/lib/downloads';
import { TAB_TOP, useRoom } from '@/lib/pad';
import { usePrefs } from '@/lib/prefs';
import { findSettings } from '@/lib/settingsIndex';
import { simklLink } from '@/lib/simkl';
import { megabytes } from '@/lib/storageInfo';
import { traktLink } from '@/lib/trakt';
import { useLibrary, useSettings } from '@/state/AppState';
import { PAGES } from '../settings-page';

interface Item { icon: SettingsIcon; page: string }
const CARDS: Item[][] = [
  [{ icon: { ion: 'list-outline' }, page: 'verbindingen' }, { icon: { ion: 'git-network-outline' }, page: 'kijkstatus' }],
  [{ icon: { ion: 'color-palette-outline' }, page: 'uiterlijk' }, { icon: { ion: 'compass-outline' }, page: 'inhoud' }, { icon: { ion: 'radio-outline' }, page: 'livetv' }],
  [{ icon: { ion: 'play-circle-outline' }, page: 'speler' }, { icon: { ion: 'chatbox-ellipses-outline' }, page: 'ondertitels' }, { icon: { ion: 'download-outline' }, page: 'downloads' }],
  [{ icon: { ion: 'notifications-outline' }, page: 'meldingen' }, { icon: { ion: 'information-circle-outline' }, page: 'over' }],
];
const NAMES: Record<string, string> = { over: 'About' };
const nameOf = (page: string) => NAMES[page] ?? PAGES[page][0];

export default function SettingsTab() {
  const { wide } = useRoom();
  return <TabEnter tab="settings">{wide ? <Columns /> : <SettingsScreen title="Instellingen" enter><Menu onOpen={(page, sub) => openSettingsPage(sub ?? page)} /></SettingsScreen>}</TabEnter>;
}

/** Wat er nu gekozen is, rechts in de rij */
function useValues(): Record<string, string | undefined> {
  const { playlists } = useLibrary();
  const { mdblistKey, activeProfileID } = useSettings();
  const trakt = traktLink.useLink(activeProfileID);
  const simkl = simklLink.useLink(activeProfileID);
  const { subtitles } = usePrefs();
  const size = useDownloads().reduce((n, d) => n + d.bytes, 0);
  const linked = [trakt.link && 'Trakt', simkl.link && 'Simkl', mdblistKey && 'MDBList'].filter(Boolean);
  return {
    verbindingen: playlists.length ? String(playlists.length) : undefined, kijkstatus: linked.length > 1 ? String(linked.length) : linked[0] || undefined,
    ondertitels: subtitles === 'off' ? 'Uit' : 'Auto', downloads: size ? megabytes(size) : undefined, over: CURRENT_VERSION,
  };
}

/** Zoekveld met daaronder alle menu's, of wat je zoekt. */
function Menu({ chosen, onOpen }: { chosen?: string; onOpen(page: string, sub?: string): void }) {
  const [query, setQuery] = useState('');
  const values = useValues();
  const hits = findSettings(query);
  return (
    <>
      <View style={{ height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 15, paddingRight: 6, backgroundColor: 'rgba(255,255,255,0.11)' }}>
        <Ionicons name="search" size={19} color="rgba(255,255,255,0.55)" />
        <TextInput value={query} onChangeText={setQuery} placeholder="Zoek in instellingen" placeholderTextColor="rgba(255,255,255,0.5)" autoCorrect={false} autoCapitalize="none" returnKeyType="search" accessibilityLabel="Zoek in instellingen"
          style={{ flex: 1, height: 48, color: '#fff', fontSize: 17 }} />
        {query ? <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Zoekwoord wissen" style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close-circle" size={19} color="rgba(255,255,255,0.55)" /></Pressable> : null}
      </View>
      {query.trim() ? (hits.length ? (
        <SettingsCard key="hits">
          {hits.map((h, i) => <SettingsRow key={h.label} icon={ICONS[h.page]} label={h.label} subtitle={nameOf(h.page)} last={i === hits.length - 1} onPress={() => { Keyboard.dismiss(); onOpen(h.page, h.sub); }} />)}
        </SettingsCard>
      ) : <Text style={{ color: Theme.secondaryText, fontSize: 16, textAlign: 'center', marginTop: 30 }}>Niets gevonden</Text>) : CARDS.map((rows, n) => (
        <SettingsCard key={n}>
          {rows.map(({ icon, page }, i) => <SettingsRow key={page} icon={icon} label={nameOf(page)} value={values[page]} chosen={chosen === page} chevron={!chosen} onPress={() => onOpen(page)} last={i === rows.length - 1} />)}
        </SettingsCard>
      ))}
    </>
  );
}
const ICONS = Object.fromEntries(CARDS.flat().map((x) => [x.page, x.icon]));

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
        <ScrollView style={{ width: 350, flexGrow: 0 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop, paddingBottom: 40, gap: 14 }}>
          <BigTitle title="Instellingen" />
          <Menu chosen={path[0]} onOpen={(p, sub) => setPath(sub ? [p, sub] : [p])} />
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
