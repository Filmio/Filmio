import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { asideFor, FolderPanel, type PanelButton, panelWidth, PICK_DELAY, slidePanel, SlidingPanel, useClosedAfterLeaving } from '@/components/FolderPanel';
import { Guide } from '@/components/live/Guide';
import { ChannelTile } from '@/components/live/ChannelTile';
import { LiveStage } from '@/components/live/LiveStage';
import { ChannelGridCard, ChannelListRow, GRID_GAP, LIST_ROW, LiveEmpty, LiveHeader, LiveScreen, useNow, ViewIcon } from '@/components/live/parts';
import { ReorderFolders } from '@/components/live/ReorderFolders';
import { FadeIn } from '@/components/motion';
import { Rise } from '@/components/TabEnter';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass, GlassMenu, type MenuAnchor } from '@/components/ui';
import { useTabAgain, useTabPlace, useTabVisible } from '@/lib/activeTab';
import { nowAndNext } from '@/lib/epg';
import { allChannels, favoriteChannels, type LiveView, recentlyAdded, recentlyWatched, setLiveFolder, useLiveGroups, useLiveState, visibleChannels } from '@/lib/live';
import { useFreeRotation } from '@/lib/orientation';
import { useRoom } from '@/lib/pad';
import { playChannel, setLiveList } from '@/lib/player';
import type { Channel, Programme } from '@/lib/types';
import { usePref } from '@/lib/prefs';
import { useLibrary, useUserData } from '@/state/AppState';

const FIXED: Record<string, string> = { all: 'Alle zenders', recent: 'Recent bekeken', added: 'Toegevoegd', favorites: 'Favorieten' };

const ALL: PanelButton = { key: 'all', name: 'Alle zenders', icon: 'grid' };
const REST: PanelButton[] = [{ key: 'recent', name: 'Recent bekeken', icon: 'time' }, { key: 'added', name: 'Toegevoegd', icon: 'sparkles' }];
const BUTTONS = [ALL, ...REST];
const WITH_FAVORITES: PanelButton[] = [ALL, { key: 'favorites', name: 'Favorieten', icon: 'heart' }, ...REST];
/** Een kaart in de lijst van de iPad, met de ruimte eronder */
const CARD = 86;
const CARD_GAP = 12;
const UNIT = ['zender', 'zenders'] as const;

/** Live: de zenders van de geopende map als lijst, grid of tv-gids, met links dezelfde balk met mappen als bij Films en Series. */
export default function LiveHome() {
  const library = useLibrary();
  const { width, height } = useWindowDimensions();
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
  // Op een iPad staat de gekozen zender boven de lijst en de tv-gids; in het grid speelt hij in zijn eigen tegel
  const { roomy, wide } = useRoom();
  const [chosen, setChosen] = useState<{ id: string; playing: boolean; /** Een programma van later, in de tv-gids */ start?: number }>();
  const shown = channels.find((c) => c.id === chosen?.id) ?? channels[0];
  const stage = roomy && height >= 640 && view !== 'grid' && !!shown;
  const tiles = roomy && view === 'grid';
  const playing = !!chosen?.playing && chosen.id === shown?.id && focused && onTop;
  const watching = useRef('');
  watching.current = playing ? shown.id : '';
  /** Eerste tik: in het klein afspelen. Nog een tik: op het hele scherm. Eerst stopt het kleine beeld, want vaak mag er maar één verbinding open zijn */
  const watch = useCallback((c: Channel) => {
    if (watching.current !== c.id) { setChosen({ id: c.id, playing: true }); return; }
    setChosen({ id: c.id, playing: false });
    setTimeout(() => playChannel(c), 250);
  }, []);
  const openShown = () => { if (!shown) return; if (playing) watch(shown); else { setChosen({ id: shown.id, playing: false }); playChannel(shown); } };
  const start = chosen?.id === shown?.id ? chosen?.start : undefined;
  const mark = useMemo(() => (shown ? { id: shown.id, start } : undefined), [shown, start]);
  /** In de tv-gids: een programma van later laat zien wat het is, wat er nu is speelt af */
  const pick = useCallback((c: Channel, later?: Programme) => {
    if (later) setChosen((x) => ({ id: c.id, start: later.start, playing: x?.id === c.id && x.playing }));
    else if (mark?.id === c.id && mark.start) setChosen((x) => x && { ...x, start: undefined });
    else watch(c);
  }, [mark, watch]);
  // Andere map, ander tabblad of een andere pagina erover: het kleine beeld stopt en begint niet vanzelf opnieuw
  useEffect(() => { setChosen((x) => (x?.playing ? { ...x, playing: false } : x)); }, [id, view, focused, onTop, roomy]);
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
  const gridWidth = width - Theme.pad * 2;
  const perRow = roomy ? (width >= 1300 ? 4 : wide ? 3 : 2) : 2;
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
          key={stage ? 'cards' : 'list'}
          numColumns={stage ? 2 : 1}
          columnWrapperStyle={stage ? { gap: CARD_GAP, paddingHorizontal: Theme.pad } : undefined}
          ref={channelList}
          data={channels}
          keyExtractor={(c, i) => `${c.id}-${i}`}
          getItemLayout={(_, index) => ({ length: stage ? CARD : LIST_ROW, offset: (stage ? CARD : LIST_ROW) * index, index })}
          contentContainerStyle={{ paddingBottom: Theme.tabBarSpace }}
          initialNumToRender={10}
          windowSize={7}
          renderItem={({ item }) => (stage ? <View style={{ width: (gridWidth - CARD_GAP) / 2, height: CARD }}><ChannelListRow channel={item} programme={current(item.epgID)} now={now} chosen={item.id === shown?.id} onPress={watch} /></View>
            : <ChannelListRow channel={item} programme={current(item.epgID)} now={now} />)}
        />
      ) : (
        <FlatList
          key={`grid-${perRow}`}
          ref={channelList}
          data={channels}
          numColumns={perRow}
          keyExtractor={(c, i) => `${c.id}-${i}`}
          columnWrapperStyle={{ gap: GRID_GAP, paddingHorizontal: Theme.pad }}
          contentContainerStyle={{ paddingTop: 10, paddingBottom: Theme.tabBarSpace }}
          initialNumToRender={10}
          windowSize={7}
          renderItem={({ item }) => (tiles ? <View style={{ marginBottom: GRID_GAP }}><ChannelTile channel={item} programme={current(item.epgID)} now={now} width={cardWidth} playing={playing && item.id === shown?.id} onPress={watch} /></View>
            : <ChannelGridCard channel={item} programme={current(item.epgID)} now={now} width={cardWidth} />)}
        />
      ))}
    </FadeIn>
  );

  return (
    <LiveScreen>
      <LiveHeader title={title} bare={stage} open={open} aside={aside} onMenu={view === 'guide' && !roomy ? undefined : menu} onBack={view === 'guide' && !roomy ? back : undefined} onTitle={view === 'list' ? menu : undefined}
        view={view} onSearch={() => router.push('/live/search')} onView={setViewMenu} />
      <Rise style={{ flex: 1 }}>
        {stage ? <View style={{ paddingTop: 4, paddingBottom: view === 'guide' ? 14 : 0 }}><LiveStage channel={shown} start={start} now={now} playing={playing} onPicture={() => watch(shown)} onWatch={openShown} /></View> : null}
        {stage && view === 'list' ? <Text numberOfLines={1} accessibilityRole="header" style={{ color: '#fff', fontSize: 22, fontWeight: '700', marginTop: 20, marginBottom: 11, paddingHorizontal: Theme.pad }}>{title}</Text> : null}
        {view === 'guide' ? empty ?? <Guide key={`${id}|${guideFrom}`} channels={channels} epg={library.epg} now={now} opened={opened} list={channelList} chosen={stage ? mark : undefined} onPick={stage ? pick : undefined} /> : (
          <View style={{ flex: 1, overflow: 'hidden' }}>{content}</View>
        )}
      </Rise>
      {view === 'guide' && !roomy ? null : (
        <SlidingPanel open={open} width={panel} progress={slide} onClose={close}>
          <FolderPanel groups={panelGroups} fixed={hasFavorites ? WITH_FAVORITES : BUTTONS} unit={UNIT} selected={id} onSelect={select} onMove={move} />
        </SlidingPanel>
      )}
      <GlassMenu anchor={viewMenu} cover align="right" width={150} selected={view} onClose={() => setViewMenu(undefined)} onSelect={(v) => change(v as LiveView)} options={[
        { value: 'list', label: 'Lijst', icon: <ViewIcon view="list" size={16} /> },
        { value: 'grid', label: 'Grid', icon: <ViewIcon view="grid" size={16} /> },
        { value: 'guide', label: 'TV-gids', icon: <ViewIcon view="guide" size={16} /> },
      ]} />
    </LiveScreen>
  );
}
