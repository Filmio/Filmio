import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Pressable, ScrollView, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Loader } from '@/components/Loader';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Bouncy, reduceMotion } from '@/components/motion';
import { useAmbientURL } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { trendingOrEmpty } from '@/lib/tmdb';
import { tmdbBackdrop } from '@/lib/utils';

let picture: string | undefined;
/** Beeld uit een film van nu, voor de achtergrond en het voorbeeld van de ondertiteling. */
export function useFilmPicture() {
  const [url, setUrl] = useState(picture);
  useEffect(() => {
    if (picture) return;
    let alive = true;
    trendingOrEmpty('movie').then((list) => { picture = tmdbBackdrop(list.find((t) => t.backdropPath)); if (alive) setUrl(picture); });
    return () => { alive = false; };
  }, []);
  return url;
}

/** Eén stap van de eerste keer instellen: grote vraag, antwoorden eronder en een knop die altijd in beeld blijft. */
export function SetupStep({ title, text, step, total, button, onNext, disabled, busy, onSkip, onBack, from = 1, children }: {
  title: string; /** Korte uitleg onder de titel */ text?: string; step: number; total: number; /** Zonder knop gaat een tik op een antwoord meteen door */ button?: string; onNext?(): void; disabled?: boolean; busy?: boolean; onSkip?(): void;
  /** null = geen knop terug */ onBack?: (() => void) | null; /** Kant waar de stap vandaan komt: 1 = rechts, -1 = links (terug), 0 = het scherm schuift zelf al */ from?: 1 | -1 | 0; children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  // Bij de allereerste keer is er nog geen sfeerbeeld van de app zelf
  const film = useFilmPicture();
  const ambient = useAmbientURL() ?? film;
  const come = useRef(new Animated.Value(from && !reduceMotion() ? 0 : 1)).current;
  useEffect(() => { Animated.timing(come, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [come]);
  const slide = { opacity: come, transform: [{ translateX: come.interpolate({ inputRange: [0, 1], outputRange: [from * 44, 0] }) }] };
  const off = disabled || busy;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={ambient} heroHeight={700} />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14, height: insets.top + 60 }}>
        <View style={{ width: 46, height: 46 }}>
          {onBack === null ? null : (
            <Pressable onPress={onBack ?? (() => router.back())} accessibilityRole="button" accessibilityLabel="Terug">
              <Glass style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="chevron-back" size={24} color="#fff" style={{ marginLeft: -2 }} /></Glass>
            </Pressable>
          )}
        </View>
        <View accessible accessibilityLabel={`Stap ${step} van ${total}`} style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
          {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? '#fff' : 'rgba(255,255,255,0.2)' }} />)}
        </View>
        <Pressable onPress={onSkip} disabled={!onSkip} hitSlop={8} accessibilityRole="button" style={{ minWidth: 46, height: 46, justifyContent: 'center' }}>
          {onSkip ? <Glass style={{ height: 46, paddingHorizontal: 17, justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>Overslaan</Text></Glass> : null}
        </Pressable>
      </View>
      <Animated.View style={[{ flex: 1 }, slide]}>
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" alwaysBounceVertical={false} showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 24, paddingBottom: button ? 24 : insets.bottom + 24, paddingHorizontal: 18, gap: 18, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <View style={{ gap: 8, marginBottom: 6, paddingHorizontal: 18 }}>
            <Text accessibilityRole="header" style={{ color: '#fff', fontSize: 32, lineHeight: 37, fontWeight: '800', letterSpacing: -0.6 }}>{title}</Text>
            {text ? <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 16, lineHeight: 22 }}>{text}</Text> : null}
          </View>
          {children}
        </ScrollView>
      </Animated.View>
      {button ? <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 10, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 460 }}>
          <Bouncy onPress={onNext} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off, busy }} to={0.97}
            style={{ height: 56, borderRadius: 28, backgroundColor: off ? '#5b5c5a' : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            {busy ? <Loader size={30} /> : <Text style={{ color: disabled ? 'rgba(255,255,255,0.6)' : '#000', fontSize: 18, fontWeight: '700' }}>{button}</Text>}
          </Bouncy>
        </View>
      </View> : null}
    </KeyboardAvoidingView>
  );
}

/** Keuze uit een paar mogelijkheden naast elkaar. */
export function Segments<T extends string>({ label, value, options, onChange }: { label?: string; value?: T; options: { value: NoInfer<T>; label: string }[]; onChange(v: NoInfer<T>): void }) {
  return (
    <View style={{ gap: 9 }}>
      {label ? <Text style={{ color: 'rgba(255,255,255,0.62)', fontSize: 14.5, fontWeight: '600', paddingHorizontal: 6 }}>{label}</Text> : null}
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' }}>
        {options.map((o) => (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: value === o.value }}
            style={{ flexGrow: 1, height: 40, paddingHorizontal: 8, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: value === o.value ? '#fff' : 'transparent' }}>
            <Text numberOfLines={1} style={{ color: value === o.value ? '#111' : 'rgba(255,255,255,0.75)', fontSize: 15.5, fontWeight: '600' }}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
