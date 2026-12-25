import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { ServerOptions } from '@/components/PlaylistForm';
import { PickerRow, SettingsCard, SettingsField, SettingsRow, SettingsScreen, SettingsSwitch } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { customEPGSources, PLAYLIST_REFRESH, type Playlist } from '@/lib/types';
import { loadPassword } from '@/state/storage';
import { useLibrary, useSettings } from '@/state/AppState';

function ToggleRow({ label, value, onChange, disabled, last }: { label: string; value: boolean; onChange(v: boolean): void; disabled?: boolean; last?: boolean }) {
  return (
    <SettingsRow label={label} chevron={false} last={last} onPress={disabled ? undefined : () => onChange(!value)}
      right={<SettingsSwitch value={value} disabled={disabled} onValueChange={onChange} />} />
  );
}

/** Account bewerken: gegevens, tv-gids, zichtbaarheid en vernieuwen per playlist. */
export default function AccountScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const library = useLibrary();
  const { refreshPolicy } = useSettings();
  const original = library.playlists.find((p) => p.id === id);
  const [draft, setDraft] = useState<Playlist | undefined>(original);
  const [password, setPassword] = useState('');
  const [savedPassword, setSavedPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Bewaard wachtwoord als puntjes tonen
  useEffect(() => {
    if (!original || original.kind === 'm3u') return;
    loadPassword(original.id).then((pw) => { setSavedPassword(pw); setPassword(pw); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => { if (!draft && original) setDraft(original); }, [original, draft]);
  if (!original || !draft) {
    return <SettingsScreen title="Account bewerken" showBack><Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Account niet gevonden.</Text></SettingsScreen>;
  }

  const set = (patch: Partial<Playlist>) => setDraft({ ...draft, ...patch });
  const enabled = draft.enabled !== false;
  /** Een mediaserver heeft hier geen live tv en dus ook geen tv-gids */
  const server = draft.kind === 'jellyfin';
  const epgCount = (original.epgProvider !== false && library.playlistSnapshot(original.id)?.epgURL ? 1 : 0)
    + customEPGSources(original).filter((x) => x.enabled).length;

  const save = async () => {
    // EPG-bronnen worden op hun eigen scherm opgeslagen; die niet overschrijven
    const next: Playlist = {
      ...draft, name: draft.name.trim() || original.name, server: draft.server.trim(), username: draft.username.trim(),
      epgURL: original.epgURL, epgProvider: original.epgProvider, epgSources: original.epgSources,
    };
    const passwordChanged = password.length > 0 && password !== savedPassword;
    const credentialsChanged = next.server !== original.server || next.username !== original.username || passwordChanged;
    // Account, films en series of live tv weer aangezet: alles opnieuw ophalen (inhoud, metadata en EPG)
    const turnedOn = (original.enabled === false && next.enabled !== false)
      || (original.showVOD === false && next.showVOD !== false)
      || (original.showLive === false && next.showLive !== false);
    setSaving(true);
    try {
      router.back();
      await library.updatePlaylist(next, passwordChanged ? password : undefined, credentialsChanged || turnedOn);
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Account verwijderen?', `"${original.name}" en de opgeslagen inhoud worden van dit toestel verwijderd.`, [
      { text: 'Annuleren', style: 'cancel' },
      {
        text: 'Verwijderen', style: 'destructive', onPress: () => {
          const last = library.playlists.length <= 1;
          library.removePlaylist(original.id);
          if (last) router.replace('/welcome'); else router.back();
        },
      },
    ]);

  return (
    <SettingsScreen title="Account bewerken" showBack>
      <SettingsCard>
        <SettingsField value={draft.name} onChangeText={(v) => set({ name: v })} placeholder="Naam" autoCapitalize="words" />
        {draft.kind !== 'm3u' ? (
          <>
            <SettingsField value={draft.username} onChangeText={(v) => set({ username: v })} placeholder="Gebruikersnaam" textContentType="username" />
            <SettingsField value={password} onChangeText={setPassword} placeholder="Wachtwoord" secureTextEntry textContentType="password" />
          </>
        ) : null}
        <SettingsField value={draft.server} onChangeText={(v) => set({ server: v })} placeholder={draft.kind === 'm3u' ? 'M3U-URL' : 'Server-URL'} keyboardType="url" last />
      </SettingsCard>

      <SettingsCard>
        <SettingsRow icon={{ ion: 'id-card-outline' }} label="Accountgegevens" onPress={() => router.push({ pathname: '/account-info', params: { id: original.id } })} last />
      </SettingsCard>

      {server ? null : <SettingsCard title="EPG">
        <SettingsRow icon={{ ion: 'calendar-outline' }} label="EPG-bronnen" value={String(epgCount)} last
          onPress={() => router.push({ pathname: '/epg-sources', params: { id: original.id } })} />
      </SettingsCard>}

      <SettingsCard title="Zichtbaarheid">
        <ToggleRow label="Account ingeschakeld" value={enabled} onChange={(v) => set({ enabled: v })} last={server} />
        {server ? null : <ToggleRow label="Live TV" value={draft.showLive !== false} disabled={!enabled} onChange={(v) => set({ showLive: v })} />}
        {server ? null : <ToggleRow label="Films en series" value={draft.showVOD !== false} disabled={!enabled} onChange={(v) => set({ showVOD: v })} last />}
      </SettingsCard>

      {server ? <ServerOptions value={draft} onChange={set} /> : null}

      <SettingsCard title="Vernieuwen">
        <PickerRow below label={server ? 'Automatisch vernieuwen' : 'Automatisch vernieuwen playlist'} last={server} value={draft.refresh && draft.refresh !== 'general' ? draft.refresh : refreshPolicy} options={PLAYLIST_REFRESH} onChange={(refresh) => set({ refresh })} />
        {server ? null : <PickerRow below label="Automatisch vernieuwen EPG" value={draft.epgRefresh ?? 'startup'} options={PLAYLIST_REFRESH} onChange={(epgRefresh) => set({ epgRefresh })} last />}
      </SettingsCard>

      <SettingsCard>
        <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Opslaan" chevron={false} onPress={saving ? undefined : save}
          right={saving ? <Loader /> : null} />
        <SettingsRow icon={{ ion: 'trash-outline' }} label="Account verwijderen" destructive chevron={false} onPress={remove} last />
      </SettingsCard>
    </SettingsScreen>
  );
}
