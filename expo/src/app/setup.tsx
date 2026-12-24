import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { playProfileIntro } from '@/components/ProfileIntro';
import { SettingsCard, SettingsRow } from '@/components/settingsUI';
import { linkStatus, ServiceRow } from '@/components/settings/ServiceRow';
import { Segments, SetupStep, useFilmPicture } from '@/components/SetupStep';
import { SubtitleText } from '@/components/SubtitleText';
import { LANGUAGES, languageName, setPrefs, setSubtitleStyle, type SubtitleStyle, usePrefs } from '@/lib/prefs';
import { mdbSync, traktSync } from '@/lib/syncs';
import { traktReady, useTrakt } from '@/lib/trakt';
import { markWhoDone, profileColor, useSettings } from '@/state/AppState';

type Step = 'audio' | 'subtitles' | 'style' | 'link';

/** De taal van de iPhone staat bij de ondertiteling bovenaan en vast aangevinkt. */
const phoneLanguage = () => {
  const code = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2).toLowerCase();
  return languageName(code) ? code : 'nl';
};
/** Eén zin in elke taal, als voorbeeld van de ondertiteling */
const SAMPLE: Record<string, string> = {
  nl: 'Hoe gaat het met je?', en: 'How are you doing?', de: 'Wie geht es dir?', fr: 'Comment vas-tu ?', es: '¿Cómo estás?', it: 'Come stai?', pt: 'Como estás?', tr: 'Nasılsın?', ar: 'كيف حالك؟', pl: 'Jak się masz?',
  ru: 'Как дела?', ro: 'Ce mai faci?', el: 'Τι κάνεις;', da: 'Hvordan har du det?', sv: 'Hur mår du?', no: 'Hvordan har du det?', fi: 'Mitä kuuluu?', hi: 'आप कैसे हैं?', ja: '元気ですか？', ko: '잘 지내세요?', zh: '你好吗？',
  eu: 'Zer moduz zaude?', bg: 'Как си?', ca: 'Com estàs?', et: 'Kuidas sul läheb?', he: 'מה שלומך?', hu: 'Hogy vagy?', is: 'Hvernig hefurðu það?', id: 'Apa kabar?', hr: 'Kako si?', lv: 'Kā tev iet?', lt: 'Kaip sekasi?', uk: 'Як справи?', fa: 'حالت چطوره؟', sr: 'Kako si?', sl: 'Kako si?', sk: 'Ako sa máš?', th: 'สบายดีไหม', cs: 'Jak se máš?', vi: 'Bạn khỏe không?',
};
const LATER = 'Je kunt dit later wijzigen in Instellingen.';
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
  const picked = useRef(false);
  const [subs, setSubs] = useState(prefs.subtitleLang || phone);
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

  /** Een tik zet het vinkje, en daarna komt vanzelf de volgende vraag. */
  const pick = (save: () => void, next: Step) => {
    if (picked.current) return;
    picked.current = true;
    Haptics.selectionAsync().catch(() => {});
    save();
    setTimeout(() => { picked.current = false; setFrom(1); setStep(next); }, 260);
  };
  const saveSubs = (code: string) => setPrefs(code ? { subtitleLang: code, subtitles: prefs.subtitles === 'off' ? 'vod' : prefs.subtitles } : { subtitleLang: '', subtitles: 'off' });

  if (step === 'audio') return (
    <SetupStep key={step} {...frame} title="Standaard audiotaal" text={`De taal van het geluid bij films en series.\n${LATER}`} onSkip={() => go(at + 1)}>
      <LanguageList top={['']} none="Originele taal" value={prefs.audioLang} onChange={(audioLang) => pick(() => setPrefs({ audioLang }), 'subtitles')} />
    </SetupStep>
  );
  if (step === 'subtitles') return (
    <SetupStep key={step} {...frame} title="Standaard ondertiteling" text={`De taal van de tekst bij films en series.\n${LATER}`} onSkip={() => { saveSubs(subs); go(at + 1); }}>
      <LanguageList top={[phone, '']} none="Geen ondertiteling" value={subs} onChange={(code) => pick(() => { setSubs(code); saveSubs(code); }, code ? 'style' : 'link')} />
    </SetupStep>
  );
  if (step === 'style') return (
    <SetupStep key={step} {...frame} title="Stijl van ondertitels" text={`Zo staan de ondertitels in beeld.\n${LATER}`} button="Volgende" onSkip={() => go(at + 1)} onNext={() => go(at + 1)}>
      <Sample text={SAMPLE[subs] ?? SAMPLE.nl} style={prefs.subtitleStyle} />
      <Segments label="Grootte" value={String(prefs.subtitleStyle.size)} options={SIZES} onChange={(size) => setSubtitleStyle({ size: Number(size), system: false })} />
      <Segments label="Stijl" value={lookOf(prefs.subtitleStyle)} onChange={(look) => setSubtitleStyle({ ...LOOKS[look], system: false })}
        options={[{ value: 'shadow', label: 'Schaduw' }, { value: 'box', label: 'Vlak' }, { value: 'yellow', label: 'Geel' }]} />
      <Segments label="Tonen bij" value={prefs.subtitles === 'off' ? undefined : prefs.subtitles} onChange={(subtitles) => setPrefs({ subtitles })} options={[{ value: 'vod', label: 'Films en series' }, { value: 'live', label: 'Live tv' }, { value: 'always', label: 'Altijd' }]} />
    </SetupStep>
  );
  return <LinkStep key={step} frame={frame} busy={ending} onDone={finish} />;
}

/** Bovenaan de meest gekozen antwoorden, daaronder alle andere talen op alfabet. */
function LanguageList({ top, value, none, onChange }: { top: string[]; value: string; none: string; onChange(code: string): void }) {
  const card = (codes: string[]) => (
    <SettingsCard>
      {codes.map((code, i) => (
        <SettingsRow key={code || 'none'} label={languageName(code) ?? none} chevron={false} last={i === codes.length - 1} onPress={() => onChange(code)}
          right={value === code ? <Ionicons name="checkmark" size={25} color="#fff" /> : null} />
      ))}
    </SettingsCard>
  );
  return <>{card(top)}{card(LANGUAGES.map((l) => l.code).filter((code) => !top.includes(code)))}</>;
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
    <SetupStep {...frame} title="Overal verder kijken?" text={`Koppel je account bij Trakt of MDBList.\n${LATER}`} button={linked ? 'Beginnen met kijken' : 'Later doen'} busy={busy} onNext={onDone}>
      <SettingsCard>
        {traktReady ? <ServiceRow service="trakt" {...(trakt.link ? pickStatus(tr) : { status: 'Koppelen' })} onPress={() => open('trakt')} /> : null}
        <ServiceRow service="mdblist" {...(mdblistKey ? pickStatus(mdb) : { status: 'Koppelen' })} onPress={() => open('mdblist')} last />
      </SettingsCard>
    </SetupStep>
  );
}
const pickStatus = (s: Parameters<typeof linkStatus>[0]) => { const { text, dot } = linkStatus(s, s.busy); return { status: text, dot }; };
