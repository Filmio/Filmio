import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { BigButton } from '@/components/settings/LinkedService';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsField, SettingsRow, SettingsScreen, SwitchRow } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { customEPGSources, type EPGSource } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

/** Eén aangepaste EPG-bron toevoegen of bewerken. */
export default function EPGSourceScreen() {
  const { id = '', source } = useLocalSearchParams<{ id: string; source?: string }>();
  const library = useLibrary();
  const playlist = library.playlists.find((p) => p.id === id);
  const existing = playlist ? customEPGSources(playlist).find((s) => s.id === source) : undefined;
  const [url, setURL] = useState(existing?.url ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [enabled, setEnabled] = useState(existing?.enabled ?? true);

  if (!playlist) return <SettingsScreen title="EPG-bron" showBack><Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Account niet gevonden.</Text></SettingsScreen>;

  const valid = /^https?:\/\/\S+/i.test(url.trim()) && name.trim().length > 0;
  const list = customEPGSources(playlist);

  const write = async (next: EPGSource[]) => {
    await library.updatePlaylist({ ...playlist, epgSources: next, epgURL: undefined });
    router.back();
    library.refreshEPG();
  };

  const save = () => {
    const item: EPGSource = { id: existing?.id ?? `epg-${Date.now()}`, name: name.trim(), url: url.trim(), enabled };
    write(existing ? list.map((s) => (s.id === existing.id ? item : s)) : [...list, item]);
  };

  const remove = () =>
    Alert.alert('Bron verwijderen?', `"${existing?.name}" wordt verwijderd.`, [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Verwijderen', style: 'destructive', onPress: () => write(list.filter((s) => s.id !== existing?.id)) },
    ]);

  return (
    <SettingsScreen title="EPG-bron" showBack>
      <SettingsCard title="Bron">
        <SettingsField value={name} onChangeText={setName} placeholder="Naam" autoCapitalize="words" />
        <SettingsField value={url} onChangeText={setURL} placeholder="http://…/xmltv.php" keyboardType="url" last />
      </SettingsCard>

      <SettingsCard>
        <SwitchRow icon={{ ion: 'power-outline' }} label="Ingeschakeld" value={enabled} onChange={setEnabled} last />
      </SettingsCard>

      <BigButton label="Opslaan" light disabled={!valid} onPress={save} />
      {existing ? <SettingsCard><SettingsRow icon={{ ion: 'trash-outline' }} label="Bron verwijderen" destructive chevron={false} onPress={remove} last /></SettingsCard> : null}
    </SettingsScreen>
  );
}
