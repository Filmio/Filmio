import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Bouncy, FadeIn, PopIn } from '@/components/motion';
import { linkStatus, ServiceRow, SERVICES, useSyncButton } from '@/components/settings/ServiceRow';
import { SettingsCard, SettingsRow, SettingsSwitch } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import type { ServiceSync, SyncPart } from '@/lib/sync';
import { useSettings } from '@/state/AppState';

/** Onderdelen die elke koppeling (MDBList, Trakt, Simkl) gebruikt. */
export function BigButton({ label, onPress, light, busy, disabled, icon }: { label: string; onPress(): void; light?: boolean; busy?: boolean; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap }) {
  const color = light ? '#111' : '#fff';
  return (
    <Bouncy to={0.97} onPress={onPress} disabled={busy || disabled} accessibilityRole="button" accessibilityLabel={label}
      style={{ height: 54, borderRadius: 27, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? '#fff' : 'rgba(255,255,255,0.14)', opacity: disabled ? 0.4 : 1 }}>
      {busy ? <Loader color={color} /> : <>{icon ? <Ionicons name={icon} size={19} color={color} /> : null}<Text style={{ color, fontSize: 18, fontWeight: '600' }}>{label}</Text></>}
    </Bouncy>
  );
}

export function Step({ n, title }: { n: number; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{n}</Text></View>
      <Text style={{ flex: 1, color: '#fff', fontSize: 18, fontWeight: '600' }}>{title}</Text>
    </View>
  );
}

/** "Gelukt", vlak na het koppelen. */
export function LinkDone({ service, name }: { service: keyof typeof SERVICES; name?: string }) {
  useEffect(() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, []);
  return (
    <View style={{ alignItems: 'center', gap: 26, paddingTop: 70 }}>
      <PopIn origin="50% 50%">
        <Image source={SERVICES[service].logo} style={{ width: 104, height: 104 }} />
        <View style={{ position: 'absolute', right: -6, bottom: -4, width: 40, height: 40, borderRadius: 20, backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={26} color="#fff" /></View>
      </PopIn>
      <FadeIn delay={150} style={{ alignItems: 'center', gap: 6 }}>
        <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>Gelukt</Text>
        <Text style={{ color: Theme.secondaryText, fontSize: 17, textAlign: 'center' }}>{name ? `Gekoppeld als ${name}` : `${SERVICES[service].name} is gekoppeld`}</Text>
      </FadeIn>
      <View style={{ alignSelf: 'stretch', paddingTop: 20 }}><BigButton label="Klaar" light onPress={() => router.back()} /></View>
    </View>
  );
}

/** Overzicht van een koppeling: hoe het ermee staat en wat er meedoet. */
export function LinkedService({ service, sync: link, name, problem: trouble, onUnlink }: { service: keyof typeof SERVICES; sync: ServiceSync; name?: string; /** Iets mis met het account zelf */ problem?: string; onUnlink(): void }) {
  const label = link.service.name;
  const sync = link.useStatus();
  const { busy, button } = useSyncButton(sync, link.syncNow);
  const { activeProfileID } = useSettings();
  const problem = trouble ?? sync.error;
  const { text, dot } = linkStatus(sync, busy, problem);
  const parts: [SyncPart, string, keyof typeof Ionicons.glyphMap][] = [['on', 'Favorieten', 'heart-outline'], ['progress', 'Kijkvoortgang', 'play-outline'], ['watched', 'Bekeken', 'checkmark-circle-outline']];
  return (
    <>
      <SettingsCard title="Gekoppeld">
        <ServiceRow service={service} title={name} status={text} dot={dot} />
        {button}
      </SettingsCard>
      <SettingsCard title="Bijwerken">
        {parts.map(([part, what, icon], i) => (
          <View key={part}>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingHorizontal: 18, gap: 14 }}>
              <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}><Ionicons name={icon} size={22} color="#fff" /></View>
              <Text style={{ flex: 1, color: '#fff', fontSize: 18 }}>{what}</Text>
              <SettingsSwitch value={!!sync[part]} onValueChange={(on) => { link.setSync(activeProfileID, part, on); }} accessibilityLabel={`${what} synchroniseren`} />
            </View>
            {i < parts.length - 1 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 74, marginRight: 18 }} /> : null}
          </View>
        ))}
      </SettingsCard>
      {sync.on && sync.missing?.length ? (
        <SettingsCard>
          <SettingsRow label="Niet in je playlists" value={`${sync.missing.length} ${sync.missing.length === 1 ? 'titel' : 'titels'}`} last
            onPress={() => Alert.alert('Niet in je playlists', `Deze titels staan bij ${label} in je ${link.service.listName}, maar niet in je playlists:\n\n${sync.missing!.slice(0, 40).join('\n')}${sync.missing!.length > 40 ? `\nen nog ${sync.missing!.length - 40}` : ''}`)} />
        </SettingsCard>
      ) : null}
      {sync.on && sync.over ? (
        <SettingsCard>
          <SettingsRow label={`Past niet bij ${label}`} value={`${sync.over} ${sync.over === 1 ? 'titel' : 'titels'}`} last
            onPress={() => Alert.alert(`Je favorieten bij ${label} zitten vol`, `${label} bewaart maar een beperkt aantal favorieten. In Watchtivo staan ze er allemaal nog. Haal je er bij ${label} een paar weg, dan komen de volgende er vanzelf bij.`)} />
        </SettingsCard>
      ) : null}
      <SettingsCard>
        <SettingsRow label="Ontkoppelen" destructive chevron={false} last onPress={() => Alert.alert(`${label} ontkoppelen?`, undefined, [{ text: 'Annuleren', style: 'cancel' }, { text: 'Ontkoppelen', style: 'destructive', onPress: onUnlink }])} />
      </SettingsCard>
    </>
  );
}
