import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DragList } from '@/components/live/ReorderFolders';
import { Bouncy, FadeIn } from '@/components/motion';
import { SettingsCard } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { languageName, usePrefs } from '@/lib/prefs';
import { setSourcePrefs, SORT_KEYS, SOURCE_SORTS, type SortKey, type SourceSort, useSourcePrefs } from '@/lib/sources';

const ICONS: Record<SourceSort, ComponentProps<typeof Ionicons>['name']> = {
  picture: 'diamond-outline', sound: 'volume-high-outline', small: 'flash-outline', balanced: 'scale-outline', language: 'chatbubble-outline', custom: 'options-outline',
};
/** De lijst past in beeld en scrolt dus niet mee */
const STILL = { offset: () => 0, by: () => {} };

/** Versies sorteren: een tegel per snelle keuze, of zelf aanvinken en slepen waar de app op let. */
export function SortPage() {
  const { sort, order, ticked } = useSourcePrefs();
  const { audioLang, metaLang } = usePrefs();
  const text: Record<SourceSort, string> = {
    picture: '4K en HDR eerst', sound: 'Atmos en 7.1 eerst', small: 'Kleinste bestand eerst', balanced: '1080p, tot 8 GB', language: `${languageName(audioLang || metaLang.slice(0, 2)) ?? 'Nederlands'} eerst`, custom: 'Alles instellen',
  };
  const tick = (key: SortKey) => {
    Haptics.selectionAsync().catch(() => {});
    setSourcePrefs({ ticked: ticked.includes(key) ? ticked.filter((k) => k !== key) : [...ticked, key] });
  };
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {SOURCE_SORTS.map(({ value, label }) => {
          const on = sort === value;
          const color = on ? '#111' : '#fff';
          return (
            <Bouncy key={value} onPress={() => { Haptics.selectionAsync().catch(() => {}); setSourcePrefs({ sort: value }); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${label}, ${text[value]}`}
              outerStyle={{ width: '48%', flexGrow: 1 }} style={{ height: 132, borderRadius: 26, padding: 17, backgroundColor: on ? '#fff' : 'rgba(255,255,255,0.09)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }}>
              <Ionicons name={ICONS[value]} size={27} color={color} />
              <View style={{ flex: 1 }} />
              <Text numberOfLines={1} style={{ color, fontSize: 17.5, fontWeight: '700' }}>{label}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color, opacity: 0.65, fontSize: 13, marginTop: 4 }}>{text[value]}</Text>
            </Bouncy>
          );
        })}
      </View>
      {sort === 'custom' ? (
        <FadeIn distance={12}>
          <SettingsCard title="Rekening houden met">
            <DragList folders={order.map((key) => ({ key, name: SORT_KEYS[key] }))} scroller={STILL} onDragging={() => {}} onChange={(keys) => setSourcePrefs({ order: keys as SortKey[] })}
              renderContent={({ key, name }) => {
                const on = ticked.includes(key as SortKey);
                return (
                  <Pressable onPress={() => tick(key as SortKey)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={name} style={{ flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 13 }}>
                    <View style={{ width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#fff' : 'transparent', borderWidth: 2, borderColor: on ? '#fff' : 'rgba(255,255,255,0.4)' }}>
                      {on ? <Ionicons name="checkmark" size={18} color="#111" /> : null}
                    </View>
                    <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 17, opacity: on ? 1 : 0.7 }}>{name}</Text>
                  </Pressable>
                );
              }} />
          </SettingsCard>
        </FadeIn>
      ) : null}
    </>
  );
}
