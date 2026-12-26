import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import type { LiveView } from '@/lib/live';

const Bit = ({ w, h = 6, dim }: { w: number | `${number}%`; h?: number; dim?: boolean }) => <View style={{ width: w, height: h, borderRadius: 3, backgroundColor: dim ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.55)' }} />;
const lines = [0, 1, 2, 3];
const Small = ({ children }: { children: ReactNode }) => <View style={{ height: 52, justifyContent: 'space-between' }}>{children}</View>;
const PICTURES: Record<LiveView, { label: string; picture: ReactNode }> = {
  list: { label: 'Lijst', picture: <Small>{lines.map((i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Bit w={14} h={10} /><Bit w="62%" /></View>)}</Small> },
  grid: { label: 'Grid', picture: <Small>{[0, 1].map((i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Bit w="47%" h={23} /><Bit w="47%" h={23} /></View>)}</Small> },
  guide: { label: 'TV-gids', picture: <Small>{([28, 46, 18, 36] as const).map((w, i) => <View key={i} style={{ flexDirection: 'row', gap: 3 }}><Bit w={14} h={10} /><Bit w={`${w}%`} h={10} /><View style={{ flex: 1 }}><Bit w="100%" h={10} dim /></View></View>)}</Small> },
};

/** Waarmee Live opent: drie kleine plaatjes, het gekozene met een witte rand. */
export function LiveViewPicker({ value, onChange }: { value: LiveView; onChange(v: LiveView): void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {(['list', 'grid', 'guide'] as const).map((v) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={PICTURES[v].label}
            style={({ pressed }) => ({ flex: 1, padding: 13, paddingBottom: 11, gap: 11, borderRadius: 22, borderWidth: 2, borderColor: on ? '#fff' : 'transparent', backgroundColor: on ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.09)', opacity: pressed ? 0.7 : 1 })}>
            {PICTURES[v].picture}
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', textAlign: 'center' }}>{PICTURES[v].label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
