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
      <SettingsCard title="Privacyverklaring">
        <Block title="Uitgangspunt" text="Watchtivo verwerkt alleen gegevens die nodig zijn om de app te laten werken. Je hebt geen account nodig en Watchtivo heeft geen eigen server waarop gegevens worden verzameld." />
        <Block title="Geen advertenties of statistieken" text="De app bevat geen advertenties, trackers of analysesoftware. Er worden geen gebruiksgegevens aan de makers van Watchtivo verstuurd." last />
      </SettingsCard>
      <SettingsCard title="Opslag op je toestel">
        <Block title="Profielgegevens" text="Profielen, favorieten, kijkvoortgang, instellingen en downloads worden lokaal op je toestel opgeslagen." />
        <Block title="Inloggegevens" text="Het wachtwoord van een Xtream-playlist wordt bewaard in de beveiligde sleutelhanger van je toestel. De links naar films, series en zenders bevatten ook je inloggegevens. Dat is nodig om ze te kunnen afspelen. Deze links worden in de app bewaard." />
        <Block title="Verwijderen" text="Bij het verwijderen van een profiel worden ook de bijbehorende gegevens, playlists en wachtwoorden van je toestel verwijderd." last />
      </SettingsCard>
      <SettingsCard title="Externe diensten">
        <Block title="Je aanbieder" text="Je aanbieder ontvangt je inloggegevens en kan zien welke zenders, films en series je opent." />
        <Block title={tvdbReady ? 'TMDB, TheTVDB en OMDb' : 'TMDB en OMDb'} text={`Deze diensten ontvangen de titel of het nummer van een film of serie, om afbeeldingen, beschrijvingen en scores te leveren.${tvdbReady ? ' TheTVDB wordt alleen gebruikt als je deze dienst kiest voor afleveringsgegevens.' : ''}`} />
        <Block title="IntroDB" text="IntroDB ontvangt het nummer van de aflevering die je bekijkt, voor de functie Intro overslaan." />
        <Block title="YouTube" text="YouTube wordt gebruikt voor trailers." />
        <Block title="Chromecast en AirPlay" text="Speel je iets af op een ander apparaat, dan ontvangt dat apparaat de link naar de video." />
        <Block title={inExpoGo ? 'Expo en GitHub' : 'GitHub'} text={`${inExpoGo ? 'Expo levert de updates van de app. ' : ''}GitHub wordt geraadpleegd wanneer je controleert op updates of een probleem meldt. Een melding is openbaar.`} />
        <Block title="IP-adres" text="Net als bij elke internetverbinding kunnen deze diensten je IP-adres zien. Op de verwerking door deze partijen is hun eigen privacybeleid van toepassing." last />
      </SettingsCard>
      <SettingsCard title="Gekoppelde accounts">
        <Block title="Koppelen is optioneel" text="Gegevens worden alleen met deze diensten uitgewisseld als je zelf een account koppelt. Je kunt de koppeling op elk moment verbreken. Gegevens die al bij de dienst staan, blijven daar bewaard." />
        <Block title="MDBList" text="Wisselt favorieten, kijkvoortgang en bekeken titels uit en levert aanvullende scores." last={!traktReady && !simklReady} />
        {traktReady ? <Block title="Trakt" text="Wisselt favorieten, kijkvoortgang en bekeken titels uit. Je logt in op de website van Trakt; Watchtivo heeft geen toegang tot je wachtwoord. Watchtivo is niet verbonden aan of goedgekeurd door Trakt." last={!simklReady} /> : null}
        {simklReady ? <Block title="Simkl" text="Wisselt favorieten, kijkvoortgang en bekeken titels uit. Je logt in op de website van Simkl; Watchtivo heeft geen toegang tot je wachtwoord." last /> : null}
      </SettingsCard>
      <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 13, textAlign: 'center' }}>Laatst bijgewerkt op 25 december 2026</Text>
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
