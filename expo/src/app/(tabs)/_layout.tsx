import { Redirect, usePathname } from 'expo-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { WhoIsWatching } from '../who';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { View } from 'react-native';
import { BlurredBackdrop } from '@/components/MediaHome';
import { setAppOpen } from '@/components/ProfileIntro';
import { useAmbientURL } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { usePrefs, usePrefsProfile } from '@/lib/prefs';
import { clearActiveTab, setActivePath } from '@/lib/activeTab';
import { ALL_TABS, firstTab, TAB_ITEMS, visibleTabs } from '@/lib/tabs';
import { markWhoDone, useLibrary, useSettings, useWhoDone } from '@/state/AppState';

let whoShown = false;
/** Het logo hoort alleen bij het openen van de app, niet bij het wisselen van profiel */
let opened = false;

/** Houdt bij welk tabblad open is; pas vanaf het moment dat de tabbladen er echt staan. */
function TrackTab({ path }: { path: string }) {
  useLayoutEffect(() => { setActivePath(path); }, [path]);
  useEffect(() => { opened = true; setAppOpen(true); return () => { setAppOpen(false); clearActiveTab(); }; }, []);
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
  // Opent de app, dan eerst wachten op de keuzes van het gekozen profiel (tabbladen, opstartpagina).
  // Eén en hetzelfde scherm voor laden en kiezen, zodat het logo zonder sprong omhoog kan schuiven.
  if (askWho || !library.ready || (path === '/' && prefsProfile !== settings.activeProfileID)) {
    if (opened && !askWho) return <View style={{ flex: 1, backgroundColor: Theme.background }}><BlurredBackdrop url={ambient} heroHeight={700} /></View>;
    return <WhoIsWatching loading={!askWho} onChosen={doneWho} />;
  }
  if (!library.playlists.length) return <Redirect href="/welcome" />;
  // Tabbladen verbergen als geen enkel actief account die inhoud levert
  const active = library.playlists.filter((p) => p.enabled !== false);
  const hasVOD = active.some((p) => p.showVOD !== false);
  const hasLive = active.some((p) => p.showLive !== false);
  const tabs = visibleTabs(prefs.tabs, hasVOD, hasLive);
  // De tabbalk slaat een verborgen Start over en pakt dan altijd het eerste tabblad; daarom hier zelf naar de opstartpagina
  if (path === '/' && !tabs.includes('index')) return <Redirect href={`/${firstTab(prefs, tabs) as 'films'}`} />;

  return (
    <View style={{ flex: 1 }}>
    <TrackTab path={path} />
    <NativeTabs
      // Een andere volgorde vraagt om een nieuwe balk
      key={tabs.join()}
      tintColor="#FFFFFF"
      iconColor={{ default: '#FFFFFF', selected: '#FFFFFF' }}
      labelStyle={{ default: { color: '#FFFFFF', fontSize: 11, fontWeight: '500' }, selected: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' } }}
      minimizeBehavior="never"
    >
      {/* Eerst de zichtbare onderdelen in de gekozen volgorde, dan de rest verborgen */}
      {[...tabs, ...ALL_TABS.filter((t) => !tabs.includes(t))].map((t) => (
        <NativeTabs.Trigger key={t} name={t} hidden={!tabs.includes(t)} contentStyle={{ backgroundColor: Theme.background }} disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={TAB_ITEMS[t].sf as 'tv.fill'} md={TAB_ITEMS[t].md as 'home'} />
          <NativeTabs.Trigger.Label>{TAB_ITEMS[t].label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
      <NativeTabs.Trigger name="settings" contentStyle={{ backgroundColor: Theme.background }} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        <NativeTabs.Trigger.Label>Instellingen</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
    </View>
  );
}
