import { Redirect, usePathname } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { WhoIsWatching } from '../who';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { BlurredBackdrop } from '@/components/MediaHome';
import { setAppOpen } from '@/components/ProfileIntro';
import { useAmbientURL } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { TopTabs } from '@/components/TopTabs';
import { isPad } from '@/lib/pad';
import { usePrefs, usePrefsProfile } from '@/lib/prefs';
import { clearActiveTab, pressTab, setActivePath } from '@/lib/activeTab';
import { ALL_TABS, firstTab, TAB_ITEMS, visibleTabs } from '@/lib/tabs';
import { markWhoDone, useLibrary, useSettings, useWhoDone } from '@/state/AppState';

/** Zo lang (ms) staat de posterwand hooguit stil terwijl de app erachter wordt klaargezet */
const PATIENCE = 4500;
let whoShown = false;
/** Het logo hoort alleen bij het openen van de app, niet bij het wisselen van profiel */
let opened = false;

/** Houdt bij welk tabblad open is; pas vanaf het moment dat de tabbladen er echt staan. */
function TrackTab({ path, onReady }: { path: string; onReady(): void }) {
  useLayoutEffect(() => { setActivePath(path); }, [path]);
  useEffect(() => { opened = true; setAppOpen(true); onReady(); return () => { setAppOpen(false); clearActiveTab(); }; }, [onReady]);
  return null;
}

/**
 * Native iOS-tabbalk: op iOS 26 automatisch de zwevende Liquid Glass-balk
 * met het donkere geselecteerde vlak, zoals in het ontwerp.
 */
export default function TabsLayout() {
  const library = useLibrary();
  const settings = useSettings();
  const prefs = usePrefs();
  const prefsProfile = usePrefsProfile();
  const path = usePathname();
  const ambient = useAmbientURL();
  // "Wie kijkt er?" één keer per keer opstarten (als Profielen inschakelen aan staat),
  // direct over de tabbladen heen zodat je Start niet eerst ziet.
  const [, setTick] = useState(0);
  const whoDone = useWhoDone(); // ook klaar als je net een nieuw profiel hebt gemaakt
  const needWho = !whoShown && !whoDone && settings.ready && settings.showWhoOnStart;
  const doneWho = () => { whoShown = true; setTick((t) => t + 1); setTimeout(markWhoDone, 50); };
  useEffect(() => { if (settings.ready && !settings.showWhoOnStart) { whoShown = true; markWhoDone(); } }, [settings.ready, settings.showWhoOnStart]);
  // Eerste keer openen: nog geen profielen en geen playlist, dus meteen naar het welkomstscherm
  const single = settings.profiles.length === 1;
  const fresh = needWho && single && library.ready && !library.playlists.length;
  useEffect(() => { if (fresh) { whoShown = true; markWhoDone(); } }, [fresh]);
  const askWho = needWho && !fresh && (!single || library.ready);
  /** De keuzes van het gekozen profiel (tabbladen, opstartpagina) zijn gelezen */
  const ready = library.ready && prefsProfile === settings.activeProfileID;
  // Achter "Wie kijkt er?" staat de app van het vorige profiel al klaar: kies je dat weer, dan is de hele pagina er meteen
  const [behind, setBehind] = useState(false);
  const tabsReady = useCallback(() => setBehind(true), []);
  // Eerst schuift het logo omhoog en pas daarna komen de tabbladen erachter. Andersom moet de iPhone bij elk beeldje
  // van de beweging ook de hele pagina erachter tekenen, met al het glas en de vervaging, en dan hapert het
  const [logoUp, setLogoUp] = useState(false);
  const mounted = useRef(false);
  const [patient, setPatient] = useState(true);
  useEffect(() => { const t = setTimeout(() => setPatient(false), PATIENCE); return () => clearTimeout(t); }, []);
  const shown = useRef(new Animated.Value(1)).current;
  const reveal = () => { Animated.timing(shown, { toValue: 0, duration: 460, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(); };

  if (!ready && opened && !askWho) return <View style={{ flex: 1, backgroundColor: Theme.background }}><BlurredBackdrop url={ambient} heroHeight={700} /></View>;
  if (ready && !askWho && !library.playlists.length) return <Redirect href="/welcome" />;
  // Tabbladen verbergen als geen enkel actief account die inhoud levert
  const active = library.playlists.filter((p) => p.enabled !== false);
  const hasVOD = active.some((p) => p.showVOD !== false);
  const hasLive = active.some((p) => p.showLive !== false);
  const tabs = visibleTabs(prefs.tabs, hasVOD, hasLive);
  // De tabbalk slaat een verborgen Start over en pakt dan altijd het eerste tabblad; daarom hier zelf naar de opstartpagina
  const elsewhere = path === '/' && !tabs.includes('index');

  const mayMount = mounted.current || !askWho || logoUp;
  // Naar de opstartpagina gaan begint dit hele scherm opnieuw. Daarom meteen, terwijl het logo nog in het midden staat
  const page = !ready || !library.playlists.length ? null : elsewhere ? <Redirect href={`/${firstTab(prefs, tabs) as 'films'}`} /> : !mayMount ? null : (
    <View style={{ flex: 1 }}>
    <TrackTab path={path} onReady={tabsReady} />
    <NativeTabs
      // Een andere volgorde vraagt om een nieuwe balk
      key={tabs.join()}
      tintColor="#FFFFFF"
      iconColor={{ default: '#FFFFFF', selected: '#FFFFFF' }}
      labelStyle={{ default: { color: '#FFFFFF', fontSize: 11, fontWeight: '500' }, selected: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' } }}
      minimizeBehavior="never"
      // Een iPad heeft zijn eigen balk, bovenaan en met iconen
      hidden={isPad}
    >
      {/* Eerst de zichtbare onderdelen in de gekozen volgorde, dan de rest verborgen */}
      {[...tabs, ...ALL_TABS.filter((t) => !tabs.includes(t))].map((t) => (
        <NativeTabs.Trigger key={t} name={t} hidden={!tabs.includes(t)} contentStyle={{ backgroundColor: Theme.background }} disableAutomaticContentInsets disableScrollToTop listeners={{ tabPress: () => pressTab(t) }}>
          <NativeTabs.Trigger.Icon sf={TAB_ITEMS[t].sf as 'tv.fill'} md={TAB_ITEMS[t].md as 'home'} />
          <NativeTabs.Trigger.Label>{TAB_ITEMS[t].label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
      <NativeTabs.Trigger name="settings" contentStyle={{ backgroundColor: Theme.background }} disableAutomaticContentInsets disableScrollToTop listeners={{ tabPress: () => pressTab('settings') }}>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        <NativeTabs.Trigger.Label>Instellingen</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
    {isPad ? <TopTabs tabs={tabs} path={path} /> : null}
    </View>
  );
  if (page) mounted.current = true;
  // Eén en hetzelfde scherm voor laden en kiezen, zodat het logo zonder sprong omhoog kan schuiven
  const who = askWho || !ready;
  const settled = !patient || (ready && !(elsewhere && library.playlists.length));
  const preparing = patient && !behind && (!ready || library.playlists.length > 0);
  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      {page}
      {who ? <Animated.View key="who" accessibilityViewIsModal style={[StyleSheet.absoluteFill, { opacity: shown }]}><WhoIsWatching onUp={() => setLogoUp(true)} loading={!askWho || !settled} preparing={preparing} onReveal={behind && library.snapshot.loadedAt > 0 ? reveal : undefined} onChosen={doneWho} /></Animated.View> : null}
    </View>
  );
}
