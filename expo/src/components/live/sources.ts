import type { Channel, LibrarySnapshot } from '@/lib/types';
import { groupKey } from '@/lib/utils';
import { streamBadge } from './parts';

/** Naam zonder land en kwaliteit, om dezelfde zender in een andere kwaliteit te vinden. */
const base = (name: string) => groupKey(name.replace(/^\s*[A-Z]{2,3}\s*[|:\-–┃│]+\s*/, '').replace(/\b(4k|uhd|fhd|hd|sd|hevc|h\.?265|1080p?|720p?|50\s?fps|raw|low|backup)\b/gi, ' '));

/** Dezelfde zender in een andere kwaliteit of playlist, met de zender zelf erbij. */
export function channelSources(channel: Channel, library: { snapshot: LibrarySnapshot; categoryName(id?: string): string | undefined }) {
  const wanted = base(channel.raw ?? channel.name);
  const same = wanted ? library.snapshot.channels.filter((c) => c.streamURL && base(c.raw ?? c.name) === wanted).slice(0, 30) : [];
  // Dezelfde nette naam als in de lijst; de kwaliteit (of anders de map) staat er klein achter
  return same.map((c) => ({ id: c.id, label: c.name, note: streamBadge(c.raw ?? c.name) ?? library.categoryName(c.categoryID), url: c.streamURL!, channel: c }));
}
