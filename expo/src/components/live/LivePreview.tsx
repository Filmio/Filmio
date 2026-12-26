import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { AppleSurface } from '@/components/player/AppleSurface';
import { engineOrder, preferredEngine } from '@/components/player/engines';
import { NativeSurface } from '@/components/player/NativeSurface';
import { Text } from '@/components/Text';
import { currentStream } from '@/lib/jellyfin';
import { usePlayerPrefs } from '@/lib/playerSession';
import type { Channel } from '@/lib/types';

type Status = 'loading' | 'ready' | 'error';

/** De zender in het klein, op een iPad. Lukt een speler niet, dan neemt de volgende het over. */
export function LivePreview({ channel }: { channel: Channel }) {
  const prefs = usePlayerPrefs();
  const [engines] = useState(() => engineOrder(preferredEngine(true)));
  const [at, setAt] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const engine = engines[at];
  const common = {
    url: currentStream(channel.streamURL!), title: channel.name, live: true, startAt: 0, startVolume: 1, aspect: 'cover' as const, prefs,
    onStatus: (s: Status) => { if (s === 'error' && at + 1 < engines.length) setAt(at + 1); else setStatus(s); },
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View key={engine} style={StyleSheet.absoluteFill}>{engine === 'apple' ? <AppleSurface {...common} /> : <NativeSurface engine={engine} {...common} />}</View>
      {status === 'loading' ? <View style={styles.center}><Loader size={34} /></View> : null}
      {status === 'error' ? <View style={[styles.center, { backgroundColor: 'rgba(0,0,0,0.7)' }]}><Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Deze zender speelt nu niet</Text></View> : null}
    </View>
  );
}

export const LiveTag = () => <View style={{ borderRadius: 7, paddingHorizontal: 8, height: 22, justifyContent: 'center', backgroundColor: '#E5342B' }}><Text style={{ color: '#fff', fontSize: 12.5, fontWeight: '800' }}>LIVE</Text></View>;

const styles = StyleSheet.create({ center: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center' } });
