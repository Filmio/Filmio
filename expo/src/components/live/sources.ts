import { channelBase } from '@/lib/catchup';
import type { Channel, LibrarySnapshot } from '@/lib/types';
import { streamBadge } from './parts';

/** Dezelfde zender in een andere kwaliteit of playlist, met de zender zelf erbij. */
export function channelSources(channel: Channel, library: { snapshot: LibrarySnapshot; categoryName(id?: string): string | undefined }) {
  const wanted = channelBase(channel.raw ?? channel.name);
  const same = wanted ? library.snapshot.channels.filter((c) => c.streamURL && channelBase(c.raw ?? c.name) === wanted).slice(0, 30) : [];
  // Dezelfde nette naam als in de lijst; de kwaliteit (of anders de map) staat er klein achter
  return same.map((c) => ({ id: c.id, label: c.name, note: streamBadge(c.raw ?? c.name) ?? library.categoryName(c.categoryID), url: c.streamURL!, channel: c }));
}
