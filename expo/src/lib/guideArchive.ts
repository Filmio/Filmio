import { File, Paths } from 'expo-file-system';
import { decode, parseTime } from './epg';
import { APP_NAME, OLD_NAME } from './store';
import type { Programme } from './types';

/**
 * De volledige tv-gids van de provider, als bestand. In het geheugen houden we maar een paar uur per
 * zender; voor "TV-gids" in de speler lezen we hier alle dagen van één zender uit.
 */
const MAX = 80 * 1024 * 1024;
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const file = (url: string, app = APP_NAME) => new File(Paths.cache, `${app}-xmltv-${hash(url)}.xml`);
const found = new Map<string, Programme[]>();

export async function saveGuide(url: string, text: string) {
  for (const key of found.keys()) if (key.startsWith(`${url}\n`)) found.delete(key);
  if (text.length > MAX) return;
  try {
    const f = file(url);
    if (!f.exists) f.create();
    await f.write(text);
    const old = file(url, OLD_NAME);
    if (old.exists) old.delete();
  } catch {
    // zonder bestand tonen we alleen de komende uren
  }
}

/** Tekst tussen <naam …> en </naam> binnen één programma. */
function tagText(text: string, name: string, from: number, to: number): string | undefined {
  const open = text.indexOf(`<${name}`, from);
  if (open < 0 || open >= to) return undefined;
  const start = text.indexOf('>', open) + 1;
  const end = text.indexOf(`</${name}>`, start);
  return start > 0 && end > start && end <= to ? text.slice(start, end) : undefined;
}

function parseChannel(text: string, epgID: string): Programme[] {
  const needle = `channel="${epgID}"`;
  const out: Programme[] = [];
  let pos = 0;
  while (true) {
    const at = text.indexOf(needle, pos);
    if (at < 0) break;
    pos = at + needle.length;
    const open = text.lastIndexOf('<', at);
    if (!text.startsWith('<programme', open)) continue;
    const tagEnd = text.indexOf('>', at);
    const close = text.indexOf('</programme>', tagEnd);
    if (tagEnd < 0 || close < 0) break;
    const tag = text.slice(open, tagEnd);
    const start = parseTime(tag.match(/start="([^"]*)"/)?.[1] ?? '');
    const stop = parseTime(tag.match(/stop="([^"]*)"/)?.[1] ?? '');
    const title = decode(tagText(text, 'title', tagEnd, close) ?? '');
    if (stop > start && title) {
      const desc = decode((tagText(text, 'desc', tagEnd, close) ?? '').slice(0, 1500)).replace(/\s+/g, ' ');
      const icon = text.indexOf('<icon', tagEnd);
      const image = icon > 0 && icon < close ? text.slice(icon, close).match(/src="(https?:[^"]+)"/)?.[1] : undefined;
      out.push({ start, stop, title, desc: desc || undefined, ...(image ? { image: decode(image) } : {}) });
    }
    pos = close;
  }
  out.sort((a, b) => a.start - b.start);
  // Sommige gidsen noemen een programma dubbel
  return out.filter((p, i) => !i || p.start !== out[i - 1].start);
}

/** Alle programma's van één zender; de eerste bron die de zender kent, telt. */
export async function readGuide(urls: string[], epgID: string): Promise<Programme[]> {
  for (const url of urls) {
    const key = `${url}\n${epgID}`;
    let list = found.get(key);
    if (!list) {
      try {
        const now = file(url);
        const f = now.exists ? now : file(url, OLD_NAME);
        if (!f.exists) continue;
        list = parseChannel(await f.text(), epgID);
        if (found.size > 40) found.clear();
        found.set(key, list);
      } catch {
        continue;
      }
    }
    if (list.length) return list;
  }
  return [];
}
