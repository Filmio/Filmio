import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { Line, SettingsRow } from '@/components/settingsUI';
import type { SyncStatus } from '@/lib/sync';

export const SERVICES = {
  mdblist: { name: 'MDBList', logo: require('../../../assets/services/mdblist.png') as number, line: require('../../../assets/services/mdblist-line.png') as number },
  trakt: { name: 'Trakt', logo: require('../../../assets/services/trakt.png') as number, line: require('../../../assets/services/trakt-line.png') as number },
  simkl: { name: 'Simkl', logo: require('../../../assets/services/simkl.png') as number, line: require('../../../assets/services/simkl-line.png') as number },
} as const;

const GREEN = '#34C759';
const YELLOW = '#FFD60A';
const RED = '#FF6B5E';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? 'Zojuist' : m < 60 ? `${m} min geleden` : new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};
/** Hoe het met de koppeling staat, met een bolletje in de kleur die erbij hoort. */
export function linkStatus(sync: SyncStatus, busy: boolean, problem = sync.error): { text: string; dot: string } {
  if (busy) return { text: 'Wordt bijgewerkt…', dot: YELLOW };
  return problem ? { text: problem, dot: RED } : { text: sync.at ? `${ago(sync.at)} bijgewerkt` : 'Gekoppeld', dot: GREEN };
}

/** Dienst als rij in een glazen kaart: icoon, naam en status, in dezelfde stijl als de andere rijen. */
export function ServiceRow({ service, title, status, dot, soon, onPress, last }: {
  service: keyof typeof SERVICES; title?: string; status?: string; dot?: string; /** Komt nog */ soon?: boolean; onPress?(): void; last?: boolean;
}) {
  const { name, line } = SERVICES[service];
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={[title ?? name, status, soon ? 'Binnenkort' : undefined].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66, paddingHorizontal: 18, paddingVertical: 8 }}>
        {/* Een vakje van lijnen, net als de andere iconen */}
        <View style={{ width: 26, height: 26, marginHorizontal: 0.5, borderRadius: 8, borderWidth: 1.7, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: soon ? 0.6 : 1 }}>
          {/* Het teken van Trakt heeft dunne lijnen en is daarom iets groter */}
          <Image source={line} style={service === 'trakt' ? { width: 18, height: 18 } : { width: 14, height: 14 }} contentFit="contain" />
        </View>
        <View style={{ flex: 1, opacity: soon ? 0.6 : 1 }}>
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 18 }}>{title ?? name}</Text>
          {status ? (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              {dot ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} /> : null}
              <Text numberOfLines={2} style={{ flex: 1, color: dot === RED ? RED : 'rgba(255,255,255,0.6)', fontSize: 14 }}>{status}</Text>
            </View>
          ) : null}
        </View>
        {soon ? <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 16 }}>Binnenkort</Text> : null}
        {onPress ? <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" style={{ marginRight: -6 }} /> : null}
      </View>
      {last ? null : <Line icon />}
    </Pressable>
  );
}

/** Na een tik blijft "Wordt bijgewerkt" minstens een paar seconden staan, ook als het al eerder klaar is. */
export function useSyncButton(sync: SyncStatus, syncNow: () => void) {
  const [held, setHeld] = useState(false);
  useEffect(() => { if (!held) return; const t = setTimeout(() => setHeld(false), 2800); return () => clearTimeout(t); }, [held]);
  const busy = sync.busy || held;
  const button = (
    <SettingsRow icon={{ ion: 'sync-outline' }} label="Nu bijwerken" chevron={false} last onPress={busy ? undefined : () => { setHeld(true); syncNow(); }}
      right={busy ? <Loader /> : undefined} />
  );
  return { busy, button };
}
