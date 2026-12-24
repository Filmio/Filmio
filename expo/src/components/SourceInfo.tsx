import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { languageName, usePrefs } from '@/lib/prefs';
import type { SourceOption } from '@/lib/sources';
import type { StreamTech } from '@/lib/types';
import { reduceMotion } from './motion';
import { Glass, type MenuAnchor } from './ui';

const WIDTH = 304;
const ROW = 44;
const PAD = 8;
/** Ruimte tussen het knopje en het venster */
const GAP = 10;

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

interface Place { id: string; anchor: MenuAnchor; /** Maat van de pagina waar het op ligt */ page: { width: number; height: number } }
export interface InfoHandle { open(place: Place): void }
/** Ver buiten beeld: zo staat het venster met glas en al klaar, en hoeft het bij een tik alleen nog tevoorschijn te komen */
const AWAY: Place = { id: '', anchor: { x: -4000, y: 0, width: 44, height: 44 }, page: { width: WIDTH + 36, height: 700 } };

/**
 * Glazen venster dat uit het infoknopje groeit, met de talen en gegevens van een bron. Het knopje zelf blijft gewoon staan.
 * Openen gaat via de ref, zodat de pagina eronder niet opnieuw getekend hoeft te worden.
 */
export const InfoWindow = memo(function InfoWindow({ ref, sources, checked }: { ref: Ref<InfoHandle>; sources: SourceOption[]; /** Van welke bronnen alles is opgehaald */ checked: Record<string, true> }) {
  const [place, setPlace] = useState<Place>();
  useImperativeHandle(ref, () => ({ open: setPlace }), []);
  const { anchor, page } = place ?? AWAY;
  const source = sources.find((o) => o.id === place?.id) ?? sources[0];
  const t: StreamTech = source?.tech ?? {};
  const busy = !!source && !checked[source.id];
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

  const width = Math.min(WIDTH, page.width - 36);
  const right = anchor.x + anchor.width;
  const left = place ? Math.max(18, right - width) : anchor.x;
  const up = anchor.y - full - GAP > 8 || anchor.y > page.height / 2;

  // Groeit vanuit het midden van het knopje. Alleen vergroten, want dat doet de telefoon zelf: dan blijft het vloeiend, ook als er
  // ondertussen gegevens binnenkomen. Geen doorzichtigheid, want daar kan het glas van iOS niet tegen
  const small = 0.1;
  const v = useRef(new Animated.Value(small)).current;
  const size = useRef(new Animated.Value(full)).current;
  const closing = useRef(false);
  // Voor het tekenen al op de juiste hoogte en klein in het knopje, dan meteen groeien
  useLayoutEffect(() => {
    if (!place) return;
    closing.current = false;
    size.setValue(full);
    v.setValue(reduceMotion() ? 1 : small);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(v, { toValue: small, duration: reduceMotion() ? 0 : 150, easing: Easing.bezier(0.4, 0, 0.7, 0.4), useNativeDriver: true }).start(() => setPlace(undefined));
  };
  // Komen er nog gegevens bij terwijl het openstaat, dan groeit het venster rustig mee
  const before = useRef({ full, place });
  useEffect(() => {
    const same = before.current.place === place;
    const changed = before.current.full !== full;
    before.current = { full, place };
    if (same && changed) Animated.spring(size, { toValue: full, useNativeDriver: false, speed: 20, bounciness: 0 }).start();
  }, [full, place, size]);
  const middle = GAP + anchor.height / 2;
  const edge = up ? { bottom: page.height - anchor.y + GAP } : { top: anchor.y + anchor.height + GAP };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={place ? 'auto' : 'none'} accessibilityViewIsModal={!!place} accessibilityElementsHidden={!place} importantForAccessibility={place ? 'yes' : 'no-hide-descendants'}>
      {place ? <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Informatie sluiten" /> : null}
      <Animated.View style={{ position: 'absolute', left, width, ...edge, transformOrigin: [anchor.x + anchor.width / 2 - left, up ? full + middle : -middle, 0], transform: [{ scale: v }] }}>
        <Animated.View style={{ height: size }}>
        <Glass clear radius={27} style={{ flex: 1 }}>
          {/* Iets donkerder, zodat de tekst ook boven een licht beeld leesbaar blijft */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingVertical: PAD, paddingHorizontal: 17 }}>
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
                {busy ? <Loader color="rgba(255,255,255,0.8)" /> : null}
                <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 15 }}>{note}</Text>
              </View>
            ) : null}
          </View>
        </Glass>
        </Animated.View>
      </Animated.View>
    </View>
  );
});
