import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { GlassBack } from './ui';

const RADIUS = 16;

/** Rondje rechtsboven in een tegel of vooraan in een rij: vinkje als hij gekozen is */
export const Mark = ({ on, faint }: { on: boolean; faint?: boolean }) => <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on || !faint ? '#fff' : 'rgba(255,255,255,0.7)'} />;

/** Witte ring om een gekozen tegel */
export const Ring = ({ soft }: { soft?: boolean }) => <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, borderWidth: 2, borderColor: `rgba(255,255,255,${soft ? 0.55 : 0.9})` }]} />;

/** Glazen tegel om iets te kiezen: icoon, naam en uitleg, met een witte ring als hij aan staat. Bij Bewerken en bij Versies sorteren. */
export function ChoiceTile({ on, icon, label, text, height, children }: { on: boolean; icon: ComponentProps<typeof Ionicons>['name']; label: string; text?: string; /** Leeg = vult de ruimte die er is */ height?: number; children?: ReactNode }) {
  return (
    <View style={{ ...(height ? { height } : { flex: 1 }), borderRadius: RADIUS, overflow: 'hidden', padding: 14, justifyContent: 'space-between', opacity: on ? 1 : 0.5 }}>
      <GlassBack radius={RADIUS} />
      <Ionicons name={icon} size={28} color="#fff" />
      <View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 }}>{text}</Text>
        {children}
      </View>
      <View style={{ position: 'absolute', top: 10, right: 10 }}><Mark on={on} /></View>
      {on ? <Ring soft /> : null}
    </View>
  );
}
