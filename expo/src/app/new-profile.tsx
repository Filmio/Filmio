import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Pressable, View } from 'react-native';
import Ionicons2 from '@expo/vector-icons/Ionicons';
import type { Playlist } from '@/lib/types';
import { AVATAR_IDS, AVATARS } from '@/lib/avatars';
import { SettingsCard, SettingsField, SettingsRow, SettingsScreen, SettingsSwitch } from '@/components/settingsUI';
import { SetupStep } from '@/components/SetupStep';
import { ProfileAvatar } from '@/components/ui';
import { setupDone, waitingPlaylist } from '@/lib/firstSetup';
import { startLayouts } from '@/lib/layout';
import { duplicatePlaylists, PROFILE_COLORS, readProfilePlaylists, useLibrary, useSettings } from '@/state/AppState';

/** Nieuw profiel (of bewerken met ?id=, of de eerste keer instellen met ?setup=1): een avatar of eigen foto, en een naam. */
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
  // Accounts van andere profielen, om te kunnen dupliceren
  const [duplicate, setDuplicate] = useState(false);
  const [accounts, setAccounts] = useState<{ playlist: Playlist; profile: string }[]>([]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (editing || setup) return;
    (async () => {
      const all: { playlist: Playlist; profile: string }[] = [];
      for (const p of settings.profiles) for (const pl of await readProfilePlaylists(p.id)) all.push({ playlist: pl, profile: p.name });
      setAccounts(all);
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

  const create = async () => {
    if (!name.trim() || busy) return;
    if (editing) {
      settings.updateProfile(editing.id, { name: name.trim(), color, image });
      router.back();
      return;
    }
    if (setup) {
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
      return;
    }
    setBusy(true);
    const newID = settings.addProfile(name, { color, image });
    if (duplicate && chosen.size) await duplicatePlaylists(accounts.filter((a) => chosen.has(a.playlist.id)).map((a) => a.playlist), newID);
    settings.selectProfile(newID);
    // Taal en ondertiteling kiest elk profiel zelf
    router.replace('/setup');
  };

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
        <SettingsField value={name} onChangeText={setName} placeholder="Naam" autoCapitalize="words" autoFocus={!editing && !setup} returnKeyType="done" onSubmitEditing={create} last />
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
    <SetupStep step={2} total={6} from={0} title="Wie kijkt er?" button="Volgende" onNext={create} disabled={!name.trim()} onBack={library.playlists.length ? null : undefined}>{who}</SetupStep>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <SettingsScreen ownKeyboard title={editing ? 'Profiel bewerken' : 'Nieuw profiel'} showBack>
        {who}

        {!editing ? (
          <SettingsCard title="Playlist">
            <SettingsRow label="Bestaande playlist gebruiken" chevron={false} last={!duplicate || !accounts.length}
              right={<SettingsSwitch value={duplicate} onValueChange={setDuplicate} disabled={!accounts.length} />} />
            {duplicate ? accounts.map((a, i) => {
              const on = chosen.has(a.playlist.id);
              return (
                <SettingsRow key={a.playlist.id} icon={{ ion: 'person-circle-outline' }} label={a.playlist.name} subtitle={`${a.playlist.kind === 'xtream' ? 'Xtream' : 'M3U'} · profiel ${a.profile}`}
                  chevron={false} last={i === accounts.length - 1}
                  right={<Ionicons2 name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? '#65C466' : 'rgba(255,255,255,0.5)'} />}
                  onPress={() => setChosen((prev) => { const n = new Set(prev); if (n.has(a.playlist.id)) n.delete(a.playlist.id); else n.add(a.playlist.id); return n; })} />
              );
            }) : null}
          </SettingsCard>
        ) : null}

        <SettingsCard>
          {editing && editing.id !== settings.activeProfileID ? (
            <SettingsRow icon={{ ion: 'swap-horizontal-outline' }} label="Gebruik dit profiel" chevron={false} onPress={() => { settings.selectProfile(editing.id); router.back(); }} />
          ) : null}
          <SettingsRow icon={{ ion: 'checkmark-circle-outline' }} label={editing ? 'Opslaan' : busy ? 'Aanmaken…' : 'Profiel aanmaken'} chevron={false}
            onPress={name.trim() && !(duplicate && !chosen.size) ? create : undefined} last={!editing} />
          {editing ? (
            <SettingsRow icon={{ ion: 'trash-outline' }} label="Profiel verwijderen" destructive chevron={false} onPress={remove} last />
          ) : null}
        </SettingsCard>
      </SettingsScreen>
    </KeyboardAvoidingView>
  );
}
