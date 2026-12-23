import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Bouncy, FadeIn, PopIn } from '@/components/motion';
import { GREEN, RED, ServiceCard, SERVICES } from '@/components/settings/ServiceCard';
import { SettingsCard, SettingsRow, SettingsSwitch } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { type MdbAccount, mdbAccount } from '@/lib/mdblist';
import { forgetSync, setSync, startSync, syncNow, type SyncPart, useSyncStatus } from '@/lib/mdbSync';
import { forgetRatings } from '@/lib/tmdb';
import { useSettings } from '@/state/AppState';

const LOGO = SERVICES.mdblist.logo;

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? 'Zojuist' : m < 60 ? `${m} min geleden` : new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

function BigButton({ label, onPress, light, busy, disabled, icon }: { label: string; onPress(): void; light?: boolean; busy?: boolean; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap }) {
  const color = light ? '#111' : '#fff';
  return (
    <Bouncy to={0.97} onPress={onPress} disabled={busy || disabled} accessibilityRole="button" accessibilityLabel={label}
      style={{ height: 54, borderRadius: 27, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? '#fff' : 'rgba(255,255,255,0.14)', opacity: disabled ? 0.4 : 1 }}>
      {busy ? <ActivityIndicator color={color} /> : <>{icon ? <Ionicons name={icon} size={19} color={color} /> : null}<Text style={{ color, fontSize: 18, fontWeight: '600' }}>{label}</Text></>}
    </Bouncy>
  );
}

function Step({ n, title }: { n: number; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{n}</Text></View>
      <Text style={{ flex: 1, color: '#fff', fontSize: 18, fontWeight: '600' }}>{title}</Text>
    </View>
  );
}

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
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setDone(account);
    await startSync(activeProfileID);
    setMdblistKey(text.trim());
    forgetRatings();
  };

  if (done) {
    return (
      <View style={{ alignItems: 'center', gap: 26, paddingTop: 70 }}>
        <PopIn origin="50% 50%">
          <Image source={LOGO} style={{ width: 104, height: 104 }} />
          <View style={{ position: 'absolute', right: -6, bottom: -4, width: 40, height: 40, borderRadius: 20, backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={26} color="#fff" /></View>
        </PopIn>
        <FadeIn delay={150} style={{ alignItems: 'center', gap: 6 }}>
          <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>Gelukt</Text>
          <Text style={{ color: Theme.secondaryText, fontSize: 17, textAlign: 'center' }}>{done.name ? `Gekoppeld als ${done.name}` : 'MDBList is gekoppeld'}</Text>
        </FadeIn>
        <View style={{ alignSelf: 'stretch', paddingTop: 20 }}><BigButton label="Klaar" light onPress={() => router.back()} /></View>
      </View>
    );
  }
  if (mdblistKey) return <Linked apiKey={mdblistKey} onUnlink={() => { setMdblistKey(''); forgetSync(activeProfileID); }} />;

  return (
    <FadeIn distance={10} style={{ gap: 18 }}>
      {typing ? null : <>
      <ServiceCard service="mdblist" status="Niet gekoppeld" />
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
  const sync = useSyncStatus();
  /** Na een tik blijft de animatie minstens een paar seconden staan, ook als het synchroniseren al eerder klaar is */
  const [held, setHeld] = useState(false);
  useEffect(() => { if (!held) return; const t = setTimeout(() => setHeld(false), 2800); return () => clearTimeout(t); }, [held]);
  const busy = sync.busy || held;
  const { activeProfileID } = useSettings();
  const info = typeof account === 'object' ? account : undefined;
  const problem = account === 'invalid' ? 'De sleutel werkt niet meer' : sync.error ?? (account === 'offline' ? 'Geen verbinding met MDBList' : undefined);
  const text = busy ? 'Wordt bijgewerkt…' : problem ?? (sync.at ? `${ago(sync.at)} bijgewerkt` : 'Gekoppeld');
  const parts: [SyncPart, string, keyof typeof Ionicons.glyphMap][] = [['on', 'Favorieten', 'heart-outline'], ['progress', 'Kijkvoortgang', 'play-outline'], ['watched', 'Bekeken', 'checkmark-circle-outline']];
  return (
    <>
      <ServiceCard service="mdblist" title={info?.name} status={text} dot={busy ? '#FFD60A' : problem ? RED : GREEN} statusColor={problem && !busy ? RED : undefined}>
        <BigButton label="Nu bijwerken" icon="refresh" light busy={busy} onPress={() => { setHeld(true); syncNow(); }} />
      </ServiceCard>
      <SettingsCard title="Bijwerken">
        {parts.map(([part, label, icon], i) => (
          <View key={part}>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingHorizontal: 18, gap: 14 }}>
              <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: `${SERVICES.mdblist.color}66` }}><Ionicons name={icon} size={22} color="#fff" /></View>
              <Text style={{ flex: 1, color: '#fff', fontSize: 18 }}>{label}</Text>
              <SettingsSwitch trackColor={{ true: SERVICES.mdblist.color, false: 'rgba(255,255,255,0.2)' }} value={!!sync[part]} onValueChange={(on) => { setSync(activeProfileID, part, on); }} accessibilityLabel={`${label} synchroniseren`} />
            </View>
            {i < parts.length - 1 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 74, marginRight: 18 }} /> : null}
          </View>
        ))}
      </SettingsCard>
      <SettingsCard>
        <SettingsRow label="Ontkoppelen" destructive chevron={false} last onPress={() => Alert.alert('MDBList ontkoppelen?', undefined, [{ text: 'Annuleren', style: 'cancel' }, { text: 'Ontkoppelen', style: 'destructive', onPress: onUnlink }])} />
      </SettingsCard>
    </>
  );
}
