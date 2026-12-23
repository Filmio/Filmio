import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type SFSymbol, SymbolView } from 'expo-symbols';
import { Platform, View } from 'react-native';
import type { ToolID } from '@/lib/prefs';

type IconID = ToolID | 'collapse' | 'episodes';
type Fallback = keyof typeof MaterialCommunityIcons.glyphMap;

/** Op de iPhone de iconen van Apple zelf; elders het icoon dat er het meest op lijkt. */
const ICONS: Record<IconID, { sf: SFSymbol; size: number; mci: Fallback; mciSize: number; turn?: boolean }> = {
  episodes: { sf: 'rectangle.stack.badge.play', size: 25, mci: 'play-box-multiple-outline', mciSize: 23 },
  subtitles: { sf: 'text.bubble', size: 23, mci: 'message-text-outline', mciSize: 22 },
  audio: { sf: 'waveform', size: 23, mci: 'waveform', mciSize: 25 },
  more: { sf: 'ellipsis', size: 22, mci: 'dots-horizontal', mciSize: 25 },
  rotate: { sf: 'arrow.up.left.and.arrow.down.right', size: 20, mci: 'arrow-expand', mciSize: 23, turn: true },
  collapse: { sf: 'arrow.down.right.and.arrow.up.left', size: 20, mci: 'arrow-collapse', mciSize: 23, turn: true },
};

/** Icoon van een knop in de speler (ook in Instellingen → Speler → Knoppenvolgorde). */
export function ToolIcon({ id }: { id: IconID }) {
  const i = ICONS[id];
  if (Platform.OS === 'ios') return <SymbolView name={i.sf} size={i.size} tintColor="#fff" weight="medium" resizeMode="scaleAspectFit" style={{ width: i.size + 3, height: i.size + 3 }} />;
  return <View style={i.turn ? { transform: [{ rotate: '90deg' }] } : undefined}><MaterialCommunityIcons name={i.mci} size={i.mciSize} color="#fff" /></View>;
}
