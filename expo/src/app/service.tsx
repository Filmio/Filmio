import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PosterGrid } from '@/components/LibraryBrowser';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass, openList, PageHeader, PosterRow } from '@/components/ui';
import { GENRE_ROWS } from '@/lib/discover';
import { hasGenre } from '@/lib/genres';
import { type ServiceList, type ServicePage, serviceRows, wholeOffer } from '@/lib/services';
import { sortPosters } from '@/lib/sortTitles';
import { spreadRows } from '@/lib/spreadRows';
import { normalize, tmdbBackdrop, unstash } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

/** Een rij heeft pas zin met een paar titels */
const LEAST = 4;
/** Zoveel staan er in een rij; de pijl opent de hele lijst */
const IN_ROW = 30;

/** Streamingdienst met een eigen pagina: wat er nu populair is, wat er net is uitgekomen, de beste scores en een rij per genre. */
export default function ServiceScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const [page] = useState(() => unstash<ServicePage>(key));
  const insets = useSafeAreaInsets();
  const library = useLibrary();
  /** Leeg = niet aan het zoeken */
  const [query, setQuery] = useState<string>();
  const [found, setFound] = useState<ServiceList[]>([]);
  /** Alle rijen zijn opgezocht */
  const [searched, setSearched] = useState(false);
  const [titles, setTitles] = useState(page?.items ?? []);
  // Staat "Alleen uit mijn playlist" uit, dan hoort hier alles wat de dienst heeft
  useEffect(() => {
    if (!page || !library.showOutside) return;
    let alive = true;
    wholeOffer(page, { ...library, categories: library.snapshot.categories }, library.contentKey).then((all) => { if (alive && all && all.length > page.items.length) startTransition(() => setTitles(all)); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  useEffect(() => {
    if (!page) return;
    let alive = true;
    const rows: ServiceList[] = [];
    serviceRows(page, library, ({ at, ...row }) => { if (!alive) return; rows[at] = row; startTransition(() => setFound(rows.filter((r) => !!r))); })
      .catch(() => {}).finally(() => { if (alive) setSearched(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  const image = useMemo(() => tmdbBackdrop((found[0]?.items.length ? found[0].items : titles).find((p) => p.subject.tmdb?.backdropPath)?.subject.tmdb), [found, titles]);

  const before = useRef<ServiceList[]>([]);
  const rows = useMemo(() => {
    const inGenre = (g: (typeof GENRE_ROWS)[number]) => titles.filter((p) => {
      const { movie, series } = p.subject;
      const own = movie ?? series;
      const genre = movie ? g.movieGenre : g.tvGenre;
      return !!genre && !!own && hasGenre(own, genre, g.keywords);
    });
    // Kent TMDB deze dienst niet, dan de titels uit je playlist zelf, de best gewaardeerde voorop
    const known = found.some((r) => r.items.length);
    const all = known || !searched ? found : [
      { id: 'top', title: 'Hoogst gewaardeerd', items: sortPosters(titles, 'rating', library) },
      { id: 'new', title: 'Nieuwste', items: sortPosters(titles, 'year', library) },
      ...GENRE_ROWS.map((g) => ({ id: `genre-${g.title}`, title: g.title, items: sortPosters(inGenre(g), 'rating', library) })),
    ];
    const filled = all.filter((r) => r.items.length >= LEAST);
    // Een titel staat maar in één genre; de rijen erboven mogen hem wel ook tonen
    const genres = filled.filter((r) => r.id.startsWith('genre-'));
    const spread = before.current = spreadRows(genres, [], before.current);
    return filled.map((r) => ({ ...r, shown: (spread.find((x) => x.id === r.id)?.items ?? r.items).slice(0, IN_ROW) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, searched, titles, library.contentKey]);

  const hits = useMemo(() => {
    const q = normalize(query ?? '');
    return q ? titles.filter((p) => normalize(p.title).includes(q) || normalize(p.subject.tmdb?.title ?? '').includes(q)) : [];
  }, [query, titles]);

  const searching = query !== undefined;
  const header = (
    <View style={{ marginBottom: 10 }}>
      <PageHeader title={page?.title ?? ''} top={insets.top} />
      <Pressable onPress={() => setQuery(searching ? undefined : '')} accessibilityRole="button" accessibilityLabel={searching ? 'Stoppen met zoeken' : `Zoeken in ${page?.title}`} style={{ position: 'absolute', right: Theme.pad, top: insets.top + 8 }}>
        <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={searching ? 'close' : 'search'} size={22} color="#fff" /></Glass>
      </Pressable>
    </View>
  );
  if (searching) {
    return (
      <View style={{ flex: 1, backgroundColor: Theme.background }}>
        <BlurredBackdrop url={image} heroHeight={700} />
        {header}
        <TextInput autoFocus value={query} onChangeText={setQuery} placeholder={`Zoeken in ${page?.title}`} placeholderTextColor="rgba(255,255,255,0.5)" autoCorrect={false} returnKeyType="search" selectionColor="#fff"
          style={{ height: 48, borderRadius: 24, marginHorizontal: Theme.pad, marginBottom: 14, paddingHorizontal: 20, fontSize: 17, color: '#fff', backgroundColor: 'rgba(255,255,255,0.14)' }} />
        <PosterGrid items={hits} footer={query && !hits.length ? <Text style={{ color: Theme.secondaryText, fontSize: 16, textAlign: 'center', marginTop: 60 }}>Niets gevonden</Text> : undefined} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={image} heroHeight={700} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        renderItem={({ item }) => <PosterRow title={item.title} items={item.shown} onSeeAll={() => openList(item.title, item.items)} />}
        ItemSeparatorComponent={() => <View style={{ height: 30 }} />}
        initialNumToRender={4}
        windowSize={5}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={header}
        ListFooterComponent={page ? (
          <View style={{ alignItems: 'center', marginTop: 34 }}>
            <Pressable onPress={() => openList(page.title, titles)} accessibilityRole="button">
              <Glass style={{ paddingHorizontal: 24, height: 44, justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 16, fontWeight: '500' }}>{`Alle ${titles.length} titels`}</Text></Glass>
            </Pressable>
          </View>
        ) : undefined}
      />
    </View>
  );
}
