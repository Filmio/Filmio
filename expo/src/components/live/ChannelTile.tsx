import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useHoldMenu } from '@/components/HoldMenu';
import { Bouncy } from '@/components/motion';
import { Text } from '@/components/Text';
import { ProgressBar } from '@/components/ui';
import { useLogoHue } from '@/lib/logoColor';
import { usePrefs } from '@/lib/prefs';
import { programmeImage } from '@/lib/tmdb';
import type { Channel, Programme } from '@/lib/types';
import { useUserData } from '@/state/AppState';
import { ChannelMenu } from './ChannelMenu';
import { LivePreview, LiveTag } from './LivePreview';
import { ChannelLogo, elapsed, timeRange } from './parts';

/** Beeld bij wat er nu is: uit de tv-gids, of anders opgezocht bij de titel. Snel voorbij schuiven zoekt niets op. */
function useProgrammeImage(programme?: Programme) {
  const [found, setFound] = useState<{ title: string; image?: string }>();
  const [broken, setBroken] = useState<string>();
  const title = programme?.title;
  const given = programme?.image !== broken ? programme?.image : undefined;
  useEffect(() => {
    if (!title || given) return;
    let alive = true;
    const t = setTimeout(() => { programmeImage(title).then((image) => { if (alive) setFound({ title, image }); }).catch(() => {}); }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [title, given]);
  const image = given ?? (found?.title === title && found?.image !== broken ? found?.image : undefined);
  return { image, fail: () => setBroken(image) };
}

/** Zender in het grid van een iPad: het beeld van het programma, met logo, titel en hoever het is. Aangetikt speelt hij hier in het klein. */
export const ChannelTile = memo(function ChannelTile({ channel, programme, now, width, playing, onPress }: { channel: Channel; programme?: Programme; now: number; width: number; playing: boolean; onPress(channel: Channel): void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const frame = useRef<any>(null);
  const menu = useHoldMenu(frame);
  const { hideChannelNames } = usePrefs();
  const { favorites } = useUserData();
  const hue = useLogoHue(channel.logoURL);
  const { image, fail } = useProgrammeImage(programme);
  const nameless = hideChannelNames && !!channel.logoURL && !!programme;
  const box = { width, aspectRatio: 16 / 9, borderRadius: 24, overflow: 'hidden' } as const;
  const face = (live: boolean) => (
    <>
      <LinearGradient colors={hue === null ? ['#474c4d', '#24292a'] : [`hsl(${hue}, 34%, 36%)`, `hsl(${hue}, 30%, 15%)`]} style={StyleSheet.absoluteFill} />
      {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} recyclingKey={image} onError={fail} />
        : <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: '34%', alignItems: 'center', justifyContent: 'center' }}><ChannelLogo url={channel.logoURL} name={channel.name} width={Math.min(140, width * 0.4)} height={Math.min(74, width * 0.21)} /></View>}
      {live ? <LivePreview channel={channel} /> : null}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']} locations={[0.38, 1]} style={StyleSheet.absoluteFill} />
      {image || live ? <View style={{ position: 'absolute', left: 12, top: 12 }}><ChannelLogo url={channel.logoURL} name={channel.name} width={62} height={42} /></View> : null}
      <View style={{ position: 'absolute', right: 13, top: 13, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {favorites.has(channel.id) ? <Ionicons name="heart" size={17} color="#fff" /> : null}
        {live ? <LiveTag /> : null}
      </View>
      <View style={{ position: 'absolute', left: 15, right: 15, bottom: 14 }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontSize: 18, lineHeight: 23, fontWeight: '700' }}>{programme?.title ?? channel.name}</Text>
        <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14.5, lineHeight: 19, fontVariant: ['tabular-nums'] }}>{programme ? [nameless ? undefined : channel.name, timeRange(programme)].filter(Boolean).join(' · ') : 'Geen programma-informatie'}</Text>
        {programme ? <View style={{ marginTop: 7 }}><ProgressBar value={elapsed(programme, now)} height={4} /></View> : null}
      </View>
      {live ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 24, borderWidth: 3, borderColor: '#fff' }]} /> : null}
    </>
  );
  return (
    <Bouncy to={0.97} onPress={() => onPress(channel)} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" accessibilityLabel={`${channel.name}${programme ? `, ${programme.title}` : ''}`} style={{ width }}>
      <View ref={frame} collapsable={false} style={[box, { opacity: menu.anchor ? 0 : 1 }]}>{face(playing)}</View>
      {menu.anchor ? <ChannelMenu anchor={menu.anchor} channel={channel} now={now} preview={<View style={box}>{face(false)}</View>} onClose={menu.close} /> : null}
    </Bouncy>
  );
});
