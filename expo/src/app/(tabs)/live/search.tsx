import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChannelListRow, LIST_ROW, LiveEmpty, LiveScreen, RoundButton, useNow } from '@/components/live/parts';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { nowAndNext } from '@/lib/epg';
import { useLiveGroups, visibleChannels } from '@/lib/live';
import { TAB_TOP } from '@/lib/pad';
import { normalize } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

/** Alleen zenders zoeken, in alle zichtbare mappen. */
export default function LiveSearchScreen() {
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const groups = useLiveGroups(library.snapshot, library.playlists);
  const now = useNow();
  const [text, setText] = useState('');
  const deferred = useDeferredValue(text);
  const query = normalize(deferred);
  const index = useMemo(() => visibleChannels(groups).map((channel) => ({ channel, name: normalize(channel.name), raw: normalize(channel.raw ?? '') })), [groups]);
  const results = useMemo(() => {
    if (!query) return [];
    const words = deferred.split(/\s+/).map(normalize).filter(Boolean);
    const hits = index.filter((x) => words.every((w) => x.name.includes(w) || x.raw.includes(w)));
    // Zenders die met de zoekterm beginnen eerst
    return [...hits.filter((x) => x.name.startsWith(query)), ...hits.filter((x) => !x.name.startsWith(query))].slice(0, 200).map((x) => x.channel);
  }, [query, deferred, index]);

  return (
    <LiveScreen>
      <View style={{ paddingTop: insets.top + TAB_TOP, height: insets.top + TAB_TOP + 54, paddingHorizontal: Theme.pad }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Glass style={{ flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
            <Ionicons name="search" size={20} color="rgba(255,255,255,0.75)" />
            <TextInput autoFocus value={text} onChangeText={setText} placeholder="Zenders zoeken" placeholderTextColor="rgba(255,255,255,0.45)" keyboardAppearance="dark"
              autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" style={{ flex: 1, height: 44, color: '#fff', fontSize: 17 }} />
          </Glass>
          <RoundButton label="Sluiten" onPress={() => router.back()}><Ionicons name="close" size={25} color="#fff" /></RoundButton>
        </View>
      </View>
      <FlatList
        data={results}
        keyExtractor={(c, i) => `${c.id}-${i}`}
        getItemLayout={(_, i) => ({ length: LIST_ROW, offset: LIST_ROW * i, index: i })}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
        ListEmptyComponent={query ? <LiveEmpty icon="search" title="Geen zenders gevonden" text={`Er is geen zender met “${text.trim()}”.`} /> : undefined}
        renderItem={({ item }) => <ChannelListRow channel={item} programme={item.epgID ? nowAndNext(library.epg[item.epgID], now).now : undefined} now={now} />}
      />
    </LiveScreen>
  );
}
