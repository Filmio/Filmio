import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askFolderName } from '@/components/folderMenu';
import { DragList, makeScroller, ROW } from '@/components/live/ReorderFolders';
import { BlurredBackdrop } from '@/components/MediaHome';
import { SettingsHeading, useAmbientURL } from '@/components/settingsUI';
import { Segments } from '@/components/SetupStep';
import { Theme } from '@/components/theme';
import { Glass, PageHeader } from '@/components/ui';
import { type MediaFolder, orderKey, setFolderOrder, setFoldersHidden, useMediaGroups } from '@/lib/live';
import type { MediaKind } from '@/lib/types';
import { normalize } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

const TABS: [MediaKind, string][] = [['live', 'Live tv'], ['movie', 'Films'], ['series', 'Series']];

const card = { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)', overflow: 'hidden', paddingVertical: 4, backgroundColor: 'rgba(255,255,255,0.08)' } as const;

/** Instellingen → Inhoud → Inhoud bewerken: mappen tonen, verbergen, hernoemen en verslepen. */
export default function EditContentScreen() {
  const params = useLocalSearchParams<{ tab?: MediaKind }>();
  const [tab, setTab] = useState<MediaKind>(TABS.some(([k]) => k === params.tab) ? params.tab! : 'live');
  const insets = useSafeAreaInsets();
  const ambient = useAmbientURL();
  const library = useLibrary();
  const groups = useMediaGroups(tab, library);
  const [text, setText] = useState('');
  const query = normalize(text);

  /**
   * Tonen/verbergen wordt pas doorgevoerd als je van tabblad wisselt of de pagina verlaat: bij films en
   * series moet daarna de hele bibliotheek opnieuw worden opgebouwd.
   */
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const commit = () => {
    if (!Object.keys(draftRef.current).length) return;
    setFoldersHidden(draftRef.current);
    draftRef.current = {};
  };
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') commit(); });
    return () => { sub.remove(); commit(); };
  }, []);
  const switchTab = (next: MediaKind) => { commit(); setTab(next); setText(''); setSearching(false); };
  const isHidden = (f: MediaFolder) => draft[f.key] ?? f.hidden;

  const all = useMemo(() => groups.flatMap((g) => g.folders), [groups]);
  const matches = (f: MediaFolder) => !query || normalize(f.name).includes(query) || normalize(f.original).includes(query);
  const listed = all.filter(matches);
  const setAll = (folders: MediaFolder[], hidden: boolean) => setDraft((d) => ({ ...d, ...Object.fromEntries(folders.map((f) => [f.key, hidden])) }));
  const toggle = (f: MediaFolder) => { Haptics.selectionAsync().catch(() => {}); setDraft((d) => ({ ...d, [f.key]: !isHidden(f) })); };

  const [searching, setSearching] = useState(false);
  /** Tik op de naam om hem te wijzigen, op het oog om de map te tonen of te verbergen. Verborgen mappen blijven gedempt op hun plek staan */
  const content = (f: MediaFolder) => {
    const hidden = isHidden(f);
    return (
      <>
        <View pointerEvents="none" style={{ position: 'absolute', left: 59, right: 18, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)' }} />
        <Pressable onPress={() => askFolderName(f)} accessibilityLabel={`Naam van ${f.name} wijzigen`} style={{ flex: 1, height: ROW, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: hidden ? 0.45 : 1 }}>
          <View style={{ width: 27, alignItems: 'center' }}><Ionicons name="folder-outline" size={24} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 18 }}>{f.name}</Text>
            <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 14, marginTop: 1 }}>
              {[`${f.count} ${tab === 'live' ? (f.count === 1 ? 'zender' : 'zenders') : f.count === 1 ? 'titel' : 'titels'}`, f.name !== f.original ? f.original : undefined].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={() => toggle(f)} hitSlop={{ top: 6, bottom: 6, left: 6 }} accessibilityRole="button" accessibilityLabel={hidden ? `${f.name} tonen` : `${f.name} verbergen`} style={{ width: 44, height: ROW, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={23} color={hidden ? 'rgba(255,255,255,0.45)' : '#fff'} />
        </Pressable>
      </>
    );
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scroll = useRef<any>(null);
  const y = useRef(0);
  const size = useRef({ content: 0, view: 0 });
  const scroller = useRef(makeScroller(scroll, y, size)).current;
  const [dragging, setDragging] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      <View>
        <PageHeader title="Inhoud bewerken" top={insets.top} onBack={() => { commit(); router.back(); }} />
        <Pressable onPress={() => { setText(''); setSearching(!searching); }} accessibilityLabel={searching ? 'Zoeken sluiten' : 'Map zoeken'} style={{ position: 'absolute', right: Theme.pad, top: insets.top + 8 }}>
          <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={searching ? 'close' : 'search'} size={22} color="#fff" /></Glass>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: Theme.pad, gap: 14, paddingBottom: 8 }}>
        <Segments value={tab} options={TABS.map(([value, label]) => ({ value, label }))} onChange={switchTab} />
        {searching ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.09)' }}>
          <Ionicons name="search" size={17} color="rgba(255,255,255,0.6)" />
          <TextInput value={text} onChangeText={setText} placeholder="Map zoeken" placeholderTextColor="rgba(255,255,255,0.45)" keyboardAppearance="dark" autoCorrect={false} clearButtonMode="while-editing"
            autoFocus style={{ flex: 1, height: 46, color: '#fff', fontSize: 17 }} />
        </View> : null}
      </View>
      <ScrollView ref={scroll} key={tab} scrollEnabled={!dragging} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        onScroll={(e) => { if (!dragging) y.current = Math.max(0, e.nativeEvent.contentOffset.y); }}
        onContentSizeChange={(_, h) => { size.current.content = h; }} onLayout={(e) => { size.current.view = e.nativeEvent.layout.height; }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {groups.map((g) => {
          const folders = g.folders.filter(matches);
          if (!folders.length) return null;
          const some = folders.some(isHidden);
          return (
            <View key={g.playlistID} style={{ marginTop: 14, marginBottom: 14, paddingHorizontal: 16 }}>
              <SettingsHeading title={g.name} action={{ label: some ? 'Alles tonen' : 'Alles verbergen', onPress: () => setAll(folders, !some) }} />
              <View style={card}>
                <DragList folders={folders} scroller={scroller} locked={!!query} onDragging={setDragging} onChange={(keys) => setFolderOrder(orderKey(g.playlistID, tab), keys)} renderContent={content} />
              </View>
            </View>
          );
        })}
        {!listed.length ? <Text style={{ color: Theme.secondaryText, fontSize: 16, textAlign: 'center', marginTop: 60 }}>{query ? 'Geen map gevonden' : 'Je playlist heeft hier geen mappen.'}</Text> : null}
      </ScrollView>
    </View>
  );
}
