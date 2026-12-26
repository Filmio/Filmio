import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Blank, Breathe } from '@/components/Breathe';
import { Loader } from '@/components/Loader';
import { Bouncy, FadeIn } from '@/components/motion';
import { type InfoHandle, InfoWindow } from '@/components/SourceInfo';
import { Theme } from '@/components/theme';
import { ButtonGlass, type MenuAnchor } from '@/components/ui';
import { probeFile } from '@/lib/probe';
import { isPad, useRoom } from '@/lib/pad';
import { distinct, formatSize, rememberSource, type SourceOption, type SourceRequest, sortSources, soundLabels, techFromName, useSourcePrefs } from '@/lib/sources';
import type { StreamTech } from '@/lib/types';
import { unstash } from '@/lib/utils';

/** "Kies bron": het beeld van de aflevering of de poster van de film groot bovenaan met de eerste bron, de andere eronder. */
export default function SourcePickerScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const req = unstash<SourceRequest>(key);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { wide } = useRoom();
  const prefs = useSourcePrefs();
  const [tech, setTech] = useState<Record<string, StreamTech | undefined>>({});
  /** Van welke bronnen alles is opgehaald */
  const [checked, setChecked] = useState<Record<string, true>>({});
  /** Het venster dat uit een infoknopje komt */
  const info = useRef<InfoHandle>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const root = useRef<any>(null);
  const [picture, setPicture] = useState(req?.imageURL);
  const [noLogo, setNoLogo] = useState(false);

  useEffect(() => {
    let alive = true;
    req?.loadImage?.().then((url) => { if (alive && url) setPicture(url); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const [options, setOptions] = useState(req?.options ?? []);
  const optionsNow = useRef(options);
  /** Er wordt nog gezocht op een server; wat gevonden wordt, komt er vanzelf bij */
  const [searching, setSearching] = useState(!!req?.later);

  // Eerst wat de server weet, daarna de rest (talen, ondertitels) uit het begin van het bestand zelf. Eén voor één,
  // en stoppen zodra je kiest: de meeste aanbieders staan maar één verbinding tegelijk toe.
  const probing = useRef<AbortController>(undefined);
  useEffect(() => {
    const control = new AbortController();
    probing.current = control;
    // Pas beginnen als de pagina rustig openstaat: alles tegelijk maakte het openen haperig
    const settled = new Promise((done) => setTimeout(done, 450));
    // Als overgang: een tik gaat altijd voor het bijwerken van gegevens
    const add = (id: string, t?: StreamTech) => { if (t && !control.signal.aborted) startTransition(() => setTech((prev) => ({ ...prev, [id]: { ...prev[id], ...clean(t) } }))); };
    const known = new Map<string, StreamTech>();
    const seen = new Set<string>();
    const looked = new Set<string>();
    /** Wat de server al vertelde meteen tonen */
    const welcome = async (list: SourceOption[]) => {
      const fresh = list.filter((o) => !seen.has(o.id));
      fresh.forEach((o) => seen.add(o.id));
      const [first] = await Promise.all([Promise.all(fresh.map(async (o) => [o.id, clean(o.tech ?? await o.loadTech?.().catch(() => undefined))] as const)), settled]);
      if (control.signal.aborted) return;
      first.forEach(([id, t]) => known.set(id, t));
      setTech((prev) => ({ ...Object.fromEntries(first), ...prev }));
      setChecked((c) => ({ ...c, ...Object.fromEntries(fresh.filter((o) => o.known).map((o) => [o.id, true as const])) }));
      probe();
    };
    let running = false;
    const probe = async () => {
      if (running) return;
      running = true;
      while (!control.signal.aborted) {
        // De bron die bovenaan staat eerst, want daar kijk je als eerste naar
        const o = sortSources(optionsNow.current.filter((x) => known.has(x.id) && !looked.has(x.id)).map((x) => ({ ...x, tech: known.get(x.id) })))[0];
        if (!o) break;
        looked.add(o.id);
        if (o.url) {
          // Een trage server mag de rest niet ophouden: na een poos tonen we wat er wel bekend is
          const one = new AbortController();
          const stop = () => one.abort();
          const timer = setTimeout(stop, 10_000);
          control.signal.addEventListener('abort', stop);
          await probeFile(o.id, o.url, one.signal).then((t) => add(o.id, t)).catch(() => {});
          clearTimeout(timer);
          control.signal.removeEventListener('abort', stop);
        }
        if (!control.signal.aborted) startTransition(() => setChecked((c) => ({ ...c, [o.id]: true })));
      }
      running = false;
    };
    const show = (list: SourceOption[]) => { optionsNow.current = list; setOptions(list); welcome(list); };
    welcome(optionsNow.current);
    req?.later?.((from, list) => {
      if (!control.signal.aborted) show(distinct([...optionsNow.current.filter((o) => o.from !== from), ...list.map((o) => ({ ...o, from }))]));
    }).catch(() => {}).finally(() => { if (!control.signal.aborted) setSearching(false); });
    return () => control.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Blijkt later dat een andere bron voor moet, dan schuift die naar boven. De volgorde komt uit Instellingen → Speler
  const sorted = useMemo(
    () => sortSources(options.map((o) => ({ ...o, tech: { ...clean(o.tech), ...tech[o.id] } })), prefs),
    [options, tech, prefs],
  );
  const [best, ...others] = sorted;

  const gone = useRef(false);
  const leave = (then: () => void) => {
    if (gone.current) return;
    gone.current = true;
    probing.current?.abort();
    router.back();
    // Pas openen als dit venster helemaal weg is
    setTimeout(then, 430);
  };
  const choose = (o: SourceOption) => leave(() => { if (req) rememberSource(req.key, o); o.play(); });
  useEffect(() => { if (!req) router.back(); }, [req]);
  // Klaar met zoeken: met maar één bron valt er niets te kiezen, en zonder bron zegt de app dat
  useEffect(() => {
    if (!req?.later || searching) return;
    if (options.length === 1) choose(options[0]); else if (!options.length) leave(() => req.none?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searching]);
  if (!req || (!best && !searching)) return null;

  const show = (id: string) => (anchor: MenuAnchor) => root.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
    info.current?.open({ id, anchor: { ...anchor, x: anchor.x - x, y: anchor.y - y }, page: { width: w, height: h } });
    Haptics.selectionAsync().catch(() => {});
  });

  const episode = (best?.episode ?? req.episode)?.match(/S(\d+): E(\d+)/);
  // Achter het jaar of de aflevering: uit welke playlist de bovenste bron komt
  const under = [episode ? `Seizoen ${episode[1]}, aflevering ${episode[2]}` : req.year, best?.playlistName].filter(Boolean).join('  ·  ');
  // Een poster staat rechtop en mag dus hoger zijn dan het liggende beeld van een aflevering
  const tall = Math.round(Math.min(width, 560) * (req.wide ? 1.02 : 1.28));
  const large = picture && sharp(picture);
  const logo = noLogo ? undefined : req.logoURL;
  const head = (logo ? 104 : 46) + (under ? 28 : 4);
  const facts = best ? factsOf(best) : [];

  const top = (
    <>
      <View style={{ height: head, justifyContent: 'flex-end', alignItems: 'center' }}>
        {logo ? <Image source={logo} onError={() => setNoLogo(true)} accessibilityLabel={req.title} style={{ width: Math.min(300, width - 80), height: 96 }} contentFit="contain" contentPosition="bottom" transition={200} />
          : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: '#fff', fontSize: 30, fontWeight: '800', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 10 }}>{req.title}</Text>}
        {under ? <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 15, marginTop: logo ? 8 : 4 }}>{under}</Text> : null}
      </View>
      {best ? <>
      {/* Vaste hoogte: de gegevens komen soms iets later binnen */}
      <View style={{ height: 44, marginVertical: 18, flexDirection: 'row' }}>
        {checked[best.id] ? (
          <FadeIn key={best.id} distance={5} style={{ flex: 1, flexDirection: 'row' }}>
          {facts.map(([value, label], i) => (
            <View key={label} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderLeftWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: 'rgba(255,255,255,0.35)' }}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#fff', fontSize: 19, fontWeight: '800' }}>{value}</Text>
              <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.62)', fontSize: 12, marginTop: 2 }}>{label}</Text>
            </View>
          ))}
          </FadeIn>
        ) : [52, 62, 40, 46].map((w, i) => (
          // Ook hier: pas tekst als alles binnen is
          <View key={w} style={{ flex: 1, borderLeftWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: 'rgba(255,255,255,0.35)' }}>
            <Breathe turn={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 7 }}><Blank width={w} height={18} /><Blank width={36} height={10} /></Breathe>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 11 }}>
        <Bouncy onPress={() => choose(best)} accessibilityRole="button" accessibilityLabel={['Afspelen', `van ${best.playlistName}`, ...facts.map((f) => f.join(' '))].join(', ')} outerStyle={{ flex: 1 }}
          style={{ height: 54, borderRadius: 27, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
          <Ionicons name="play" size={20} color="#000" />
          <Text style={{ color: '#000', fontSize: 18, fontWeight: '700' }}>{req.resuming ? 'Hervatten' : 'Afspelen'}</Text>
        </Bouncy>
        <InfoButton size={54} onPress={show(best.id)} />
      </View>
      </> : <Loader size={34} style={{ marginTop: 46 }} />}
    </>
  );
  const more = best && (others.length || searching) ? (
    <View style={{ marginTop: wide ? 0 : 28 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 10 }}>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Andere bronnen</Text>
        {searching ? <Loader size={19} /> : null}
      </View>
      {others.map((o, i) => <SourceRow key={o.id} option={o} turn={i} busy={!checked[o.id]} onInfo={show(o.id)} onPress={() => choose(o)} />)}
    </View>
  ) : null;
  const closer = (
    <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Sluiten" style={{ position: 'absolute', left: isPad ? Theme.pad : 18, top: isPad ? insets.top + 4 : 18 }}>
      <ButtonGlass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={24} color="#fff" /></ButtonGlass>
    </Pressable>
  );
  const scene = (
    <Image source={large} placeholder={large === picture ? undefined : picture} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={req.wide ? 'center' : 'top'} transition={250} />
  );

  // iPad: links het beeld met de beste bron, rechts de andere bronnen
  if (wide) {
    return (
      <View ref={root} collapsable={false} style={{ flex: 1, flexDirection: 'row', backgroundColor: Theme.background }}>
        <View style={{ flex: 1.25, justifyContent: 'flex-end' }}>
          <View style={StyleSheet.absoluteFill}>{scene}</View>
          <LinearGradient colors={['transparent', `${Theme.background}B3`, Theme.background]} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' }} />
          {more ? <LinearGradient colors={['transparent', Theme.background]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: '34%' }} /> : null}
          <FadeIn distance={14} style={{ width: '100%', maxWidth: 500, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 20) + 24 }}>{top}</FadeIn>
        </View>
        {more ? <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 64, paddingBottom: insets.bottom + 40, paddingRight: Theme.pad, paddingLeft: 12 }}><FadeIn distance={14}>{more}</FadeIn></ScrollView> : null}
        {closer}
        <InfoWindow ref={info} sources={sorted} checked={checked} />
      </View>
    );
  }

  return (
    <View ref={root} collapsable={false} style={{ flex: 1, backgroundColor: Theme.background }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View style={{ height: tall }}>
          {scene}
          <LinearGradient colors={['transparent', `${Theme.background}B3`, Theme.background]} locations={[0, 0.55, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: tall * 0.62 }} />
        </View>
        <FadeIn distance={14} style={{ marginTop: -(head + 84), paddingHorizontal: 18, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
          {top}
          {more}
        </FadeIn>
      </ScrollView>
      {closer}
      <InfoWindow ref={info} sources={sorted} checked={checked} />
    </View>
  );
}

const clean = (t?: StreamTech) => Object.fromEntries(Object.entries(t ?? {}).filter(([, v]) => v !== undefined)) as StreamTech;
/** Beeld van TMDB in een maat die scherp is over de hele breedte. */
const sharp = (url: string) => url.replace(/(image\.tmdb\.org\/t\/p\/)w\d+\//, '$1w1280/');

/** Alles wat we van een bron weten: uit de naam, aangevuld met wat de server en het bestand zelf vertellen. */
function details(option: SourceOption) {
  const named = techFromName(option.rawName);
  const t: StreamTech = { ...clean(named), ...clean(option.tech) };
  // HDR10+ en Dolby Vision staan soms alleen in de naam: het bestand zelf noemt dan alleen de basis, HDR10
  if (t.hdr === 'HDR10' && (named.hdr === 'HDR10+' || named.hdr === 'Dolby Vision')) t.hdr = named.hdr;
  return { t, size: formatSize(t.sizeBytes), sound: soundLabels(t.audio, option.rawName).map((x) => x.replace(/^Dolby /, '')) };
}

/** Beeld, kleur, geluid en grootte als waarde met een woord eronder. Wat we niet weten, blijft weg. */
function factsOf(option: SourceOption): [string, string][] {
  const { t, size, sound } = details(option);
  // "Atmos" en "7.1" apart, of samen als "AAC 2.0"
  const [name, layout] = sound.length > 1 ? sound : /^\d\.\d$/.test(sound[0] ?? '') ? [undefined, sound[0]] : sound[0]?.match(/^(.*) (\d\.\d)$/)?.slice(1) ?? [sound[0]];
  return [
    [t.resolution, 'Beeld'],
    t.hdr === 'Dolby Vision' ? ['Vision', 'Dolby'] : [t.hdr, 'Kleur'],
    layout ? [layout, name ?? 'Geluid'] : [name, 'Geluid'],
    [size?.split(' ')[0], size?.split(' ')[1] ?? ''],
  ].filter((f): f is [string, string] => !!f[0]);
}

function InfoButton({ size, onPress }: { size: number; onPress(anchor: MenuAnchor): void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const big = size > 50;
  const press = () => ref.current?.measureInWindow((x: number, y: number, width: number, height: number) => onPress({ x, y, width, height }));
  return (
    <Pressable ref={ref} onPress={press} accessibilityRole="button" accessibilityLabel="Informatie over deze bron" style={({ pressed }) => ({ width: size, height: size, opacity: pressed ? 0.6 : 1 })}>
      {big ? <ButtonGlass style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="information" size={28} color="#fff" /></ButtonGlass>
        : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="information-circle-outline" size={27} color="rgba(255,255,255,0.75)" /></View>}
    </Pressable>
  );
}

function SourceRow({ option, turn, busy, onInfo, onPress }: { option: SourceOption; turn: number; /** De gegevens worden nog opgehaald */ busy: boolean; onInfo(anchor: MenuAnchor): void; onPress(): void }) {
  const { t, size, sound } = details(option);
  const line = [t.hdr === 'SDR' ? undefined : t.hdr, sound.join(' ') || undefined, size].filter(Boolean).join('  ·  ');
  // De hele regel blijft leeg tot alles binnen is: anders verspringt de tekst als er nog iets bij komt
  const waited = useRef(busy);
  const shown = (node: ReactNode) => (waited.current ? <FadeIn distance={5}>{node}</FadeIn> : node);
  const text = <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: 'rgba(255,255,255,0.68)', fontSize: 15 }}>{line}</Text>;
  return (
    <View style={{ height: 62, flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.2)' }}>
      {/* Afspelen kan altijd, ook als de gegevens er nog niet zijn */}
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ busy }} accessibilityLabel={['Deze bron afspelen', `van ${option.playlistName}`, t.resolution, busy ? 'gegevens worden opgehaald' : line].filter(Boolean).join(', ')} style={({ pressed }) => ({ flex: 1, height: 62, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 60 }}>
          {busy ? <Breathe turn={turn}><Blank width={46} height={18} /></Breathe>
            : shown(t.resolution ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{t.resolution}</Text> : <Ionicons name="film-outline" size={22} color="rgba(255,255,255,0.75)" />)}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          {busy ? <Breathe turn={turn}><Blank width={[178, 150, 128][turn % 3]} height={16} /></Breathe> : line ? shown(text) : null}
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 13.5, fontWeight: '600' }}>{option.playlistName}</Text>
        </View>
      </Pressable>
      {busy ? (
        <Breathe turn={turn} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingRight: 2, pointerEvents: 'none' }}><Blank width={27} height={27} /><Blank width={31} height={31} /></Breathe>
      ) : (
        <>
          <InfoButton size={44} onPress={onInfo} />
          <Pressable onPress={onPress} accessible={false} style={({ pressed }) => ({ height: 62, paddingLeft: 3, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Ionicons name="play-circle" size={33} color="#fff" /></Pressable>
        </>
      )}
    </View>
  );
}
