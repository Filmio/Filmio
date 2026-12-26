import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { isPad } from '@/lib/pad';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FadeIn } from '@/components/motion';
import { Glass, ProgressBar } from '@/components/ui';
import { castCommand, type CastState, stopCast, useCast } from '@/lib/cast';
import { play } from '@/lib/player';
import { useUserData } from '@/state/AppState';

/** Staat de balk in beeld? */
export const castBarShown = (c: CastState) => !!c.device && !!c.request && ['loading', 'playing', 'paused'].includes(c.media);

/** Balk onderaan zolang er iets op de tv speelt: tik om de bediening weer te openen. */
export function CastBar() {
  const cast = useCast();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { record } = useUserData();
  const inPlayer = path.startsWith('/player');
  // Ook zonder open speler de kijkpositie bewaren
  const save = useRef(() => {});
  save.current = () => { if (cast.request && !inPlayer && cast.position > 0) record(cast.request, cast.position, cast.duration); };
  const active = !!cast.device && !!cast.request && !inPlayer;
  useEffect(() => { if (!active) return; const t = setInterval(() => save.current(), 15_000); return () => { clearInterval(t); save.current(); }; }, [active]);
  if (!active || !castBarShown(cast)) return null;
  const request = cast.request!;
  const playing = cast.media !== 'paused';
  const onTab = ['/', '/films', '/series', '/find', '/settings'].includes(path) || path.startsWith('/live');
  return (
    <FadeIn style={{ position: 'absolute', left: 14, right: 14, bottom: insets.bottom + (onTab && !isPad ? 62 : 6) }}>
      <Glass radius={26}>
        <Pressable onPress={() => play({ ...request, startAt: cast.position })} accessibilityLabel={`${request.title} op ${cast.device!.name}, bediening openen`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 60, paddingLeft: 18, paddingRight: 8 }}>
          <MaterialCommunityIcons name="cast-connected" size={24} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{request.title}</Text>
            <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>Op {cast.device!.name}</Text>
          </View>
          <Pressable onPress={() => castCommand(playing ? 'pause' : 'play')} accessibilityLabel={playing ? 'Pauzeren' : 'Afspelen'} style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={playing ? 'pause' : 'play'} size={24} color="#fff" /></Pressable>
          <Pressable onPress={() => { save.current(); stopCast(); }} accessibilityLabel="Stoppen op de tv" style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={25} color="#fff" /></Pressable>
        </Pressable>
        {request.kind !== 'live' && cast.duration > 0 ? <View style={{ paddingHorizontal: 18, paddingBottom: 9 }}><ProgressBar value={Math.min(1, cast.position / cast.duration)} height={3} /></View> : null}
      </Glass>
    </FadeIn>
  );
}
