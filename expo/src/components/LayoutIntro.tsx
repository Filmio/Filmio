import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Bouncy, FadeIn } from '@/components/motion';
import { useAmbientURL } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { applyPreset, LAYOUT_PRESETS } from '@/lib/layout';
import { discoverRaw } from '@/lib/tmdb';
import type { TMDBItem } from '@/lib/types';
import { tmdbPoster } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

/** Eerste keer Bewerken: kies een indeling om mee te beginnen. Geldt meteen voor Films en Series. */
export function LayoutIntro({ kind, onDone }: { kind: 'movie' | 'series' | 'all'; onDone(): void }) {
  const insets = useSafeAreaInsets();
  const ambient = useAmbientURL();
  const library = useLibrary();
  const [picked, setPicked] = useState('genres');
  const [art, setArt] = useState<Record<string, string[]>>({});

  // Per indeling drie posters, het liefst van titels uit de eigen playlist
  useEffect(() => {
    let alive = true;
    const media = kind === 'series' ? 'series' : 'movie';
    const own = (t: TMDBItem) => !!(t.mediaType === 'movie' ? library.matchMovie(t) : library.matchSeries(t));
    (async () => {
      const used = new Set<number>();
      for (const p of LAYOUT_PRESETS) {
        const lists = await Promise.all(p.art.map((g) => discoverRaw(media, { sort_by: 'popularity.desc', 'vote_count.gte': '200', ...(g[media] ? { with_genres: g[media] } : {}) })));
        const posters = lists.flatMap((list) => {
          const free = list.filter((t) => t.posterPath && !used.has(t.id));
          const pick = free.find(own) ?? free[0];
          if (!pick) return [];
          used.add(pick.id);
          return tmdbPoster(pick) ?? [];
        });
        if (!alive) return;
        setArt((prev) => ({ ...prev, [p.id]: posters }));
      }
    })().catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const use = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    applyPreset(LAYOUT_PRESETS.find((p) => p.id === picked)!, ['movie', 'series', kind]);
    onDone();
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#1a1b18' }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 18, paddingHorizontal: 20, paddingBottom: 20, gap: 11, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.4 }}>Hoe wil je beginnen?</Text>
        <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 16, lineHeight: 23, marginBottom: 13 }}>
          {`Kies een indeling voor ${kind === 'all' ? 'Start, Films en Series' : 'Films en Series'}. Later pas je alles aan: vaste rijen bij Algemeen, genres bij Categorieën, streamingdiensten bij Diensten.`}
        </Text>
        {LAYOUT_PRESETS.map((p, i) => {
          const on = p.id === picked;
          return (
            <FadeIn key={p.id} delay={i * 70} distance={14}>
              <Bouncy to={0.98} onPress={() => { Haptics.selectionAsync().catch(() => {}); setPicked(p.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${p.title}. ${p.text}`}
                style={{ borderRadius: 22, paddingVertical: 14, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 15, backgroundColor: on ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.09)' }}>
                <View style={{ width: 94, height: 68 }}>
                  {[0, 1, 2].map((n) => (
                    <View key={n} style={{ position: 'absolute', left: n * 24, width: 46, height: 68, borderRadius: 9, overflow: 'hidden', backgroundColor: ['#4a4442', '#5a5350', '#6a625e'][n], borderWidth: 1.5, borderColor: 'rgba(30,26,25,0.9)' }}>
                      {art[p.id]?.[n] ? <Image source={art[p.id][n]} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
                    </View>
                  ))}
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>{p.title}</Text>
                  <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 19 }}>{p.text}</Text>
                </View>
                <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={27} color="#fff" />
                {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22, borderWidth: 2, borderColor: '#fff' }]} /> : null}
              </Bouncy>
            </FadeIn>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 8, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Bouncy to={0.97} onPress={use} accessibilityRole="button" accessibilityLabel="Deze gebruiken" style={{ height: 56, borderRadius: 28, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#111', fontSize: 17, fontWeight: '700' }}>Deze gebruiken</Text>
        </Bouncy>
        <Pressable onPress={onDone} accessibilityRole="button" style={{ height: 50, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Zelf samenstellen</Text>
        </Pressable>
      </View>
    </View>
  );
}
