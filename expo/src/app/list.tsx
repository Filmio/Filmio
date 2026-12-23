import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PosterGrid } from '@/components/LibraryBrowser';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Theme } from '@/components/theme';
import { PageHeader } from '@/components/ui';
import type { PosterItem } from '@/lib/types';
import { tmdbBackdrop, unstash } from '@/lib/utils';

/** Overzicht van een rij of tegel (bijv. Actie, Trending Films), zonder aparte balk. */
export default function ListScreen() {
  const { key, title, hideHeart } = useLocalSearchParams<{ key: string; title: string; hideHeart?: string }>();
  const insets = useSafeAreaInsets();
  const items = unstash<PosterItem[]>(key) ?? [];
  const backdrop = tmdbBackdrop(items.find((i) => i.subject.tmdb?.backdropPath)?.subject.tmdb);
  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={backdrop} heroHeight={700} />
      <PosterGrid items={items} hideHeart={hideHeart === '1'} header={<PageHeader title={title ?? ''} top={insets.top} />}
        footer={items.length ? undefined : <Text style={{ color: Theme.secondaryText, fontSize: 16, textAlign: 'center', marginTop: 80 }}>Hier staat nog niets</Text>} />
    </View>
  );
}
