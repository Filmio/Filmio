import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { LibraryBrowser } from '@/components/LibraryBrowser';
import { folderCategories, useLiveState } from '@/lib/live';
import { useLibrary } from '@/state/AppState';

/** Volledig overzicht van alle films of series, of van één map uit de playlist. */
export default function BrowseScreen() {
  const { kind, folder } = useLocalSearchParams<{ kind: 'movie' | 'series'; folder?: string }>();
  const { folders } = useLiveState();
  const { categories } = useLibrary().snapshot;
  const found = useMemo(() => (folder ? folderCategories(folder, categories, folders) : undefined), [folder, categories, folders]);
  return <LibraryBrowser kind={kind === 'series' ? 'series' : 'movie'} embedded folder={found ? { name: found.name ?? 'Map', categoryIDs: found.ids } : undefined} />;
}
