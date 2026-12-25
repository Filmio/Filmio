import { downloadText } from './playlist';
import type { Programme } from './types';

export type EPG = Record<string, Programme[]>;
/** Zo ver terug blijven programma's in de grote tv-gids staan: van zenders die je kunt terugkijken een dag, anders alleen wat net geweest is */
export const BACK = { replay: 24 * 3600_000, normal: 2 * 3600_000 };

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'" };
export const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (m) => ENTITIES[m] ?? m).trim();

/** XMLTV-tijd "20261221190000 +0100" naar milliseconden. */
export function parseTime(value: string): number {
  if (value.length < 12) return NaN;
  const y = +value.slice(0, 4), mo = +value.slice(4, 6), d = +value.slice(6, 8), h = +value.slice(8, 10), mi = +value.slice(10, 12);
  const s = value.length >= 14 ? +value.slice(12, 14) : 0;
  let ms = Date.UTC(y, mo - 1, d, h, mi, Number.isFinite(s) ? s : 0);
  const tz = value.slice(14).trim();
  if (/^[+-]\d{4}$/.test(tz)) {
    const sign = tz[0] === '-' ? -1 : 1;
    ms -= sign * (+tz.slice(1, 3) * 60 + +tz.slice(3, 5)) * 60000;
  }
  return ms;
}

function attr(tag: string, name: string): string | undefined {
  const i = tag.indexOf(`${name}="`);
  if (i < 0) return undefined;
  const start = i + name.length + 2;
  const end = tag.indexOf('"', start);
  return end > start ? tag.slice(start, end) : undefined;
}

/** Tekst tussen <naam …> en </naam>. */
function inner(body: string, name: string): string | undefined {
  const open = body.indexOf(`<${name}`);
  if (open < 0) return undefined;
  const start = body.indexOf('>', open) + 1;
  const end = body.indexOf(`</${name}>`, start);
  return start > 0 && end > start ? body.slice(start, end) : undefined;
}

/**
 * Op volgorde en zonder overlap. Sommige aanbieders sturen voor één zender twee gidsen door elkaar, met net andere tijden;
 * dan staan programma's over elkaar heen.
 */
export function tidy(programmes: Programme[]): Programme[] {
  const MINUTE = 60_000;
  const out: Programme[] = [];
  let spare: Programme | undefined;
  // Valt er een gat waar een overgeslagen programma grotendeels in past, dan komt dat er alsnog in
  const fill = (until: number) => {
    const last = out[out.length - 1];
    if (spare && last && spare.stop > last.stop) {
      const start = Math.max(spare.start, last.stop), stop = Math.min(spare.stop, until);
      if (stop - start > 0.6 * (spare.stop - spare.start)) out.push({ ...spare, start, stop });
    }
    spare = undefined;
  };
  for (const p of [...programmes].sort((a, b) => a.start - b.start || a.stop - b.stop)) {
    if (!(p.stop > p.start)) continue;
    const last = out[out.length - 1];
    const over = last ? last.stop - p.start : 0;
    if (over > 0) {
      const lasts = last.stop - last.start;
      // Een paar minuten uitloop, of een blok dat de hele dag beslaat: dat houdt op waar het volgende begint
      if (p.start > last.start && ((over <= 3 * MINUTE && p.stop - last.stop > 3 * MINUTE) || (lasts > 5 * 3600_000 && p.stop - p.start < lasts / 2))) out[out.length - 1] = { ...last, stop: p.start };
      else { if (!spare || p.stop > spare.stop) spare = p; continue; }
    }
    fill(p.start);
    out.push(p);
  }
  fill(Infinity);
  return out;
}

/**
 * Haalt de tv-gids op en bewaart alleen programma's van 2 uur (terugkijken: een dag) terug tot 25 uur vooruit voor zenders
 * uit de playlist. Snelle verwerking met indexOf (geen zware regex) in kleine stukjes.
 */
export async function loadEPG(url: string, channelIDs: Set<string>, replayIDs: Set<string>, onProgress: (fraction: number) => void, onText?: (text: string) => void, /** false = niet meer nodig, bijvoorbeeld na een time-out */ isActive: () => boolean = () => true): Promise<EPG> {
  const text = await downloadText(url, (f) => onProgress(f * 0.8), 60000, 150 * 1024 * 1024);
  const now = Date.now();
  const horizon = now + 25 * 3600_000;
  const epg: EPG = {};
  let pos = 0;
  let count = 0;
  let since = Date.now();
  const length = text.length;
  while (true) {
    const open = text.indexOf('<programme', pos);
    if (open < 0) break;
    const tagEnd = text.indexOf('>', open);
    const close = text.indexOf('</programme>', tagEnd);
    if (tagEnd < 0 || close < 0) break;
    pos = close + 12;
    const tag = text.slice(open, tagEnd);
    const channel = attr(tag, 'channel');
    if (channel && channelIDs.has(channel)) {
      const stop = parseTime(attr(tag, 'stop') ?? '');
      const start = parseTime(attr(tag, 'start') ?? '');
      if (stop > now - (replayIDs.has(channel) ? BACK.replay : BACK.normal) && start < horizon) {
        // Alleen binnen dit programma zoeken: ontbreekt er iets, dan zou anders steeds het hele bestand worden doorlopen
        const body = text.slice(tagEnd + 1, close);
        const title = decode(inner(body, 'title') ?? '');
        if (title) {
          const item: Programme = { start, stop, title };
          const past = stop < now;
          if (start < now + 6 * 3600_000) item.desc = decode((inner(body, 'desc') ?? '').slice(0, past ? 500 : 240)).replace(/\s+/g, ' ') || undefined;
          // Beeld bij wat je kunt terugkijken, zodat het venster in de tv-gids meteen klaar is
          const icon = past && replayIDs.has(channel) ? body.indexOf('<icon') : -1;
          if (icon >= 0) { const image = attr(body.slice(icon), 'src'); if (image?.startsWith('http')) item.image = decode(image); }
          (epg[channel] ??= []).push(item);
        }
      }
    }
    // Steeds even pauze, zodat je de app gewoon kunt blijven gebruiken
    if (++count % 100 === 0 && Date.now() - since > 12) {
      if (!isActive()) return {};
      onProgress(0.8 + 0.2 * (pos / length));
      await new Promise((r) => setTimeout(r, 4));
      since = Date.now();
    }
  }
  for (const id of Object.keys(epg)) epg[id] = tidy(epg[id]);
  onText?.(text);
  onProgress(1);
  return epg;
}

export function nowAndNext(list: Programme[] | undefined, at = Date.now()) {
  if (!list?.length) return {};
  const index = list.findIndex((p) => p.start <= at && p.stop > at);
  return { now: index >= 0 ? list[index] : undefined, next: index >= 0 ? list[index + 1] : list.find((p) => p.start > at) };
}
