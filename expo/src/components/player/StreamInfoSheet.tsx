import { type ReactNode, useEffect, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from '@/components/ui';
import type { StreamInfo } from './types';

/** Drie streepjes: hoe vaak de stream de laatste minuut haperde. */
function Bars({ level }: { level: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }} accessibilityLabel={['', 'Slecht', 'Matig', 'Goed'][level]}>
      {[7, 11, 15].map((h, i) => <View key={h} style={{ width: 4, height: h, borderRadius: 2, backgroundColor: i < level ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.22)' }} />)}
    </View>
  );
}

function Group({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  if (!rows.length) return null;
  return (
    <View style={{ gap: 9 }}>
      <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 14, fontWeight: '600', paddingLeft: 20 }}>{title}</Text>
      <View style={{ borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.09)', paddingHorizontal: 20 }}>
        {rows.map(([label, value], i) => (
          <View key={label} style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: 'rgba(255,255,255,0.22)' }}>
            <Text style={{ color: '#fff', fontSize: 15 }}>{label}</Text>
            {typeof value === 'string' ? <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 15, fontVariant: ['tabular-nums'] }}>{value}</Text> : value}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Waar de bron vandaan komt */
export interface Origin { kind: 'Playlist' | 'Jellyfin-server' | 'Download'; name: string }

export function StreamInfoSheet({ load, quality, engine, origin, onClose }: { origin?: Origin; load(): Promise<StreamInfo>; quality: number; engine: string; onClose(): void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [info, setInfo] = useState<StreamInfo>({});
  useEffect(() => {
    let alive = true;
    const read = () => load().then((i) => { if (alive) setInfo(i); }).catch(() => {});
    read();
    const t = setInterval(read, 1000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [drag] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderRelease: (_, g) => { if (g.dy > 40) onClose(); },
  }));
  const picture: [string, ReactNode][] = [];
  if (info.width && info.height) picture.push(['Resolutie', `${Math.round(info.width)} x ${Math.round(info.height)}`]);
  if (info.range) picture.push(['Beeldtype', info.range]);
  if (info.fps) picture.push(['Framerate', `${Math.round(info.fps * 100) / 100} fps`]);
  if (info.codec) picture.push(['Video-track', info.codec]);
  const playback: [string, ReactNode][] = [['Streamkwaliteit', <Bars key="b" level={quality} />]];
  if (info.bitrate) playback.push(['Bitrate', `${(info.bitrate / 1e6).toFixed(1).replace('.', ',')} Mbit/s`]);
  if (info.sync !== undefined) playback.push(['Sync', `${info.sync.toFixed(3)} s`]);
  if (info.dropped !== undefined) playback.push(['Dropped frames', String(info.dropped)]);
  playback.push(['Speler', engine]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Sluiten" />
      <View style={{ position: 'absolute', bottom: 6, alignSelf: 'center', width: Math.min(width - 12, 460), maxHeight: height - insets.top - 20 }}>
        <Glass radius={40} style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 18) }}>
          <View {...drag.panHandlers}>
            <View style={{ alignSelf: 'center', width: 58, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.4)', marginTop: 6 }} />
            <View style={{ height: 58, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>Stream info</Text>
              <Pressable onPress={onClose} accessibilityRole="button" style={{ position: 'absolute', right: 0 }}>
                <Glass style={{ height: 42, paddingHorizontal: 16, justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>Gereed</Text></Glass>
              </Pressable>
            </View>
          </View>
          <ScrollView style={{ maxHeight: height - insets.top - 120 }} contentContainerStyle={{ gap: 20, paddingTop: 8 }}>
            <Group title="Bron" rows={origin ? [['Afkomstig van', origin.kind], ['Naam', origin.name]] : []} />
            <Group title="Beeld" rows={picture} />
            <Group title="Afspeel" rows={playback} />
          </ScrollView>
        </Glass>
      </View>
    </View>
  );
}
