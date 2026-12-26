import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppleSurface } from '@/components/player/AppleSurface';
import { engineOrder, preferredEngine } from '@/components/player/engines';
import { NativeSurface } from '@/components/player/NativeSurface';
import { currentStream } from '@/lib/jellyfin';
import { usePlayerPrefs } from '@/lib/playerSession';
import type { Channel } from '@/lib/types';

/** De zender in het klein naast de lijst, op een iPad. Lukt een speler niet, dan neemt de volgende het over. */
export function LivePreview({ channel, onStatus }: { channel: Channel; onStatus(status: 'loading' | 'ready' | 'error'): void }) {
  const prefs = usePlayerPrefs();
  const [engines] = useState(() => engineOrder(preferredEngine(true)));
  const [at, setAt] = useState(0);
  const engine = engines[at];
  const common = {
    url: currentStream(channel.streamURL!), title: channel.name, live: true, startAt: 0, startVolume: 1, aspect: 'cover' as const, prefs,
    onStatus: (s: 'loading' | 'ready' | 'error') => { if (s === 'error' && at + 1 < engines.length) setAt(at + 1); else onStatus(s); },
  };
  return <View key={engine} pointerEvents="none" style={StyleSheet.absoluteFill}>{engine === 'apple' ? <AppleSurface {...common} /> : <NativeSurface engine={engine} {...common} />}</View>;
}
