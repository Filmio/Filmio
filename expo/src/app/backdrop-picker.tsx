import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { setCustomBackdrop, useCustomBackdrop } from '@/lib/customArt';
import { backdropImages } from '@/lib/tmdb';

/** Achtergrond kiezen: alle TMDB-achtergronden van de film/serie, plus "Automatisch". */
export default function BackdropPickerScreen() {
  const { key = '', tmdb, kind = 'movie', auto } = useLocalSearchParams<{ key: string; tmdb?: string; kind?: 'movie' | 'series'; auto?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const current = useCustomBackdrop(key);
  const [images, setImages] = useState<string[]>();

  useEffect(() => {
    if (!tmdb) { setImages([]); return; }
    backdropImages(Number(tmdb), kind).then(setImages);
  }, [tmdb, kind]);

  const cols = width > 700 ? 5 : 3;
  const gap = 10;
  const tile = (Math.min(width, 900) - 32 - gap * (cols - 1)) / cols;
  const choose = (url?: string) => { setCustomBackdrop(key, url); router.back(); };

  return (
    <View style={{ flex: 1, backgroundColor: '#1c1c1e' }}>
      <View style={{ height: 64, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Achtergrond kiezen</Text>
        <Pressable onPress={() => router.back()} accessibilityLabel="Sluiten" style={{ position: 'absolute', left: 16 }}>
          <Glass style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={22} color="#fff" />
          </Glass>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap, paddingHorizontal: 16, paddingBottom: insets.bottom + 30, maxWidth: 900, alignSelf: 'center' }}>
        <Tile url={auto} label="Automatisch" selected={!current} width={tile} onPress={() => choose()} />
        {images?.map((url) => <Tile key={url} url={url} selected={current === url} width={tile} onPress={() => choose(url)} />)}
      </ScrollView>
      {images === undefined ? <Loader style={{ position: 'absolute', top: 140, alignSelf: 'center' }} /> : null}
      {images && !images.length ? <Text style={{ color: Theme.secondaryText, textAlign: 'center', position: 'absolute', top: 160, alignSelf: 'center' }}>Geen andere achtergronden gevonden.</Text> : null}
    </View>
  );
}

function Tile({ url, label, selected, width, onPress }: { url?: string; label?: string; selected: boolean; width: number; onPress(): void }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label ?? 'Achtergrond kiezen'}
      style={{ width, height: width * 1.45, borderRadius: 14, overflow: 'hidden', backgroundColor: Theme.card, borderWidth: selected ? 3 : 0, borderColor: '#5B9BFF' }}>
      {url ? <Image source={url.replace('/w1280/', '/w500/')} style={{ flex: 1 }} contentFit="cover" transition={200} /> : null}
      {label ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', paddingVertical: 5 }}>
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '600', textAlign: 'center' }}>{label}</Text>
        </View>
      ) : null}
      {selected ? (
        <View style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#5B9BFF', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={15} color="#fff" />
        </View>
      ) : null}
    </Pressable>
  );
}
