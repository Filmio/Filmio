import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { playProfileIntro } from '@/components/ProfileIntro';
import { SettingsCard, SettingsRow } from '@/components/settingsUI';
import { linkStatus, ServiceRow } from '@/components/settings/ServiceRow';
import { Segments, SetupStep, useFilmPicture } from '@/components/SetupStep';
import { SubtitleText } from '@/components/SubtitleText';
import { LANGUAGES, languageName, type Prefs, setPrefs, setSubtitleStyle, type SubtitleStyle, usePrefs } from '@/lib/prefs';
import { mdbSync, traktSync } from '@/lib/syncs';
import { traktReady, useTrakt } from '@/lib/trakt';
import { markWhoDone, profileColor, useSettings } from '@/state/AppState';

type Step = 'audio' | 'subtitles' | 'style' | 'link';

/** De taal van de iPhone staat bovenaan en vast aangevinkt. */
const phoneLanguage = () => {
  const code = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2).toLowerCase();
  return languageName(code) ? code : 'nl';
};
/** Eén zin in elke taal, als voorbeeld van de ondertiteling */
const SAMPLE: Record<string, string> = {
  nl: 'Hoe gaat het met je?', en: 'How are you doing?', de: 'Wie geht es dir?', fr: 'Comment vas-tu ?', es: '¿Cómo estás?', it: 'Come stai?', pt: 'Como estás?', tr: 'Nasılsın?', ar: 'كيف حالك؟', pl: 'Jak się masz?',
  ru: 'Как дела?', ro: 'Ce mai faci?', el: 'Τι κάνεις;', da: 'Hvordan har du det?', sv: 'Hur mår du?', no: 'Hvordan har du det?', fi: 'Mitä kuuluu?', hi: 'आप कैसे हैं?', ja: '元気ですか？', ko: '잘 지내세요?', zh: '你好吗？',
};
const SIZES = [{ value: '18', label: 'Klein' }, { value: '22', label: 'Normaal' }, { value: '28', label: 'Groot' }];
type Look = 'shadow' | 'box' | 'yellow';
const LOOKS: Record<Look, Partial<SubtitleStyle>> = {
  shadow: { color: '#FFFFFF', background: 'none', edge: 'shadow' }, box: { color: '#FFFFFF', background: 'half', edge: 'off' }, yellow: { color: '#FFE45C', background: 'none', edge: 'shadow' },
};
const lookOf = (s: SubtitleStyle): Look => (s.background !== 'none' ? 'box' : s.color === '#FFE45C' ? 'yellow' : 'shadow');

/** Voorkeuren van een nieuw profiel (ontwerp 1: vraag voor vraag). Met ?first=1 hoort het bij de allereerste keer en zijn er al twee stappen geweest. */
export default function SetupScreen() {
  const first = useLocalSearchParams<{ first?: string }>().first === '1';
  const { activeProfile } = useSettings();
  const { width, height } = useWindowDimensions();
  const prefs = usePrefs();
  const phone = useState(phoneLanguage)[0];
  const [step, setStep] = useState<Step>('audio');
  const [from, setFrom] = useState<1 | -1 | 0>(0);
  const [audio, setAudio] = useState(prefs.audioLang);
  const [subs, setSubs] = useState(prefs.subtitleLang || phone);
  const [when, setWhen] = useState<Prefs['subtitles']>(prefs.subtitles === 'off' ? 'vod' : prefs.subtitles);
  const [ending, setEnding] = useState(false);

  const all: Step[] = ['audio', 'subtitles', 'style', 'link'];
  const steps = all.filter((s) => s !== 'style' || subs);
  const at = steps.indexOf(step);
  const before = first ? 2 : 0;
  const go = (to: number) => { Haptics.selectionAsync().catch(() => {}); setFrom(to > at ? 1 : -1); setStep(steps[to]); };

  const finish = () => {
    if (ending) return;
    setEnding(true);
    markWhoDone();
    playProfileIntro({
      greeting: 'Welkom', name: activeProfile.name, image: activeProfile.image, color: profileColor(activeProfile), x: width / 2 - 55, y: height / 2 - 85, size: 110,
      onCovered: () => { if (router.canDismiss()) router.dismissAll(); router.replace('/'); },
    });
  };
  const frame = { step: before + all.indexOf(step) + 1, total: before + all.length, from, onBack: at > 0 ? () => go(at - 1) : first ? undefined : null };

  if (step === 'audio') return (
    <SetupStep key={step} {...frame} title="In welke taal wil je kijken?" button="Volgende" onSkip={() => go(at + 1)} onNext={() => { setPrefs({ audioLang: audio }); go(at + 1); }}>
      <LanguageList phone={phone} value={audio} none="Originele taal" onChange={setAudio} />
    </SetupStep>
  );
  if (step === 'subtitles') return (
    <SetupStep key={step} {...frame} title="Wil je ondertiteling?" button="Volgende" onSkip={() => go(at + 1)}
      onNext={() => { setPrefs(subs ? { subtitleLang: subs, subtitles: when } : { subtitleLang: '', subtitles: 'off' }); go(at + 1); }}>
      <LanguageList phone={phone} value={subs} none="Geen ondertiteling" onChange={setSubs} />
      {subs ? <Segments label="Tonen bij" value={when} onChange={setWhen} options={[{ value: 'vod', label: 'Films en series' }, { value: 'live', label: 'Live tv' }, { value: 'always', label: 'Altijd' }]} /> : null}
    </SetupStep>
  );
  if (step === 'style') return (
    <SetupStep key={step} {...frame} title="Hoe lees je het fijnst?" button="Volgende" onSkip={() => go(at + 1)} onNext={() => go(at + 1)}>
      <Sample text={SAMPLE[subs] ?? SAMPLE.nl} style={prefs.subtitleStyle} />
      <Segments label="Grootte" value={String(prefs.subtitleStyle.size)} options={SIZES} onChange={(size) => setSubtitleStyle({ size: Number(size), system: false })} />
      <Segments label="Stijl" value={lookOf(prefs.subtitleStyle)} onChange={(look) => setSubtitleStyle({ ...LOOKS[look], system: false })}
        options={[{ value: 'shadow', label: 'Schaduw' }, { value: 'box', label: 'Vlak' }, { value: 'yellow', label: 'Geel' }]} />
    </SetupStep>
  );
  return <LinkStep key={step} frame={frame} busy={ending} onDone={finish} />;
}

/** Een paar talen, met de taal van de iPhone vooraan; de rest achter "Meer talen". */
function LanguageList({ phone, value, none, onChange }: { phone: string; value: string; none: string; onChange(code: string): void }) {
  const [more, setMore] = useState(false);
  const short = [...new Set([phone, 'nl', 'en', 'de', 'fr', 'es'])].slice(0, 5);
  if (value && !short.includes(value)) short.push(value);
  const list = [{ code: '', name: none }, ...(more ? LANGUAGES : short.map((code) => ({ code, name: languageName(code) ?? code })))];
  return (
    <SettingsCard>
      {list.map((l, i) => (
        <SettingsRow key={l.code || 'none'} label={l.name} chevron={false} last={more && i === list.length - 1} onPress={() => { Haptics.selectionAsync().catch(() => {}); onChange(l.code); }}
          right={<Ionicons name={value === l.code ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={value === l.code ? '#fff' : 'rgba(255,255,255,0.35)'} />} />
      ))}
      {more ? null : <SettingsRow label="Meer talen" chevron={false} last onPress={() => setMore(true)} right={<Ionicons name="chevron-down" size={20} color="rgba(255,255,255,0.5)" />} />}
    </SettingsCard>
  );
}

/** Beeld uit een film van nu, met de ondertiteling zoals die in de speler komt. */
function Sample({ text, style }: { text: string; style: SubtitleStyle }) {
  const url = useFilmPicture();
  return (
    <LinearGradient colors={['#454860', '#262838']} style={{ aspectRatio: 16 / 9, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 16 }}>
      {url ? <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} /> : null}
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.55)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
      <View accessible accessibilityLabel={`Voorbeeld: ${text}`}><SubtitleText text={text} style={style} /></View>
    </LinearGradient>
  );
}

function LinkStep({ frame, busy, onDone }: { frame: Pick<Parameters<typeof SetupStep>[0], 'step' | 'total' | 'from' | 'onBack'>; busy: boolean; onDone(): void }) {
  const { mdblistKey, activeProfileID } = useSettings();
  const trakt = useTrakt(activeProfileID);
  const mdb = mdbSync.useStatus();
  const tr = traktSync.useStatus();
  const open = (page: string) => router.push({ pathname: '/settings-page', params: { page } });
  const linked = !!mdblistKey || !!trakt.link;
  return (
    <SetupStep {...frame} title="Overal verder kijken?" button={linked ? 'Beginnen met kijken' : 'Later doen'} busy={busy} onNext={onDone}>
      <SettingsCard>
        {traktReady ? <ServiceRow service="trakt" {...(trakt.link ? pickStatus(tr) : { status: 'Koppelen' })} onPress={() => open('trakt')} /> : null}
        <ServiceRow service="mdblist" {...(mdblistKey ? pickStatus(mdb) : { status: 'Koppelen' })} onPress={() => open('mdblist')} last />
      </SettingsCard>
    </SetupStep>
  );
}
const pickStatus = (s: Parameters<typeof linkStatus>[0]) => { const { text, dot } = linkStatus(s, s.busy); return { status: text, dot }; };
