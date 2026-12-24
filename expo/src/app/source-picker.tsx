import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, LayoutAnimation, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurredBackdrop } from '@/components/MediaHome';
import { Bouncy, FadeIn, reduceMotion } from '@/components/motion';
import { SettingsCard } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { Glass } from '@/components/ui';
import { probeFile } from '@/lib/probe';
import { formatSize, rememberSource, type SourceOption, type SourceRequest, sortSources, soundLabels, techFromName, useSourcePrefs } from '@/lib/sources';
import type { StreamTech } from '@/lib/types';
import { unstash } from '@/lib/utils';

/** "Kies bron" (ontwerp 1): de eerste bron groot bovenaan, de andere eronder. Alleen titel en iconen; tikken klapt de details open. */
export default function SourcePickerScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const req = unstash<SourceRequest>(key);
  const insets = useSafeAreaInsets();
  const prefs = useSourcePrefs();
  const [tech, setTech] = useState<Record<string, StreamTech | undefined>>({});
  /** Welke bron openstaat, en van welke bronnen alles is opgehaald */
  const [open, setOpen] = useState<string>();
  const [checked, setChecked] = useState<Record<string, true>>({});
  const toggle = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    if (!reduceMotion()) LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setOpen((cur) => (cur === id ? undefined : id));
  };

  // Eerst wat de server weet, daarna de rest (talen, ondertitels) uit het begin van het bestand zelf. Eén voor één,
  // en stoppen zodra je kiest: de meeste aanbieders staan maar één verbinding tegelijk toe.
  const probing = useRef<AbortController>(undefined);
  useEffect(() => {
    const control = new AbortController();
    probing.current = control;
    const add = (id: string, t?: StreamTech) => { if (t && !control.signal.aborted) setTech((prev) => ({ ...prev, [id]: { ...prev[id], ...clean(t) } })); };
    (async () => {
      const list = req?.options ?? [];
      await Promise.all(list.map(async (o) => add(o.id, o.tech ?? await o.loadTech?.().catch(() => undefined))));
      for (let i = 0; i < list.length && !control.signal.aborted; i++) {
        const o = list[i];
        if (o.url) await probeFile(o.id, o.url, control.signal).then((t) => add(o.id, t)).catch(() => {});
        if (!control.signal.aborted) setChecked((c) => ({ ...c, [o.id]: true }));
      }
    })();
    return () => control.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Blijkt later dat een andere bron voor moet, dan schuift die naar boven
  const { best, others, badge } = useMemo(() => {
    const all = (req?.options ?? []).map((o) => ({ ...o, tech: { ...clean(o.tech), ...tech[o.id] } }));
    // De volgorde uit Instellingen → Speler: de eerste staat groot bovenaan
    const [top, ...rest] = sortSources(all, prefs.sort);
    const t = top && details(top).t;
    const badge = all.length < 2 ? undefined : prefs.sort === 'quality' && t?.resolution ? 'Beste kwaliteit' : prefs.sort === 'size' && t?.sizeBytes ? 'Grootste bestand' : undefined;
    return { best: top, others: rest, badge };
  }, [req, tech, prefs.sort]);

  useEffect(() => { if (!req) router.back(); }, [req]);
  if (!req || !best) return null;

  const choose = (o: SourceOption) => {
    probing.current?.abort();
    rememberSource(req.key, o.id);
    router.back();
    // Pas openen als dit venster helemaal weg is
    setTimeout(() => o.play(), 500);
  };

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={req.backdropURL} heroHeight={700} />
      <View style={{ height: 70, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>Kies bron</Text>
        <Pressable onPress={() => router.back()} accessibilityLabel="Sluiten" style={{ position: 'absolute', left: 16 }}>
          <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={24} color="#fff" />
          </Glass>
        </Pressable>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: insets.bottom + 40, gap: 26, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <BestSource req={req} option={best} badge={badge} open={open === best.id} busy={!checked[best.id]} onToggle={() => toggle(best.id)} onPress={() => choose(best)} />
        {others.length ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, fontWeight: '600', paddingHorizontal: 18 }}>Andere bronnen</Text>
            <SettingsCard>
              {others.map((o, i) => <SourceRow key={o.id} option={o} title={titleOf(req, o)} last={i === others.length - 1} open={open === o.id} busy={!checked[o.id]} onToggle={() => toggle(o.id)} onPress={() => choose(o)} />)}
            </SettingsCard>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const clean = (t?: StreamTech) => Object.fromEntries(Object.entries(t ?? {}).filter(([, v]) => v !== undefined)) as StreamTech;
/** Alleen de titel, nooit de naam of map uit de playlist. */
const titleOf = (req: SourceRequest, o: SourceOption) => (o.episode ? `${req.title} · ${o.episode}` : req.year ? `${req.title} (${req.year})` : req.title);

/** Alles wat we van een bron weten: uit de naam, aangevuld met wat de server en het bestand zelf vertellen. */
function details(option: SourceOption) {
  const named = techFromName(option.rawName);
  const t: StreamTech = { ...clean(named), ...clean(option.tech) };
  // HDR10+ en Dolby Vision staan soms alleen in de naam: het bestand zelf noemt dan alleen de basis, HDR10
  if (t.hdr === 'HDR10' && (named.hdr === 'HDR10+' || named.hdr === 'Dolby Vision')) t.hdr = named.hdr;
  return { t, size: formatSize(t.sizeBytes) };
}

/** De beste bron, groot bovenaan met de achtergrond van de film. */
function BestSource({ req, option, badge, open, busy, onToggle, onPress }: { req: SourceRequest; option: SourceOption; badge?: string; open: boolean; busy: boolean; onToggle(): void; onPress(): void }) {
  const { t, size } = details(option);
  return (
    <FadeIn distance={14} style={{ borderRadius: 30, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }}>
      <View style={{ height: 190 }}>
        {req.backdropURL ? <Image source={req.backdropURL} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={250} /> : null}
        {badge ? (
          <View style={{ position: 'absolute', left: 16, top: 16, height: 28, borderRadius: 14, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#fff' }}>
            <Text style={{ color: '#000', fontSize: 13, fontWeight: '700' }}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 18, gap: 13 }}>
        <Text numberOfLines={2} style={{ color: '#fff', fontSize: 21, lineHeight: 26, fontWeight: '700' }}>{titleOf(req, option)}</Text>
        <Badges items={[t.resolution, t.hdr, ...soundLabels(t.audio, option.rawName), size]} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 3 }}>
          <Bouncy onPress={onPress} accessibilityRole="button" accessibilityLabel={`Afspelen met deze bron${t.resolution ? `, ${t.resolution}` : ''}`} outerStyle={{ flex: 1 }}
            style={{ height: 52, borderRadius: 26, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
            <Ionicons name="play" size={20} color="#000" />
            <Text style={{ color: '#000', fontSize: 18, fontWeight: '700' }}>{req.resuming ? 'Hervatten' : 'Afspelen'}</Text>
          </Bouncy>
          <Bouncy onPress={onToggle} accessibilityRole="button" accessibilityLabel={open ? 'Minder informatie' : 'Meer informatie'}
            style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: open ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)' }}>
            <Ionicons name={open ? 'chevron-up' : 'information-circle-outline'} size={open ? 24 : 27} color="#fff" />
          </Bouncy>
        </View>
        {open ? <Details option={option} busy={busy} /> : null}
      </View>
    </FadeIn>
  );
}

const BLOCK: Record<string, [big: string, small: string]> = { '8K': ['8K', 'Ultra HD'], '4K': ['4K', 'Ultra HD'], '1080p': ['1080', 'Full HD'], '720p': ['720', 'HD'] };

/** Alle gegevens van een bron onder elkaar. Wat we niet weten, blijft weg. */
function Details({ option, busy }: { option: SourceOption; busy: boolean }) {
  const { t } = details(option);
  const bits = t.sizeBytes && t.duration && t.duration > 60 ? (t.sizeBytes * 8) / t.duration / 1e6 : 0;
  const minutes = t.duration ? Math.round(t.duration / 60) : 0;
  const rows = [
    ['Talen', t.audioLanguages?.join(', ')],
    ['Ondertitels', t.subtitles?.join(', ')],
    ['Beeld', [t.videoCodec, t.fps ? `${t.fps} fps` : undefined].filter(Boolean).join(' · ')],
    ['Bitsnelheid', bits ? `${bits < 10 ? bits.toFixed(1).replace('.', ',') : Math.round(bits)} Mbps` : undefined],
    ['Duur', minutes ? (minutes >= 60 ? `${Math.floor(minutes / 60)} u ${minutes % 60} min` : `${minutes} min`) : undefined],
  ].filter((r): r is [string, string] => !!r[1]);
  return (
    <View style={{ gap: 11 }}>
      {rows.map(([label, value]) => (
        <View key={label} style={{ flexDirection: 'row', gap: 18 }}>
          <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 15 }}>{label}</Text>
          <Text style={{ flex: 1, color: '#fff', fontSize: 15, lineHeight: 20, textAlign: 'right' }}>{value}</Text>
        </View>
      ))}
      {busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><ActivityIndicator color="rgba(255,255,255,0.7)" /><Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14 }}>Gegevens ophalen</Text></View>
      ) : !rows.length ? <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14 }}>Geen extra informatie bekend.</Text> : null}
    </View>
  );
}

function SourceRow({ option, title, last, open, busy, onToggle, onPress }: { option: SourceOption; title: string; last: boolean; open: boolean; busy: boolean; onToggle(): void; onPress(): void }) {
  const { t, size } = details(option);
  const block = t.resolution ? BLOCK[t.resolution] ?? [t.resolution.replace(/p$/, ''), 'SD'] : undefined;
  return (
    <View style={{ backgroundColor: open ? 'rgba(255,255,255,0.06)' : 'transparent' }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={[title, t.resolution, t.hdr, ...soundLabels(t.audio, option.rawName), size].filter(Boolean).join(', ')} style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 15, paddingVertical: 13 }}>
        <View style={{ width: 62, height: 52, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.13)', alignItems: 'center', justifyContent: 'center' }}>
          {block ? (
            <>
              <Text style={{ color: '#fff', fontSize: 18, lineHeight: 21, fontWeight: '800' }}>{block[0]}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 11, lineHeight: 14, fontWeight: '600' }}>{block[1]}</Text>
            </>
          ) : <Ionicons name="film-outline" size={22} color="rgba(255,255,255,0.75)" />}
        </View>
        <View style={{ flex: 1, gap: 7 }}>
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16.5, fontWeight: '600' }}>{title}</Text>
          <Badges items={[t.hdr, ...soundLabels(t.audio, option.rawName), size]} small />
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color="rgba(255,255,255,0.55)" />
      </View>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 18, paddingTop: 4, paddingBottom: 16, gap: 15 }}>
          <Details option={option} busy={busy} />
          <Bouncy onPress={onPress} accessibilityRole="button" accessibilityLabel={`Deze bron afspelen${t.resolution ? `, ${t.resolution}` : ''}`}
            style={{ height: 46, borderRadius: 23, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Ionicons name="play" size={18} color="#000" />
            <Text style={{ color: '#000', fontSize: 16.5, fontWeight: '700' }}>Deze afspelen</Text>
          </Bouncy>
        </View>
      ) : null}
      {!last ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: 90, marginRight: 18 }} /> : null}
    </View>
  );
}

function Badges({ items, small }: { items: (string | undefined)[]; small?: boolean }) {
  const list = items.filter((x): x is string => !!x);
  if (!list.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: small ? 5 : 7 }}>{list.map((x) => <Badge key={x} label={x} small={small} />)}</View>;
}

/** Label met een rand en doorzichtige achtergrond: resolutie, HDR, Dolby, geluid en grootte. */
function Badge({ label, small }: { label: string; small?: boolean }) {
  const size = small ? 12 : 13.5;
  const dolby = /^Dolby /.test(label);
  const layout = label === '7.1' || label === '5.1' ? 'surround-sound' as const : undefined;
  const sound = !dolby && /^(DTS|AAC|MP3|Opus|FLAC|[A-Z]{2,5} ?\d)/.test(label) && !/^HDR/.test(label);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: small ? 24 : 28, borderRadius: 8, paddingHorizontal: small ? 7 : 9, borderWidth: 1.2, borderColor: 'rgba(255,255,255,0.45)' }}>
      {layout ? <MaterialCommunityIcons name={layout} size={small ? 17 : 20} color="#fff" /> : dolby ? <MaterialCommunityIcons name="dolby" size={small ? 14 : 16} color="#fff" /> : sound ? <Ionicons name="volume-high" size={small ? 12 : 14} color="#fff" /> : null}
      <Text style={{ color: '#fff', fontSize: size, fontWeight: '600' }}>{label.replace(/^Dolby /, '')}</Text>
    </View>
  );
}
