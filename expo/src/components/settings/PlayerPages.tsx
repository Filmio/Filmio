import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { DragRow } from '@/components/DragRow';
import { ToolIcon } from '@/components/player/icons';
import { engineAvailable } from '@/components/player/engines';
import { openSettingsPage, PickerRow, SettingsCard, SettingsRow, StepperRow, SwitchRow } from '@/components/settingsUI';
import { BigButton } from '@/components/settings/LinkedService';
import { ButtonGlass } from '@/components/ui';
import { FONTS, SubtitleStage, SubtitleText } from '@/components/SubtitleText';
import { type EngineChoice, languageName, LANGUAGES, type Prefs, setPrefs, setSubtitleStyle, SUBTITLE_DEFAULT, TOOLS_DEFAULT, type ToolID, usePrefs } from '@/lib/prefs';
import { setPlayerPrefs, usePlayerPrefs } from '@/lib/playerSession';
import { setSourcePrefs, SOURCE_MODES, SOURCE_SORTS, useSourcePrefs } from '@/lib/sources';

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
const openLanguage = (key: 'audioLang' | 'subtitleLang') => router.push({ pathname: '/settings-page', params: { page: 'taal', key } });

export function PlayerPage() {
  const prefs = usePrefs();
  const sources = useSourcePrefs();
  return (
    <>
      <SettingsCard title="Afspelen">
        <PickerRow icon={{ ion: 'tv-outline' }} label="Speler live tv" value={prefs.engineLive} options={engines()} onChange={set('engineLive')} />
        <PickerRow icon={{ ion: 'film-outline' }} label="Speler films" value={prefs.engineVOD} options={engines()} onChange={set('engineVOD')} />
        <SettingsRow icon={{ ion: 'volume-high-outline' }} label="Audiotaal" value={languageName(prefs.audioLang) ?? 'Standaard'} onPress={() => openLanguage('audioLang')} />
        <PickerRow icon={{ ion: 'chatbox-ellipses-outline' }} label="Ondertitels" value={prefs.subtitles} onChange={set('subtitles')} options={[{ value: 'off', label: 'Uit' }, { value: 'vod', label: 'Films & series' }, { value: 'live', label: 'Live tv' }, { value: 'always', label: 'Altijd' }]} />
        <SettingsRow icon={{ ion: 'language-outline' }} label="Ondertiteltaal" value={languageName(prefs.subtitleLang) ?? 'Geen'} onPress={() => openLanguage('subtitleLang')} />
        <SwitchRow icon={{ ion: 'chatbox-outline' }} label="Geforceerde ondertiteling" subtitle="Alleen vertaling bij stukjes in een andere taal." value={prefs.forced} onChange={set('forced')} last />
      </SettingsCard>
      <SettingsCard title="Versies">
        <PickerRow icon={{ ion: 'git-branch-outline' }} label="Bronkeuze" value={sources.mode} options={SOURCE_MODES} onChange={(mode) => setSourcePrefs({ mode })} />
        <SettingsRow icon={{ ion: 'swap-vertical-outline' }} label="Sorteren" value={SOURCE_SORTS.find((x) => x.value === sources.sort)?.label} onPress={() => openSettingsPage('sorteren')} />
        <SwitchRow icon={{ ion: 'refresh-outline' }} label="Laatste bron hervatten" value={sources.resumeLast} onChange={(resumeLast) => setSourcePrefs({ resumeLast })} />
        <SwitchRow icon={{ ion: 'play-outline' }} label="Direct verder kijken" value={sources.continueDirect} onChange={(continueDirect) => setSourcePrefs({ continueDirect })} last />
      </SettingsCard>
      <SettingsCard title="Beeld"><SettingsRow icon={{ ion: 'options-outline' }} label="Geavanceerd" onPress={() => openSettingsPage('beeld')} last /></SettingsCard>
      <SettingsCard title="Besturing"><SettingsRow icon={{ ion: 'apps-outline' }} label="Knoppenvolgorde" onPress={() => openSettingsPage('knoppen')} last /></SettingsCard>
      <SettingsCard title="Afleveringen">
        <SwitchRow icon={{ ion: 'play-skip-forward-outline' }} label="Volgende automatisch" value={prefs.autoNext} onChange={set('autoNext')} />
        <SwitchRow icon={{ ion: 'eye-outline' }} label="Knop Volgende tonen" value={prefs.nextButton} onChange={set('nextButton')} />
        <StepperRow icon={{ ion: 'timer-outline' }} label="Voor het einde" text={prefs.nextBefore ? `${prefs.nextBefore} s` : 'Auto'} disabled={!prefs.nextButton} onMinus={step(NEXT, prefs.nextBefore, -1, set('nextBefore'))} onPlus={step(NEXT, prefs.nextBefore, 1, set('nextBefore'))} />
        <SwitchRow icon={{ ion: 'musical-notes-outline' }} label="Intro overslaan" value={prefs.skipIntro} onChange={set('skipIntro')} />
        <SwitchRow icon={{ ion: 'flash-outline' }} label="Intro automatisch" value={prefs.autoSkipIntro} onChange={set('autoSkipIntro')} disabled={!prefs.skipIntro} last />
      </SettingsCard>
      <SettingsCard title="Spoelen bij films en series">
        <StepperRow icon={{ ion: 'play-back-outline' }} label="Terugspoelen" text={`${prefs.back} s`} onMinus={step(STEPS, prefs.back, -1, set('back'))} onPlus={step(STEPS, prefs.back, 1, set('back'))} />
        <StepperRow icon={{ ion: 'play-forward-outline' }} label="Vooruitspoelen" text={`${prefs.forward} s`} onMinus={step(STEPS, prefs.forward, -1, set('forward'))} onPlus={step(STEPS, prefs.forward, 1, set('forward'))} last />
      </SettingsCard>
      <SettingsCard title="Live tv">
        <SwitchRow icon={{ ion: 'pause-circle-outline' }} label="Pauzeren en terugspoelen" value={prefs.liveRewind} onChange={set('liveRewind')} />
        <PickerRow icon={{ ion: 'hourglass-outline' }} label="Maximaal" value={String(prefs.liveWindow)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveWindow: Number(v) })} options={[10, 30, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} minuten` }))} />
        <PickerRow icon={{ ion: 'play-back-outline' }} label="Spoelstap" value={String(prefs.liveStep)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveStep: Number(v) })} options={[10, 15, 30, 60].map((m) => ({ value: String(m), label: `${m} seconden` }))} last />
      </SettingsCard>
    </>
  );
}

export function PicturePage() {
  const player = usePlayerPrefs();
  const { asyncDecode } = usePrefs();
  return (
    <SettingsCard title="Geavanceerd" footer="Deze keuzes gelden voor KSPlayer. AetherEngine regelt dit zelf.">
      <SwitchRow icon={{ ion: 'hardware-chip-outline' }} label="Hardware decoding" value={player.hardware} onChange={(hardware) => setPlayerPrefs({ hardware })} />
      <SwitchRow icon={{ ion: 'reorder-four-outline' }} label="Automatische deinterlacing" value={player.deinterlace} onChange={(deinterlace) => setPlayerPrefs({ deinterlace })} />
      <SwitchRow icon={{ ion: 'git-compare-outline' }} label="Asynchrone decompressie" value={asyncDecode} onChange={set('asyncDecode')} last />
    </SettingsCard>
  );
}

const TOOL_NAMES: Record<ToolID, string> = { episodes: 'Afleveringen', subtitles: 'Ondertiteling', audio: 'Geluid', more: 'Meer opties', rotate: 'Volledig scherm' };

export function ButtonsPage() {
  const { tools } = usePrefs();
  return (
    <>
      <View style={{ gap: 10 }}>
        <View style={{ borderRadius: 30, padding: 20, backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' }}>
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' }} />
            <View style={{ gap: 11, justifyContent: 'center' }}>
              <View style={{ width: 150, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.28)' }} />
              <View style={{ width: 215, height: 9, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.14)' }} />
            </View>
          </View>
          {/* Hetzelfde glas als in de speler zelf */}
          <ButtonGlass style={{ alignSelf: 'flex-end', marginVertical: 18, paddingHorizontal: 4 }}>
            <DragRow ids={tools} size={51} height={52} onChange={(ids) => setPrefs({ tools: ids as ToolID[] })}
              render={(id) => <View accessibilityLabel={TOOL_NAMES[id as ToolID]}><ToolIcon id={id as ToolID} /></View>} />
          </ButtonGlass>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)' }}><View style={{ width: '42%', height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.75)' }} /></View>
        </View>
        <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14, paddingHorizontal: 20 }}>Sleep een knop naar links of rechts om hem te verplaatsen</Text>
      </View>
      <BigButton label="Standaard herstellen" onPress={() => setPrefs({ tools: TOOLS_DEFAULT })} />
    </>
  );
}

/** Taal kiezen: één lijst, met een vinkje bij je keuze. */
export function LanguagePage() {
  const { key = 'audioLang' } = useLocalSearchParams<{ key: 'audioLang' | 'subtitleLang' }>();
  const prefs = usePrefs();
  const list = [{ value: '', label: key === 'audioLang' ? 'Standaard' : 'Geen' }, ...LANGUAGES.map((l) => ({ value: l.code, label: l.name }))];
  const pick = (value: string) => {
    if (prefs[key] === value) return;
    setPrefs({ [key]: value });
    router.back();
  };
  return (
    <SettingsCard footer={key === 'audioLang' ? 'Heeft een film of zender geluid in deze taal, dan kiest Watchtivo dat meteen.' : undefined}>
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
      <SubtitleStage align={align}>
        <View style={{ transform: [{ translateY: s.system || s.position === 'middle' ? 0 : (s.position === 'top' ? 1 : -1) * Math.max(-12, s.margin * 0.6) }] }}><SubtitleText text={'Voorbeeld van de\nondertiteling'} style={s} /></View>
      </SubtitleStage>
      <SettingsCard title="Weergave">
        <SwitchRow icon={{ ion: 'sparkles-outline' }} label="Standaardstijl gebruiken" subtitle="Eenvoudige witte letters met een schaduw." value={s.system} onChange={(system) => setSubtitleStyle({ system })} />
        <PickerRow icon={{ ion: 'text-outline' }} label="Lettertype" value={s.font} options={FONTS} disabled={off} onChange={(font) => setSubtitleStyle({ font })} />
        <StepperRow icon={{ ion: 'resize-outline' }} label="Lettergrootte" text={`${s.size} px`} disabled={off} onMinus={s.size > 12 ? () => setSubtitleStyle({ size: s.size - 2 }) : undefined} onPlus={s.size < 48 ? () => setSubtitleStyle({ size: s.size + 2 }) : undefined} />
        <PickerRow icon={{ ion: 'color-palette-outline' }} label="Tekstkleur" value={s.color} options={COLORS} disabled={off} onChange={(color) => setSubtitleStyle({ color })} />
        <PickerRow icon={{ ion: 'square-outline' }} label="Achtergrond" value={s.background} disabled={off} onChange={(background) => setSubtitleStyle({ background })} options={[{ value: 'none', label: 'Geen' }, { value: 'half', label: 'Doorzichtig zwart' }, { value: 'full', label: 'Zwart' }]} />
        <PickerRow icon={{ ion: 'scan-outline' }} label="Rand" value={s.edge} disabled={off} onChange={(edge) => setSubtitleStyle({ edge })} options={[{ value: 'off', label: 'Uit' }, { value: 'shadow', label: 'Schaduw' }, { value: 'thin', label: 'Dun' }, { value: 'thick', label: 'Dik' }]} />
        <PickerRow icon={{ ion: 'color-fill-outline' }} label="Randkleur" value={s.edgeColor} options={COLORS} disabled={off || s.edge === 'off'} onChange={(edgeColor) => setSubtitleStyle({ edgeColor })} />
        <PickerRow icon={{ ion: 'move-outline' }} label="Positie" value={s.position} disabled={off} onChange={(position) => setSubtitleStyle({ position })} options={[{ value: 'bottom', label: 'Onderaan' }, { value: 'middle', label: 'Midden' }, { value: 'top', label: 'Bovenaan' }]} />
        <StepperRow icon={{ ion: 'swap-vertical-outline' }} label="Marge tot rand" text={`${s.margin} px`} disabled={off || s.position === 'middle'} onMinus={s.margin > -20 ? () => setSubtitleStyle({ margin: s.margin - 5 }) : undefined} onPlus={s.margin < 120 ? () => setSubtitleStyle({ margin: s.margin + 5 }) : undefined} last />
      </SettingsCard>
      <SettingsCard title="Stijl">
        <SwitchRow icon={{ mci: 'format-bold' }} label="Vetgedrukt" value={s.bold} disabled={off} onChange={(bold) => setSubtitleStyle({ bold })} />
        <SwitchRow icon={{ mci: 'format-italic' }} label="Cursief" value={s.italic} disabled={off} onChange={(italic) => setSubtitleStyle({ italic })} />
        <SettingsRow icon={{ ion: 'refresh-outline' }} label="Standaard herstellen" chevron={false} last onPress={() => Alert.alert('Standaard herstellen?', 'De ondertitels krijgen weer hun oorspronkelijke uiterlijk.', [{ text: 'Annuleren', style: 'cancel' }, { text: 'Herstellen', onPress: () => setPrefs({ subtitleStyle: SUBTITLE_DEFAULT }) }])} />
      </SettingsCard>
    </>
  );
}
