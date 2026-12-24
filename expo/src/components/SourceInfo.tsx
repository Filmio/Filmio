import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { languageName, usePrefs } from '@/lib/prefs';
import type { StreamTech } from '@/lib/types';
import { reduceMotion } from './motion';
import { Glass, type MenuAnchor } from './ui';

const WIDTH = 304;
const ROW = 44;
const PAD = 8;

interface Row { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; has?: boolean; /** Wat er wel is als jouw taal ontbreekt */ instead?: string }

/** Zit de taal uit de instellingen erin? Zonder voorkeur, of als we het niet zeker weten, staat er alleen wat we vonden. */
function language(icon: Row['icon'], label: string, code: string, found: string[] | undefined, sure: boolean | undefined): Row | undefined {
  const wanted = languageName(code);
  const list = found?.join(', ');
  if (!wanted) return list ? { icon, label, value: list } : undefined;
  if (found?.includes(wanted)) return { icon, label, value: wanted, has: true };
  if (!sure) return list ? { icon, label, value: list } : undefined;
  return { icon, label, value: wanted, has: false, instead: list };
}

/** Glazen venster dat uit het infoknopje groeit, met de talen en gegevens van een bron. Het knopje zelf blijft gewoon staan. */
export function InfoWindow({ anchor, tech: t, busy, onClose }: { anchor: MenuAnchor; tech: StreamTech; busy: boolean; onClose(): void }) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { audioLang, subtitleLang } = usePrefs();
  const bits = t.sizeBytes && t.duration && t.duration > 60 ? (t.sizeBytes * 8) / t.duration / 1e6 : 0;
  const minutes = t.duration ? Math.round(t.duration / 60) : 0;
  const plain = (icon: Row['icon'], label: string, value: string | false | undefined): Row | undefined => (value ? { icon, label, value } : undefined);
  const rows = [
    language('volume-high', 'Geluid', audioLang, t.audioLanguages, t.sure?.audio),
    language('chatbubble-ellipses', 'Ondertiteling', subtitleLang, t.subtitles, t.sure?.subtitles),
    plain('film-outline', 'Beeld', [t.videoCodec, t.fps ? `${t.fps} fps` : undefined].filter(Boolean).join(', ')),
    plain('speedometer-outline', 'Snelheid', bits > 0 && `${bits < 10 ? bits.toFixed(1).replace('.', ',') : Math.round(bits)} Mbps`),
    plain('time-outline', 'Duur', minutes > 0 && (minutes >= 60 ? `${Math.floor(minutes / 60)} u ${minutes % 60} min` : `${minutes} min`)),
  ].filter((r): r is Row => !!r);
  const note = busy ? 'Gegevens ophalen' : rows.length ? undefined : 'Geen informatie bekend';
  const full = PAD * 2 + rows.length * ROW + rows.filter((r) => r.instead).length * 18 + (note ? ROW : 0);

  const width = Math.min(WIDTH, screenW - 36);
  const right = anchor.x + anchor.width;
  const left = Math.max(18, right - width);
  const up = anchor.y - full - 10 > insets.top + 8 || anchor.y > screenH / 2;

  const v = useRef(new Animated.Value(0)).current;
  const size = useRef(new Animated.Value(full)).current;
  const closing = useRef(false);
  // Komen er nog gegevens bij, dan groeit het venster rustig mee
  useEffect(() => { Animated.spring(size, { toValue: full, useNativeDriver: false, speed: 20, bounciness: 3 }).start(); }, [full, size]);
  // Breedte en hoogte veranderen echt mee, zodat het glas niet vervormt; dat kan alleen zonder native driver
  const grow = () => Animated.spring(v, { toValue: 1, useNativeDriver: false, speed: reduceMotion() ? 1000 : 17, bounciness: reduceMotion() ? 0 : 5 }).start();
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(v, { toValue: 0, duration: reduceMotion() ? 0 : 220, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: false }).start(onClose);
  };
  const between = (from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const height = Animated.add(between(anchor.height, 0), Animated.multiply(v, size));
  const edge = up ? { bottom: between(screenH - anchor.y - anchor.height, screenH - anchor.y + 10) } : { top: between(anchor.y, anchor.y + anchor.height + 10) };

  return (
    <Modal visible transparent animationType="none" onShow={grow} onRequestClose={close}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Sluiten" />
      <Animated.View style={{ position: 'absolute', left: between(anchor.x, left), width: between(anchor.width, width), height, ...edge }}>
        <Glass clear radius={27} style={{ flex: 1 }}>
          {/* Iets donkerder, zodat de tekst ook boven een licht beeld leesbaar blijft */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: v }]} />
          <Animated.View style={{ position: 'absolute', right: 0, top: 0, width, paddingVertical: PAD, paddingHorizontal: 17, opacity: v.interpolate({ inputRange: [0.35, 0.85], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
            {rows.map((r, i) => (
              <View key={r.label} accessible accessibilityLabel={`${r.label}: ${r.has === false ? `geen ${r.value}${r.instead ? `, wel ${r.instead}` : ''}` : r.value}`}
                style={{ height: ROW + (r.instead ? 18 : 0), flexDirection: 'row', alignItems: 'center', gap: 11, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: 'rgba(255,255,255,0.22)' }}>
                <Ionicons name={r.icon} size={18} color="rgba(255,255,255,0.7)" />
                <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 15 }}>{r.label}</Text>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text numberOfLines={1} style={{ color: r.has === false ? 'rgba(255,255,255,0.5)' : '#fff', fontSize: 15, fontWeight: '600' }}>{r.value}</Text>
                  {r.instead ? <Text numberOfLines={1} style={{ color: '#fff', fontSize: 13, marginTop: 2 }}>{r.instead}</Text> : null}
                </View>
                {r.has === undefined ? null : <Ionicons name={r.has ? 'checkmark-circle' : 'close-circle'} size={20} color={r.has ? '#5FD38A' : 'rgba(255,255,255,0.5)'} />}
              </View>
            ))}
            {note ? (
              <View style={{ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {busy ? <ActivityIndicator color="rgba(255,255,255,0.8)" /> : null}
                <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 15 }}>{note}</Text>
              </View>
            ) : null}
          </Animated.View>
        </Glass>
      </Animated.View>
    </Modal>
  );
}
