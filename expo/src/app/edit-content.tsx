import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askFolderName } from '@/components/folderMenu';
import { DragList, makeScroller, ROW } from '@/components/live/ReorderFolders';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { Glass, PageHeader } from '@/components/ui';
import { type MediaFolder, orderKey, setFolderOrder, setFoldersHidden, useMediaGroups } from '@/lib/live';
import type { MediaKind } from '@/lib/types';
import { normalize } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

const TABS: [MediaKind, string][] = [['live', 'Live tv'], ['movie', 'Films'], ['series', 'Series']];

const card = { marginHorizontal: 16, borderRadius: 26, overflow: 'hidden', paddingVertical: 4, backgroundColor: 'rgba(255,255,255,0.08)' } as const;

/** Instellingen → Inhoud → Inhoud bewerken (ontwerp B): zichtbare en verborgen mappen apart. */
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
  const setAll = (hidden: boolean) => setDraft((d) => ({ ...d, ...Object.fromEntries(listed.map((f) => [f.key, hidden])) }));
  const toggle = (f: MediaFolder) => { Haptics.selectionAsync().catch(() => {}); setDraft((d) => ({ ...d, [f.key]: !isHidden(f) })); };

  const [searching, setSearching] = useState(false);
  const shown = listed.filter((f) => !isHidden(f));
  const concealed = listed.filter(isHidden);
  const heading = (title: string, action: string, press: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 24, paddingTop: 10, paddingBottom: 10 }}>
      <Text style={{ flex: 1, color: '#fff', fontSize: 20, fontWeight: '700' }}>{title}</Text>
      <Pressable onPress={press} hitSlop={12} accessibilityRole="button"><Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{action}</Text></Pressable>
    </View>
  );
  /** Oogje open = zichtbaar, met een streep erdoor = verborgen; tik op de naam om hem te wijzigen. */
  const content = (f: MediaFolder, hidden: boolean) => (
    <>
      <Pressable onPress={() => toggle(f)} hitSlop={{ top: 6, bottom: 6, left: 14, right: 6 }} accessibilityRole="button" accessibilityLabel={hidden ? `${f.name} tonen` : `${f.name} verbergen`} style={{ width: 40, height: ROW, justifyContent: 'center' }}>
        <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={21} color={hidden ? 'rgba(255,255,255,0.45)' : '#fff'} />
      </Pressable>
      <Pressable onPress={() => askFolderName(f)} accessibilityLabel={`Naam van ${f.name} wijzigen`} style={{ flex: 1, height: ROW, justifyContent: 'center' }}>
        <Text numberOfLines={1} style={{ color: hidden ? 'rgba(255,255,255,0.55)' : '#fff', fontSize: 17 }}>{f.name}</Text>
        <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.45)', fontSize: 13 }}>
          {[`${f.count} ${tab === 'live' ? (f.count === 1 ? 'zender' : 'zenders') : f.count === 1 ? 'titel' : 'titels'}`, f.name !== f.original ? f.original : undefined].filter(Boolean).join(' · ')}
        </Text>
      </Pressable>
    </>
  );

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
        <View style={{ flexDirection: 'row', padding: 3, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)' }}>
          {TABS.map(([kind, title]) => {
            const active = kind === tab;
            return (
              <Pressable key={kind} onPress={() => switchTab(kind)} accessibilityRole="tab" accessibilityState={{ selected: active }}
                style={{ flex: 1, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? 'rgba(255,255,255,0.22)' : 'transparent' }}>
                <Text style={{ color: active ? '#fff' : 'rgba(255,255,255,0.65)', fontSize: 15, fontWeight: active ? '700' : '500' }}>{title}</Text>
              </Pressable>
            );
          })}
        </View>
        {searching ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 13, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.09)' }}>
          <Ionicons name="search" size={17} color="rgba(255,255,255,0.6)" />
          <TextInput value={text} onChangeText={setText} placeholder="Map zoeken" placeholderTextColor="rgba(255,255,255,0.45)" keyboardAppearance="dark" autoCorrect={false} clearButtonMode="while-editing"
            autoFocus style={{ flex: 1, height: 40, color: '#fff', fontSize: 16 }} />
        </View> : null}
      </View>
      <ScrollView ref={scroll} key={tab} scrollEnabled={!dragging} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        onScroll={(e) => { if (!dragging) y.current = Math.max(0, e.nativeEvent.contentOffset.y); }}
        onContentSizeChange={(_, h) => { size.current.content = h; }} onLayout={(e) => { size.current.view = e.nativeEvent.layout.height; }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {shown.length ? heading('Zichtbaar', 'Alles verbergen', () => setAll(true)) : null}
        {groups.map((g) => {
          const folders = g.folders.filter((f) => matches(f) && !isHidden(f));
          if (!folders.length) return null;
          return (
            <View key={g.playlistID} style={{ marginBottom: 14 }}>
              {groups.length > 1 ? <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 15, fontWeight: '600', paddingHorizontal: 24, paddingBottom: 8 }}>{g.name}</Text> : null}
              <View style={card}>
                <DragList folders={folders} scroller={scroller} locked={!!query} onDragging={setDragging}
                  onChange={(keys) => setFolderOrder(orderKey(g.playlistID, tab), [...keys, ...g.folders.filter((f) => isHidden(f)).map((f) => f.key)])}
                  renderContent={(f) => content(f, false)} />
              </View>
            </View>
          );
        })}
        {concealed.length ? (
          <View style={{ marginTop: shown.length ? 12 : 0 }}>
            {heading('Verborgen', 'Alles tonen', () => setAll(false))}
            <View style={card}>{concealed.map((f) => <View key={f.key} style={{ height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 }}>{content(f, true)}</View>)}</View>
          </View>
        ) : null}
        {!listed.length ? <Text style={{ color: Theme.secondaryText, fontSize: 16, textAlign: 'center', marginTop: 60 }}>{query ? 'Geen map gevonden' : 'Je playlist heeft hier geen mappen.'}</Text> : null}
      </ScrollView>
    </View>
  );
}
