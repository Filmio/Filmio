import Ionicons from '@expo/vector-icons/Ionicons';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { simklReady } from '@/lib/simkl';
import { traktReady } from '@/lib/trakt';
import { tvdbReady } from '@/lib/tvdb';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { Bouncy, FadeIn } from '@/components/motion';
import { openSettingsPage, SettingsCard, SettingsRow } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { CURRENT_VERSION, RELEASES } from '@/lib/changelog';
import { fetchWithTimeout } from '@/lib/utils';

const SITE = 'https://github.com/Watchtivo/Watchtivo';
const RAW = 'https://raw.githubusercontent.com/Watchtivo/Watchtivo/main';
/** Draait de app in Expo Go, of is het de eigen geïnstalleerde app? Die krijgen hun updates elk op een eigen manier. */
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const LOGO = 270;
const open = (url: string) => { Linking.openURL(url).catch(() => Alert.alert('Openen lukt niet', 'Controleer je internetverbinding en probeer het opnieuw.')); };

const isNewer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
async function newestVersion(): Promise<string> {
  const res = await fetchWithTimeout(inExpoGo ? `${RAW}/expo/app.json` : `${RAW}/flarestore.json`, { headers: { 'Cache-Control': 'no-cache' } }, 12000);
  if (!res.ok) throw new Error(String(res.status));
  const json = await res.json();
  const version = inExpoGo ? json?.expo?.version : json?.apps?.[0]?.versions?.[0]?.version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('version');
  return version;
}

/** Het plaatje met logo en naam, onder een nette naam: die staat bovenaan in het deelvenster. */
async function shareCard(): Promise<string> {
  const target = new File(Paths.cache, 'Watchtivo.jpg');
  const [{ localUri }] = await Asset.loadAsync(require('../../../assets/share.jpg') as number);
  if (!localUri) throw new Error('share');
  if (target.exists) target.delete();
  await new File(localUri).copy(target);
  return target.uri;
}

/** Instellingen → Over (ontwerp B): logo, wat er nieuw is en vier tegels. */
export function AboutPage() {
  const release = RELEASES[0];
  const news = [
    ...(release.added ?? []).map((x) => ({ title: x.title, icon: 'add-circle' as const, color: '#7ED37F' })),
    ...(release.improved ?? []).map((x) => ({ title: x.title, icon: 'arrow-up-circle' as const, color: '#7FB2FF' })),
    ...(release.fixed ?? []).map((x) => ({ title: x.title, icon: 'checkmark-circle' as const, color: '#FFB765' })),
  ].slice(0, 3);
  const [update, setUpdate] = useState<'busy' | 'latest' | 'failed' | { version: string }>();

  const check = async () => {
    if (update === 'busy') return;
    setUpdate('busy');
    try {
      const version = await newestVersion();
      if (!isNewer(version, CURRENT_VERSION)) { setUpdate('latest'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); return; }
      setUpdate({ version });
      Alert.alert(`Versie ${version} staat klaar`, inExpoGo ? 'Sluit Watchtivo helemaal af en open de app opnieuw om bij te werken.' : 'Open FlareStore en werk Watchtivo daar bij.');
    } catch { setUpdate('failed'); }
  };
  const share = async () => {
    const message = `Watchtivo: films, series en live tv uit je eigen playlist, op één plek.\n${SITE}`;
    // Met het logo en de naam als plaatje erbij; lukt dat niet, dan alleen de tekst
    const url = await shareCard().catch(() => undefined);
    Share.share(url ? { message, url } : { message }).catch(() => {});
  };
  const report = () => Alert.alert('Probleem melden', 'Je melding komt op GitHub en is voor iedereen te lezen. Zet er geen wachtwoorden of playlistgegevens in. Je hebt een GitHub-account nodig.', [
    { text: 'Annuleren', style: 'cancel' },
    { text: 'Doorgaan', onPress: () => {
      const about = `Watchtivo ${CURRENT_VERSION} (${inExpoGo ? 'Expo Go' : 'eigen app'}), ${Platform.OS === 'ios' ? 'iOS' : Platform.OS} ${Platform.Version}`;
      open(`${SITE}/issues/new?title=${encodeURIComponent('Probleem: ')}&body=${encodeURIComponent(`Wat gaat er mis?\n\n\nWat deed je vlak daarvoor?\n\n\n---\n${about}`)}`);
    } },
  ]);

  const updateLabel = update === 'busy' ? 'Controleren…' : update === 'latest' ? 'Je hebt de nieuwste versie' : update === 'failed' ? 'Controleren lukt nu niet' : update ? `Versie ${update.version} staat klaar` : 'Controleren op updates';
  return (
    <>
      <FadeIn distance={10} style={{ alignItems: 'center', marginTop: -34, marginBottom: -20 }}>
        <Image source={require('../../../assets/logo.png')} accessibilityRole="header" accessibilityLabel="Over Watchtivo" contentFit="contain" style={{ width: LOGO, height: LOGO * 568 / 1200 }} />
      </FadeIn>
      <View style={{ gap: 14 }}>
        <SettingsCard>
          <Pressable onPress={() => router.push('/versions')} accessibilityRole="button" accessibilityHint="Toont alle versies" style={({ pressed }) => ({ paddingHorizontal: 18, paddingVertical: 11, gap: 10, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700' }}>Nieuw in {CURRENT_VERSION}</Text>
              <Text style={{ color: Theme.secondaryText, fontSize: 15 }}>{new Date(`${release.date}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}</Text>
            </View>
            {news.map((x) => (
              <View key={x.title} style={{ flexDirection: 'row', gap: 9 }}>
                <Ionicons name={x.icon} size={19} color={x.color} style={{ marginTop: 1 }} />
                <Text style={{ flex: 1, color: 'rgba(255,255,255,0.8)', fontSize: 16, lineHeight: 22 }}>{x.title}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 }}>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Alle versies</Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </View>
          </Pressable>
        </SettingsCard>
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Tile icon={update === 'latest' ? 'checkmark-circle-outline' : 'sync-outline'} busy={update === 'busy'} label={updateLabel} onPress={check} />
            <Tile icon="share-outline" label="Watchtivo delen" onPress={share} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Tile icon="chatbox-outline" label="Probleem melden" onPress={report} />
            <Tile icon="lock-closed-outline" label="Privacy" onPress={() => openSettingsPage('privacy')} />
          </View>
        </View>
        <SettingsCard>
          <SettingsRow icon={{ ion: 'list-outline' }} label="Bronnen en licenties" onPress={() => openSettingsPage('bronnen')} last />
        </SettingsCard>
      </View>
    </>
  );
}

function Tile({ icon, label, onPress, busy }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress(): void; busy?: boolean }) {
  return (
    <Bouncy onPress={onPress} to={0.96} accessibilityRole="button" accessibilityLabel={label} outerStyle={{ flex: 1 }}
      style={{ minHeight: 110, borderRadius: 24, padding: 16, gap: 10, justifyContent: 'space-between', alignItems: 'flex-start', backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' }}>
      {busy ? <Loader /> : <Ionicons name={icon} size={26} color="#fff" />}
      <Text numberOfLines={2} style={{ color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: '600' }}>{label}</Text>
    </Bouncy>
  );
}

function Block({ title, text, last }: { title: string; text: string; last?: boolean }) {
  return (
    <View style={{ marginHorizontal: 18, paddingVertical: 13, gap: 3, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }}>
      <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>{title}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 15.5, lineHeight: 21 }}>{text}</Text>
    </View>
  );
}

export function PrivacyPage() {
  return (
    <>
      <SettingsCard title="Op je iPhone">
        <Block title="Geen account, geen server" text="Watchtivo heeft zelf geen account en geen server. Je profielen, favorieten, kijkvoortgang, instellingen en downloads staan op je iPhone." />
        <Block title="Je playlist" text="Het wachtwoord van een Xtream-playlist staat in de sleutelhanger van je iPhone. De films, series en zenders bewaart de app zelf. In die links zit ook je inlog, want zonder inlog speelt er niets af." />
        <Block title="Geen reclame en geen volgen" text="De app heeft geen advertenties en houdt geen statistieken over je bij." />
        <Block title="Verwijderen" text="Verwijder je een profiel, dan gaan de gegevens, playlists en wachtwoorden van dat profiel mee weg." last />
      </SettingsCard>
      <SettingsCard title="Wie krijgt wat">
        <Block title="Je aanbieder" text="Krijgt je inlog en ziet welke zender, film of serie je opent." />
        <Block title={tvdbReady ? 'TMDB, TheTVDB en OMDb' : 'TMDB en OMDb'} text={`Krijgen de titel of het nummer van een film of serie, voor posters, teksten en scores.${tvdbReady ? ' TheTVDB alleen als je die kiest voor afleveringen.' : ''}`} />
        <Block title="IntroDB" text="Krijgt het nummer van de aflevering die je kijkt, voor Intro overslaan." />
        <Block title="YouTube" text="Alleen als je een trailer opent." />
        <Block title="Chromecast en AirPlay" text="Kijk je op je tv, dan krijgt de tv de link van wat je afspeelt." />
        <Block title={inExpoGo ? 'Expo en GitHub' : 'GitHub'} text={`${inExpoGo ? 'Expo levert de updates. ' : ''}GitHub krijgt een vraag als je zelf op updates controleert of een probleem meldt.`} last />
      </SettingsCard>
      <SettingsCard title="Alleen als je zelf koppelt">
        <Block title="MDBList" text="Krijgt je favorieten, kijkvoortgang en wat je hebt gezien, en geeft extra scores terug." last={!traktReady && !simklReady} />
        {traktReady ? <Block title="Trakt" text="Krijgt je favorieten, wat je kijkt en wat je hebt gezien. Je logt in op de site van Trakt, dus Watchtivo ziet je wachtwoord niet. Watchtivo is geen app van Trakt en is niet door Trakt goedgekeurd." last={!simklReady} /> : null}
        {simklReady ? <Block title="Simkl" text="Krijgt je favorieten, wat je kijkt en wat je hebt gezien. Je logt in op de site van Simkl, dus Watchtivo ziet je wachtwoord niet." last /> : null}
      </SettingsCard>
    </>
  );
}

export function SourcesPage() {
  const link = (label: string, value: string, url: string, last?: boolean) => <SettingsRow key={label} label={label} value={value} onPress={() => open(url)} last={last} />;
  return (
    <>
      <SettingsCard title="Gegevens">
        {link('TMDB', 'Films en series', 'https://www.themoviedb.org')}
        {tvdbReady ? link('TheTVDB', 'Afleveringen', 'https://thetvdb.com') : null}
        {link('OMDb', 'Scores', 'https://www.omdbapi.com')}
        {link('MDBList', 'Scores en kijkgeschiedenis', 'https://mdblist.com')}
        {link('Trakt', 'Kijkgeschiedenis', 'https://trakt.tv')}
        {simklReady ? link('Simkl', 'Kijkgeschiedenis', 'https://simkl.com') : null}
        {link('IntroDB', "Intro's", 'https://introdb.app', true)}
      </SettingsCard>
    </>
  );
}
