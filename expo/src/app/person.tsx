import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGridColumns } from '@/components/LibraryBrowser';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { Glass, PosterCard } from '@/components/ui';
import { formatDate, type PersonDetails, personDetails } from '@/lib/tmdb';
import type { PosterItem } from '@/lib/types';
import { posterFromMovie, posterFromSeries, uniqueBy } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

const PAD = 16;

/** Castpagina: foto, gegevens, biografie en alle titels uit je bibliotheek waarin deze persoon speelt. */
export default function PersonScreen() {
  const { id = '', name = '', photo } = useLocalSearchParams<{ id: string; name?: string; photo?: string }>();
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const ambient = useAmbientURL();
  const { itemWidth } = useGridColumns();
  const [person, setPerson] = useState<PersonDetails | null>();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => { personDetails(Number(id)).then((p) => setPerson(p ?? null)); }, [id]);

  // Alleen titels die in je playlist staan
  const { movies, series } = useMemo(() => {
    const m: PosterItem[] = [];
    const s: PosterItem[] = [];
    for (const t of person?.credits ?? []) {
      if (t.mediaType === 'movie') { const x = library.matchMovie(t); if (x) m.push(posterFromMovie(x, t)); }
      else { const x = library.matchSeries(t); if (x) s.push(posterFromSeries(x, t)); }
    }
    return { movies: uniqueBy(m, (p) => p.id), series: uniqueBy(s, (p) => p.id) };
  }, [person, library]);

  const born = person?.birthday ? `Geboren ${formatDate(person.birthday)}` : undefined;
  const died = person?.deathday ? `Overleden ${formatDate(person.deathday)}` : undefined;
  const facts = [born, person?.birthplace].filter(Boolean).join(' · ');
  const photoURL = person?.photoURL ?? photo;

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 64, paddingBottom: Theme.tabBarSpace + 20, gap: 26 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: PAD }}>
          <View style={{ width: 106, height: 106, borderRadius: 53, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
            {photoURL ? <Image source={photoURL} style={{ width: 106, height: 106 }} contentFit="cover" transition={200} /> : <Ionicons name="person" size={48} color={Theme.secondaryText} />}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800' }}>{person?.name || name}</Text>
            {facts ? <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15 }}>{facts}</Text> : null}
            {died ? <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15 }}>{died}</Text> : null}
            {person ? <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 15, marginTop: 2 }}>{movies.length + series.length} titels in je bibliotheek</Text> : null}
          </View>
        </View>

        {person?.biography ? (
          <Pressable onPress={() => setExpanded((v) => !v)} style={{ paddingHorizontal: PAD }}>
            <Text numberOfLines={expanded ? undefined : 3} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 16, lineHeight: 23 }}>{person.biography}</Text>
            {!expanded ? <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 2 }}>meer</Text> : null}
          </Pressable>
        ) : null}

        {person === undefined ? <Loader style={{ marginTop: 30 }} /> : null}
        {person === null ? <Text style={{ color: Theme.secondaryText, textAlign: 'center' }}>Gegevens konden niet worden geladen.</Text> : null}
        {movies.length ? <Grid title="FILMS" items={movies} itemWidth={itemWidth} /> : null}
        {series.length ? <Grid title="SERIES" items={series} itemWidth={itemWidth} /> : null}
        {person && !movies.length && !series.length ? (
          <Text style={{ color: Theme.secondaryText, textAlign: 'center', paddingHorizontal: PAD }}>Geen titels van {person.name} in je playlist.</Text>
        ) : null}
      </ScrollView>

      <Pressable onPress={() => router.back()} accessibilityLabel="Terug" style={{ position: 'absolute', top: insets.top + 4, left: 16 }}>
        <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={26} color="#fff" style={{ marginLeft: -2 }} />
        </Glass>
      </Pressable>
    </View>
  );
}

function Grid({ title, items, itemWidth }: { title: string; items: PosterItem[]; itemWidth: number }) {
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700', letterSpacing: 0.5, paddingHorizontal: PAD }}>
        {title} <Text style={{ color: 'rgba(255,255,255,0.4)', fontWeight: '500' }}>{items.length}</Text>
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: PAD }}>
        {items.map((it) => <PosterCard key={it.id} item={it} width={itemWidth} />)}
      </View>
    </View>
  );
}
