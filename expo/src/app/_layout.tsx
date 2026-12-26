import { Stack, usePathname } from 'expo-router';
import { ProfileIntroHost } from '@/components/ProfileIntro';
import { SeriesSeen } from '@/components/SeriesSeen';
import { CastBar, castBarShown } from '@/components/player/CastBar';
import { RefreshToast } from '@/components/RefreshToast';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Theme } from '@/components/theme';
import { useCast } from '@/lib/cast';
import { planEpisodeAlerts } from '@/lib/episodeAlerts';
import { simklReady } from '@/lib/simkl';
import { mdbSync, simklSync, traktSync } from '@/lib/syncs';
import { keepUpright } from '@/lib/orientation';
import { isPad } from '@/lib/pad';
import { usePref } from '@/lib/prefs';
import { prepareSearch } from '@/lib/searchHome';
import { limitImages, tidyCache } from '@/lib/storageInfo';
import { traktReady } from '@/lib/trakt';
import { AppProviders, useLibrary, useUserData, useWhoDone } from '@/state/AppState';

const FLOW = { animation: 'fade', animationDuration: 340 } as const;

export default function RootLayout() {
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(Theme.background).catch(() => {});
    keepUpright();
    limitImages();
    // Pas als de app rustig draait
    const tidy = setTimeout(() => { tidyCache().catch(() => {}); }, 20_000);
    return () => clearTimeout(tidy);
  }, []);

  return (
    <>
    <AppProviders>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Theme.background },
          headerTintColor: '#fff',
          headerStyle: { backgroundColor: Theme.background },
          headerTitleStyle: { color: '#fff' },
        }}
      >
        {/* Na het kiezen van een profiel wordt dit scherm vervangen; standaard schuift het dan van opzij binnen */}
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="welcome" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="detail" />
        {/* Vanuit de balk met mappen: rustig in elkaar overvloeien. Schuiven botst met de balk, die de andere kant op beweegt */}
        <Stack.Screen name="browse" options={FLOW} />
        <Stack.Screen name="edit-content" />
        <Stack.Screen name="settings-page" />
        {/* Geen kaart: die trek je omlaag om te sluiten, en dat zou botsen met een tegel omlaag slepen */}
        <Stack.Screen name="edit-layout" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="list" options={({ route }) => ((route.params as { flow?: string } | undefined)?.flow ? FLOW : {})} />
        {/* Geen fullScreenModal: die blijft op iOS soms na het sluiten als leeg scherm over de app hangen */}
        <Stack.Screen name="search" options={{ animation: "slide_from_bottom", gestureEnabled: true, gestureDirection: "vertical" }} />
        <Stack.Screen name="service" />
        <Stack.Screen name="surprise" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="add-playlist" />
        <Stack.Screen name="account" />
        <Stack.Screen name="account-info" />
        <Stack.Screen name="add-account" />
        <Stack.Screen name="epg-sources" />
        <Stack.Screen name="epg-source" />
        <Stack.Screen name="epg-provider" />
        <Stack.Screen name="versions" />
        <Stack.Screen name="who" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="new-profile" />
        <Stack.Screen name="setup" options={{ gestureEnabled: false }} />
        <Stack.Screen name="source-picker" options={isPad ? { animation: 'slide_from_bottom', gestureDirection: 'vertical' } : { presentation: 'modal' }} />
        <Stack.Screen name="download-picker" options={{ presentation: 'modal' }} />
        <Stack.Screen name="person" />
        <Stack.Screen name="backdrop-picker" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], sheetGrabberVisible: true, contentStyle: { backgroundColor: '#1c1c1e' } }} />
        <Stack.Screen name="player" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: '#000' } }} />
      </Stack>
      <CastBar />
      <GlobalToast />
      <EpisodeAlerts />
      <SearchPrepare />
      <SeriesSeen />
      <mdbSync.Sync />
      {traktReady ? <traktSync.Sync /> : null}
      {simklReady ? <simklSync.Sync /> : null}
    </AppProviders>
    <ProfileIntroHost />
    </>
  );
}

/** Voortgangsmelding boven alle schermen (ook in instellingen), behalve tijdens afspelen en zolang je de app voor het eerst instelt. */
function GlobalToast() {
  const path = usePathname();
  const whoDone = useWhoDone();
  const cast = useCast();
  if (!whoDone) return null; // geen melding tijdens "Wie kijkt er?"
  if (['/player', '/welcome', '/new-profile', '/setup', '/edit-layout', '/surprise', '/source-picker'].some((p) => path.startsWith(p))) return null;
  // Boven de tabbalk op de tabbladen, anders helemaal onderaan
  const onTab = ['/', '/films', '/series', '/find', '/settings'].includes(path) || path.startsWith('/live');
  return <RefreshToast overTabBar={onTab && !isPad} lift={castBarShown(cast) ? 76 : 0} />;
}

/** Zet het overzicht van Zoeken op de achtergrond klaar, zodra de startpagina er staat. */
function SearchPrepare() {
  const library = useLibrary();
  const ready = library.snapshot.loadedAt > 0 && library.homeReady;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { prepareSearch(library).catch(() => {}); }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, library.contentKey]);
  return null;
}

/** Zet kort na het opstarten de meldingen voor nieuwe afleveringen klaar (Instellingen → Meldingen). */
function EpisodeAlerts() {
  const library = useLibrary();
  const { continueWatching, favorites } = useUserData();
  const enabled = usePref('notifyEpisodes');
  const ready = library.snapshot.loadedAt > 0;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      const ids = new Set([...continueWatching.map((p) => p.seriesID), ...favorites]);
      planEpisodeAlerts(enabled, enabled ? library.series.filter((s) => ids.has(s.id)) : []);
    }, 15_000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, enabled]);
  return null;
}
