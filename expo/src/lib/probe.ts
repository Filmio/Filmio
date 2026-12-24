import AsyncStorage from '@/lib/store';
import { fetch } from 'expo/fetch';
import { parseMedia } from './probeParse';
import type { StreamTech } from './types';

const KEY = 'watchtivo.probed.v3';
const CHUNK = 65_536;
let known: Record<string, StreamTech> = {};
const loaded = AsyncStorage.getItem(KEY).then((raw) => { if (raw) known = { ...JSON.parse(raw), ...known }; }).catch(() => {});

/** Een stukje van het bestand ophalen. Stopt meteen na het gevraagde stuk, ook als de server het hele bestand wil sturen. */
async function range(url: string, offset: number, length: number, signal: AbortSignal): Promise<{ bytes: Uint8Array; total?: number }> {
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, 8000);
  try {
    const res = await fetch(url, { headers: { Range: `bytes=${offset}-${offset + length - 1}` }, signal: stop.signal });
    if (res.status === 416) return { bytes: new Uint8Array() };
    if (!res.ok || !res.body) throw new Error('niet te lezen');
    // Server kent geen losse stukken en begint gewoon vooraan
    if (res.status === 200 && offset > 0) throw new Error('geen losse stukken');
    const total = Number(res.headers.get('content-range')?.split('/')[1]) || (res.status === 200 ? Number(res.headers.get('content-length')) || undefined : undefined);
    const reader = res.body.getReader();
    const bytes = new Uint8Array(length);
    let at = 0;
    while (at < length) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const part = value.subarray(0, length - at);
      bytes.set(part, at);
      at += part.length;
    }
    reader.cancel().catch(() => {});
    return { bytes: bytes.subarray(0, at), total };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    stop.abort(); // verbinding altijd loslaten: vaak mag er maar één tegelijk open zijn
  }
}

/** Resolutie, HDR, geluid, talen, ondertitels en grootte uit het begin van het bestand zelf, voor als de aanbieder ze niet doorgeeft. */
export async function probeFile(id: string, url: string, signal: AbortSignal): Promise<StreamTech | undefined> {
  await loaded;
  if (known[id]) return known[id];
  if (!/^https?:/i.test(url) || /\.(m3u8|ts)(\?|$)/i.test(url)) return undefined;
  const chunks: { at: number; bytes: Uint8Array }[] = [];
  let total: number | undefined;
  let requests = 0;
  const read = async (offset: number, length: number) => {
    const hit = chunks.find((c) => offset >= c.at && offset + length <= c.at + c.bytes.length);
    if (hit) return hit.bytes.subarray(offset - hit.at, offset - hit.at + length);
    if (total && offset >= total) return new Uint8Array();
    if (signal.aborted || ++requests > 14) throw new Error('gestopt');
    const got = await range(url, offset, Math.max(length, CHUNK), signal);
    total ??= got.total;
    chunks.push({ at: offset, bytes: got.bytes });
    return got.bytes.subarray(0, length);
  };
  const tech = await parseMedia(read);
  if (!tech?.resolution) return undefined;
  if (total) tech.sizeBytes = total;
  known[id] = tech;
  const keys = Object.keys(known);
  if (keys.length > 600) for (const k of keys.slice(0, 200)) delete known[k];
  AsyncStorage.setItem(KEY, JSON.stringify(known)).catch(() => {});
  return tech;
}
