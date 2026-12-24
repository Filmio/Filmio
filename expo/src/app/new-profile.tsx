import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Pressable, View } from 'react-native';
import type { Playlist } from '@/lib/types';
import { AVATAR_IDS, AVATARS } from '@/lib/avatars';
import { SettingsCard, SettingsField, SettingsRow, SettingsScreen } from '@/components/settingsUI';
import { usePlaylistForm } from '@/components/PlaylistForm';
import { SetupStep } from '@/components/SetupStep';
import { ProfileAvatar } from '@/components/ui';
import { setupDone, waitingPlaylist } from '@/lib/firstSetup';
import { startLayouts } from '@/lib/layout';
import { checkPlaylist } from '@/lib/playlist';
import { duplicatePlaylists, givePlaylist, markWhoDone, PROFILE_COLORS, readProfilePlaylists, useLibrary, useSettings } from '@/state/AppState';

/** Playlist van een ander profiel; `who` zijn alle profielen die hem gebruiken. */
interface Shared { playlist: Playlist; who: string[] }

/**
 * Nieuw profiel, in stappen: wie kijkt er, en welke playlist (van een ander profiel of een nieuwe). Daarna volgen taal en ondertiteling in /setup.
 * Met ?id= bewerk je een profiel, met ?setup=1 krijgt het profiel van de allereerste keer een naam en foto.
 */
export default function NewProfileScreen() {
  const settings = useSettings();
  const params = useLocalSearchParams<{ id?: string; setup?: string }>();
  const library = useLibrary();
  /** Tweede stap na de eerste playlist: het profiel dat er al is krijgt een naam en avatar */
  const setup = params.setup === '1';
  const id = params.id;
  const editing = id ? settings.profiles.find((p) => p.id === id) : undefined;
  const [name, setName] = useState(editing?.name ?? '');
  const [color] = useState(editing?.color ?? (setup ? settings.activeProfile.color ?? PROFILE_COLORS[0] : PROFILE_COLORS[settings.profiles.length % PROFILE_COLORS.length]));
  const [image, setImage] = useState<string | undefined>(() => {
    if (editing) return editing.image;
    if (setup && settings.activeProfile.image) return settings.activeProfile.image;
    // Begin met een avatar die nog niemand heeft
    const used = new Set(settings.profiles.map((p) => p.image));
    return AVATAR_IDS.find((a) => !used.has(a)) ?? AVATAR_IDS[0];
  });
  const [page, setPage] = useState<'who' | 'playlist' | 'login'>('who');
  const [from, setFrom] = useState<1 | -1 | 0>(0);
  const go = (next: typeof page, side: 1 | -1) => { Keyboard.dismiss(); setFrom(side); setPage(next); };
  const [shared, setShared] = useState<Shared[]>([]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const form = usePlaylistForm();
  useEffect(() => {
    if (editing || setup) return;
    (async () => {
      const all = new Map<string, Shared>();
      for (const p of settings.profiles) for (const playlist of await readProfilePlaylists(p.id)) {
        // Gebruiken meer profielen dezelfde playlist, dan staat hij er maar één keer
        const same = [playlist.kind, playlist.server, playlist.username].join('|');
        const known = all.get(same);
        if (known) known.who.push(p.name); else all.set(same, { playlist, who: [p.name] });
      }
      setShared([...all.values()]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    let uri = result.assets[0].uri;
    try {
      const target = new File(Paths.document, `profile-new-${Date.now()}.jpg`);
      await new File(uri).copy(target);
      uri = target.uri;
    } catch {
      // origineel gebruiken
    }
    setImage(uri);
  };

  const save = () => {
    if (!editing || !name.trim()) return;
    settings.updateProfile(editing.id, { name: name.trim(), color, image });
    router.back();
  };

  /** Eerste keer: het profiel dat er al is krijgt een naam en foto. */
  const nameFirst = () => {
    Keyboard.dismiss();
    settings.updateProfile(settings.activeProfileID, { name: name.trim(), color, image });
    const waiting = waitingPlaylist();
    if (waiting) {
      // Alvast laden terwijl je de rest instelt
      startLayouts(settings.activeProfileID);
      setupDone();
      library.startWithPlaylist(waiting.playlist, waiting.password).catch(() => {});
    }
    router.push({ pathname: '/setup', params: { first: '1' } });
  };

  /** Pas hier ontstaat het profiel, zodat je tot die tijd nog terug kunt. */
  const create = async (give?: (id: string) => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    const newID = settings.addProfile(name, { color, image });
    await give?.(newID);
    // Met een playlist begint het laden meteen, terwijl je de taal en ondertiteling kiest
    if (give) markWhoDone();
    settings.selectProfile(newID);
    router.replace('/setup');
  };
  const useShared = () => create((id) => duplicatePlaylists(shared.filter((a) => chosen.has(a.playlist.id)).map((a) => a.playlist), id));
  const useNew = () => form.connect(async (playlist, password) => {
    await checkPlaylist(playlist.kind, playlist.server, playlist.username, password);
    await create((id) => givePlaylist(playlist, password, id));
  });

  const remove = () => {
    if (!editing) return;
    const last = settings.profiles.length <= 1;
    Alert.alert('Profiel verwijderen?', `De playlists, kijkgegevens, favorieten en lijst van "${editing.name}" worden verwijderd.${last ? ' Daarna begin je met een nieuw, leeg profiel.' : ''}`, [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Verwijderen', style: 'destructive', onPress: () => { settings.removeProfile(editing.id); router.back(); } },
    ]);
  };

  const who = (
    <>
      <View style={{ alignItems: 'center', gap: 18 }}>
        <Pressable onPress={pickPhoto} accessibilityLabel="Eigen foto kiezen">
          <ProfileAvatar size={110} profile={{ id: 'new', name: name || '?', color, image }} />
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={19} color="#000" />
          </View>
        </Pressable>
      </View>

      <SettingsCard title="Naam">
        <SettingsField value={name} onChangeText={setName} placeholder="Naam" autoCapitalize="words" returnKeyType="done" onSubmitEditing={editing ? save : undefined} last />
      </SettingsCard>

      <SettingsCard title="Kies een avatar">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
          {AVATAR_IDS.map((a) => (
            <Pressable key={a} onPress={() => setImage(a)} accessibilityLabel="Avatar kiezen"
              style={{ width: 62, height: 62, borderRadius: 31, overflow: 'hidden', borderWidth: image === a ? 3 : 0, borderColor: '#fff' }}>
              <Image source={AVATARS[a]} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            </Pressable>
          ))}
        </View>
      </SettingsCard>
    </>
  );

  if (setup) return (
    // Is het laden al begonnen, dan is er geen weg terug naar de playlist
    <SetupStep step={2} total={5} from={0} title="Wie kijkt er?" button="Volgende" onNext={nameFirst} disabled={!name.trim()} onBack={library.playlists.length ? null : undefined}>{who}</SetupStep>
  );

  if (!editing && page === 'who') return (
    <SetupStep key={page} step={1} total={5} from={from} title="Wie kijkt er?" button="Volgende" onNext={() => go(shared.length ? 'playlist' : 'login', 1)} disabled={!name.trim()}>{who}</SetupStep>
  );
  if (!editing && page === 'playlist') return (
    <SetupStep key={page} step={2} total={5} from={from} title="Kies een playlist" text={'Gebruik een playlist van een ander profiel, of voeg een nieuwe toe.'} button="Volgende"
      onNext={useShared} disabled={!chosen.size} busy={busy} onSkip={() => create()} onBack={() => go('who', -1)}>
      <SettingsCard>
        {shared.map(({ playlist, who: users }, i) => {
          const on = chosen.has(playlist.id);
          return (
            <SettingsRow key={playlist.id} icon={{ ion: 'albums-outline' }} label={playlist.name} subtitle={`${playlist.kind === 'xtream' ? 'Xtream' : 'M3U'} · van ${users.join(', ')}`} chevron={false} last={i === shared.length - 1}
              right={on ? <Ionicons name="checkmark" size={25} color="#fff" /> : null}
              onPress={() => setChosen((prev) => { const n = new Set(prev); if (!n.delete(playlist.id)) n.add(playlist.id); return n; })} />
          );
        })}
      </SettingsCard>
      <SettingsCard>
        <SettingsRow icon={{ ion: 'add' }} label="Nieuwe playlist toevoegen" onPress={() => go('login', 1)} last />
      </SettingsCard>
    </SetupStep>
  );
  if (!editing) return (
    <SetupStep key={page} step={2} total={5} from={from} title="Voeg een playlist toe" button="Verbinden" onNext={useNew} disabled={!form.valid} busy={form.busy || busy}
      onSkip={shared.length ? undefined : () => create()} onBack={() => go(shared.length ? 'playlist' : 'who', -1)}>
      {form.kinds}
      <SettingsCard>{form.fields}</SettingsCard>
      {form.warning}
    </SetupStep>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <SettingsScreen ownKeyboard title="Profiel bewerken" showBack>
        {who}
        <SettingsCard>
          {editing.id !== settings.activeProfileID ? (
            <SettingsRow icon={{ ion: 'swap-horizontal-outline' }} label="Gebruik dit profiel" chevron={false} onPress={() => { settings.selectProfile(editing.id); router.back(); }} />
          ) : null}
          <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label="Opslaan" chevron={false} onPress={name.trim() ? save : undefined} />
          <SettingsRow icon={{ ion: 'trash-outline' }} label="Profiel verwijderen" destructive chevron={false} onPress={remove} last />
        </SettingsCard>
      </SettingsScreen>
    </KeyboardAvoidingView>
  );
}
