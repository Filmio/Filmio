import Ionicons from '@expo/vector-icons/Ionicons';
import { useEventListener } from 'expo';
import * as Haptics from 'expo-haptics';
import { usePathname } from 'expo-router';
import { type VideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Loader } from '@/components/Loader';
import { reduceMotion } from '@/components/motion';
import { castBarShown } from '@/components/player/CastBar';
import { useCast } from '@/lib/cast';
import { closeMini, onEndFloating, useMini } from '@/lib/miniPlayer';
import { play } from '@/lib/player';
import { usePlayerPrefs } from '@/lib/playerSession';
import { NativeSurface } from './NativeSurface';

/** Zo vaak proberen we een weggevallen zender opnieuw */
const RETRIES = [600, 2000, 5000];
const MARGIN = 12;

/** Het beeld van de speler die uit het grote scherm is meegekomen. */
function AppleMini({ player, url, onFloating, onRestore }: { player: VideoPlayer; url: string; onFloating(on: boolean): void; onRestore(): void }) {
  // Meteen door naar het venster van de iPhone: dat blijft ook buiten de app staan. Lukt dat niet, dan blijft ons eigen venster
  const view = useRef<VideoView>(null);
  const floating = useRef(false);
  useEffect(() => {
    const begin = () => { if (!floating.current) view.current?.startPictureInPicture().catch(() => {}); };
    const timers = [350, 1200, 2600].map((ms) => setTimeout(begin, ms));
    return () => { timers.forEach(clearTimeout); onEndFloating(undefined); };
  }, []);
  const started = () => {
    floating.current = true;
    onFloating(true);
    onEndFloating(() => { floating.current = false; view.current?.stopPictureInPicture().catch(() => {}); });
  };
  const stopped = () => {
    // Zelf gesloten omdat er iets in het groot speelt
    if (!floating.current) return;
    floating.current = false;
    onEndFloating(undefined);
    // Met het kruisje zet de iPhone de zender stil; met "terug naar de app" loopt hij door
    setTimeout(() => { if (player.playing) onRestore(); else closeMini(); }, 250);
  };
  const tries = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const again = () => {
    const wait = RETRIES[tries.current++];
    if (wait === undefined) { closeMini(); return; }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { player.replaceAsync(url).then(() => player.play()).catch(again); }, wait);
  };
  useEventListener(player, 'statusChange', ({ status }) => { if (status === 'error') again(); });
  useEventListener(player, 'playToEnd', again);
  useEventListener(player, 'timeUpdate', () => { if (player.playing) tries.current = 0; });
  // Ga je naar je beginscherm, dan speelt de zender daar in het venster van de iPhone verder
  return <VideoView ref={view} player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} allowsPictureInPicture startsPictureInPictureAutomatically onPictureInPictureStart={started} onPictureInPictureStop={stopped} />;
}

/** Klein venster met de zender, boven de rest van de app: versleep het naar een hoek, tik erop voor het grote scherm. */
export function MiniPlayer() {
  const mini = useMini();
  const path = usePathname();
  if (!mini) return null;
  return <Window key={mini.request.itemID} covered={path.startsWith('/player')} />;
}

function Window({ covered }: { /** Er speelt iets in het grote scherm */ covered: boolean }) {
  const mini = useMini();
  const prefs = usePlayerPrefs();
  const insets = useSafeAreaInsets();
  const cast = useCast();
  const screen = useWindowDimensions();
  const [busy, setBusy] = useState(!mini?.player);
  /** De zender speelt in het venster van de iPhone zelf; het onze blijft onzichtbaar bestaan */
  const [floating, setFloating] = useState(false);
  const width = Math.min(230, screen.width * 0.54);
  const height = (width * 9) / 16;
  const bounds = {
    left: insets.left + MARGIN, right: screen.width - insets.right - MARGIN - width,
    top: insets.top + 58, bottom: screen.height - insets.bottom - height - (castBarShown(cast) ? 142 : 72),
  };
  const [corner, setCorner] = useState({ right: true, bottom: true });
  const at = useRef(new Animated.ValueXY({ x: bounds.right, y: bounds.bottom })).current;
  const home = { x: corner.right ? bounds.right : bounds.left, y: corner.bottom ? bounds.bottom : bounds.top };
  const latest = useRef({ bounds, home });
  latest.current = { bounds, home };
  // De telefoon verplaatst het venster zelf; de app hoeft er niets voor te tekenen
  const settle = (to: { x: number; y: number }, velocity = { x: 0, y: 0 }) => Animated.spring(at, { toValue: to, velocity, useNativeDriver: true, speed: 16, bounciness: 4 }).start();
  useEffect(() => { settle(home); }, [home.x, home.y]); // eslint-disable-line react-hooks/exhaustive-deps

  // Komt klein uit het grote scherm
  const shown = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current;
  useEffect(() => { Animated.spring(shown, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 4 }).start(); }, [shown]);

  const start = useRef({ x: 0, y: 0 });
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.hypot(g.dx, g.dy) > 6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = latest.current.home; Haptics.selectionAsync().catch(() => {}); },
    onPanResponderMove: (_, g) => at.setValue({ x: start.current.x + g.dx, y: start.current.y + g.dy }),
    onPanResponderRelease: (_, g) => {
      const { bounds: b } = latest.current;
      // Ook een korte veeg telt: waar komt het venster terecht als het doorglijdt?
      const x = start.current.x + g.dx + g.vx * 160;
      const y = start.current.y + g.dy + g.vy * 160;
      const right = x > (b.left + b.right) / 2;
      const bottom = y > (b.top + b.bottom) / 2;
      setCorner({ right, bottom });
      settle({ x: right ? b.right : b.left, y: bottom ? b.bottom : b.top }, { x: g.vx * 1000, y: g.vy * 1000 });
    },
    onPanResponderTerminate: () => settle(latest.current.home),
  })).current;

  // Andere spelers kunnen niet verhuizen en openen de zender opnieuw; de aanbieder moet de vorige verbinding eerst loslaten
  const [mayOpen, setMayOpen] = useState(!!mini?.player);
  useEffect(() => { const t = setTimeout(() => setMayOpen(true), 400); return () => clearTimeout(t); }, []);
  if (!mini) return null;
  const { request, player, engine, volume } = mini;
  const hidden = floating || covered;
  return (
    <View pointerEvents={hidden ? 'none' : 'box-none'} style={[StyleSheet.absoluteFill, { opacity: hidden ? 0 : 1 }]}>
    <Animated.View {...pan.panHandlers} style={{
      position: 'absolute', left: 0, top: 0, width, height, borderRadius: 16, backgroundColor: '#000', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
      opacity: shown, transform: [...at.getTranslateTransform(), { scale: shown.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }],
    }}>
      <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' }}>
        {player ? <AppleMini player={player} url={request.url} onFloating={setFloating} onRestore={() => play(request)} />
          : mayOpen && engine !== 'apple' ? <NativeSurface engine={engine} url={request.url} title={request.title} live startAt={0} startVolume={volume} aspect="contain" prefs={prefs} onStatus={(s) => { if (s === 'error') closeMini(); else setBusy(s === 'loading'); }} onEnd={closeMini} /> : null}
        {busy ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Loader size={34} /></View> : null}
        <Pressable style={StyleSheet.absoluteFill} onPress={() => play(request)} accessibilityRole="button" accessibilityLabel={`${request.title}, groot openen`} />
        <Pressable onPress={closeMini} hitSlop={8} accessibilityRole="button" accessibilityLabel="Kleine speler sluiten" style={{ position: 'absolute', right: 7, top: 7, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <Ionicons name="close" size={19} color="#fff" />
        </Pressable>
      </View>
    </Animated.View>
    </View>
  );
}
