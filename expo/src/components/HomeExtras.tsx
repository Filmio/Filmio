import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { type Download, localFile } from '@/lib/downloads';
import { play } from '@/lib/player';
import type { NewEpisode } from '@/lib/homeCache';
import { airedAgo } from '@/lib/homeExtras';
import { progressFraction, remainingMinutes } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';
import { Bouncy } from './motion';
import { Theme } from './theme';
import { openDetail, ProgressBar, SectionHeader, TitleLogo } from './ui';

/** Uiterlijk van een brede kaart: beeld met logo, en de naam met een regel eronder */
export function WideFace({ image, logo, title, line, done }: { image?: string; logo?: string; title: string; line: string; /** Hoe ver je bent; leeg = geen balk */ done?: number }) {
  return (
    <View style={{ width: 274, gap: 10 }}>
      <View style={{ width: 274, height: 154, borderRadius: 16, overflow: 'hidden', backgroundColor: Theme.card, justifyContent: 'flex-end' }}>
        {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
        <View style={{ padding: 12, gap: 12 }}>
          {logo ? <TitleLogo logoURL={logo} title={title} maxWidth={180} maxHeight={56} align="left" />
            : <Text numberOfLines={1} style={{ color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.5 }}>{title.toUpperCase()}</Text>}
          {done === undefined ? null : <ProgressBar value={done} />}
        </View>
      </View>
      <View style={{ gap: 3 }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>{title}</Text>
        <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 15 }}>{line}</Text>
      </View>
    </View>
  );
}

const Row = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={{ gap: 12 }}>
    <SectionHeader title={title} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Theme.pad, gap: 14 }}>{children}</ScrollView>
  </View>
);

export const episodeLine = (e: NewEpisode) => `S${e.season} · E${e.number} · ${airedAgo(e.airDate)}`;

export function NewEpisodesRow({ list }: { list: NewEpisode[] }) {
  const library = useLibrary();
  const open = (id: string) => { const series = library.snapshot.series.find((s) => s.id === id); if (series) openDetail({ subject: { series } }); };
  return (
    <Row title="Nieuwe afleveringen">
      {list.map((e) => (
        <Bouncy key={e.id} to={0.96} onPress={() => open(e.id)} accessibilityRole="button" accessibilityLabel={`${e.title}, ${episodeLine(e)}`}>
          <WideFace image={e.imageURL} logo={e.logoURL} title={e.title} line={episodeLine(e)} />
        </Bouncy>
      ))}
    </Row>
  );
}

export const downloadLine = (d: Download) => d.request.subtitle ?? 'Film';
export function DownloadsRow({ list }: { list: Download[] }) {
  const { progress } = useUserData();
  const watch = (d: Download) => { const url = localFile(d.id); if (url) play({ ...d.request, url, startAt: progress[d.id]?.position ?? 0 }); };
  return (
    <Row title="Downloads">
      {list.map((d) => {
        const p = progress[d.id];
        const left = p ? remainingMinutes(p) : 0;
        return (
          <Bouncy key={d.id} to={0.96} onPress={() => watch(d)} accessibilityRole="button" accessibilityLabel={`${d.request.title}, ${downloadLine(d)}`}>
            <WideFace image={d.request.imageURL} logo={d.request.logoURL} title={d.request.title} line={[downloadLine(d), left ? `nog ${left} min` : undefined].filter(Boolean).join(' · ')} done={p ? progressFraction(p) : undefined} />
          </Bouncy>
        );
      })}
    </Row>
  );
}

/** Verras me: opent de pagina met een paar vragen en de drie kaarten. */
export function SurpriseCard({ kind, posters }: { kind: 'all' | 'movie' | 'series'; posters: string[] }) {
  return (
    <View style={{ paddingHorizontal: Theme.pad }}>
      <Bouncy to={0.97} onPress={() => router.push({ pathname: '/surprise', params: { kind } })} accessibilityRole="button" accessibilityLabel="Verras me">
        <LinearGradient colors={['rgba(255,255,255,0.2)', 'rgba(255,255,255,0.08)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ height: 104, borderRadius: 24, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingLeft: 20, gap: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.2)' }}>
          <Ionicons name="dice-outline" size={34} color="#fff" />
          <Text style={{ flex: 1, color: '#fff', fontSize: 22, fontWeight: '700' }}>Verras me</Text>
          <View style={{ width: 150, height: 104 }}>
            {posters.slice(0, 3).map((url, i) => (
              <Image key={url} source={url} contentFit="cover" style={{ position: 'absolute', left: 6 + i * 40, top: 14 + Math.abs(i - 1) * 5, width: 66, height: 99, borderRadius: 9, backgroundColor: Theme.card, transform: [{ rotate: `${(i - 1) * 8}deg` }] }} />
            ))}
          </View>
        </LinearGradient>
      </Bouncy>
    </View>
  );
}
