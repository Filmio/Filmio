import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { FolderPanel } from '@/components/live/FolderPanel';
import { Guide } from '@/components/live/Guide';
import { ChannelGridCard, ChannelListRow, GRID_GAP, LIST_ROW, LiveEmpty, LiveHeader, LiveScreen, useNow, ViewIcon } from '@/components/live/parts';
import { ReorderFolders } from '@/components/live/ReorderFolders';
import { FadeIn, reduceMotion } from '@/components/motion';
import { Rise } from '@/components/TabEnter';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass, GlassMenu, type MenuAnchor } from '@/components/ui';
import { useTabVisible } from '@/lib/activeTab';
import { nowAndNext } from '@/lib/epg';
import { favoriteChannels, type LiveView, recentlyAdded, recentlyWatched, setLiveFolder, setLiveView, useLiveGroups, useLiveState, visibleChannels } from '@/lib/live';
import { useFreeRotation } from '@/lib/orientation';
import { setLiveList } from '@/lib/player';
import { usePref } from '@/lib/prefs';
import { useLibrary, useUserData } from '@/state/AppState';

const FIXED: Record<string, string> = { recent: 'Recent bekeken', added: 'Toegevoegd', favorites: 'Favorieten' };

/** Live: links de mappen, rechts de zenders. Grid en tv-gids gebruiken de hele breedte. */
export default function LiveHome() {
  const library = useLibrary();
  const { width } = useWindowDimensions();
  const { view, recent, folder: saved } = useLiveState();
  const groups = useLiveGroups(library.snapshot, library.playlists);
  const now = useNow();
  const favSort = usePref('channelFavSort');
  const { favorites } = useUserData();
  const [viewMenu, setViewMenu] = useState<MenuAnchor>();
  const [moving, setMoving] = useState(false);
  const reorderOffset = useRef(0);

  const all = useMemo(() => visibleChannels(groups), [groups]);
  const hasFavorites = useMemo(() => all.some((c) => favorites.has(c.id)), [all, favorites]);
  const folders = useMemo(() => groups.flatMap((g) => g.folders.filter((f) => !f.hidden)), [groups]);
  // De map van de vorige keer; bestaat die niet meer, dan de eerste
  const id = saved && (saved === 'favorites' ? hasFavorites : saved in FIXED || folders.some((f) => f.key === saved)) ? saved : folders[0]?.key ?? 'recent';
  const folder = folders.find((f) => f.key === id);
  const channels = useMemo(() => {
    if (id === 'recent') return recentlyWatched(all, recent);
    if (id === 'added') return recentlyAdded(all);
    if (id === 'favorites') return favoriteChannels(groups, favorites, favSort);
    return folder?.channels ?? [];
  }, [id, all, groups, folder, recent, favorites, favSort]);
  const title = FIXED[id] ?? folder?.name ?? groups[0]?.name ?? 'Live';
  // Vorige en volgende zender in de speler volgen de lijst die je nu ziet
  useFocusEffect(useCallback(() => { setLiveList(id); return () => setLiveList(undefined); }, [id]));
  // De tv-gids mag gekanteld worden, lijst en grid niet
  const focused = useIsFocused();
  const onTop = useTabVisible('live');
  useFreeRotation(focused && onTop && view === 'guide' && channels.length > 0);

  // MARK: Mappen open en dicht
  const panel = Math.round(Math.max(136, Math.min(240, width * 0.365)));
  const slide = useRef(new Animated.Value(1)).current;
  const [open, setOpen] = useState(true);
  /** Ruimte die de zenders krijgen; bij openen pas aan het eind smaller, zodat de rijen tijdens het schuiven niet verspringen */
  const [narrow, setNarrow] = useState(true);
  const show = useCallback((next: boolean) => {
    Haptics.selectionAsync().catch(() => {});
    setOpen(next);
    if (!next) setNarrow(false);
    Animated.timing(slide, { toValue: next ? 1 : 0, duration: reduceMotion() ? 0 : next ? 340 : 280, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start(({ finished }) => { if (finished && next) setNarrow(true); });
  }, [slide]);
  /** Vanuit grid en tv-gids: terug naar de lijst, met de mappen meteen open */
  const backToList = () => {
    slide.setValue(1);
    setOpen(true);
    setNarrow(true);
    setLiveView('list');
  };
  const select = useCallback((next: string) => { Haptics.selectionAsync().catch(() => {}); setLiveFolder(next); }, []);
  const move = useCallback(() => setMoving(true), []);

  const current = (epgID?: string) => (epgID ? nowAndNext(library.epg[epgID], now).now : undefined);
  const cardWidth = (width - Theme.pad * 2 - GRID_GAP) / 2;
  const list = view === 'list';
  const empty = !channels.length ? (
    <LiveEmpty icon={id === 'recent' ? 'time-outline' : 'tv-outline'} title={id === 'recent' ? 'Nog niets bekeken' : id === 'added' ? 'Geen nieuwe zenders' : 'Geen zenders'}
      text={id === 'recent' ? 'Zenders die je bekijkt, komen hier te staan.' : id === 'added' ? 'Nieuwe zenders verschijnen hier nadat je playlist is vernieuwd.' : 'Er staan geen zenders in deze map.'} />
  ) : null;

  if (moving) {
    return (
      <LiveScreen>
        <LiveHeader title="Verplaatsen" right={(
          <Pressable onPress={() => setMoving(false)} accessibilityRole="button" hitSlop={6}>
            <Glass style={{ height: 44, padding: 4 }}>
              <View style={{ flex: 1, borderRadius: 18, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#fff' }}>
                <Text style={{ color: '#000', fontSize: 16, fontWeight: '600' }}>Gereed</Text>
              </View>
            </Glass>
          </Pressable>
        )} />
        <ReorderFolders groups={groups} offset={reorderOffset} />
      </LiveScreen>
    );
  }

  return (
    <LiveScreen>
      <LiveHeader title={title} chevron={!list} open={list && open} onMenu={() => (list ? show(!open) : backToList())} onTitle={() => (list ? show(!open) : backToList())}
        view={view} onSearch={() => router.push('/live/search')} onView={setViewMenu} />
      <Rise style={{ flex: 1 }}>
        {list ? (
          <View style={{ flex: 1, overflow: 'hidden' }}>
            <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open}
              style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: panel, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-panel, 0] }) }] }}>
              <FolderPanel groups={groups} favorites={hasFavorites} selected={id} onSelect={select} onMove={move} />
            </Animated.View>
            <Animated.View style={{ flex: 1, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, panel] }) }] }}>
              <FadeIn key={id} distance={12} style={{ flex: 1, marginRight: narrow ? panel : 0 }}>
                {empty ?? (
                  <FlatList
                    data={channels}
                    keyExtractor={(c, i) => `${c.id}-${i}`}
                    getItemLayout={(_, index) => ({ length: LIST_ROW, offset: LIST_ROW * index, index })}
                    contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
                    initialNumToRender={11}
                    windowSize={7}
                    renderItem={({ item }) => <ChannelListRow channel={item} programme={current(item.epgID)} now={now} />}
                  />
                )}
              </FadeIn>
            </Animated.View>
          </View>
        ) : empty ?? (view === 'guide' ? <Guide key={id} channels={channels} epg={library.epg} now={now} /> : (
          <FlatList
            key={`grid-${id}`}
            data={channels}
            numColumns={2}
            keyExtractor={(c, i) => `${c.id}-${i}`}
            columnWrapperStyle={{ gap: GRID_GAP, paddingHorizontal: Theme.pad }}
            contentContainerStyle={{ paddingTop: 10, paddingBottom: Theme.tabBarSpace }}
            initialNumToRender={10}
            windowSize={7}
            renderItem={({ item }) => <ChannelGridCard channel={item} programme={current(item.epgID)} now={now} width={cardWidth} />}
          />
        ))}
      </Rise>
      <GlassMenu anchor={viewMenu} cover align="right" width={150} selected={view} onClose={() => setViewMenu(undefined)} onSelect={(v) => (v === 'list' ? backToList() : setLiveView(v as LiveView))} options={[
        { value: 'list', label: 'Lijst', icon: <ViewIcon view="list" size={16} /> },
        { value: 'grid', label: 'Grid', icon: <ViewIcon view="grid" size={16} /> },
        { value: 'guide', label: 'TV-gids', icon: <ViewIcon view="guide" size={16} /> },
      ]} />
    </LiveScreen>
  );
}
