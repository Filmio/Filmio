import AsyncStorage from '@/lib/store';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import type { StreamTech } from './types';
import { stash } from './utils';

// MARK: - Instellingen (Instellingen → Bronnen)

/** auto = meteen de bovenste bron afspelen, manual = eerst het scherm Kies bron */
export type SourceMode = 'auto' | 'manual';
export type SourceSort = 'server' | 'quality' | 'size';
export interface SourcePrefs {
  mode: SourceMode;
  sort: SourceSort;
  resumeLast: boolean;
  continueDirect: boolean;
}

export const SOURCE_MODES: { value: SourceMode; label: string }[] = [
  { value: 'auto', label: 'Automatisch' },
  { value: 'manual', label: 'Handmatig' },
];
export const SOURCE_SORTS: { value: SourceSort; label: string }[] = [
  { value: 'server', label: 'Servervolgorde' },
  { value: 'quality', label: 'Kwaliteit' },
  { value: 'size', label: 'Bestandsgrootte' },
];

const prefsKey = (id: string) => (id === 'default' ? 'watchtivo.sourcePrefs' : `watchtivo.sourcePrefs.${id}`);
const LAST_KEY = 'watchtivo.lastSources';
const STANDARD: SourcePrefs = { mode: 'manual', sort: 'quality', resumeLast: true, continueDirect: true };
let profile = 'default';
let prefs = STANDARD;
let last: Record<string, string> = {};
const listeners = new Set<() => void>();
AsyncStorage.getItem(LAST_KEY).then((l) => { if (l) last = JSON.parse(l); }).catch(() => {});
/** Elk profiel heeft eigen keuzes; een nieuw profiel begint met de standaard. */
export function setSourceProfile(id: string) {
  profile = id;
  prefs = STANDARD;
  listeners.forEach((f) => f());
  AsyncStorage.getItem(prefsKey(id)).then((p) => {
    if (!p || profile !== id) return;
      const { mode, sort, resumeLast, continueDirect } = JSON.parse(p) as { mode?: string; sort?: string; resumeLast?: boolean; continueDirect?: boolean };
      prefs = {
        // Eerdere keuzes "Beste kwaliteit" en "Eerste bron" speelden ook meteen af
        mode: mode === 'auto' || mode === 'best' || mode === 'first' ? 'auto' : 'manual',
        sort: mode === 'best' ? 'quality' : SOURCE_SORTS.find((x) => x.value === sort)?.value ?? 'server',
        resumeLast: resumeLast ?? STANDARD.resumeLast, continueDirect: continueDirect ?? STANDARD.continueDirect,
      };
      listeners.forEach((f) => f());
  }).catch(() => {});
}

export const getSourcePrefs = () => prefs;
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
  loadTech?: () => Promise<StreamTech | undefined>;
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

const qualityScore = (t?: StreamTech) =>
  (t?.resolution === '8K' ? 8000 : t?.resolution === '4K' ? 4000 : t?.resolution === '1080p' ? 1080 : t?.resolution === '720p' ? 720 : Number.parseInt(t?.resolution ?? '0', 10) || 0)
  + (t?.hdr && t.hdr !== 'SDR' ? 50 : 0) + (t?.sizeBytes ? Math.min(40, t.sizeBytes / 1e9) : 0);

export function sortSources(options: SourceOption[], sort: SourceSort): SourceOption[] {
  const list = [...options];
  const tech = (o: SourceOption) => ({ ...techFromName(o.rawName), ...o.tech });
  if (sort === 'quality') list.sort((a, b) => qualityScore(tech(b)) - qualityScore(tech(a)));
  else if (sort === 'size') list.sort((a, b) => (b.tech?.sizeBytes ?? 0) - (a.tech?.sizeBytes ?? 0));
  return list;
}

export function rememberSource(key: string, id: string) {
  last = { ...last, [key]: id };
  AsyncStorage.setItem(LAST_KEY, JSON.stringify(last)).catch(() => {});
}

/** Bij Automatisch even wachten op resolutie en grootte, maar nooit langer dan dit */
const KNOW_WITHIN = 2500;
let choosing = false;

/** Aanbieders zetten dezelfde film vaak in meer mappen. Dat is één bron: hetzelfde bestand, of precies even groot en lang. */
function distinct(options: SourceOption[]): SourceOption[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    const file = o.tech?.sizeBytes && o.tech.duration ? `${o.tech.sizeBytes}|${o.tech.duration}` : undefined;
    const keys = [o.url?.split(/[?#]/)[0], file].filter((k): k is string => !!k);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

/** Afspelen volgens Instellingen → Speler → Bronnen: direct, of eerst het scherm "Kies bron". Is er maar één bron, dan altijd direct. */
export function chooseAndPlay(req: SourceRequest) {
  if (!req.options.length) return;
  const options = distinct(req.options);
  const playOption = (o: SourceOption) => { rememberSource(req.key, o.id); o.play(); };
  if (options.length === 1) { playOption(options[0]); return; }
  if (prefs.resumeLast && req.resuming) {
    const prev = req.options.find((o) => o.id === last[req.key]);
    if (prev) { playOption(prev); return; }
  }
  if (prefs.mode === 'auto') {
    if (prefs.sort === 'server') { playOption(options[0]); return; }
    if (choosing) return; // al bezig na een eerdere tik
    choosing = true;
    const known = options.map((o) => ({ ...o }));
    const load = Promise.all(known.map(async (o) => { o.tech ??= await o.loadTech?.().catch(() => undefined); }));
    Promise.race([load, new Promise((done) => setTimeout(done, KNOW_WITHIN))])
      .then(() => playOption(sortSources(known, prefs.sort)[0]))
      .finally(() => { choosing = false; });
    return;
  }
  // Alvast ophalen, zodat het beeld er bij het openen meestal al staat
  Image.prefetch([req.imageURL, req.logoURL].filter((x): x is string => !!x)).catch(() => {});
  router.push({ pathname: '/source-picker', params: { key: stash({ ...req, options }) } });
}

export const formatSize = (bytes?: number) =>
  bytes ? (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2).replace('.', ',')} GB` : `${Math.round(bytes / 1e6)} MB`) : undefined;

/** Streamingdienst herkennen uit de categorie of naam in de playlist (bv. "Disney+", "NETFLIX FILMS"). */
const STREAM_SERVICES: { name: string; color: string; test: RegExp }[] = [
  { name: 'Netflix', color: '#E50914', test: /netflix|\bnf\b/i },
  { name: 'Disney+', color: '#2C7BE5', test: /disney/i },
  { name: 'Prime Video', color: '#00A8E1', test: /prime|amazon/i },
  { name: 'HBO Max', color: '#8B5CF6', test: /hbo|\bmax\b/i },
  { name: 'Apple TV+', color: '#F5F5F7', test: /apple/i },
  { name: 'Paramount+', color: '#0064FF', test: /paramount/i },
  { name: 'SkyShowtime', color: '#5B2BE0', test: /sky ?showtime|\bsky\b/i },
  { name: 'Videoland', color: '#E4002B', test: /videoland/i },
  { name: 'Viaplay', color: '#E5197E', test: /viaplay/i },
  { name: 'Hulu', color: '#1CE783', test: /hulu/i },
  { name: 'Peacock', color: '#F5F5F7', test: /peacock/i },
];

export function streamService(...texts: (string | undefined)[]) {
  const all = texts.filter(Boolean).join(' ');
  return STREAM_SERVICES.find((s) => s.test.test(all));
}
