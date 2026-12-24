import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bouncy, FadeIn } from '@/components/motion';
import { PosterWall } from '@/components/PosterWall';
import { Theme } from '@/components/theme';
import { useLibrary, useSettings } from '@/state/AppState';

/** Breedte van het logo, met de schaduw erbij */
const LOGO = 304;

export default function WelcomeScreen() {
  const library = useLibrary();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  /** Een later toegevoegd profiel; de allereerste keer is er nog maar één */
  const extra = settings.profiles.length > 1;
  if (library.ready && library.playlists.length) return <Redirect href="/" />;

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <PosterWall />
      <LinearGradient colors={['rgba(19,20,18,0.35)', 'rgba(19,20,18,0.12)', 'rgba(19,20,18,0.88)', Theme.background]} locations={[0, 0.34, 0.66, 0.82]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <FadeIn distance={26} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 24, paddingBottom: insets.bottom + 14 }}>
        {extra ? (
          <Text style={{ color: '#fff', fontSize: 46, fontWeight: '800', letterSpacing: -1 }}>Bijna klaar</Text>
        ) : (
          // Rond het logo zit in het plaatje ruimte voor de schaduw; de negatieve marge haalt die weer weg
          <Image source={require('../../assets/logo.png')} accessibilityRole="header" accessibilityLabel="Watchtivo" contentFit="contain" style={{ width: LOGO, height: LOGO * 568 / 1200, marginVertical: -LOGO * 0.06 }} />
        )}
        <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 18, lineHeight: 25, textAlign: 'center', marginTop: 6, marginBottom: 26 }}>
          {extra ? 'Voeg een playlist toe\nen je kunt beginnen' : 'Al je films, series en live tv\nop één plek'}
        </Text>
        <View style={{ width: '100%', maxWidth: 460, marginBottom: 14 }}>
          <Bouncy onPress={() => router.push('/add-playlist')} accessibilityRole="button" to={0.97} style={{ height: 56, borderRadius: 28, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#000', fontSize: 18, fontWeight: '700' }}>{extra ? 'Playlist toevoegen' : 'Beginnen'}</Text>
          </Bouncy>
        </View>
        {extra ? (
          <Pressable onPress={() => router.push('/who')} accessibilityRole="button" accessibilityHint="Terug naar Wie kijkt er?" style={{ height: 46, paddingHorizontal: 30, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginBottom: 6 }}>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>Later doen</Text>
          </Pressable>
        ) : null}
        <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, textAlign: 'center' }}>Watchtivo levert zelf geen content; je gebruikt je eigen playlist.</Text>
      </FadeIn>
    </View>
  );
}
