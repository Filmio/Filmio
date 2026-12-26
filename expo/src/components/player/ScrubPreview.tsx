import { Image } from 'expo-image';
import type { SharedRefType } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { ButtonGlass } from '@/components/ui';

/** Beeld uit de film: een adres of een plaatje dat de speler zelf vasthoudt */
export type Still = string | SharedRefType<'image'>;
export type LoadStill = (seconds: number) => Promise<Still | undefined>;

/** Per zoveel seconden één beeld */
const STEP = 10;
const KEEP = 150;
/** Verder weg dan dit (s) klopt het vorige beeld niet meer */
const FAR = 90;
/** Is er nog geen beeld, dan zo vaak opnieuw vragen zolang je vinger blijft liggen, met zoveel ms ertussen */
const TRIES = 4;
const AGAIN = 900;

/**
 * Haalt tijdens het slepen beelden op. Er loopt steeds maar één verzoek; daarna komt meteen de plek waar je vinger dán is.
 * source verandert per film of aflevering.
 */
export function useStill(load: LoadStill | undefined, source: string, seconds: number | undefined) {
  const cache = useRef(new Map<number, Still>());
  const [shown, setShown] = useState<{ at: number; still: Still }>();
  const wanted = useRef<number>(undefined);
  const busy = useRef(false);
  const latest = useRef({ load, source });
  latest.current = { load, source };
  useEffect(() => { cache.current.clear(); setShown(undefined); }, [source]);
  const at = seconds === undefined ? undefined : Math.round(seconds / STEP) * STEP;
  useEffect(() => {
    wanted.current = at;
    if (at === undefined) { setShown(undefined); return; }
    const next = async () => {
      if (busy.current) return;
      busy.current = true;
      let tried: number | undefined;
      let tries = 0;
      while (wanted.current !== undefined && wanted.current !== tried && latest.current.load) {
        const now: number = wanted.current;
        tried = now;
        const from = latest.current.source;
        const known = cache.current.get(now);
        const still = known ?? await latest.current.load(now).catch(() => undefined);
        if (from !== latest.current.source) break;
        if (!still) {
          // De speler had het even te druk of moet het beeld nog ophalen
          if (wanted.current === now && ++tries < TRIES) { await new Promise((go) => setTimeout(go, AGAIN)); tried = undefined; } else tries = 0;
          continue;
        }
        tries = 0;
        if (!known) {
          cache.current.set(now, still);
          if (cache.current.size > KEEP) cache.current.delete(cache.current.keys().next().value!);
        }
        if (wanted.current !== undefined) setShown({ at: now, still });
      }
      busy.current = false;
    };
    next().catch(() => { busy.current = false; });
  }, [at]);
  return at !== undefined && shown && Math.abs(shown.at - at) <= FAR ? shown.still : undefined;
}

const PREVIEW_WIDTH = 200;

/** Boven de tijdbalk tijdens het slepen: het beeld van dat moment in een glazen rand, met de tijd erin. Zonder beeld alleen de tijd. */
export function ScrubPreview({ still, time, chapter }: { still?: Still; time: string; /** Naam van het hoofdstuk */ chapter?: string }) {
  const [ratio, setRatio] = useState(16 / 9);
  const label = (
    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'], maxWidth: PREVIEW_WIDTH - 40 }}>{chapter ? `${chapter} · ${time}` : time}</Text>
  );
  if (!still) return <ButtonGlass style={{ height: 32, paddingHorizontal: 14, justifyContent: 'center' }}><View style={[StyleSheet.absoluteFill, styles.shade]} />{label}</ButtonGlass>;
  return (
    <ButtonGlass radius={22} style={{ width: PREVIEW_WIDTH, padding: 4 }}>
      <View style={{ height: (PREVIEW_WIDTH - 8) / ratio, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'flex-end' }}>
        <Image source={still} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={({ source }) => { if (source.width && source.height) setRatio(Math.max(1.2, Math.min(2.4, source.width / source.height))); }} />
        <View style={{ height: 25, borderRadius: 13, paddingHorizontal: 11, marginBottom: 7, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.34)' }}>{label}</View>
      </View>
    </ButtonGlass>
  );
}
const styles = StyleSheet.create({ shade: { backgroundColor: 'rgba(0,0,0,0.2)' } });
