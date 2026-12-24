import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { languageName, usePrefs } from '@/lib/prefs';
import type { SourceOption } from '@/lib/sources';
import type { StreamTech } from '@/lib/types';
import { PopIn, reduceMotion } from './motion';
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

interface Place { id: string; /** Het knopje, gemeten vanaf de pagina zelf: die ligt als kaart lager dan de bovenkant van het scherm */ anchor: MenuAnchor; page: { width: number; height: number } }
export interface InfoHandle { open(place: Place): void }

/** Venster met de gegevens van een bron. Openen gaat via de ref, zodat de pagina eronder niet opnieuw getekend hoeft te worden. */
export const InfoWindow = memo(function InfoWindow({ ref, sources, checked }: { ref: Ref<InfoHandle>; sources: SourceOption[]; /** Van welke bronnen alles is opgehaald */ checked: Record<string, true> }) {
  const [place, setPlace] = useState<Place>();
  useImperativeHandle(ref, () => ({ open: setPlace }), []);
  const source = place && sources.find((o) => o.id === place.id);
  return source ? <Panel anchor={place.anchor} page={place.page} tech={source.tech ?? {}} busy={!checked[source.id]} onClose={() => setPlace(undefined)} /> : null;
});

/** Glazen venster bij het infoknopje, dat op dezelfde manier openveert als de keuzemenu's. Het knopje zelf blijft gewoon staan. */
function Panel({ anchor, page, tech: t, busy, onClose }: { anchor: MenuAnchor; page: Place['page']; tech: StreamTech; busy: boolean; onClose(): void }) {
  const { audioLang, subtitleLang } = usePrefs();
  const bits = t.sizeBytes && t.duration && t.duration > 60 ? (t.sizeBytes * 8) / t.duration / 1e6 : 0;
  const minutes = t.duration ? Math.round(t.duration / 60) : 0;
  const plain = (icon: Row['icon'], label: string, value: string | false | undefined): Row | undefined => (value ? { icon, label, value } : undefined);
  // Pas tonen als alles binnen is, dan verspringt er niets
  const rows = busy ? [] : [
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
  const left = Math.max(18, right - width);
  // Hangt vlak boven het knopje. Om een klein icoon zit al ruimte, dus daar hoeft minder bij
  const gap = anchor.height > 50 ? 10 : 2;
  // Alleen helemaal bovenaan de pagina is er geen plaats: dan eronder
  const up = anchor.y - full - gap > 8;

  // Komen de gegevens binnen terwijl het openstaat, dan groeit het venster rustig mee
  const size = useRef(new Animated.Value(full)).current;
  const before = useRef(full);
  useEffect(() => {
    if (before.current === full) return;
    before.current = full;
    Animated.timing(size, { toValue: full, duration: reduceMotion() ? 0 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [full, size]);
  const edge = up ? { bottom: page.height - anchor.y + gap } : { top: anchor.y + anchor.height + gap };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Informatie sluiten" />
      <PopIn origin={`${Math.round(anchor.x + anchor.width / 2 - left)}px ${up ? '100%' : '0%'}`} style={{ position: 'absolute', left, width, ...edge }}>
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
      </PopIn>
    </View>
  );
}
