import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { DragRow } from '@/components/DragRow';
import { ToolIcon } from '@/components/player/icons';
import { engineAvailable } from '@/components/player/engines';
import { openSettingsPage, PickerRow, SettingsCard, SettingsRow, StepperRow, SwitchRow } from '@/components/settingsUI';
import { ButtonGlass } from '@/components/ui';
import { FONTS, SubtitleText } from '@/components/SubtitleText';
import { type EngineChoice, languageName, LANGUAGES, META_LANGUAGES, type Prefs, setPrefs, setSubtitleStyle, SUBTITLE_DEFAULT, TOOLS_DEFAULT, type ToolID, usePrefs } from '@/lib/prefs';
import { setPlayerPrefs, usePlayerPrefs } from '@/lib/playerSession';
import { clearTitles } from '@/lib/posters';
import { setSourcePrefs, SOURCE_MODES, SOURCE_SORTS, useSourcePrefs } from '@/lib/sources';
import { clearMetadata } from '@/lib/tmdb';

const set = <K extends keyof Prefs>(key: K) => (value: Prefs[K]) => setPrefs({ [key]: value });
const STEPS = [5, 10, 15, 20, 30, 45, 60, 90];
const NEXT = [0, 10, 15, 20, 30, 45, 60, 90, 120, 180];
/** Vorige of volgende waarde uit een lijst; ontbreekt aan het begin en einde. */
const step = (list: number[], value: number, by: 1 | -1, apply: (v: number) => void) => { const v = list[list.indexOf(value) + by]; return v === undefined ? undefined : () => apply(v); };

const engines = (): { value: EngineChoice; label: string; disabled?: boolean }[] => [
  { value: 'auto', label: 'Automatisch' },
  { value: 'aether', label: 'AetherEngine', disabled: !engineAvailable('aether') },
  { value: 'ksplayer', label: 'KSPlayer', disabled: !engineAvailable('ksplayer') },
];
const openLanguage = (key: 'audioLang' | 'subtitleLang' | 'metaLang') => router.push({ pathname: '/settings-page', params: { page: 'taal', key } });

export function PlayerPage() {
  const prefs = usePrefs();
  const sources = useSourcePrefs();
  return (
    <>
      <SettingsCard title="Afspelen">
        <PickerRow label="Videospeler Live TV" value={prefs.engineLive} options={engines()} onChange={set('engineLive')} />
        <PickerRow label="Videospeler films & series" value={prefs.engineVOD} options={engines()} onChange={set('engineVOD')} />
        <SettingsRow label="Audiotaal" value={languageName(prefs.audioLang) ?? 'Standaard'} onPress={() => openLanguage('audioLang')} />
        <PickerRow label="Ondertitels" value={prefs.subtitles} onChange={set('subtitles')} options={[{ value: 'off', label: 'Uit' }, { value: 'vod', label: 'Alleen films & series' }, { value: 'live', label: 'Alleen live tv' }, { value: 'always', label: 'Altijd' }]} />
        <SettingsRow label="Ondertiteltaal" value={languageName(prefs.subtitleLang) ?? 'Geen'} onPress={() => openLanguage('subtitleLang')} />
        <SwitchRow label="Geforceerde ondertiteling" subtitle="Alleen vertaling bij stukjes in een andere taal." value={prefs.forced} onChange={set('forced')} last />
      </SettingsCard>
      <SettingsCard title="Bronnen">
        <PickerRow label="Bronkeuze" value={sources.mode} options={SOURCE_MODES} onChange={(mode) => setSourcePrefs({ mode })} />
        <PickerRow label="Versies sorteren op" value={sources.sort} options={SOURCE_SORTS} onChange={(sort) => setSourcePrefs({ sort })} />
        <SwitchRow label="Hervatten met laatste bron" value={sources.resumeLast} onChange={(resumeLast) => setSourcePrefs({ resumeLast })} />
        <SwitchRow label="Verder kijken direct afspelen" value={sources.continueDirect} onChange={(continueDirect) => setSourcePrefs({ continueDirect })} last />
      </SettingsCard>
      <SettingsCard title="Beeld"><SettingsRow label="Geavanceerd" onPress={() => openSettingsPage('beeld')} last /></SettingsCard>
      <SettingsCard title="Besturing"><SettingsRow label="Knoppenvolgorde" onPress={() => openSettingsPage('knoppen')} last /></SettingsCard>
      <SettingsCard title="Afleveringen">
        <SwitchRow label="Volgende aflevering automatisch afspelen" value={prefs.autoNext} onChange={set('autoNext')} />
        <SwitchRow label="Knop Volgende aflevering tonen" value={prefs.nextButton} onChange={set('nextButton')} />
        <StepperRow label="Knop verschijnt voor einde" text={prefs.nextBefore ? `${prefs.nextBefore} s` : 'Automatisch'} disabled={!prefs.nextButton} onMinus={step(NEXT, prefs.nextBefore, -1, set('nextBefore'))} onPlus={step(NEXT, prefs.nextBefore, 1, set('nextBefore'))} />
        <SwitchRow label="Intro overslaan" value={prefs.skipIntro} onChange={set('skipIntro')} />
        <SwitchRow label="Intro automatisch overslaan" value={prefs.autoSkipIntro} onChange={set('autoSkipIntro')} disabled={!prefs.skipIntro} last />
      </SettingsCard>
      <SettingsCard title="Spoelen">
        <StepperRow label="Terugspoelen films & series" text={`${prefs.back} s`} onMinus={step(STEPS, prefs.back, -1, set('back'))} onPlus={step(STEPS, prefs.back, 1, set('back'))} />
        <StepperRow label="Vooruitspoelen films & series" text={`${prefs.forward} s`} onMinus={step(STEPS, prefs.forward, -1, set('forward'))} onPlus={step(STEPS, prefs.forward, 1, set('forward'))} last />
      </SettingsCard>
      <SettingsCard title="Live tv">
        <SwitchRow label="Pauzeren en terugspoelen" value={prefs.liveRewind} onChange={set('liveRewind')} />
        <PickerRow label="Hoelang maximaal" value={String(prefs.liveWindow)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveWindow: Number(v) })} options={[10, 30, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} minuten` }))} />
        <PickerRow label="Spoelstap live-tv" value={String(prefs.liveStep)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveStep: Number(v) })} options={[10, 15, 30, 60].map((m) => ({ value: String(m), label: `${m} seconden` }))} last />
      </SettingsCard>
    </>
  );
}

export function PicturePage() {
  const player = usePlayerPrefs();
  const { asyncDecode } = usePrefs();
  return (
    <SettingsCard title="Geavanceerd" footer="Deze keuzes gelden voor KSPlayer. AetherEngine regelt dit zelf.">
      <SwitchRow label="Hardware decoding" value={player.hardware} onChange={(hardware) => setPlayerPrefs({ hardware })} />
      <SwitchRow label="Automatische deinterlacing" value={player.deinterlace} onChange={(deinterlace) => setPlayerPrefs({ deinterlace })} />
      <SwitchRow label="Asynchrone decompressie" value={asyncDecode} onChange={set('asyncDecode')} last />
    </SettingsCard>
  );
}

const TOOL_NAMES: Record<ToolID, string> = { subtitles: 'Ondertiteling', audio: 'Geluid', more: 'Meer opties', rotate: 'Volledig scherm' };

/** Een stukje film als achtergrond, zodat je ziet hoe het beeld door de knoppen schijnt. */
function PlayerScene({ children }: { children: ReactNode }) {
  const hill = (left: number, bottom: number, size: number, color: string) => <View style={{ position: 'absolute', left, bottom, width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
  return (
    <LinearGradient colors={['#3a4f8f', '#c86b52', '#f0a35a']} locations={[0, 0.62, 1]} style={{ borderRadius: 30, overflow: 'hidden', padding: 20 }}>
      {hill(228, 74, 62, '#ffe2ae')}
      {hill(-70, -190, 300, '#5a2f4d')}
      {hill(130, -205, 330, '#3b2342')}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.28)' }]} />
      {children}
    </LinearGradient>
  );
}

export function ButtonsPage() {
  const { tools } = usePrefs();
  return (
    <>
      <View style={{ gap: 10 }}>
        <PlayerScene>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 64, marginBottom: 16 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 18, fontWeight: '700' }}>Titel</Text>
            {/* Hetzelfde glas als in de speler zelf */}
            <ButtonGlass style={{ paddingHorizontal: 3 }}>
              <DragRow ids={tools} size={48} height={47} onChange={(ids) => setPrefs({ tools: ids as ToolID[] })}
                render={(id) => <View accessibilityLabel={TOOL_NAMES[id as ToolID]}><ToolIcon id={id as ToolID} /></View>} />
            </ButtonGlass>
          </View>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.24)' }}><View style={{ width: '42%', height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.85)' }} /></View>
        </PlayerScene>
        <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14, paddingHorizontal: 20 }}>Sleep een knop naar links of rechts om hem te verplaatsen</Text>
      </View>
      <CenterButton label="Standaard herstellen" onPress={() => setPrefs({ tools: TOOLS_DEFAULT })} />
    </>
  );
}

export function CenterButton({ label, onPress }: { label: string; onPress(): void }) {
  return (
    <SettingsCard>
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: '#fff', fontSize: 18 }}>{label}</Text>
      </Pressable>
    </SettingsCard>
  );
}

/** Taal kiezen: één lijst, met een vinkje bij je keuze. */
export function LanguagePage() {
  const { key = 'audioLang' } = useLocalSearchParams<{ key: 'audioLang' | 'subtitleLang' | 'metaLang' }>();
  const prefs = usePrefs();
  const list = key === 'metaLang' ? META_LANGUAGES : [{ value: '', label: key === 'audioLang' ? 'Standaard' : 'Geen' }, ...LANGUAGES.map((l) => ({ value: l.code, label: l.name }))];
  const pick = (value: string) => {
    if (prefs[key] === value) return;
    setPrefs({ [key]: value });
    if (key === 'metaLang') { clearMetadata(); clearTitles(); }
    router.back();
  };
  return (
    <SettingsCard footer={key === 'metaLang' ? 'Taal van titels, beschrijvingen en logo\'s. Bestaat er geen vertaling, dan zie je de oorspronkelijke tekst.' : key === 'audioLang' ? 'Heeft een film of zender geluid in deze taal, dan kiest Watchtivo dat meteen.' : undefined}>
      {list.map((l, i) => (
        <SettingsRow key={l.value} label={l.label} chevron={false} last={i === list.length - 1} onPress={() => pick(l.value)} right={prefs[key] === l.value ? <Ionicons name="checkmark" size={22} color="#fff" /> : null} />
      ))}
    </SettingsCard>
  );
}

const COLORS = [{ value: '#FFFFFF', label: 'Wit' }, { value: '#FFE45C', label: 'Geel' }, { value: '#7DF9FF', label: 'Cyaan' }, { value: '#9BE564', label: 'Groen' }, { value: '#C9CBD0', label: 'Grijs' }, { value: '#000000', label: 'Zwart' }];

export function SubtitlesPage() {
  const prefs = usePrefs();
  const s = prefs.subtitleStyle;
  const off = s.system;
  const align = s.position === 'top' ? 'flex-start' : s.position === 'middle' ? 'center' : 'flex-end';
  return (
    <>
      <LinearGradient colors={['#454860', '#262838']} style={{ height: 200, borderRadius: 30, overflow: 'hidden', paddingHorizontal: 20, paddingVertical: 16, alignItems: 'center', justifyContent: align }}>
        <View style={{ transform: [{ translateY: s.system || s.position === 'middle' ? 0 : (s.position === 'top' ? 1 : -1) * Math.max(-12, s.margin * 0.6) }] }}><SubtitleText text={'Voorbeeld van de\nondertiteling'} style={s} /></View>
      </LinearGradient>
      <SettingsCard title="Weergave">
        <SwitchRow label="Standaardstijl gebruiken" subtitle="Eenvoudige witte letters met een schaduw." value={s.system} onChange={(system) => setSubtitleStyle({ system })} />
        <PickerRow label="Lettertype" value={s.font} options={FONTS} disabled={off} onChange={(font) => setSubtitleStyle({ font })} />
        <StepperRow label="Lettergrootte" text={`${s.size} px`} disabled={off} onMinus={s.size > 12 ? () => setSubtitleStyle({ size: s.size - 2 }) : undefined} onPlus={s.size < 48 ? () => setSubtitleStyle({ size: s.size + 2 }) : undefined} />
        <PickerRow label="Tekstkleur" value={s.color} options={COLORS} disabled={off} onChange={(color) => setSubtitleStyle({ color })} />
        <PickerRow label="Achtergrond" value={s.background} disabled={off} onChange={(background) => setSubtitleStyle({ background })} options={[{ value: 'none', label: 'Geen' }, { value: 'half', label: 'Doorzichtig zwart' }, { value: 'full', label: 'Zwart' }]} />
        <PickerRow label="Rand" value={s.edge} disabled={off} onChange={(edge) => setSubtitleStyle({ edge })} options={[{ value: 'off', label: 'Uit' }, { value: 'shadow', label: 'Schaduw' }, { value: 'thin', label: 'Dun' }, { value: 'thick', label: 'Dik' }]} />
        <PickerRow label="Randkleur" value={s.edgeColor} options={COLORS} disabled={off || s.edge === 'off'} onChange={(edgeColor) => setSubtitleStyle({ edgeColor })} />
        <PickerRow label="Positie" value={s.position} disabled={off} onChange={(position) => setSubtitleStyle({ position })} options={[{ value: 'bottom', label: 'Onderaan' }, { value: 'middle', label: 'Midden' }, { value: 'top', label: 'Bovenaan' }]} />
        <StepperRow label="Marge tot rand" text={`${s.margin} px`} disabled={off || s.position === 'middle'} onMinus={s.margin > -20 ? () => setSubtitleStyle({ margin: s.margin - 5 }) : undefined} onPlus={s.margin < 120 ? () => setSubtitleStyle({ margin: s.margin + 5 }) : undefined} last />
      </SettingsCard>
      <SettingsCard title="Stijl">
        <SwitchRow label="Vetgedrukt" value={s.bold} disabled={off} onChange={(bold) => setSubtitleStyle({ bold })} />
        <SwitchRow label="Cursief" value={s.italic} disabled={off} onChange={(italic) => setSubtitleStyle({ italic })} />
        <SettingsRow label="Standaardinstellingen herstellen" chevron={false} last onPress={() => Alert.alert('Standaard herstellen?', 'De ondertitels krijgen weer hun oorspronkelijke uiterlijk.', [{ text: 'Annuleren', style: 'cancel' }, { text: 'Herstellen', onPress: () => setPrefs({ subtitleStyle: SUBTITLE_DEFAULT }) }])} />
      </SettingsCard>
    </>
  );
}
