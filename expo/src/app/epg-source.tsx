import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { SettingsCard, SettingsRow, SettingsScreen, SettingsSwitch } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { customEPGSources, type EPGSource } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

function InlineField(props: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput placeholderTextColor="rgba(255,255,255,0.35)" autoCapitalize="none" autoCorrect={false} {...props}
      style={{ color: '#fff', fontSize: 18, textAlign: 'right', flex: 1, marginLeft: 16, paddingVertical: 8 }} />
  );
}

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
        <SettingsRow label="XMLTV-URL" chevron={false} right={<InlineField value={url} onChangeText={setURL} placeholder="http://…/xmltv.php" keyboardType="url" />} />
        <SettingsRow label="Naam" chevron={false} last right={<InlineField value={name} onChangeText={setName} placeholder="Verplicht" autoCapitalize="words" />} />
      </SettingsCard>

      <SettingsCard title="Instellingen">
        <SettingsRow label="Ingeschakeld" chevron={false} last
          right={<SettingsSwitch value={enabled} onValueChange={setEnabled} />} />
      </SettingsCard>

      <SettingsCard>
        <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Opslaan" chevron={false} onPress={valid ? save : undefined} last={!existing} />
        {existing ? <SettingsRow icon={{ ion: 'trash-outline' }} label="Bron verwijderen" destructive chevron={false} onPress={remove} last /> : null}
      </SettingsCard>
    </SettingsScreen>
  );
}
