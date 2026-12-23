import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DownloadBadge, tapDownload, useDownload } from '@/components/DownloadButton';
import { BlurredBackdrop } from '@/components/MediaHome';
import { SettingsCard } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { megabytes } from '@/lib/storageInfo';
import * as TMDB from '@/lib/tmdb';
import type { Episode, PlaybackRequest } from '@/lib/types';
import { episodeDisplayTitle, unstash } from '@/lib/utils';

export interface EpisodeDownloads {
  title: string;
  logoURL?: string;
  backdropURL?: string;
  episodes: Episode[];
  /** Seizoen dat als eerste openstaat */
  season: number;
  /** TMDB-nummer, voor de namen en foto's van afleveringen */
  tvID?: number;
  request(e: Episode): PlaybackRequest;
}

/** Welke aflevering wil je downloaden? Zelfde stijl als "Kies bron". */
export default function DownloadPickerScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const req = unstash<EpisodeDownloads>(key);
  const insets = useSafeAreaInsets();
  const [season, setSeason] = useState(req?.season ?? 1);
  const [meta, setMeta] = useState<Record<number, TMDB.SeasonEpisode[]>>({});
  const seasons = useMemo(() => [...new Set((req?.episodes ?? []).map((e) => e.season))].sort((a, b) => a - b), [req]);
  const tvID = req?.tvID;
  useEffect(() => {
    if (!tvID) return;
    let alive = true;
    TMDB.seasonEpisodes(tvID, season).then((list) => { if (alive) setMeta((m) => ({ ...m, [season]: list })); }).catch(() => {});
    return () => { alive = false; };
  }, [tvID, season]);
  useEffect(() => { if (!req) router.back(); }, [req]);
  if (!req) return null;
  const list = req.episodes.filter((e) => e.season === season && e.streamURL);

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={req.backdropURL} heroHeight={700} />
      <View style={{ height: 70, alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)' }}>
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>Kies aflevering</Text>
        <Pressable onPress={() => router.back()} accessibilityLabel="Sluiten" style={{ position: 'absolute', left: 16 }}>
          <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={24} color="#fff" />
          </Glass>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 40, gap: 18, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <View style={{ height: 120, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
          {req.logoURL ? <Image source={req.logoURL} style={{ width: '64%', height: 90 }} contentFit="contain" />
            : <Text numberOfLines={2} style={{ color: '#fff', fontSize: 28, fontWeight: '800', textAlign: 'center' }}>{req.title}</Text>}
        </View>
        {seasons.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {seasons.map((s) => (
              <Pressable key={s} onPress={() => setSeason(s)} accessibilityRole="button" accessibilityState={{ selected: s === season }}
                style={{ paddingHorizontal: 16, height: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: s === season ? '#fff' : 'rgba(255,255,255,0.14)' }}>
                <Text style={{ color: s === season ? '#000' : '#fff', fontSize: 15, fontWeight: '600' }}>Seizoen {s}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <View style={{ paddingHorizontal: 16 }}>
          <SettingsCard key={season}>
            {list.map((e, i) => {
              const m = meta[season]?.find((x) => x.number === e.number);
              return <EpisodeRow key={e.id} episode={e} name={m?.name ?? episodeDisplayTitle(e.title, e.number)} image={m?.stillURL ?? e.imageURL ?? req.backdropURL}
                minutes={e.duration ? Math.round(e.duration / 60) : m?.runtime} last={i === list.length - 1} onPress={() => tapDownload(req.request(e))} />;
            })}
          </SettingsCard>
        </View>
      </ScrollView>
    </View>
  );
}

function EpisodeRow({ episode, name, image, minutes, last, onPress }: { episode: Episode; name: string; image?: string; minutes?: number; last: boolean; onPress(): void }) {
  const d = useDownload(episode.id);
  const line = d?.state === 'busy' ? `${d.progress ? `${Math.round(d.progress * 100)}% · ` : ''}${megabytes(d.bytes)}`
    : d?.state === 'wait' ? 'In de wachtrij' : d?.state === 'done' ? megabytes(d.bytes) : d?.state === 'failed' ? 'Mislukt, tik opnieuw' : minutes ? `${minutes} min` : '';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Aflevering ${episode.number}, ${name}. ${line}`} style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 }}>
        <View style={{ width: 104, height: 59, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.1)' }}>
          {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={2} style={{ color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: '600' }}>{episode.number}. {name}</Text>
          {line ? <Text numberOfLines={1} style={{ color: d?.state === 'failed' ? '#FFA94D' : 'rgba(255,255,255,0.58)', fontSize: 14, fontVariant: ['tabular-nums'] }}>{line}</Text> : null}
        </View>
        <DownloadBadge download={d} size={40} />
      </View>
      {last ? null : <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 134, marginRight: 18 }} />}
    </Pressable>
  );
}
