import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, useWindowDimensions } from 'react-native';
import { Guide } from '@/components/live/Guide';
import { ChannelGridCard, ChannelListRow, GRID_GAP, LIST_ROW, LiveEmpty, LiveHeader, LiveScreen, RoundButton, useNow, ViewIcon } from '@/components/live/parts';
import { Rise } from '@/components/TabEnter';
import { Theme } from '@/components/theme';
import { GlassMenu, type MenuAnchor } from '@/components/ui';
import { nowAndNext } from '@/lib/epg';
import { favoriteChannels, type LiveView, recentlyAdded, recentlyWatched, setLiveView, useLiveGroups, useLiveState, visibleChannels } from '@/lib/live';
import { setLiveList } from '@/lib/player';
import { useFreeRotation } from '@/lib/orientation';
import { usePref } from '@/lib/prefs';
import { useLibrary, useUserData } from '@/state/AppState';

/** Zenders van een map, of van Recent Bekeken / Recent Toegevoegd, als lijst, grid of tv-gids. */
export default function LiveFolderScreen() {
  const { id = 'recent' } = useLocalSearchParams<{ id?: string }>();
  const library = useLibrary();
  const { width } = useWindowDimensions();
  const { view, recent } = useLiveState();
  const groups = useLiveGroups(library.snapshot, library.playlists);
  const now = useNow();
  const [viewMenu, setViewMenu] = useState<MenuAnchor>();

  const favSort = usePref('channelFavSort');
  const { favorites } = useUserData();
  const isRecent = id === 'recent' || id === 'added';
  const folder = useMemo(() => groups.flatMap((g) => g.folders).find((f) => f.key === id), [groups, id]);
  const channels = useMemo(() => {
    if (id === 'recent') return recentlyWatched(visibleChannels(groups), recent);
    if (id === 'added') return recentlyAdded(visibleChannels(groups));
    if (id === 'favorites') return favoriteChannels(groups, favorites, favSort);
    return folder?.channels ?? [];
  }, [id, groups, folder, recent, favorites, favSort]);
  // Vorige en volgende zender in de speler volgen de lijst die je nu ziet
  useFocusEffect(useCallback(() => { setLiveList(id); return () => setLiveList(undefined); }, [id]));
  const title = id === 'recent' ? 'Recent Bekeken' : id === 'added' ? 'Recent Toegevoegd' : id === 'favorites' ? 'Favorieten' : folder?.name ?? 'Map';
  // De tv-gids mag gekanteld worden, lijst en grid niet
  useFreeRotation(useIsFocused() && view === 'guide' && channels.length > 0);
  const current = (epgID?: string) => (epgID ? nowAndNext(library.epg[epgID], now).now : undefined);
  const cardWidth = (width - Theme.pad * 2 - GRID_GAP) / 2;

  return (
    <LiveScreen>
      <LiveHeader title={title} chevron={!isRecent && view !== 'guide'}
        right={isRecent ? (
          <RoundButton label="Zenders zoeken" onPress={() => router.push('/live/search')}><Ionicons name="search" size={24} color="#fff" /></RoundButton>
        ) : (
          <RoundButton label="Weergave kiezen" onPress={setViewMenu}><ViewIcon view={view} size={27} /></RoundButton>
        )} />
      <Rise style={{ flex: 1 }}>
      {!channels.length ? (
        <LiveEmpty icon={id === 'recent' ? 'time-outline' : 'tv-outline'} title={id === 'recent' ? 'Nog niets bekeken' : id === 'added' ? 'Geen nieuwe zenders' : 'Geen zenders'}
          text={id === 'recent' ? 'Zenders die je bekijkt, komen hier te staan.' : id === 'added' ? 'Nieuwe zenders verschijnen hier nadat je playlist is vernieuwd.' : 'Er staan geen zenders in deze map.'} />
      ) : view === 'guide' ? (
        <Guide key={id} channels={channels} epg={library.epg} now={now} />
      ) : view === 'grid' ? (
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
      ) : (
        <FlatList
          key={`list-${id}`}
          data={channels}
          keyExtractor={(c, i) => `${c.id}-${i}`}
          getItemLayout={(_, index) => ({ length: LIST_ROW, offset: LIST_ROW * index, index })}
          contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
          initialNumToRender={10}
          windowSize={7}
          renderItem={({ item }) => <ChannelListRow channel={item} programme={current(item.epgID)} now={now} />}
        />
      )}
      </Rise>
      <GlassMenu anchor={viewMenu} cover align="right" width={150} selected={view} onClose={() => setViewMenu(undefined)} onSelect={(v) => setLiveView(v as LiveView)} options={[
        { value: 'list', label: 'Lijst', icon: <ViewIcon view="list" size={16} /> },
        { value: 'grid', label: 'Grid', icon: <ViewIcon view="grid" size={16} /> },
        { value: 'guide', label: 'TV-gids', icon: <ViewIcon view="guide" size={16} /> },
      ]} />
    </LiveScreen>
  );
}
