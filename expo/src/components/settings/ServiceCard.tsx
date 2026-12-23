import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Bouncy, FadeIn } from '@/components/motion';
import { Text } from '@/components/Text';
import { SettingsCard } from '@/components/settingsUI';

export const SERVICES = {
  mdblist: { name: 'MDBList', logo: require('../../../assets/services/mdblist.png') as number, color: '#4285F4' },
  trakt: { name: 'Trakt', logo: require('../../../assets/services/trakt.png') as number, color: '#C83C82' },
  simkl: { name: 'Simkl', logo: require('../../../assets/services/simkl.png') as number, color: '#A9A9B2' },
} as const;
export type ServiceKey = keyof typeof SERVICES;

export const GREEN = '#34C759';
export const RED = '#FF6B5E';

/** Witte knop, of een rustige als er nog niets te doen is */
export function Pill({ label, quiet }: { label: string; quiet?: boolean }) {
  return (
    <View style={{ height: 40, borderRadius: 20, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet ? 'rgba(255,255,255,0.13)' : '#fff' }}>
      <Text style={{ color: quiet ? 'rgba(255,255,255,0.7)' : '#111', fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

/** Kaart in de kleur van een dienst: logo, naam en status, met eronder ruimte voor een knop. */
export function ServiceCard({ service, title, status, dot, statusColor, onPress, children }: {
  service: ServiceKey; title?: string; status?: string; dot?: string; statusColor?: string; onPress?(): void; children?: ReactNode;
}) {
  const { name, logo, color } = SERVICES[service];
  const card = (
    <View style={{ borderRadius: 30, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' }}>
      <BlurView intensity={25} tint="dark" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[`${color}80`, `${color}30`, 'rgba(255,255,255,0.07)']} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.8 }} style={StyleSheet.absoluteFill} />
      <View style={{ padding: 18, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
          <Image source={logo} style={{ width: 60, height: 60 }} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 23, fontWeight: '700' }}>{title ?? name}</Text>
            {status ? (
              <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
                <Text numberOfLines={2} style={{ flex: 1, color: statusColor ?? 'rgba(255,255,255,0.7)', fontSize: 15 }}>{status}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {children}
      </View>
    </View>
  );
  return (
    <FadeIn distance={10}>
      {onPress ? <Bouncy to={0.97} onPress={onPress} accessibilityRole="button" accessibilityLabel={status ? `${name}, ${status}` : name}>{card}</Bouncy> : card}
    </FadeIn>
  );
}

/** Dienst die er nog niet is: dezelfde kaart, met alleen Binnenkort */
export function ServiceSoon({ service }: { service: ServiceKey }) {
  return (
    <>
      <ServiceCard service={service} status="Niet gekoppeld" />
      <SettingsCard><Text style={{ color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center', paddingVertical: 30 }}>Binnenkort</Text></SettingsCard>
    </>
  );
}
