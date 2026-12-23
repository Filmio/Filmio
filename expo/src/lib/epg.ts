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

/**
 * Haalt de tv-gids op en bewaart alleen programma's van 2 uur (terugkijken: een dag) terug tot 18 uur vooruit voor zenders
 * uit de playlist. Snelle verwerking met indexOf (geen zware regex) in kleine stukjes.
 */
export async function loadEPG(url: string, channelIDs: Set<string>, replayIDs: Set<string>, onProgress: (fraction: number) => void, onText?: (text: string) => void): Promise<EPG> {
  const text = await downloadText(url, (f) => onProgress(f * 0.8), 60000, 150 * 1024 * 1024);
  const now = Date.now();
  const horizon = now + 18 * 3600_000;
  const epg: EPG = {};
  let pos = 0;
  let count = 0;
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
        const t = text.indexOf('<title', tagEnd);
        if (t >= 0 && t < close) {
          const tStart = text.indexOf('>', t) + 1;
          const tEnd = text.indexOf('</title>', tStart);
          if (tEnd > tStart) {
            const title = decode(text.slice(tStart, tEnd));
            if (title) {
              const item: Programme = { start, stop, title };
              const d = start < now + 6 * 3600_000 ? text.indexOf('<desc', tEnd) : -1;
              if (d >= 0 && d < close) {
                const dStart = text.indexOf('>', d) + 1;
                const dEnd = text.indexOf('</desc>', dStart);
                if (dEnd > dStart && dEnd < close) item.desc = decode(text.slice(dStart, Math.min(dEnd, dStart + (stop < now ? 500 : 240)))).replace(/\s+/g, ' ') || undefined;
              }
              // Beeld bij wat je kunt terugkijken, zodat het venster in de tv-gids meteen klaar is
              const i = stop < now && replayIDs.has(channel) ? text.indexOf('<icon', tagEnd) : -1;
              if (i >= 0 && i < close) { const image = attr(text.slice(i, text.indexOf('>', i)), 'src'); if (image?.startsWith('http')) item.image = decode(image); }
              (epg[channel] ??= []).push(item);
            }
          }
        }
      }
    }
    if (++count % 4000 === 0) {
      onProgress(0.8 + 0.2 * (pos / length));
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  for (const list of Object.values(epg)) list.sort((a, b) => a.start - b.start);
  onText?.(text);
  onProgress(1);
  return epg;
}

export function nowAndNext(list: Programme[] | undefined, at = Date.now()) {
  if (!list?.length) return {};
  const index = list.findIndex((p) => p.start <= at && p.stop > at);
  return { now: index >= 0 ? list[index] : undefined, next: index >= 0 ? list[index + 1] : list.find((p) => p.start > at) };
}
