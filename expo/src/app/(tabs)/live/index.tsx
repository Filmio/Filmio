import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Animated, AppState, FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { asideFor, FolderPanel, type PanelButton, panelWidth, PICK_DELAY, slidePanel, SlidingPanel, useClosedAfterLeaving } from '@/components/FolderPanel';
import { Guide } from '@/components/live/Guide';
import { LiveInfo } from '@/components/live/LiveInfo';
import { ChannelGridCard, ChannelListRow, GRID_GAP, LIST_ROW, LiveEmpty, LiveHeader, LiveScreen, LiveTools, useNow, ViewIcon } from '@/components/live/parts';
import { ReorderFolders } from '@/components/live/ReorderFolders';
import { FadeIn } from '@/components/motion';
import { Rise } from '@/components/TabEnter';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass, GlassBack, GlassMenu, type MenuAnchor } from '@/components/ui';
import { useTabAgain, useTabPlace, useTabVisible } from '@/lib/activeTab';
import { nowAndNext } from '@/lib/epg';
import { allChannels, favoriteChannels, type LiveView, recentlyAdded, recentlyWatched, setLiveFolder, useLiveGroups, useLiveState, visibleChannels } from '@/lib/live';
import { useFreeRotation } from '@/lib/orientation';
import { isPad, TAB_TOP, useRoom } from '@/lib/pad';
import { playChannel, setLiveList } from '@/lib/player';
import type { Channel } from '@/lib/types';
import { usePref } from '@/lib/prefs';
import { useLibrary, useUserData } from '@/state/AppState';

const FIXED: Record<string, string> = { all: 'Alle zenders', recent: 'Recent bekeken', added: 'Toegevoegd', favorites: 'Favorieten' };

const ALL: PanelButton = { key: 'all', name: 'Alle zenders', icon: 'grid' };
const REST: PanelButton[] = [{ key: 'recent', name: 'Recent bekeken', icon: 'time' }, { key: 'added', name: 'Toegevoegd', icon: 'sparkles' }];
const BUTTONS = [ALL, ...REST];
const WITH_FAVORITES: PanelButton[] = [ALL, { key: 'favorites', name: 'Favorieten', icon: 'heart' }, ...REST];
/** Breedte van de mappen links en van de zender rechts, op een iPad */
const SIDE = 286;
const INFO = 380;
const UNIT = ['zender', 'zenders'] as const;

/** Live: de zenders van de geopende map als lijst, grid of tv-gids, met links dezelfde balk met mappen als bij Films en Series. */
export default function LiveHome() {
  const library = useLibrary();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { view: startView, recent, folder: saved } = useLiveState();
  /** Rechtsboven gekozen: geldt tot je naar een ander tabblad gaat. Daarna weer de startweergave uit Instellingen */
  const [picked, setPicked] = useState<LiveView>();
  const view = picked ?? startView;
  const groups = useLiveGroups(library.snapshot, library.playlists);
  const now = useNow();
  const favSort = usePref('channelFavSort');
  const channelSort = usePref('channelSort');
  const { favorites } = useUserData();
  const [viewMenu, setViewMenu] = useState<MenuAnchor>();
  const [moving, setMoving] = useState(false);
  const reorderOffset = useRef(0);

  const all = useMemo(() => visibleChannels(groups), [groups]);
  const hasFavorites = useMemo(() => all.some((c) => favorites.has(c.id)), [all, favorites]);
  const folders = useMemo(() => groups.flatMap((g) => g.folders.filter((f) => !f.hidden)), [groups]);
  const panelGroups = useMemo(() => groups.map((g) => ({ ...g, folders: g.folders.map((f) => ({ ...f, count: f.channels.length })) })), [groups]);
  // De map van de vorige keer; bestaat die niet meer, dan de eerste
  const id = saved && (saved === 'favorites' ? hasFavorites : saved in FIXED || folders.some((f) => f.key === saved)) ? saved : folders[0]?.key ?? 'recent';
  const folder = folders.find((f) => f.key === id);
  const channels = useMemo(() => {
    if (id === 'all') return allChannels(groups, channelSort);
    if (id === 'recent') return recentlyWatched(all, recent);
    if (id === 'added') return recentlyAdded(all);
    if (id === 'favorites') return favoriteChannels(groups, favorites, favSort);
    return folder?.channels ?? [];
  }, [id, all, groups, folder, recent, favorites, favSort, channelSort]);
  const title = FIXED[id] ?? folder?.name ?? groups[0]?.name ?? 'Live';
  // Vorige en volgende zender in de speler volgen de lijst die je nu ziet
  useFocusEffect(useCallback(() => { setLiveList(id); return () => setLiveList(undefined); }, [id]));
  // De tv-gids mag gekanteld worden, lijst en grid niet
  const focused = useIsFocused();
  const onTop = useTabVisible('live');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const channelList = useRef<any>(null);
  useTabAgain('live', () => { if (focused) channelList.current?.scrollToOffset({ offset: 0, animated: true }); });
  // Kom je van een ander tabblad of uit een andere app, dan begint de tv-gids weer bij nu
  const away = useTabPlace('live') === 'away';
  const [opened, setOpened] = useState(0);
  const [guideFrom, setGuideFrom] = useState(() => Date.now());
  const reopen = useCallback(() => {
    setOpened((n) => n + 1);
    // De gids loopt 18 uur vooruit: staat hij er al lang, dan helemaal opnieuw opbouwen
    setGuideFrom((from) => (Date.now() - from > 6 * 3600_000 ? Date.now() : from));
  }, []);
  useEffect(() => { if (away) setPicked(undefined); else reopen(); }, [away, reopen]);
  useEffect(() => { const sub = AppState.addEventListener('change', (s) => { if (s === 'active') reopen(); }); return () => sub.remove(); }, [reopen]);
  useFreeRotation(focused && onTop && view === 'guide' && channels.length > 0);

  // MARK: Mappen open en dicht, net als bij Films en Series
  const panel = panelWidth(width);
  const slide = useRef(new Animated.Value(0)).current;
  const aside = useMemo(() => asideFor(slide), [slide]);
  const [open, setOpen] = useState(false);
  const show = useCallback((next: boolean) => { slidePanel(slide, next); setOpen(next); }, [slide]);
  const close = useCallback(() => show(false), [show]);
  // Op een iPad staan de mappen altijd links en de zender rechts; de tv-gids heeft de hele breedte nodig
  const { wide } = useRoom();
  const columns = wide && view !== 'guide';
  const [chosen, setChosen] = useState<{ id: string; playing: boolean }>();
  const shown = channels.find((c) => c.id === chosen?.id) ?? channels[0];
  const playing = !!chosen?.playing && chosen.id === shown?.id && focused && onTop;
  const watching = useRef('');
  watching.current = playing ? shown.id : '';
  /** Eerste tik: ernaast afspelen. Nog een tik: op het hele scherm. Eerst stopt het kleine beeld, want vaak mag er maar één verbinding open zijn */
  const watch = useCallback((c: Channel) => {
    if (watching.current !== c.id) { setChosen({ id: c.id, playing: true }); return; }
    setChosen({ id: c.id, playing: false });
    setTimeout(() => playChannel(c), 250);
  }, []);
  const openShown = () => { if (!shown) return; if (playing) watch(shown); else { setChosen({ id: shown.id, playing: false }); playChannel(shown); } };
  // Andere map, ander tabblad of een andere pagina erover: het kleine beeld stopt en begint niet vanzelf opnieuw
  useEffect(() => { setChosen((x) => (x?.playing ? { ...x, playing: false } : x)); }, [id, view, focused, onTop, wide]);
  useClosedAfterLeaving('live', open, slide, setOpen, !focused);
  /** De tv-gids gaat terug naar de weergave waar je vandaan kwam */
  const before = useRef<LiveView>('list');
  useEffect(() => { if (view !== 'guide') before.current = view; }, [view]);
  const change = (next: LiveView, folders = false) => {
    if (next === view) return;
    show(folders);
    setPicked(next);
  };
  const tap = () => { Haptics.selectionAsync().catch(() => {}); };
  const menu = () => { tap(); show(!open); };
  // De terugknop van de tv-gids
  const back = () => { tap(); change(before.current, true); };
  // Eerst licht je keuze op, dan schuift de balk vanzelf dicht
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(closing.current), []);
  const select = useCallback((next: string) => {
    Haptics.selectionAsync().catch(() => {});
    setLiveFolder(next);
    clearTimeout(closing.current);
    closing.current = setTimeout(close, PICK_DELAY);
  }, [close]);
  const move = useCallback(() => setMoving(true), []);

  const current = (epgID?: string) => (epgID ? nowAndNext(library.epg[epgID], now).now : undefined);
  const gridWidth = width - Theme.pad * 2 - (columns ? SIDE + Theme.pad : 0);
  const perRow = isPad ? Math.max(2, Math.floor((gridWidth + GRID_GAP) / 200)) : 2;
  const cardWidth = (gridWidth - GRID_GAP * (perRow - 1)) / perRow;
  const list = view === 'list';
  const empty = !channels.length ? (
    <LiveEmpty icon={id === 'recent' ? 'time-outline' : 'tv-outline'} title={id === 'recent' ? 'Nog niets bekeken' : id === 'added' ? 'Geen nieuwe zenders' : 'Geen zenders'}
      text={id === 'recent' ? 'Zenders die je bekijkt, komen hier te staan.' : id === 'added' ? 'Nieuwe zenders verschijnen hier nadat je playlist is vernieuwd.' : id === 'all' ? 'Al je mappen zijn verborgen of leeg.' : 'Er staan geen zenders in deze map.'} />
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

  const content = (
    <FadeIn key={`${view}-${id}`} distance={12} style={{ flex: 1 }}>
      {empty ?? (list ? (
        <FlatList
          key="list"
          ref={channelList}
          data={channels}
          keyExtractor={(c, i) => `${c.id}-${i}`}
          getItemLayout={(_, index) => ({ length: LIST_ROW, offset: LIST_ROW * index, index })}
          contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
          initialNumToRender={10}
          windowSize={7}
          renderItem={({ item }) => <ChannelListRow channel={item} programme={current(item.epgID)} now={now} chosen={columns ? item.id === shown?.id : undefined} onPress={columns ? watch : undefined} />}
        />
      ) : (
        <FlatList
          key={`grid-${perRow}`}
          ref={channelList}
          data={channels}
          numColumns={perRow}
          keyExtractor={(c, i) => `${c.id}-${i}`}
          columnWrapperStyle={{ gap: GRID_GAP, paddingHorizontal: columns ? 0 : Theme.pad }}
          contentContainerStyle={{ paddingTop: 10, paddingBottom: Theme.tabBarSpace }}
          initialNumToRender={10}
          windowSize={7}
          renderItem={({ item }) => <ChannelGridCard channel={item} programme={current(item.epgID)} now={now} width={cardWidth} />}
        />
      ))}
    </FadeIn>
  );
  const views = (
    <GlassMenu anchor={viewMenu} cover align="right" width={150} selected={view} onClose={() => setViewMenu(undefined)} onSelect={(v) => change(v as LiveView)} options={[
      { value: 'list', label: 'Lijst', icon: <ViewIcon view="list" size={16} /> },
      { value: 'grid', label: 'Grid', icon: <ViewIcon view="grid" size={16} /> },
      { value: 'guide', label: 'TV-gids', icon: <ViewIcon view="guide" size={16} /> },
    ]} />
  );

  if (columns) {
    return (
      <LiveScreen>
        <Rise style={{ flex: 1, flexDirection: 'row', gap: Theme.pad, paddingTop: insets.top + TAB_TOP + 14, paddingHorizontal: Theme.pad }}>
          <View style={{ width: SIDE, marginBottom: Math.max(insets.bottom, 18), borderRadius: 34, overflow: 'hidden' }}>
            <GlassBack radius={34} dim={0.05} blur={40} />
            <FolderPanel groups={panelGroups} fixed={hasFavorites ? WITH_FAVORITES : BUTTONS} unit={UNIT} selected={id} onSelect={select} onMove={move} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ height: 54, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, color: '#fff', fontSize: 25, fontWeight: '700' }}>{title}</Text>
              <LiveTools view={view} onSearch={() => router.push('/live/search')} onView={setViewMenu} />
            </View>
            {content}
          </View>
          {list && shown ? <View style={{ width: INFO }}><FadeIn key={shown.id} distance={12} style={{ flex: 1 }}><LiveInfo channel={shown} now={now} playing={playing} onOpen={openShown} /></FadeIn></View> : null}
        </Rise>
        {views}
      </LiveScreen>
    );
  }

  return (
    <LiveScreen>
      <LiveHeader title={title} open={open} aside={aside} onMenu={view === 'guide' ? undefined : menu} onBack={view === 'guide' ? back : undefined} onTitle={view === 'list' ? menu : undefined}
        view={view} onSearch={() => router.push('/live/search')} onView={setViewMenu} />
      <Rise style={{ flex: 1 }}>
        {view === 'guide' ? empty ?? <Guide key={`${id}|${guideFrom}`} channels={channels} epg={library.epg} now={now} opened={opened} list={channelList} /> : (
          <View style={{ flex: 1, overflow: 'hidden' }}>
              {content}
          </View>
        )}
      </Rise>
      {view === 'guide' ? null : (
        <SlidingPanel open={open} width={panel} progress={slide} onClose={close}>
          <FolderPanel groups={panelGroups} fixed={hasFavorites ? WITH_FAVORITES : BUTTONS} unit={UNIT} selected={id} onSelect={select} onMove={move} />
        </SlidingPanel>
      )}
      {views}
    </LiveScreen>
  );
}
