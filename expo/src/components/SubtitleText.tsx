import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, type TextStyle, View, type ViewStyle } from 'react-native';
import { SUBTITLE_DEFAULT, type SubtitleStyle } from '@/lib/prefs';

export const FONTS: { value: string; label: string; family?: string }[] = [
  { value: 'system', label: 'Systeem' }, { value: 'helvetica', label: 'Helvetica', family: 'Helvetica Neue' }, { value: 'avenir', label: 'Avenir', family: 'Avenir Next' },
  { value: 'georgia', label: 'Georgia', family: 'Georgia' }, { value: 'verdana', label: 'Verdana', family: 'Verdana' }, { value: 'menlo', label: 'Menlo', family: 'Menlo' },
];
const BACKGROUNDS = { none: undefined, half: 'rgba(0,0,0,0.55)', full: '#000' };

/** Achtergrond van het voorbeeld: bij Instellingen → Ondertitels en bij een nieuw profiel hetzelfde. */
export const SubtitleStage = ({ align = 'flex-end', children }: { align?: ViewStyle['justifyContent']; children: ReactNode }) => (
  <LinearGradient colors={['#454860', '#262838']} style={{ height: 200, borderRadius: 30, overflow: 'hidden', paddingHorizontal: 20, paddingVertical: 16, alignItems: 'center', justifyContent: align }}>{children}</LinearGradient>
);

/** Ondertitel in de stijl uit Instellingen → Ondertitels; ook gebruikt voor het voorbeeld daar. */
export function SubtitleText({ text, style: chosen }: { text: string; style: SubtitleStyle }) {
  const s = chosen.system ? SUBTITLE_DEFAULT : chosen;
  const base: TextStyle = {
    color: s.color, fontSize: s.size, lineHeight: s.size * 1.28, textAlign: 'center', fontFamily: FONTS.find((f) => f.value === s.font)?.family,
    fontWeight: s.bold ? '700' : '500', fontStyle: s.italic ? 'italic' : 'normal',
  };
  const width = s.edge === 'thick' ? 2 : s.edge === 'thin' ? 1 : 0;
  // Rand: dezelfde tekst in de randkleur, een klein stukje naar alle kanten verschoven
  const around = width ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [];
  return (
    <View style={{ backgroundColor: BACKGROUNDS[s.background], borderRadius: 6, paddingHorizontal: s.background === 'none' ? 0 : 8, paddingVertical: s.background === 'none' ? 0 : 3 }}>
      {around.map(([x, y]) => <Text key={`${x}${y}`} accessible={false} style={[base, { position: 'absolute', left: (s.background === 'none' ? 0 : 8) + x * width, right: (s.background === 'none' ? 0 : 8) - x * width, top: (s.background === 'none' ? 0 : 3) + y * width, color: s.edgeColor }]}>{text}</Text>)}
      <Text style={[base, s.edge === 'shadow' ? { textShadowColor: s.edgeColor, textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } } : null]}>{text}</Text>
    </View>
  );
}
