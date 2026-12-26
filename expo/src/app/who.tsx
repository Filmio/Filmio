import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bouncy, reduceMotion } from '@/components/motion';
import { prefetchPage } from '@/components/MediaHome';
import { PosterWall } from '@/components/PosterWall';
import { playProfileIntro } from '@/components/ProfileIntro';
import { holdStill } from '@/lib/calm';
import { isPad } from '@/lib/pad';
import { Theme } from '@/components/theme';
import { GlassMenu, type MenuAnchor, ProfileAvatar } from '@/components/ui';
import type { Opening } from '@/lib/homeCache';
import { profileOpening, profileColor, profilePage, useSettings } from '@/state/AppState';

/** Als los scherm (bv. vanaf het welkomstscherm). */
export default function WhoIsWatchingScreen() {
  return <WhoIsWatching still onChosen={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }} />;
}

/** Breedte van het logo, met de schaduw erbij */
const LOGO = 290;
const LOGO_HEIGHT = LOGO * 568 / 1200;
/** Zo lang staat het logo bij het openen minstens in het midden */
const HOLD = 900;
const startedAt = Date.now();
/** Het logo schuift maar één keer omhoog, ook als dit scherm opnieuw begint */
let risen = false;

/**
 * Openpagina (ontwerp B met D): eerst het logo midden op de posterwand zolang de app laadt; bij "Wie kijkt er?"
 * schuift het daarna omhoog en komen de profielen eronder.
 */
export function WhoIsWatching({ onChosen, onReveal, onUp, loading, preparing, still: always }: { onChosen(): void; /** Het logo staat boven: nu mag er weer iets zwaars */ onUp?(): void; /** Het profiel dat al open is staat erachter klaar: laat dit scherm wegvloeien */ onReveal?(): void; /** Nog aan het laden: alleen het logo */ loading?: boolean; /** De app wordt erachter klaargezet: de posterwand blijft nog even stil */ preparing?: boolean; /** Meteen de profielen, zonder opening */ still?: boolean }) {
  const [still] = useState(always || risen);
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const up = useRef(new Animated.Value(still ? 1 : 0)).current; // 0 = logo in het midden, 1 = bovenaan
  const [people, setPeople] = useState(still);
  /** De posterwand staat stil tot het logo boven is, en weer zodra je een profiel kiest */
  const [calm, setCalm] = useState(!still);
  const tellUp = useRef(onUp);
  tellUp.current = onUp;
  useEffect(() => {
    if (still) { tellUp.current?.(); return; }
    if (loading) return;
    let alive = true;
    let stop = () => {};
    const timer = setTimeout(async () => {
      // Eerst de profielen klaarzetten, nog onzichtbaar; dan pas beweegt het logo
      const release = holdStill();
      stop = release;
      setPeople(true);
      await new Promise((r) => setTimeout(r, 150));
      if (!alive) return;
      risen = true;
      Animated.timing(up, { toValue: 1, duration: reduceMotion() ? 0 : 850, easing: Easing.bezier(0.5, 0, 0.2, 1), useNativeDriver: true })
        .start(() => { if (alive) setTimeout(() => { release(); setCalm(false); tellUp.current?.(); }, 60); });
    }, Math.max(0, startedAt + HOLD - Date.now()));
    return () => { alive = false; clearTimeout(timer); stop(); };
  }, [loading, still, up]);
  const down = up.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  /** De profielen komen in één beweging met het logo mee */
  const below = { opacity: up.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0, 1] }), transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion() ? 0 : 70, 0] }) }] };
  const logoTop = isPad ? Math.max(insets.top + 44, height * 0.2) : insets.top + 44;
  const size = Math.min(110, (Math.min(width, 520) - 120) / 2);

  // De pagina waar elk profiel mee opent alvast klaarzetten: dan staat hij er zodra je kiest
  const pages = useRef<Record<string, Opening | undefined>>({});
  const who = settings.profiles.map((p) => p.id).join();
  useEffect(() => {
    if (!settings.ready) return;
    for (const id of who.split(',')) profilePage(id).then((page) => { pages.current[id] = page; if (page) prefetchPage(page); }).catch(() => {});
  }, [who, settings.ready]);

  const refs = useRef<Record<string, any>>({});
  const [menu, setMenu] = useState<{ id: string; anchor: MenuAnchor }>();

  const openMenu = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    refs.current[id]?.measureInWindow((x: number, y: number, w: number, h: number) =>
      setMenu({ id, anchor: { x: Math.max(16, Math.min(x + w / 2 - 120, width - 256)), y, width: w, height: h } }));
  };

  const onMenu = (action: string) => {
    const p = settings.profiles.find((x) => x.id === menu?.id);
    if (!p) return;
    if (action === 'edit') router.push({ pathname: '/new-profile', params: { id: p.id } });
    else if (action === 'auto') {
      // Automatisch inloggen: dit profiel gebruiken en Profielen inschakelen uitzetten (geen Wie kijkt er? meer)
      settings.setShowWhoOnStart(false);
      choose(p.id);
    } else if (action === 'delete') {
      Alert.alert('Profiel verwijderen?', `De playlists, kijkgegevens, favorieten en lijst van "${p.name}" worden verwijderd.`, [
        { text: 'Annuleren', style: 'cancel' },
        { text: 'Verwijderen', style: 'destructive', onPress: () => settings.removeProfile(p.id) },
      ]);
    }
  };

  const chosen = useRef(false);
  const choose = (id: string) => {
    if (chosen.current) return;
    chosen.current = true;
    // Ook nu de posterwand stil: de foto vliegt eroverheen
    setCalm(true);
    const index = settings.profiles.findIndex((x) => x.id === id);
    const p = settings.profiles[index];
    const done = () => { settings.selectProfile(id); onChosen(); };
    const node = refs.current[id];
    if (!node) { done(); return; }
    node.measureInWindow((x: number, y: number, w: number) =>
      playProfileIntro({ name: p.name, image: p.image, color: profileColor(p, index), from: { x: x + (w - size) / 2, y, size }, page: pages.current[id], opening: profileOpening(id), onReveal: id === settings.activeProfileID ? onReveal : undefined, onCovered: done }));
  };

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      {/* Tot de instellingen gelezen zijn alleen het logo, net als het opstartbeeld van de iPhone */}
      {settings.ready ? (
        <Appear>
          <PosterWall frozen={calm || !!preparing} />
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: down }]} pointerEvents="none">
            <LinearGradient colors={['rgba(19,20,18,0.3)', 'rgba(19,20,18,0.82)', 'rgba(19,20,18,0.82)', 'rgba(19,20,18,0.3)']} locations={[0, 0.42, 0.6, 1]} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: up }]} pointerEvents="none">
            <LinearGradient colors={['rgba(19,20,18,0.3)', 'rgba(19,20,18,0.45)', 'rgba(19,20,18,0.94)', Theme.background]} locations={[0, 0.22, 0.45, 0.56]} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </Appear>
      ) : null}
      {still ? null : (
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: height / 2 + LOGO_HEIGHT / 2 + 6, alignItems: 'center', opacity: down }} pointerEvents="none"><LoadingBar /></Animated.View>
      )}
      <ScrollView scrollEnabled={people} contentContainerStyle={{ flexGrow: 1, paddingTop: logoTop, paddingBottom: insets.bottom + 30, alignItems: 'center' }}>
        <Animated.View style={{ transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [(height - LOGO_HEIGHT) / 2 - logoTop, 0] }) }] }}>
          <Image source={require('../../assets/logo.png')} accessibilityLabel="Watchtivo" contentFit="contain" style={{ width: LOGO, height: LOGO_HEIGHT }} />
        </Animated.View>
        {people ? (
        <Animated.View style={[{ alignItems: 'center' }, below]}>
        <Text accessibilityRole="header" style={{ color: '#fff', fontSize: 26, fontWeight: '700', marginTop: 26, marginBottom: 32 }}>Wie kijkt er?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: Math.min(width, 520), rowGap: 30 }}>
          {settings.profiles.map((p, i) => (
            <View key={p.id} style={{ width: '50%' }}>
              <View ref={(r) => { refs.current[p.id] = r; }} collapsable={false}>
                <Bouncy onPress={() => choose(p.id)} onLongPress={() => openMenu(p.id)} delayLongPress={350} to={0.92}
                  accessibilityLabel={`Kijken als ${p.name}`} accessibilityHint="Houd ingedrukt voor meer opties" style={{ alignItems: 'center', gap: 10 }}>
                  <ProfileAvatar profile={p} index={i} size={size} />
                  <Text numberOfLines={1} style={{ color: '#fff', fontSize: 18, fontWeight: '500', maxWidth: size + 30 }}>{p.name}</Text>
                </Bouncy>
              </View>
            </View>
          ))}
          <View style={{ width: '50%' }}>
          <Bouncy onPress={() => router.push('/new-profile')} accessibilityLabel="Profiel toevoegen" to={0.92} style={{ alignItems: 'center', gap: 10 }}>
            <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="add" size={size * 0.4} color="rgba(255,255,255,0.8)" />
            </View>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 18, fontWeight: '500' }}>Toevoegen</Text>
          </Bouncy>
          </View>
        </View>
        </Animated.View>
        ) : null}
      </ScrollView>
      <GlassMenu anchor={menu?.anchor} onClose={() => setMenu(undefined)} onSelect={onMenu} width={232}
        options={[
          { value: 'edit', label: 'Bewerken', icon: <Ionicons name="pencil" size={17} color="#fff" /> },
          { value: 'auto', label: 'Automatisch inloggen', icon: <Ionicons name="log-in-outline" size={18} color="#fff" /> },
          { value: 'delete', label: 'Verwijderen', icon: <Ionicons name="trash-outline" size={17} color="#FF6B5E" />, destructive: true },
        ]} />
    </View>
  );
}

/** Laat de posterwand rustig achter het logo opkomen. */
function Appear({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(); }, [v]);
  return <Animated.View style={[StyleSheet.absoluteFill, { opacity: v }]}>{children}</Animated.View>;
}

const BAR = 120;
/** Dun balkje onder het logo; komt pas als het laden wat langer duurt. */
function LoadingBar() {
  const show = useRef(new Animated.Value(0)).current;
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(show, { toValue: 1, duration: 300, delay: 350, useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [show, v]);
  return (
    <Animated.View accessibilityLabel="Laden" style={{ width: BAR, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.18)', opacity: show }}>
      <Animated.View style={{ width: BAR * 0.45, height: 3, borderRadius: 2, backgroundColor: '#FDF8EC', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-BAR * 0.45, BAR] }) }] }} />
    </Animated.View>
  );
}
