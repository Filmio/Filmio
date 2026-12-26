import AsyncStorage from '@/lib/store';
import { useSyncExternalStore } from 'react';
import { ownChoice } from './cleanNames';

/** Alle keuzes uit Instellingen (Inhoud, Speler, Ondertitels, Uiterlijk en Meldingen). Elk profiel heeft eigen keuzes. */
export type EngineChoice = 'auto' | 'aether' | 'ksplayer';
export type ToolID = 'episodes' | 'subtitles' | 'audio' | 'more' | 'rotate';
export type TabID = 'index' | 'films' | 'series' | 'live' | 'find';

export interface SubtitleStyle {
  font: string;
  size: number;
  color: string;
  background: 'none' | 'half' | 'full';
  edge: 'off' | 'shadow' | 'thin' | 'thick';
  edgeColor: string;
  position: 'bottom' | 'middle' | 'top';
  margin: number;
  bold: boolean;
  italic: boolean;
}
export const SUBTITLE_DEFAULT: SubtitleStyle = {
  font: 'system', size: 30, color: '#FFFFFF', background: 'none', edge: 'shadow', edgeColor: '#000000', position: 'bottom', margin: 0, bold: false, italic: false,
};
export const TOOLS_DEFAULT: ToolID[] = ['episodes', 'subtitles', 'audio', 'more', 'rotate'];
export const TABS_DEFAULT: TabID[] = ['films', 'series', 'live'];

export interface Prefs {
  // Inhoud
  channelSort: 'manual' | 'az' | 'za' | 'number';
  channelFavSort: 'default' | 'az' | 'added';
  /** default = zoals in de playlist, manual = je eigen volgorde */
  channelFolderSort: 'default' | 'manual' | 'az' | 'za';
  titleSort: 'recent' | 'az' | 'year' | 'rating' | 'playlist';
  titleFavSort: 'default' | 'az' | 'added' | 'year';
  /** Uit = ook films en series tonen die in geen enkele playlist staan */
  onlyPlaylist: boolean;
  hideAnime: boolean;
  hideAdult: boolean;
  // Speler
  engineLive: EngineChoice;
  engineVOD: EngineChoice;
  audioLang: string;
  /** Ondertitels vanzelf aan bij films en series */
  subtitles: 'off' | 'vod';
  subtitleLang: string;
  forced: boolean;
  asyncDecode: boolean;
  tools: ToolID[];
  autoNext: boolean;
  nextButton: boolean;
  /** Seconden voor het einde; 0 = automatisch */
  nextBefore: number;
  skipIntro: boolean;
  autoSkipIntro: boolean;
  autoSkipRecap: boolean;
  back: number;
  forward: number;
  liveRewind: boolean;
  liveWindow: number;
  liveStep: number;
  subtitleStyle: SubtitleStyle;
  /** Bewaard sinds normale ondertitels 30 px zijn; daarvoor was dat 22 */
  subtitleNormal30: boolean;
  // Uiterlijk
  metaLang: string;
  posterSource: 'tmdb' | 'playlist';
  /** Titels, beschrijvingen en beelden van afleveringen */
  episodeSource: 'tmdb' | 'tvdb';
  startPage: TabID;
  clock: '24' | '12';
  tabs: TabID[];
  hideChannelNames: boolean;
  rawLogos: boolean;
  posterScore: 'none' | 'tmdb' | 'imdb' | 'rt';
  /** Teksten die uit de namen van zenders verdwijnen */
  hiddenLabels: string[];
  /** Teksten die uit de namen van mappen (live tv, films en series) verdwijnen */
  hiddenFolderLabels: string[];
  /** De speler werd vroeger ook in de speler zelf blijvend gekozen; die keuze is één keer teruggezet */
  engineOnce: boolean;
  // Meldingen
  notifyReminders: boolean;
  notifyEpisodes: boolean;
}

const DEFAULTS: Prefs = {
  channelSort: 'manual', channelFavSort: 'default', channelFolderSort: 'default', titleSort: 'recent', titleFavSort: 'default',
  onlyPlaylist: true, hideAnime: false, hideAdult: false,
  engineLive: 'auto', engineVOD: 'auto', audioLang: '', subtitles: 'vod', subtitleLang: '', forced: false, asyncDecode: true,
  tools: TOOLS_DEFAULT, autoNext: true, nextButton: true, nextBefore: 0, skipIntro: true, autoSkipIntro: false, autoSkipRecap: false, back: 10, forward: 10,
  liveRewind: true, liveWindow: 60, liveStep: 15, subtitleStyle: SUBTITLE_DEFAULT, subtitleNormal30: true,
  metaLang: 'nl-NL', posterSource: 'tmdb', episodeSource: 'tmdb', startPage: 'films', clock: '24', tabs: TABS_DEFAULT,
  hideChannelNames: false, rawLogos: true,
  posterScore: 'none',
  hiddenLabels: [], hiddenFolderLabels: [], engineOnce: true,
  notifyReminders: true, notifyEpisodes: false,
};

const key = (id: string) => (id === 'default' ? 'watchtivo.prefs' : `watchtivo.prefs.${id}`);
let profile = '';
let state: Prefs = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Vóór het eerste scherm inlezen, zodat bijvoorbeeld de tabbalk meteen klopt. */
export async function loadPrefs(id: string) {
  if (id === profile) return;
  profile = id;
  loaded = false;
  let next = DEFAULTS;
  try {
    const raw = await AsyncStorage.getItem(key(id));
    const saved = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
    // Keuzes die niet meer in Instellingen staan, mogen ook niet stiekem actief blijven
    for (const k of Object.keys(saved)) if (!(k in DEFAULTS)) delete (saved as Record<string, unknown>)[k];
    // Ondertitels bij live tv zijn geen keuze meer
    if ((saved.subtitles as string) === 'always') saved.subtitles = 'vod';
    if ((saved.subtitles as string) === 'live') saved.subtitles = 'off';
    // Eerst was dit één keuze voor intro en samenvatting samen
    if (saved.autoSkipRecap === undefined && saved.autoSkipIntro) saved.autoSkipRecap = true;
    // De speler van Apple is geen keuze meer
    for (const k of ['engineLive', 'engineVOD'] as const) if ((saved[k] as string) === 'apple' || !saved.engineOnce) delete saved[k];
    // In 1.79.0 was TheTVDB nog een metadata-bron; nu is het een keuze voor afleveringen
    if ((saved.posterSource as string) === 'tvdb') { delete saved.posterSource; saved.episodeSource = 'tvdb'; }
    // Vroeger was handmatig de standaard: wie de mappen al eens versleepte, houdt zijn eigen volgorde
    if (!saved.channelFolderSort) {
      const live = await AsyncStorage.getItem(id === 'default' ? 'watchtivo.live' : `watchtivo.live.${id}`);
      const order = live ? (JSON.parse(live) as { order?: object }).order : undefined;
      if (Object.keys(order ?? {}).some((k) => !/:(movie|series)$/.test(k))) saved.channelFolderSort = 'manual';
    }
    // Zenders en mappen hadden eerst samen één lijst
    if (saved.hiddenLabels && !saved.hiddenFolderLabels) saved.hiddenFolderLabels = saved.hiddenLabels;
    for (const k of ['hiddenLabels', 'hiddenFolderLabels'] as const) if (saved[k] && !ownChoice(saved[k])) delete saved[k];
    if (saved.subtitleStyle?.size === 22 && !saved.subtitleNormal30) saved.subtitleStyle.size = SUBTITLE_DEFAULT.size;
    delete saved.subtitleNormal30;
    // "Standaardstijl gebruiken" was eerst een schakelaar; nu herstel je de standaard met één knop
    const { system, ...style } = (saved.subtitleStyle ?? {}) as Partial<SubtitleStyle> & { system?: boolean };
    if (saved.subtitleStyle) saved.subtitleStyle = system ? SUBTITLE_DEFAULT : { ...SUBTITLE_DEFAULT, ...style };
    // De knop Afleveringen stond eerst altijd vooraan en is nu ook te verplaatsen
    if (saved.tools && !saved.tools.includes('episodes')) saved.tools = ['episodes', ...saved.tools];
    if (saved.tabs) { saved.tabs = saved.tabs.filter((t) => t !== 'index'); if (!saved.tabs.length) delete saved.tabs; }
    next = { ...DEFAULTS, ...saved, subtitleStyle: { ...SUBTITLE_DEFAULT, ...saved.subtitleStyle } };
  } catch { /* standaard */ }
  if (profile !== id) return;
  state = next;
  loaded = true;
  emit();
}
/** De opstartpagina van een ander profiel, zonder dat profiel te laden. */
export const readStartPage = async (id: string): Promise<TabID> => {
  try { return (JSON.parse((await AsyncStorage.getItem(key(id))) ?? '{}') as Partial<Prefs>).startPage ?? DEFAULTS.startPage; } catch { return DEFAULTS.startPage; }
};
export const getPrefs = () => state;
export function setPrefs(patch: Partial<Prefs>) {
  state = { ...state, ...patch };
  emit();
  if (loaded) AsyncStorage.setItem(key(profile), JSON.stringify(state)).catch(() => {});
}
export const setSubtitleStyle = (patch: Partial<SubtitleStyle>) => setPrefs({ subtitleStyle: { ...state.subtitleStyle, ...patch } });
export const deletePrefs = (id: string) => { AsyncStorage.removeItem(key(id)).catch(() => {}); };
const subscribePrefs = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Van welk profiel de keuzes nu geladen zijn; leeg zolang dat nog bezig is. */
export const usePrefsProfile = () => useSyncExternalStore(subscribePrefs, () => (loaded ? profile : ''));
export const usePrefs = () => useSyncExternalStore(subscribePrefs, () => state);
/** Alleen opnieuw tekenen als deze ene keuze verandert. */
export const usePref = <K extends keyof Prefs>(k: K): Prefs[K] => useSyncExternalStore(subscribePrefs, () => state[k]);

// MARK: Talen

export interface Language { code: string; name: string; test: RegExp }
/** Taal van een spoor herkennen aan de code (nl, nld, dut) of de naam. */
/** Op alfabet, zo staan ze ook in de lijsten. */
export const LANGUAGES: Language[] = [
  { code: 'ar', name: 'Arabisch', test: /^(ar|ara)\b|arabisch|arabic/i },
  { code: 'eu', name: 'Baskisch', test: /^(eu|eus|baq)\b|baskisch|basque|euskara/i },
  { code: 'bg', name: 'Bulgaars', test: /^(bg|bul)\b|bulgaars|bulgarian/i },
  { code: 'ca', name: 'Catalaans', test: /^(ca|cat)\b|catalaans|catalan|català/i },
  { code: 'zh', name: 'Chinees', test: /^(zh|zho|chi)\b|chinees|chinese/i },
  { code: 'da', name: 'Deens', test: /^(da|dan)\b|deens|danish/i },
  { code: 'de', name: 'Duits', test: /^(de|deu|ger)\b|duits|german|deutsch/i },
  { code: 'en', name: 'Engels', test: /^(en|eng)\b|engels|english/i },
  { code: 'et', name: 'Estisch', test: /^(et|est)\b|estisch|estonian/i },
  { code: 'fi', name: 'Fins', test: /^(fi|fin)\b|fins|finnish/i },
  { code: 'fr', name: 'Frans', test: /^(fr|fra|fre)\b|frans|french|français/i },
  { code: 'el', name: 'Grieks', test: /^(el|ell|gre)\b|grieks|greek/i },
  { code: 'he', name: 'Hebreeuws', test: /^(he|heb)\b|hebreeuws|hebrew/i },
  { code: 'hi', name: 'Hindi', test: /^(hi|hin)\b|hindi/i },
  { code: 'hu', name: 'Hongaars', test: /^(hu|hun)\b|hongaars|hungarian|magyar/i },
  { code: 'is', name: 'IJslands', test: /^(is|isl|ice)\b|ijslands|icelandic/i },
  { code: 'id', name: 'Indonesisch', test: /^(id|ind)\b(?!\s*\d)|indonesisch|indonesian/i },
  { code: 'it', name: 'Italiaans', test: /^(it|ita)\b|italiaans|italian/i },
  { code: 'ja', name: 'Japans', test: /^(ja|jpn)\b|japans|japanese/i },
  { code: 'ko', name: 'Koreaans', test: /^(ko|kor)\b|koreaans|korean/i },
  { code: 'hr', name: 'Kroatisch', test: /^(hr|hrv|scr)\b|kroatisch|croatian|hrvatski/i },
  { code: 'lv', name: 'Lets', test: /^(lv|lav)\b|^lets\b|latvian/i },
  { code: 'lt', name: 'Litouws', test: /^(lt|lit)\b|litouws|lithuanian/i },
  { code: 'nl', name: 'Nederlands', test: /^(nl|nld|dut)\b|nederlands|dutch/i },
  { code: 'no', name: 'Noors', test: /^(no|nor|nb|nob)\b|noors|norwegian/i },
  { code: 'uk', name: 'Oekraïens', test: /^(uk|ukr)\b|oekraïens|ukrainian/i },
  { code: 'fa', name: 'Perzisch', test: /^(fa|fas|per)\b|perzisch|persian|farsi/i },
  { code: 'pl', name: 'Pools', test: /^(pl|pol)\b|pools|polish|polski/i },
  { code: 'pt', name: 'Portugees', test: /^(pt|por)\b|portugees|portuguese|português/i },
  { code: 'ro', name: 'Roemeens', test: /^(ro|ron|rum)\b|roemeens|romanian/i },
  { code: 'ru', name: 'Russisch', test: /^(ru|rus)\b|russisch|russian/i },
  { code: 'sr', name: 'Servisch', test: /^(sr|srp|scc)\b|servisch|serbian|srpski/i },
  { code: 'sl', name: 'Sloveens', test: /^(sl|slv)\b|sloveens|slovenian|slovene/i },
  { code: 'sk', name: 'Slowaaks', test: /^(sk|slk|slo)\b|slowaaks|slovak/i },
  { code: 'es', name: 'Spaans', test: /^(es|spa)\b|spaans|spanish|español/i },
  { code: 'th', name: 'Thais', test: /^(th|tha)\b|^thais?\b/i },
  { code: 'cs', name: 'Tsjechisch', test: /^(cs|ces|cze)\b|tsjechisch|czech/i },
  { code: 'tr', name: 'Turks', test: /^(tr|tur)\b|turks|turkish|türkçe/i },
  { code: 'vi', name: 'Vietnamees', test: /^(vi|vie)\b|vietnamees|vietnamese/i },
  { code: 'sv', name: 'Zweeds', test: /^(sv|swe)\b|zweeds|swedish/i },
];
export const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name;
/** Herkenning van een taal als tekst, voor de spelers in de eigen app. */
export const languagePattern = (code: string) => LANGUAGES.find((l) => l.code === code)?.test.source ?? '';
const isForced = (label: string) => /forced|geforceerd/i.test(label);

const REGIONAL: Record<string, RegExp> = {
  nl: /vlaams|flemish|vlaanderen|belgi|\bnl[-_ ]?be\b|\(\s*be\s*\)|\bvls\b/i,
  pt: /bra[sz]il|\bpt[-_ ]?br\b/i,
  es: /latin|m[eé]xic|\bes[-_ ]?(419|mx)\b/i,
  fr: /canad|qu[eé]b|\bfr[-_ ]?ca\b/i,
};
const EXTRA = /\b(sdh|cc|hi)\b|slechthorend|hearing|commenta/i;

/** Beste spoor in deze taal; geforceerde ondertitels (alleen voor anderstalige stukjes) tellen apart. */
export function findTrack<T extends { label: string; language?: string; picture?: string }>(tracks: T[], code: string, forced = false): T | undefined {
  const test = LANGUAGES.find((l) => l.code === code)?.test;
  if (!test) return undefined;
  const same = tracks.filter((t) => isForced(t.label) === forced && ((t.language && test.test(t.language)) || test.test(t.label)));
  // Liefst tekst (die volgt je eigen stijl) en de gewone versie: een plaatje, Vlaams, Braziliaans enz. of met beschrijving van geluiden alleen als er niets anders is
  const odd = (t: T) => (REGIONAL[code]?.test(`${t.language ?? ''} ${t.label}`) ? 2 : 0) + (EXTRA.test(t.label) ? 1 : 0) + (t.picture ? 0.5 : 0);
  return same.reduce<T | undefined>((best, t) => (!best || odd(t) < odd(best) ? t : best), undefined);
}

/**
 * Nette namen voor het menu: "Engels (ENG (srt))" wordt "Engels". Wat echt iets zegt blijft staan, zoals (SDH) of (Brasil);
 * komt dezelfde naam vaker voor, dan staat er een nummer achter.
 */
export function trackNames(tracks: { label: string; language?: string }[]): string[] {
  const used = new Map<string, number>();
  const nameOf = (code: string) => LANGUAGES.find((l) => l.test.test(code))?.name;
  return tracks.map((t) => {
    const clean = t.label.replace(/\b(srt|subrip|ass|ssa|(web)?vtt|(hdmv_)?pgs(_subtitle)?|mov_text|tx3g|dvd_?sub(title)?|dvb_?sub(title)?)\b/gi, '').replace(/\(\s*\)/g, '').trim();
    const [, base = clean, detail = ''] = /^([^()]+?)\s*\((.*)\)$/.exec(clean) ?? [];
    const name = /^[a-z]{2,3}$/i.test(base) ? nameOf(base) ?? base : base;
    const extra = detail.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    // Een taalcode of nog eens dezelfde taal voegt niets toe
    const same = !extra || extra.toLowerCase() === name.toLowerCase() || (/^[a-z]{2,3}$/i.test(extra) && (nameOf(extra) === name || extra.toLowerCase() === t.language?.toLowerCase()));
    const label = (same ? name : `${name} (${extra})`) || t.label;
    const n = (used.get(label) ?? 0) + 1;
    used.set(label, n);
    return n > 1 ? `${label} ${n}` : label;
  });
}

/** Taal voor beschrijvingen en titels van TMDB. */
export const META_LANGUAGES: { value: string; label: string }[] = [
  { value: 'nl-NL', label: 'Nederlands' }, { value: 'en-US', label: 'Engels' }, { value: 'de-DE', label: 'Duits' }, { value: 'fr-FR', label: 'Frans' }, { value: 'es-ES', label: 'Spaans' },
  { value: 'it-IT', label: 'Italiaans' }, { value: 'pt-PT', label: 'Portugees' }, { value: 'tr-TR', label: 'Turks' }, { value: 'pl-PL', label: 'Pools' }, { value: 'ar-SA', label: 'Arabisch' },
];
