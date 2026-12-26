import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useServiceImages, useUntitledServices } from '@/lib/serviceArt';
import { Bouncy, reduceMotion } from './motion';
import { Theme } from './theme';
import { SectionHeader } from './ui';

/** Om de zoveel tijd krijgt één tegel een ander beeld, om de beurt */
const TURN = 2200;
export interface Service { id: string; title: string; images: string[] }

/** Uiterlijk van een dienst: beeld uit een film of serie met de naam linksonder; zonder naam alleen het beeld */
export const ServiceFace = memo(function ServiceFace({ title, image }: { title?: string; image?: string }) {
  return (
    <View style={{ width: 180, height: 102, borderRadius: 14, overflow: 'hidden', backgroundColor: Theme.card, justifyContent: 'flex-end' }}>
      {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" transition={900} /> : null}
      {title ? <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.78)']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} /> : null}
      {title ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: '#fff', fontSize: 19, fontWeight: '800', letterSpacing: -0.2, paddingHorizontal: 12, paddingBottom: 9 }}>{title}</Text> : null}
    </View>
  );
});

/** Diensten of filmreeksen naast elkaar; een filmreeks wisselt rustig tussen zijn films, een dienst toont het beeld van vandaag of je eigen foto. */
export function ServiceRow({ heading, services, live, onOpen }: { heading: string; services: Service[]; /** Alleen wisselen zolang je de pagina ziet */ live: boolean; onOpen(s: Service): void }) {
  const own = useServiceImages();
  const untitled = useUntitledServices();
  const [turn, setTurn] = useState(0);
  const moving = live && services.some((s) => !own[s.id] && s.images.length > 1);
  useEffect(() => {
    if (!moving || reduceMotion()) return;
    const t = setInterval(() => setTurn((x) => x + 1), TURN);
    return () => clearInterval(t);
  }, [moving]);
  const n = services.length;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title={heading} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Theme.pad, gap: 12 }}>
        {services.map((s, i) => (
          <Bouncy key={s.id} to={0.96} onPress={() => onOpen(s)} accessibilityRole="button" accessibilityLabel={s.title}>
            <ServiceFace title={untitled.has(s.id) ? undefined : s.title} image={own[s.id] ?? s.images[Math.floor((turn + n - 1 - i) / n) % Math.max(1, s.images.length)]} />
          </Bouncy>
        ))}
      </ScrollView>
    </View>
  );
}
