import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PosterGrid } from '@/components/LibraryBrowser';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass, openList, PageHeader, PosterRow } from '@/components/ui';
import { ownTitles, type ServiceList, type ServicePage, serviceRows } from '@/lib/services';
import { spreadRows } from '@/lib/spreadRows';
import type { PosterItem } from '@/lib/types';
import { normalize, tmdbBackdrop, unstash } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

/** Een rij heeft pas zin met een paar titels */
const LEAST = 4;
/** Zoveel staan er in een rij; de pijl opent de hele lijst */
const IN_ROW = 30;

/** Streamingdienst met een eigen pagina, met alleen wat de dienst zelf heeft uitgebracht: wat er nu populair is, wat er net is uitgekomen, de beste scores en een rij per genre. */
export default function ServiceScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const [page] = useState(() => unstash<ServicePage>(key));
  const insets = useSafeAreaInsets();
  const library = useLibrary();
  /** Leeg = niet aan het zoeken */
  const [query, setQuery] = useState<string>();
  const [titles, setTitles] = useState<PosterItem[]>([]);
  /** Alles is opgezocht */
  const [searched, setSearched] = useState(false);
  useEffect(() => {
    if (!page) return;
    let alive = true;
    ownTitles(page, library, () => alive, (list) => { if (alive) startTransition(() => setTitles(list)); }).catch(() => {}).finally(() => { if (alive) setSearched(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  const image = useMemo(() => tmdbBackdrop(titles.find((p) => p.subject.tmdb?.backdropPath)?.subject.tmdb), [titles]);

  const before = useRef<ServiceList[]>([]);
  const rows = useMemo(() => {
    if (!page) return [];
    // Heeft de dienst er maar een paar, dan staan ze toch op de pagina
    const filled = serviceRows(page.kind, titles).filter((r) => r.items.length >= (r.id === 'popular' ? 1 : LEAST));
    // Een titel staat maar in één genre; de rijen erboven mogen hem wel ook tonen
    const genres = filled.filter((r) => r.id.startsWith('genre-'));
    const spread = before.current = spreadRows(genres, [], before.current);
    return filled.map((r) => ({ ...r, shown: (spread.find((x) => x.id === r.id)?.items ?? r.items).slice(0, IN_ROW) }));
  }, [titles, page]);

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
        ListEmptyComponent={searched ? <Text style={{ color: Theme.secondaryText, fontSize: 16, textAlign: 'center', marginTop: 120, paddingHorizontal: 40 }}>{`Geen eigen titels van ${page?.title} gevonden`}</Text> : <Loader size={34} style={{ marginTop: 120 }} />}
        ListFooterComponent={page && titles.length ? (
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
