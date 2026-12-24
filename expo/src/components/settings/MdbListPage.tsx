import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { FadeIn } from '@/components/motion';
import { BigButton, LinkDone, LinkedService, Step } from '@/components/settings/LinkedService';
import { ServiceRow } from '@/components/settings/ServiceRow';
import { SettingsCard } from '@/components/settingsUI';
import { Text, TextInput } from '@/components/Text';
import { Theme } from '@/components/theme';
import { type MdbAccount, mdbAccount } from '@/lib/mdblist';
import { mdbSync } from '@/lib/syncs';
import { forgetRatings } from '@/lib/tmdb';
import { useSettings } from '@/state/AppState';

/** MDBList koppelen met een sleutel: eerst controleren, dan "Gelukt", en daarna het overzicht van de koppeling. */
export function MdbListPage() {
  const { mdblistKey, setMdblistKey, activeProfileID } = useSettings();
  const [text, setText] = useState('');
  /** Tijdens het typen alleen stap 2, zodat veld en knop allebei boven het toetsenbord staan */
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<MdbAccount>();

  const link = async () => {
    setBusy(true);
    setError(undefined);
    const account = await mdbAccount(text);
    setBusy(false);
    if (account === 'invalid') { setError('Deze sleutel klopt niet'); return; }
    if (account === 'offline') { setError('Geen verbinding met MDBList, probeer het opnieuw'); return; }
    setDone(account);
    await mdbSync.startSync(activeProfileID);
    setMdblistKey(text.trim());
    forgetRatings();
  };

  if (done) return <LinkDone service="mdblist" name={done.name} />;
  if (mdblistKey) return <Linked apiKey={mdblistKey} onUnlink={() => { setMdblistKey(''); mdbSync.forgetSync(activeProfileID); }} />;

  return (
    <FadeIn distance={10} style={{ gap: 18 }}>
      {typing ? null : <>
      <SettingsCard><ServiceRow service="mdblist" status="Niet gekoppeld" last /></SettingsCard>
      <SettingsCard>
        <View style={{ padding: 18, gap: 16 }}>
          <Step n={1} title="Haal je sleutel op" />
          <BigButton label="Open mdblist.com" icon="open-outline" onPress={() => { Linking.openURL('https://mdblist.com/preferences/').catch(() => {}); }} />
          <Text style={{ color: Theme.secondaryText, fontSize: 14.5, textAlign: 'center' }}>Log in en kopieer de sleutel onder API Access</Text>
        </View>
      </SettingsCard>
      </>}
      <SettingsCard>
        <View style={{ padding: 18, gap: 16 }}>
          <Step n={2} title="Plak de sleutel hier" />
          <TextInput onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} placeholder="Sleutel" placeholderTextColor="rgba(255,255,255,0.4)" autoCapitalize="none" autoCorrect={false} spellCheck={false}
            clearButtonMode="while-editing" keyboardAppearance="dark" returnKeyType="done" accessibilityLabel="Sleutel van MDBList" onSubmitEditing={() => { if (text.trim() && !busy) link(); }}
            style={{ height: 56, borderRadius: 18, paddingHorizontal: 18, backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: 1, borderColor: error ? '#FF6B5E' : 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 18 }} />
          {error ? <Text accessibilityLiveRegion="polite" style={{ color: '#FF6B5E', fontSize: 15, textAlign: 'center' }}>{error}</Text> : null}
          <BigButton label="Koppelen" light busy={busy} disabled={!text.trim()} onPress={link} />
        </View>
      </SettingsCard>
    </FadeIn>
  );
}

function Linked({ apiKey, onUnlink }: { apiKey: string; onUnlink(): void }) {
  const [account, setAccount] = useState<Awaited<ReturnType<typeof mdbAccount>>>();
  useEffect(() => { let alive = true; mdbAccount(apiKey).then((a) => { if (alive) setAccount(a); }); return () => { alive = false; }; }, [apiKey]);
  const { error } = mdbSync.useStatus();
  return <LinkedService service="mdblist" sync={mdbSync} name={typeof account === 'object' ? account.name : undefined} onUnlink={onUnlink}
    problem={account === 'invalid' ? 'De sleutel werkt niet meer' : error ? undefined : account === 'offline' ? 'Geen verbinding met MDBList' : undefined} />;
}
