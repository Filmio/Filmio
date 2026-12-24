import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PosterItem } from '@/lib/types';
import { type Prefs, usePrefs } from '@/lib/prefs';
import { sortTitles } from '@/lib/sortTitles';
import { posterFromMovie, posterFromSeries } from '@/lib/utils';
import { useLibrary, useUserData } from '@/state/AppState';
import { reduceMotion } from './motion';
import { Theme } from './theme';
import { AmbientBackground, CategoryChips, FAVORITES_ID, PageHeader, PosterCard } from './ui';
import { ScreenHeader } from './TopActionsBar';

type Sort = Prefs['titleSort'] | 'liked';
const SORT_LABEL: Record<Sort, string> = { recent: 'Recent toegevoegd', az: 'A–Z', year: 'Jaar', rating: 'Beoordeling', playlist: 'Volgorde playlist', liked: 'Laatst toegevoegd' };
const NEXT_SORT: Record<Sort, Sort> = { recent: 'az', az: 'year', year: 'rating', rating: 'playlist', playlist: 'recent', liked: 'az' };
const FAV_SORT: Record<Prefs['titleFavSort'], Sort> = { default: 'playlist', added: 'liked', az: 'az', year: 'year' };

export function useGridColumns() {
  const { width } = useWindowDimensions();
  const columns = Math.max(3, Math.floor((width - Theme.pad * 2 + 12) / (120 + 12)));
  const itemWidth = (width - Theme.pad * 2 - 12 * (columns - 1)) / columns;
  return { columns, itemWidth };
}

/** Poster die bij het openen van de pagina zacht omhoog komt; elke rij iets later dan de vorige. Bij scrollen staat alles meteen stil. */
function Arrive({ row, until, children }: { row: number; until: { current: number }; children: ReactNode }) {
  const [moves] = useState(() => row < 7 && Date.now() < until.current);
  const v = useRef(new Animated.Value(moves ? 0 : 1)).current;
  useEffect(() => {
    if (moves) Animated.timing(v, { toValue: 1, duration: 480, delay: row * 55, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [moves, row, v]);
  const calm = reduceMotion();
  const translateY = useMemo(() => v.interpolate({ inputRange: [0, 1], outputRange: [calm ? 0 : 34, 0] }), [v, calm]);
  const scale = useMemo(() => v.interpolate({ inputRange: [0, 1], outputRange: [calm ? 1 : 0.95, 1] }), [v, calm]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY }, { scale }] }}>{children}</Animated.View>;
}

export function PosterGrid({ items, header, footer, dimsUnavailable, hideHeart }: {
  items: PosterItem[]; header?: React.ReactElement; footer?: React.ReactElement; dimsUnavailable?: boolean; hideHeart?: boolean;
}) {
  const { columns, itemWidth } = useGridColumns();
  // Telt vanaf het moment dat de eerste posters er zijn
  const until = useRef(0);
  if (!until.current && items.length) until.current = Date.now() + 900;
  return (
    <FlatList
      key={columns}
      data={items}
      numColumns={columns}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      columnWrapperStyle={{ gap: 12, paddingHorizontal: Theme.pad }}
      contentContainerStyle={{ gap: 18, paddingBottom: Theme.tabBarSpace }}
      initialNumToRender={18}
      windowSize={7}
      removeClippedSubviews
      renderItem={({ item, index }) => (
        <View style={{ width: itemWidth, gap: 6 }}>
          <Arrive row={Math.floor(index / columns)} until={until}>
            <PosterCard item={item} width={itemWidth} dimsUnavailable={dimsUnavailable} hideHeart={hideHeart} />
          </Arrive>
        </View>
      )}
    />
  );
}

/** Overzicht van alle films of series met categorieën, favorieten en sortering. */
export function LibraryBrowser({ kind, initialCategory, embedded, folder }: { kind: 'movie' | 'series'; initialCategory?: string; embedded?: boolean; /** Alleen de titels uit deze playlistmap */ folder?: { name: string; categoryIDs: string[] } }) {
  const library = useLibrary();
  const { favorites } = useUserData();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<string | undefined>(initialCategory);
  // Volgorde uit Instellingen → Inhoud, tot je hem op deze pagina zelf verandert
  const prefs = usePrefs();
  const [own, setSort] = useState<Sort>();
  const sort: Sort = own ?? (category === FAVORITES_ID ? FAV_SORT[prefs.titleFavSort] : prefs.titleSort);

  // Eerst de pagina met de titel tonen, dan pas alle titels uitzoeken: zo opent ook een grote map meteen
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const items = useMemo(() => {
    if (!ready) return [];
    const filterAndSort = <T extends { id: string; categoryID?: string; added?: number; rating?: number; year?: number; title: string }>(list: T[]) => {
      let out = list;
      if (category === FAVORITES_ID) out = out.filter((x) => favorites.has(x.id));
      else if (category) out = out.filter((x) => x.categoryID === category);
      if (folder) {
        // Staat een titel dubbel in de playlist, dan telt elke versie mee voor de map
        const variants = (id: string): { categoryID?: string }[] => (kind === 'movie' ? library.movieVariants(id) : library.seriesVariants(id));
        const ids = new Set<string | undefined>(folder.categoryIDs);
        out = out.filter((x) => ids.has(x.categoryID) || variants(x.id).some((v) => ids.has(v.categoryID)));
      }
      if (sort === 'liked') { const at = new Map([...favorites].map((id, i) => [id, i])); return [...out].sort((a, b) => (at.get(b.id) ?? 0) - (at.get(a.id) ?? 0)); }
      return sortTitles(out, sort, list);
    };
    return kind === 'movie'
      ? filterAndSort(library.movies).map((m) => posterFromMovie(m))
      : filterAndSort(library.series).map((s) => posterFromSeries(s));
  }, [ready, kind, library.snapshot, category, sort, favorites, folder?.categoryIDs]);

  const header = (
    <View style={{ gap: 16, paddingBottom: 4 }}>
      {embedded ? <PageHeader title={folder?.name ?? (kind === 'movie' ? 'Alle films' : 'Alle series')} top={insets.top} /> : <ScreenHeader title={kind === 'movie' ? 'Films' : 'Series'} top={insets.top} />}
      {folder ? null : <CategoryChips categories={[]} selection={category} onSelect={(c) => { setSort(undefined); setCategory(c); }} />}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Theme.pad }}>
        <Text style={{ color: Theme.secondaryText, fontSize: 14, fontWeight: '500' }}>{!ready ? ' ' : items.length === 1 ? '1 titel' : `${items.length} titels`}</Text>
        <Pressable onPress={() => setSort(NEXT_SORT[sort])} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} hitSlop={8}>
          <Ionicons name="swap-vertical" size={16} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{SORT_LABEL[sort]}</Text>
        </Pressable>
      </View>
    </View>
  );

  const empty = !ready ? undefined : library.isLoading ? (
    <Loader style={{ marginTop: 60 }} />
  ) : items.length ? undefined : (
    <View style={{ alignItems: 'center', gap: 8, marginTop: 50, paddingHorizontal: 32 }}>
      <Ionicons name={category === FAVORITES_ID ? 'heart-outline' : 'film-outline'} size={40} color={Theme.secondaryText} />
      <Text style={{ color: '#fff', fontSize: 18, fontWeight: '600' }}>{category === FAVORITES_ID ? 'Nog geen favorieten' : 'Geen titels'}</Text>
      <Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>
        {category === FAVORITES_ID ? 'Houd een poster ingedrukt om hem aan je favorieten toe te voegen.' : 'Deze categorie is leeg.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <AmbientBackground url={items[0]?.posterURL} />
      <PosterGrid items={items} header={header} footer={empty} hideHeart={category === FAVORITES_ID} />
    </View>
  );
}
