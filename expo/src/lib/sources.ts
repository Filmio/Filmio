import AsyncStorage from '@/lib/store';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getPrefs, LANGUAGES } from './prefs';
import type { StreamTech, WatchProgress } from './types';
import { stash } from './utils';

// MARK: - Instellingen (Instellingen → Bronnen)

/** auto = meteen de bovenste bron afspelen, manual = eerst het scherm Kies bron */
export type SourceMode = 'auto' | 'manual';
export type SourceSort = 'picture' | 'sound' | 'small' | 'balanced' | 'language' | 'custom';
/** Waar je bij Zelf kiezen op kunt letten */
export type SortKey = 'audio' | 'picture' | 'hdr' | 'sound' | 'subtitles' | 'large' | 'small';
export const SORT_KEYS: Record<SortKey, string> = {
  audio: 'Mijn audiotaal', picture: 'Beeldkwaliteit', hdr: 'Kleur (HDR)', sound: 'Geluid', subtitles: 'Ondertitels in mijn taal', large: 'Groot bestand eerst', small: 'Klein bestand eerst',
};
export interface SourcePrefs {
  mode: SourceMode;
  sort: SourceSort;
  /** Zelf kiezen: de volgorde, en wat ervan meetelt. Niets aangevinkt = zoals de server ze geeft */
  order: SortKey[];
  ticked: SortKey[];
  /** Verder kijken en Hervatten gaan meteen door met de bron die je eerder koos */
  resumeLast: boolean;
}

export const SOURCE_MODES: { value: SourceMode; label: string }[] = [
  { value: 'auto', label: 'Automatisch' },
  { value: 'manual', label: 'Handmatig' },
];
export const SOURCE_SORTS: { value: SourceSort; label: string }[] = [
  { value: 'picture', label: 'Beste beeld' },
  { value: 'sound', label: 'Beste geluid' },
  { value: 'small', label: 'Snel starten' },
  { value: 'balanced', label: 'Gebalanceerd' },
  { value: 'language', label: 'Mijn taal' },
  { value: 'custom', label: 'Zelf kiezen' },
];

const prefsKey = (id: string) => (id === 'default' ? 'watchtivo.sourcePrefs' : `watchtivo.sourcePrefs.${id}`);
const LAST_KEY = 'watchtivo.lastSources';
const STANDARD: SourcePrefs = { mode: 'manual', sort: 'picture', order: Object.keys(SORT_KEYS) as SortKey[], ticked: ['picture', 'hdr', 'sound'], resumeLast: true };
let profile = 'default';
let prefs = STANDARD;
/** Per film of serie de laatst gekozen bron; voor 1.103.0 alleen het nummer */
let last: Record<string, string | Picked> = {};
interface Picked { id: string; name: string; size?: number }
const listeners = new Set<() => void>();
AsyncStorage.getItem(LAST_KEY).then((l) => { if (l) last = JSON.parse(l); }).catch(() => {});
/** Elk profiel heeft eigen keuzes; een nieuw profiel begint met de standaard. */
export function setSourceProfile(id: string) {
  profile = id;
  prefs = STANDARD;
  listeners.forEach((f) => f());
  AsyncStorage.getItem(prefsKey(id)).then((p) => {
    if (!p || profile !== id) return;
      const { mode, sort, order, ticked, resumeLast } = JSON.parse(p) as { mode?: string; sort?: string; order?: string[]; ticked?: string[]; resumeLast?: boolean };
      const known = (list?: string[]) => (list ?? []).filter((k): k is SortKey => k in SORT_KEYS);
      prefs = {
        // Eerdere keuzes "Beste kwaliteit" en "Eerste bron" speelden ook meteen af
        mode: mode === 'auto' || mode === 'best' || mode === 'first' ? 'auto' : 'manual',
        // Voor 1.96.0 was er Kwaliteit, Bestandsgrootte en Servervolgorde
        sort: SOURCE_SORTS.find((x) => x.value === sort)?.value ?? (mode === 'best' || sort === 'quality' ? 'picture' : 'custom'),
        order: [...new Set([...known(order), ...(sort === 'size' ? ['large' as const] : []), ...STANDARD.order])],
        ticked: ticked ? known(ticked) : sort === 'size' ? ['large'] : sort === 'server' || !sort ? [] : STANDARD.ticked,
        resumeLast: resumeLast ?? STANDARD.resumeLast,
      };
      listeners.forEach((f) => f());
  }).catch(() => {});
}

export function setSourcePrefs(patch: Partial<SourcePrefs>) {
  prefs = { ...prefs, ...patch };
  AsyncStorage.setItem(prefsKey(profile), JSON.stringify(prefs)).catch(() => {});
  listeners.forEach((f) => f());
}
export function useSourcePrefs() {
  const [v, setV] = useState(prefs);
  useEffect(() => { const f = () => setV(prefs); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  return v;
}

// MARK: - Bronnen

export interface SourceOption {
  id: string;
  /** Adres van het bestand, om zelf de resolutie uit te lezen */
  url?: string;
  /** Naam van de playlist, bv. "Stream" */
  playlistName: string;
  /** Ruwe naam uit de playlist (voor taal/kwaliteit-herkenning) */
  rawName: string;
  /** Bij series: de aflevering, bv. "S1: E1" (staat achter de serienaam) */
  episode?: string;
  /** Derde regel: categorie of bestandstype */
  detail?: string;
  tech?: StreamTech;
  /** De gegevens zijn al bekend: meteen tonen, en intussen aanvullen uit het bestand */
  known?: boolean;
  loadTech?: () => Promise<StreamTech | undefined>;
  /** Van welke server of versie hij komt; een nieuwe lijst daarvan vervangt de oude */
  from?: string;
  play(): void;
}

export interface SourceRequest {
  /** Sleutel om de laatst gekozen bron te onthouden (film- of serie-id) */
  key: string;
  title: string;
  /** Jaar bij een film, of de aflevering bij een serie */
  year?: number;
  /** Beeld van de aflevering of poster van de film */
  imageURL?: string;
  /** Het beeld is liggend (een scène); een poster staat rechtop */
  wide?: boolean;
  /** Logo in plaats van de titel; dan is het beeld er een zonder tekst */
  logoURL?: string;
  /** Beter beeld dat nog opgezocht moet worden */
  loadImage?(): Promise<string | undefined>;
  options: SourceOption[];
  /** Bronnen die nog worden opgezocht: put zet of vervangt wat er van één server of versie komt */
  later?(put: (from: string, options: SourceOption[]) => void): Promise<unknown>;
  /** Bij een serie, zolang er nog geen bron is: bv. "S1: E2" */
  episode?: string;
  /** Er is niets gevonden */
  none?(): void;
  /** Hervatten (dan mag de laatst gekozen bron direct spelen) */
  resuming?: boolean;
}

/** Taal-/labelvoorvoegsel uit de playlistnaam, bv. "NL" uit "NL | Titel" of "MULTI" uit "[MULTI] Titel". */
function nameTag(raw: string): string | undefined {
  const m = raw.match(/^\s*[[(]?\s*([A-Za-z]{2,5}|4K|UHD)\s*[\])]?\s*[|:\-–—│┃｜¦❘‖•·]/);
  return m ? m[1].toUpperCase() : undefined;
}

/** Kwaliteit uit de naam als de server geen technische gegevens levert. */
export function techFromName(raw: string): StreamTech {
  const n = raw.toUpperCase();
  const t: StreamTech = {};
  if (/\b(4320P?|8K)\b/.test(n)) t.resolution = '8K';
  else if (/\b(2160P?|4K|UHD)\b/.test(n)) t.resolution = '4K';
  else if (/\b1080P?\b|FHD/.test(n)) t.resolution = '1080p';
  else if (/\b720P?\b/.test(n)) t.resolution = '720p';
  if (/\b(DV|DOLBY ?VISION)\b/.test(n)) t.hdr = 'Dolby Vision';
  else if (/\bHDR ?10 ?(\+|P(LUS)?\b)/.test(n)) t.hdr = 'HDR10+';
  else if (/\bHDR ?10\b/.test(n)) t.hdr = 'HDR10';
  else if (/\bHDR\b/.test(n)) t.hdr = 'HDR';
  else if (/\bHLG\b/.test(n)) t.hdr = 'HLG';
  if (/\bATMOS\b/.test(n)) t.audio = 'Dolby Atmos';
  else if (/\b(DDP|DD\+|EAC3|E-AC-3)\b/.test(n)) t.audio = 'Dolby Digital+';
  else if (/\b(DD5\.?1|AC3|DOLBY DIGITAL)\b/.test(n)) t.audio = 'Dolby Digital';
  const layout = n.match(/(?:^|[^0-9])([257])[. ]([01])(?!\.?\d)/);
  if (t.audio && layout) t.audio += ` ${layout[1]}.${layout[2]}`;
  else if (/(?:^|[^0-9])7\.1(?!\.?\d)/.test(n)) t.audio = /TRUE ?HD/.test(n) ? 'Dolby TrueHD 7.1' : /\bDTS/.test(n) ? 'DTS 7.1' : 'Surround 7.1';
  const tag = nameTag(raw);
  if (/\bMULTI\b/.test(n)) t.languages = ['MULTI'];
  else if (tag && !['4K', 'UHD'].includes(tag)) t.languages = [tag];
  return t;
}

/** Geluid als losse labels: Dolby Atmos en 7.1 (of 5.1) apart, zodat je ze meteen ziet. Atmos in de naam telt ook als het bestand het niet meldt. */
export function soundLabels(audio: string | undefined, rawName: string): string[] {
  const named = techFromName(rawName).audio;
  const atmos = /atmos/i.test(`${audio ?? ''} ${named ?? ''}`);
  const layoutOf = (x?: string) => x?.match(/ (\d\.\d)$/)?.[1];
  // Noemt de naam meer kanalen, dan geldt die: aanbieders geven vaak alleen het eerste spoor door
  const from = Number(layoutOf(named) ?? 0) > Number(layoutOf(audio) ?? 0) ? named : audio ?? named;
  const layout = layoutOf(from);
  const base = from?.replace(/ (\d\.\d|\dch)$/, '').trim();
  const surround = layout === '7.1' || layout === '5.1';
  return [
    atmos ? 'Dolby Atmos' : base === 'Surround' ? undefined : surround || !layout ? base : `${base} ${layout}`,
    surround ? layout : undefined,
  ].filter((x): x is string => !!x);
}

type Rule = SortKey | 'balanced';
const PRESETS: Record<Exclude<SourceSort, 'custom'>, Rule[]> = {
  picture: ['picture', 'hdr', 'large'], sound: ['sound', 'picture', 'hdr', 'large'], small: ['small'], balanced: ['balanced', 'sound', 'hdr'], language: ['audio', 'picture', 'hdr', 'large'],
};
const sortKeys = (p: SourcePrefs): Rule[] => (p.sort === 'custom' ? p.order.filter((k) => p.ticked.includes(k)) : PRESETS[p.sort]);

const lines = (t: StreamTech) => (t.resolution === '8K' ? 4320 : t.resolution === '4K' ? 2160 : Number.parseInt(t.resolution ?? '0', 10) || 0);
const HDR = ['HLG', 'HDR', 'HDR10', 'HDR10+', 'Dolby Vision'];
/** Groter dan dit telt bij Gebalanceerd niet meer als handig */
const HANDY = 8e9;
/** Zit deze taal erin? 2 = zeker, 1 = misschien (meertalig), 0 = weten we niet, -1 = nee */
function speaks(code: string, found: string[] | undefined, sure: boolean | undefined, tags: string[] | undefined): number {
  const language = LANGUAGES.find((l) => l.code === code);
  if (!language) return 0;
  if (found?.includes(language.name) || tags?.some((x) => language.test.test(x))) return 2;
  if (tags?.includes('MULTI')) return 1;
  return sure ? -1 : 0;
}
function score(o: SourceOption, t: StreamTech, rule: Rule): number {
  const size = t.sizeBytes ?? 0;
  switch (rule) {
    case 'picture': return lines(t);
    case 'hdr': return HDR.indexOf(t.hdr ?? '') + 1;
    case 'sound': { const labels = soundLabels(t.audio, o.rawName).join(' '); return (/atmos/i.test(labels) ? 100 : 0) + (Number(/(\d\.\d)/.exec(labels)?.[1] ?? /(\d\.\d)/.exec(t.audio ?? '')?.[1]) || 0) * 10; }
    case 'audio': return speaks(getPrefs().audioLang || getPrefs().metaLang.slice(0, 2), t.audioLanguages, t.sure?.audio, t.languages);
    case 'subtitles': return speaks(getPrefs().subtitleLang || getPrefs().metaLang.slice(0, 2), t.subtitles, t.sure?.subtitles, undefined);
    case 'large': return size;
    // Is de grootte niet bekend, dan onderaan
    case 'small': return size ? -size : -Infinity;
    case 'balanced': { const l = lines(t); return (l === 1080 ? 6 : l === 720 ? 4 : l > 1080 ? 3 : l ? 1 : 0) - (size > HANDY ? 2.5 : 0); }
  }
}
/** Op volgorde zoals gekozen bij Versies sorteren: eerst het belangrijkste, bij gelijke stand het volgende. */
export function sortSources(options: SourceOption[], by: SourcePrefs = prefs): SourceOption[] {
  const rules = sortKeys(by);
  const rated = options.map((o) => { const known = Object.fromEntries(Object.entries(o.tech ?? {}).filter(([, v]) => v !== undefined)); const t: StreamTech = { ...techFromName(o.rawName), ...known }; return { o, points: rules.map((r) => score(o, t, r)) }; });
  return rated.sort((a, b) => { for (let i = 0; i < rules.length; i++) if (a.points[i] !== b.points[i]) return b.points[i] > a.points[i] ? 1 : -1; return 0; }).map((x) => x.o);
}

export function rememberSource(key: string, o: SourceOption) {
  last = { ...last, [key]: { id: o.id, name: o.rawName, size: o.tech?.sizeBytes } };
  AsyncStorage.setItem(LAST_KEY, JSON.stringify(last)).catch(() => {});
}

/** Bij Automatisch even wachten op resolutie en grootte, maar nooit langer dan dit */
const KNOW_WITHIN = 2500;
let choosing = false;

/** Aanbieders zetten dezelfde film vaak in meer mappen. Dat is één bron: hetzelfde bestand, of precies even groot en lang. */
export function distinct(options: SourceOption[]): SourceOption[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    const file = o.tech?.sizeBytes && o.tech.duration ? `${o.tech.sizeBytes}|${o.tech.duration}` : undefined;
    // Op een Jellyfin-server hebben alle versies hetzelfde adres, met de versie erachter
    const version = o.url?.match(/[?&]mediaSourceId=[^&]+/i)?.[0] ?? '';
    const keys = [o.url && o.url.split(/[?#]/)[0] + version, file].filter((k): k is string => !!k);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

/** De bron van de vorige keer, als die er nog bij staat en je verder kijkt. */
export const lastSource = (key: string, options: SourceOption[]) => { const l = last[key]; const id = typeof l === 'string' ? l : l?.id; return prefs.resumeLast && id ? options.find((o) => o.id === id) : undefined; };

/** Het adres van de bron waarmee je hier eerder keek, om zonder vragen door te gaan. */
export function resumeURL(p?: WatchProgress): string | undefined {
  if (!prefs.resumeLast || !p?.streamURL || p.streamURL.startsWith('file:')) return undefined;
  return p.chosen || last[p.seriesID ?? p.id] ? p.streamURL : undefined;
}

const plain = (name: string) => name.toLowerCase().replace(/s\d+\W?e\d+/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Zoekt de gekozen bron terug in een nieuwe lijst: een server geeft dezelfde bron na een tijd soms een ander nummer. */
export function sameSource<T extends { name: string; tech?: StreamTech }>(key: string, list: T[]): T | undefined {
  const l = last[key];
  if (!l || typeof l === 'string') return undefined;
  return list.find((x) => x.name === l.name) ?? list.find((x) => !!l.size && x.tech?.sizeBytes === l.size) ?? list.find((x) => plain(x.name) === plain(l.name));
}

/** Afspelen volgens Instellingen → Speler → Bronnen: direct, of eerst het scherm "Kies bron". Is er maar één bron, dan altijd direct. Klaar zodra het afspelen begint. */
export async function chooseAndPlay(req: SourceRequest): Promise<void> {
  if (!req.options.length && !req.later) return;
  const options = distinct(req.options);
  const playOption = (o: SourceOption) => { rememberSource(req.key, o); o.play(); };
  if (options.length === 1 && !req.later) { playOption(options[0]); return; }
  const prev = req.resuming ? lastSource(req.key, req.options) : undefined;
  if (prev) { playOption(prev); return; }
  if (prefs.mode === 'auto') {
    if (!sortKeys(prefs).length) { playOption(options[0]); return; }
    if (choosing) return; // al bezig na een eerdere tik
    choosing = true;
    const known = options.map((o) => ({ ...o }));
    const load = Promise.all(known.map(async (o) => { o.tech ??= await o.loadTech?.().catch(() => undefined); }));
    await Promise.race([load, new Promise((done) => setTimeout(done, KNOW_WITHIN))])
      .then(() => playOption(sortSources(known)[0]))
      .finally(() => { choosing = false; });
    return;
  }
  // Alvast ophalen, zodat het beeld er bij het openen meestal al staat
  Image.prefetch([req.imageURL, req.logoURL].filter((x): x is string => !!x)).catch(() => {});
  router.push({ pathname: '/source-picker', params: { key: stash({ ...req, options }) } });
}

export const formatSize = (bytes?: number) =>
  bytes ? (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2).replace('.', ',')} GB` : `${Math.round(bytes / 1e6)} MB`) : undefined;
