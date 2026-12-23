import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsRow, SettingsScreen } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { customEPGSources, type EPGSource } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

/** EPG-bronnen beheren: provider-EPG aan/uit en aangepaste bronnen toevoegen. */
export default function EPGSourcesScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const library = useLibrary();
  const playlist = library.playlists.find((p) => p.id === id);
  const hasProviderEPG = !!library.playlistSnapshot(id)?.epgURL;
  const [provider, setProvider] = useState(playlist?.epgProvider !== false);
  const [sources, setSources] = useState<EPGSource[]>(playlist ? customEPGSources(playlist) : []);

  // Wijzigingen uit het bron-scherm (toevoegen/bewerken) overnemen
  useEffect(() => { if (playlist) { setSources(customEPGSources(playlist)); setProvider(playlist.epgProvider !== false); } }, [playlist]);

  if (!playlist) return <SettingsScreen title="EPG-bronnen beheren" showBack><Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Account niet gevonden.</Text></SettingsScreen>;

  const save = async (next = { provider, sources }) => {
    await library.updatePlaylist({ ...playlist, epgProvider: next.provider, epgSources: next.sources, epgURL: undefined });
    router.back();
    library.refreshEPG();
  };

  const reset = () =>
    Alert.alert('Standaardinstellingen herstellen?', 'De provider-EPG wordt weer gebruikt en aangepaste bronnen worden verwijderd.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Herstellen', style: 'destructive', onPress: () => { setProvider(true); setSources([]); save({ provider: true, sources: [] }); } },
    ]);

  return (
    <SettingsScreen title="EPG-bronnen beheren" showBack>
      <SettingsCard title="Bronnen" footer={!hasProviderEPG ? 'Deze playlist levert zelf geen tv-gids. Voeg een aangepaste bron toe.' : undefined}>
        {hasProviderEPG ? (
          <SettingsRow icon={{ ion: 'radio-outline' }} label="Provider" value={provider ? 'Aan' : 'Uit'} onPress={() => router.push({ pathname: '/epg-provider', params: { id } })} last={!sources.length} />
        ) : null}
        {sources.map((src, i) => (
          <SettingsRow key={src.id} icon={{ ion: 'link-outline' }} label={src.name} value={src.enabled ? 'Aan' : 'Uit'} last={i === sources.length - 1}
            onPress={() => router.push({ pathname: '/epg-source', params: { id, source: src.id } })} />
        ))}
        {!hasProviderEPG && !sources.length ? <SettingsRow label="Nog geen bronnen" chevron={false} last /> : null}
      </SettingsCard>

      <SettingsCard title="Bron toevoegen">
        <SettingsRow icon={{ ion: 'add-circle-outline' }} label="Aangepast" onPress={() => router.push({ pathname: '/epg-source', params: { id } })} last />
      </SettingsCard>

      <SettingsCard title="Beheer">
        <SettingsRow icon={{ ion: 'arrow-undo-outline' }} label="Standaardinstellingen herstellen" destructive chevron={false} onPress={reset} />
        <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Opslaan" chevron={false} onPress={() => save()} last />
      </SettingsCard>
    </SettingsScreen>
  );
}
