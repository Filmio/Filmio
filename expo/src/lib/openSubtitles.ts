import { File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { OPENSUBTITLES_KEY } from './keys';
import { techFromName } from './sources';
import AsyncStorage, { APP_NAME } from './store';
import { fetchWithTimeout, J, type Json } from './utils';

/**
 * Ondertitels van OpenSubtitles. Zoeken mag onbeperkt, ophalen maar een paar keer per dag; daarom wordt elke
 * ondertitel die je kiest bewaard.
 */
const API = 'https://api.opensubtitles.com/api/v1';
const HEADERS = { 'Api-Key': OPENSUBTITLES_KEY, 'User-Agent': 'Watchtivo v1.0', 'X-User-Agent': 'Watchtivo v1.0', Accept: 'application/json' };
export const onlineSubtitlesReady = OPENSUBTITLES_KEY.length > 0;
/** Zoveel resultaten staan er hooguit in het menu */
const RESULTS = 12;
/** Sommige talen heten daar anders */
const CODES: Record<string, string> = { pt: 'pt-br,pt-pt', zh: 'zh-cn,zh-tw' };

export interface OnlineSubtitle { fileID: number; label: string; /** Zo vaak is hij gebruikt */ uses: number }
export interface Cue { start: number; end: number; text: string }
/** Welke film of aflevering; tmdb is bij een aflevering het nummer van de serie */
export interface SubtitleTarget { tmdb: number; season?: number; episode?: number }

const words = (name: string) => new Set(name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
const kindOf = (name: string) => (/blu-?ray|bdrip|brrip|remux/i.test(name) ? 'BluRay' : /web-?(dl|rip)?\b/i.test(name) ? 'WEB' : /hdtv/i.test(name) ? 'HDTV' : /dvd/i.test(name) ? 'DVD' : undefined);

const found = new Map<string, OnlineSubtitle[]>();
/** Ondertitels in deze taal, met die het best bij je bestand past bovenaan. Geeft een fout als het zoeken niet lukt. */
export async function searchSubtitles(target: SubtitleTarget, language: string, /** Naam van het bestand dat speelt */ playing: string): Promise<OnlineSubtitle[]> {
  const series = target.season !== undefined;
  // De dienst wil de vragen op alfabet hebben
  const params: Record<string, string> = series
    ? { episode_number: String(target.episode), languages: CODES[language] ?? language, parent_tmdb_id: String(target.tmdb), season_number: String(target.season) }
    : { languages: CODES[language] ?? language, tmdb_id: String(target.tmdb) };
  const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const key = `${query}|${playing}`;
  const known = found.get(key);
  if (known) return known;
  const res = await fetchWithTimeout(`${API}/subtitles?${query}`, { headers: HEADERS }, 15_000);
  if (!res.ok) throw new Error(String(res.status));
  const mine = words(playing);
  const quality = techFromName(playing).resolution;
  const kind = kindOf(playing);
  const list = J.arr(((await res.json()) as Json).data).flatMap((x) => {
    const a = J.obj(J.obj(x)?.attributes);
    const files = J.arr(a?.files);
    const fileID = J.int(J.obj(files[0])?.file_id);
    // In stukken geknipt of alleen voor anderstalige zinnen: daar heb je hier niets aan
    if (!a || !fileID || files.length > 1 || a.foreign_parts_only === true) return [];
    const release = J.str(a.release) ?? J.str(J.obj(files[0])?.file_name) ?? '';
    const [q, k] = [techFromName(release).resolution, kindOf(release)];
    const machine = a.ai_translated === true || a.machine_translated === true;
    const uses = J.int(a.download_count) ?? 0;
    const shared = [...words(release)].filter((w) => mine.has(w)).length;
    const label = `${[q, k].filter(Boolean).join(' ') || release.replace(/[._]+/g, ' ').trim() || 'Ondertitel'}${a.hearing_impaired === true ? ' (SDH)' : ''}${machine ? ' (vertaald)' : ''}`;
    const score = shared * 2 + (k && k === kind ? 4 : 0) + (q && q === quality ? 2 : 0) + Math.log10(uses + 1) + (a.from_trusted === true ? 1 : 0) - (a.hearing_impaired === true ? 3 : 0) - (machine ? 8 : 0);
    return [{ fileID, label, uses, score }];
  }).sort((a, b) => b.score - a.score).slice(0, RESULTS).map(({ fileID, label, uses }): OnlineSubtitle => ({ fileID, label, uses }));
  found.set(key, list);
  return list;
}

const decode = (s: string) => s.replace(/<[^>]*>|\{\\[^}]*\}/g, '').replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&').trim();
const seconds = (h: string | undefined, m: string, s: string, ms: string) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;
/** Leest een .srt- of .vtt-bestand */
function parseCues(raw: string): Cue[] {
  const out: Cue[] = [];
  for (const block of raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)) {
    const lines = block.split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const t = [...lines[i].matchAll(/(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/g)];
    if (t.length < 2) continue;
    const text = lines.slice(i + 1).map(decode).filter(Boolean).join('\n');
    const [start, end] = t.map((m) => seconds(m[1], m[2], m[3], m[4]));
    if (text && end > start) out.push({ start, end, text });
  }
  return out.sort((a, b) => a.start - b.start);
}
/** De tekst op dit moment; praten er twee door elkaar, dan onder elkaar */
const cueAt = (cues: Cue[], at: number): string => {
  // Eerste regel die later begint: alles wat nu in beeld hoort, staat er vlak voor
  let low = 0, high = cues.length;
  while (low < high) { const mid = (low + high) >> 1; if (cues[mid].start <= at) low = mid + 1; else high = mid; }
  return cues.slice(Math.max(0, low - 6), low).filter((c) => c.end > at).map((c) => c.text).join('\n');
};

/** Valt onder de cache bij Instellingen → Opslag */
const file = (fileID: number) => new File(Paths.cache, `${APP_NAME}-catalogue-sub-${fileID}.srt`);
export class SubtitleError extends Error {}
/** De regels van een ondertitel; van het toestel als je hem al eens koos. */
export async function openSubtitle(fileID: number): Promise<Cue[]> {
  try {
    const f = file(fileID);
    if (f.exists) { const cues = parseCues(await f.text()); if (cues.length) return cues; }
  } catch {
    // dan opnieuw ophalen
  }
  const res = await fetchWithTimeout(`${API}/download`, { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ file_id: fileID, sub_format: 'srt' }) }, 20_000)
    .catch(() => { throw new SubtitleError('OpenSubtitles is niet bereikbaar'); });
  const answer = await res.json().then((x) => J.obj(x), () => undefined);
  const link = J.str(answer?.link);
  if (!res.ok || !link) throw new SubtitleError(res.status === 406 || J.int(answer?.remaining) === 0 ? 'Het maximum aantal ondertitels voor vandaag is bereikt' : 'Deze ondertitel is niet op te halen');
  const raw = await fetchWithTimeout(link, {}, 20_000).then((r) => (r.ok ? r.text() : ''), () => '');
  const cues = parseCues(raw);
  if (!cues.length) throw new SubtitleError('Deze ondertitel is niet op te halen');
  try {
    const f = file(fileID);
    if (!f.exists) f.create();
    await f.write(raw);
  } catch {
    // bewaren is optioneel
  }
  return cues;
}

/** Gekozen ondertitel per film of aflevering: kijk je later verder, dan staat hij er weer */
export interface ChosenSubtitle { fileID: number; label: string; /** Zoveel seconden later (of eerder) tonen */ offset: number }
const CHOSEN = 'watchtivo.onlineSubtitles';
const KEEP = 200;
let chosen: Record<string, ChosenSubtitle> = {};
const loaded = AsyncStorage.getItem(CHOSEN).then((raw) => { if (raw) chosen = { ...(JSON.parse(raw) as typeof chosen), ...chosen }; }).catch(() => {});
export const chosenSubtitle = async (itemID: string) => { await loaded; return chosen[itemID] as ChosenSubtitle | undefined; };
export async function keepSubtitle(itemID: string, choice?: ChosenSubtitle) {
  await loaded;
  const { [itemID]: before, ...rest } = chosen;
  if (!before && !choice) return;
  chosen = Object.fromEntries(Object.entries(choice ? { ...rest, [itemID]: choice } : rest).slice(-KEEP));
  AsyncStorage.setItem(CHOSEN, JSON.stringify(chosen)).catch(() => {});
}

/** De regel die nu in beeld hoort. Tussen twee tijdmeldingen van de speler door telt dit zelf verder. */
export function useCue(cues: Cue[] | undefined, position: number, playing: boolean, offset: number): string {
  const [text, setText] = useState('');
  const from = useRef({ position, at: Date.now() });
  useEffect(() => { from.current = { position, at: Date.now() }; }, [position, playing]);
  useEffect(() => {
    if (!cues) { setText(''); return; }
    const read = () => {
      // Hooguit een seconde vooruit rekenen: hapert het beeld, dan wacht de tekst ook
      const passed = playing ? Math.min(1, (Date.now() - from.current.at) / 1000) : 0;
      setText(cueAt(cues, from.current.position + passed - offset));
    };
    read();
    const t = setInterval(read, 100);
    return () => clearInterval(t);
  }, [cues, playing, offset]);
  return text;
}
