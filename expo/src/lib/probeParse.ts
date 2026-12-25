import type { StreamTech } from './types';

/** Leest een stuk van het bestand; minder bytes dan gevraagd mag (einde van het bestand). */
export type ReadAt = (offset: number, length: number) => Promise<Uint8Array>;

const AUDIO: Record<string, string> = {
  A_AC3: 'Dolby Digital', A_EAC3: 'Dolby Digital+', A_TRUEHD: 'Dolby TrueHD', A_DTS: 'DTS', A_AAC: 'AAC', A_OPUS: 'Opus', A_FLAC: 'FLAC', 'A_MPEG/L3': 'MP3',
  'ac-3': 'Dolby Digital', 'ec-3': 'Dolby Digital+', mp4a: 'AAC', 'dtsc': 'DTS', 'dtsh': 'DTS', 'dtsl': 'DTS', 'Opus': 'Opus', 'fLaC': 'FLAC', '.mp3': 'MP3',
};
const audioLabel = (name: string, channels?: number) => `${name}${channels ? ` ${channels >= 8 ? '7.1' : channels >= 6 ? '5.1' : channels === 2 ? '2.0' : `${channels}.0`}` : ''}`;

/** Van alle geluidssporen tellen we het beste: de meeste kanalen, en bij gelijke stand Atmos. */
function bestSound() {
  let top = -1;
  let label: string | undefined;
  return {
    add(name: string, channels: number) {
      const score = channels * 10 + (/atmos/i.test(name) ? 5 : 0);
      if (score > top) { top = score; label = audioLabel(name, channels); }
    },
    get label() { return label; },
  };
}
/** Bij mp4 staat het aantal kanalen in de kop vaak op 2, ook bij surround. Het echte aantal staat in de gegevens van Dolby zelf. */
function dolbySound(type: string, d: Uint8Array): { channels: number; atmos: boolean } | undefined {
  let at = 0;
  const u = (n: number) => { let v = 0; for (; n > 0; n--, at++) v = v * 2 + (((d[at >> 3] ?? 0) >> (7 - (at & 7))) & 1); return v; };
  const front = [2, 1, 2, 3, 3, 4, 4, 5];
  if (type === 'dac3') { u(10); return { channels: front[u(3)] + u(1), atmos: false }; }
  u(13);
  let channels = 0;
  for (let subs = u(3) + 1; subs > 0; subs--) {
    u(12);
    let count = front[u(3)] + u(1);
    u(3);
    if (u(4)) for (let place = u(9), bit = 0; bit < 9; bit++) { if ((place >> bit) & 1) count += [2, 2, 1, 1, 2, 2, 2, 1, 1][bit]; }
    else u(1);
    channels = Math.max(channels, count);
  }
  u(7);
  return { channels, atmos: at >> 3 < d.length && u(1) === 1 };
}

/** Resolutie op breedte én hoogte: een breedbeeldfilm van 1920×800 is gewoon Full HD. */
export function resolutionName(width: number, height: number): string | undefined {
  if (!width && !height) return undefined;
  if (width >= 7000 || height >= 4000) return '8K';
  if (width >= 3200 || height >= 2000) return '4K';
  if (width >= 1800 || height >= 1000) return '1080p';
  if (width >= 1200 || height >= 700) return '720p';
  return `${height}p`;
}
/** 2 = niet ingevuld: dat zegt niets, dus dan ook geen SDR */
const hdrName = (transfer?: number) => (transfer === 16 ? 'HDR10' : transfer === 18 ? 'HLG' : transfer && transfer !== 2 ? 'SDR' : undefined);

export async function parseMedia(read: ReadAt): Promise<StreamTech | undefined> {
  const head = await read(0, 64);
  if (head.length < 12) return undefined;
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return parseMKV(read);
  const type = text(head, 4, 4);
  if (['ftyp', 'moov', 'free', 'mdat', 'wide', 'skip'].includes(type)) return parseMP4(read);
  return undefined;
}

const NAMES: Record<string, string> = {
  nl: 'Nederlands', en: 'Engels', de: 'Duits', fr: 'Frans', es: 'Spaans', it: 'Italiaans', pt: 'Portugees', tr: 'Turks', ar: 'Arabisch', pl: 'Pools', ru: 'Russisch', uk: 'Oekraïens',
  sv: 'Zweeds', no: 'Noors', da: 'Deens', fi: 'Fins', is: 'IJslands', el: 'Grieks', he: 'Hebreeuws', hi: 'Hindi', ja: 'Japans', ko: 'Koreaans', zh: 'Chinees', th: 'Thais', vi: 'Vietnamees',
  id: 'Indonesisch', ms: 'Maleis', cs: 'Tsjechisch', sk: 'Slowaaks', hu: 'Hongaars', ro: 'Roemeens', bg: 'Bulgaars', hr: 'Kroatisch', sr: 'Servisch', sl: 'Sloveens', et: 'Ests', lv: 'Lets', lt: 'Litouws', fa: 'Perzisch', sq: 'Albanees', ca: 'Catalaans', tl: 'Filipijns', ta: 'Tamil', te: 'Telugu',
};
const THREE: Record<string, string> = {
  dut: 'nl', nld: 'nl', eng: 'en', ger: 'de', deu: 'de', fre: 'fr', fra: 'fr', spa: 'es', ita: 'it', por: 'pt', tur: 'tr', ara: 'ar', pol: 'pl', rus: 'ru', ukr: 'uk', swe: 'sv', nor: 'no', nob: 'no', nb: 'no', dan: 'da', fin: 'fi', ice: 'is', isl: 'is', gre: 'el', ell: 'el', heb: 'he', hin: 'hi', jpn: 'ja', kor: 'ko', chi: 'zh', zho: 'zh', tha: 'th', vie: 'vi',
  ind: 'id', may: 'ms', msa: 'ms', cze: 'cs', ces: 'cs', slo: 'sk', slk: 'sk', hun: 'hu', rum: 'ro', ron: 'ro', bul: 'bg', hrv: 'hr', srp: 'sr', slv: 'sl', est: 'et', lav: 'lv', lit: 'lt', per: 'fa', fas: 'fa', alb: 'sq', sqi: 'sq', cat: 'ca', fil: 'tl', tgl: 'tl', tam: 'ta', tel: 'te',
};
/** Taal voluit; onbekende of niet ingevulde talen doen niet mee. */
function languageLabel(code: string | undefined): string | undefined {
  const all = (code ?? '').toLowerCase();
  if (all === 'nl-be' || all === 'vls') return 'Vlaams';
  const c = all.split('-')[0];
  return NAMES[THREE[c] ?? c];
}
export function addLanguage(t: StreamTech, field: 'audioLanguages' | 'subtitles', code: string, track = '') {
  const found = languageLabel(code);
  // Vlaams heeft in de meeste bestanden dezelfde code als Nederlands; de naam van het spoor maakt het verschil
  const name = found === 'Nederlands' && /vlaams|flemish|belgi/i.test(track) ? 'Vlaams' : found;
  if (!name && t.sure) t.sure[field === 'subtitles' ? 'subtitles' : 'audio'] = false;
  if (name && !t[field]?.includes(name)) t[field] = [...(t[field] ?? []), name];
}
/** Naar de dichtstbijzijnde gangbare snelheid; bestanden ronden die zelf vaak slordig af. */
export const roundFps = (n: number) => [24, 25, 30, 48, 50, 60, 100, 120].find((x) => Math.abs(n - x) / x < 0.02);

const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const uint = (b: Uint8Array, at: number, n: number) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + (b[at + i] ?? 0); return v; };

// MARK: HDR uit het beeld zelf

/** Veel bestanden zetten HDR niet in hun kop, maar alleen in de instellingen van het HEVC-beeld. Geeft het nummer van de lichtcurve (16 = HDR10, 18 = HLG). */
function hevcTransfer(setup: Uint8Array | undefined): number | undefined {
  if (!setup || setup.length < 23) return undefined;
  let at = 23;
  for (let arrays = setup[22]; arrays > 0 && at + 3 <= setup.length; arrays--) {
    const type = setup[at] & 0x3f;
    const count = uint(setup, at + 1, 2);
    at += 3;
    for (let i = 0; i < count && at + 2 <= setup.length; i++) {
      const size = uint(setup, at, 2);
      if (type === 33) { try { return spsTransfer(setup.subarray(at + 2, at + 2 + size)); } catch { return undefined; } }
      at += 2 + size;
    }
  }
  return undefined;
}

/** Leest de beeldinstellingen (SPS) bit voor bit tot aan de kleurgegevens; alles ervoor moet mee om daar te komen. */
function spsTransfer(nal: Uint8Array): number | undefined {
  const b: number[] = [];
  for (let i = 2, zeros = 0; i < nal.length; i++) {
    if (zeros >= 2 && nal[i] === 3) { zeros = 0; continue; }
    zeros = nal[i] === 0 ? zeros + 1 : 0;
    b.push(nal[i]);
  }
  let at = 0;
  const u = (n: number) => {
    let v = 0;
    for (; n > 0; n--, at++) {
      if (at >> 3 >= b.length) throw new Error('te kort');
      v = v * 2 + ((b[at >> 3] >> (7 - (at & 7))) & 1);
    }
    return v;
  };
  const ue = () => { let n = 0; while (!u(1)) if (++n > 32) throw new Error('fout'); return 2 ** n - 1 + u(n); };
  const ues = (n: number) => { for (; n > 0; n--) ue(); };

  u(4);
  const layers = u(3);
  u(1); u(96);
  const sub = Array.from({ length: layers }, () => [u(1), u(1)]);
  if (layers) u(2 * (8 - layers));
  for (const [profile, level] of sub) { if (profile) u(88); if (level) u(8); }
  ue();
  if (ue() === 3) u(1);
  ues(2);
  if (u(1)) ues(4);
  ues(2);
  const pocBits = ue() + 4;
  ues(3 * (u(1) ? layers + 1 : 1));
  ues(6);
  if (u(1) && u(1)) {
    for (let size = 0; size < 4; size++) for (let m = 0; m < 6; m += size === 3 ? 3 : 1) {
      if (!u(1)) ue();
      else ues(Math.min(64, 1 << (4 + (size << 1))) + (size > 1 ? 1 : 0));
    }
  }
  u(2);
  if (u(1)) { u(8); ues(2); u(1); }
  const sets = ue();
  if (sets > 64) return undefined;
  for (let i = 0, deltas = 0; i < sets; i++) {
    if (i && u(1)) {
      u(1); ue();
      let next = 0;
      for (let j = 0; j <= deltas; j++) if (u(1) || u(1)) next++;
      deltas = next;
    } else {
      deltas = ue() + ue();
      if (deltas > 32) return undefined;
      for (let j = 0; j < deltas; j++) { ue(); u(1); }
    }
  }
  if (u(1)) for (let n = ue(); n > 0; n--) u(pocBits + 1);
  u(2);
  if (!u(1)) return undefined;
  if (u(1) && u(8) === 255) u(32);
  if (u(1)) u(1);
  if (!u(1)) return undefined;
  u(4);
  if (!u(1)) return undefined;
  u(8);
  return u(8);
}

// MARK: mkv en webm

/** Kop van een element: nummer, grootte en waar de inhoud begint. */
function element(b: Uint8Array, at: number) {
  const first = b[at];
  if (!first) return undefined;
  const idLength = Math.clz32(first) - 23;
  if (idLength > 4 || at + idLength >= b.length) return undefined;
  const lead = b[at + idLength];
  if (!lead) return undefined;
  const sizeLength = Math.clz32(lead) - 23;
  if (at + idLength + sizeLength > b.length) return undefined;
  let size = lead & (0xff >> sizeLength);
  let unknown = size === (0xff >> sizeLength);
  for (let i = 1; i < sizeLength; i++) { const x = b[at + idLength + i]; size = size * 256 + x; if (x !== 0xff) unknown = false; }
  return { id: uint(b, at, idLength), size: unknown ? Infinity : size, start: at + idLength + sizeLength };
}
function* children(b: Uint8Array, from: number, to: number) {
  for (let at = from; at < to;) {
    const e = element(b, at);
    if (!e) return;
    yield e;
    at = e.start + e.size;
  }
}

async function parseMKV(read: ReadAt): Promise<StreamTech | undefined> {
  let at = 0;
  let duration: number | undefined;
  for (let i = 0; i < 24; i++) {
    const e = element(await read(at, 16), 0);
    if (!e) return undefined;
    const start = at + e.start;
    if (e.id === 0x18538067) { at = start; continue; } // Segment: erin kijken
    if (e.id === 0x1f43b675) return undefined; // eerste beeld, geen sporen gevonden
    if (e.id === 0x1549a966) duration = mkvDuration(await read(start, Math.min(e.size, 4096)));
    if (e.id === 0x1654ae6b) {
      const bytes = await read(start, Math.min(e.size, 262_144));
      // Niet alles gelezen: dan weten we ook niet zeker welke talen er zijn
      return { ...mkvTracks(bytes), ...(duration ? { duration } : {}), ...(bytes.length < e.size ? { sure: undefined } : {}) };
    }
    if (!Number.isFinite(e.size)) return undefined;
    at = start + e.size;
  }
  return undefined;
}

function mkvDuration(b: Uint8Array): number | undefined {
  let scale = 1_000_000;
  let length = 0;
  for (const e of children(b, 0, b.length)) {
    if (e.id === 0x2ad7b1) scale = uint(b, e.start, e.size);
    else if (e.id === 0x4489) {
      const v = new DataView(b.buffer, b.byteOffset + e.start, e.size);
      length = e.size === 8 ? v.getFloat64(0) : e.size === 4 ? v.getFloat32(0) : 0;
    }
  }
  return length > 0 ? (length * scale) / 1e9 : undefined;
}

function mkvTracks(b: Uint8Array): StreamTech {
  const t: StreamTech = { sure: { audio: true, subtitles: true } };
  const sound = bestSound();
  const str = (e: { start: number; size: number }) => text(b, e.start, e.size).replace(/\0+$/, '');
  for (const entry of children(b, 0, b.length)) {
    if (entry.id !== 0xae) continue;
    let type = 0; let codec = ''; let name = ''; let width = 0; let height = 0; let channels = 0; let transfer: number | undefined; let dolby = false; let language = ''; let frame = 0; let setup: Uint8Array | undefined;
    for (const e of children(b, entry.start, Math.min(b.length, entry.start + entry.size))) {
      const end = e.start + e.size;
      if (e.id === 0x83) type = uint(b, e.start, e.size);
      else if (e.id === 0x86) codec = str(e);
      else if (e.id === 0x63a2) setup = b.subarray(e.start, end);
      else if (e.id === 0x536e) name = str(e);
      else if (e.id === 0x22b59d || (e.id === 0x22b59c && !language)) language = str(e);
      else if (e.id === 0x23e383) frame = uint(b, e.start, e.size);
      else if (e.id === 0xe0) {
        for (const v of children(b, e.start, end)) {
          if (v.id === 0xb0) width = uint(b, v.start, v.size);
          else if (v.id === 0xba) height = uint(b, v.start, v.size);
          else if (v.id === 0x55b0) for (const c of children(b, v.start, v.start + v.size)) if (c.id === 0x55ba) transfer = uint(b, c.start, c.size);
        }
      } else if (e.id === 0xe1) { for (const a of children(b, e.start, end)) if (a.id === 0x9f) channels = uint(b, a.start, a.size); }
      else if (e.id === 0x41e4) { for (const x of children(b, e.start, end)) if (x.id === 0x41e7 && /^dv[cvw]C$/.test(text(b, x.start, x.size).replace(/^\0+/, ''))) dolby = true; }
    }
    if (type === 1 && !t.resolution && !/MJPEG|PNG/i.test(codec)) {
      t.resolution = resolutionName(width, height);
      t.hdr = dolby ? 'Dolby Vision' : hdrName(transfer) ?? (/HEVC/.test(codec) ? hdrName(hevcTransfer(setup)) : undefined) ?? (/AVC|MPEG4\/ISO\/(SP|ASP|AP)|MPEG2/i.test(codec) ? 'SDR' : undefined);
      t.videoCodec = /HEVC/.test(codec) ? 'HEVC' : /AVC/.test(codec) ? 'H.264' : /AV1/.test(codec) ? 'AV1' : /VP9/.test(codec) ? 'VP9' : undefined;
      if (frame) t.fps = roundFps(1e9 / frame);
    } else if (type === 17) addLanguage(t, 'subtitles', language, name);
    else if (type === 2) {
      addLanguage(t, 'audioLanguages', language, name);
      const key = Object.keys(AUDIO).find((k) => codec === k || codec.startsWith(`${k}/`));
      // Commentaar van de makers is niet het geluid van de film
      if (key && !/comment/i.test(name)) sound.add(/atmos/i.test(name) ? 'Dolby Atmos' : AUDIO[key], /(?<!\d)7\.1(?!\d)/.test(name) ? Math.max(8, channels) : channels);
    }
  }
  t.audio = sound.label;
  return t;
}

// MARK: mp4, m4v en mov

async function box(read: ReadAt, at: number) {
  const b = await read(at, 16);
  if (b.length < 8) return undefined;
  let size = uint(b, 0, 4);
  let head = 8;
  if (size === 1) { size = uint(b, 8, 8); head = 16; }
  if (size === 0) size = Infinity;
  return size < head ? undefined : { type: text(b, 4, 4), start: at + head, end: at + size };
}
async function find(read: ReadAt, from: number, to: number, type: string) {
  let at = from;
  for (let i = 0; i < 40 && at < to; i++) {
    const x = await box(read, at);
    if (!x) return undefined;
    if (x.type === type) return x;
    at = x.end;
  }
  return undefined;
}

async function parseMP4(read: ReadAt): Promise<StreamTech | undefined> {
  // Staat de inhoudsopgave achteraan, dan springen we over het beeld heen
  const moov = await find(read, 0, Infinity, 'moov');
  if (!moov) return undefined;
  const t: StreamTech = { sure: { audio: true, subtitles: true } };
  const sound = bestSound();
  let at = moov.start;
  try { for (let i = 0; i < 24 && at < moov.end; i++) {
    const trak = await find(read, at, moov.end, 'trak');
    if (!trak) break;
    at = trak.end;
    const mdia = await find(read, trak.start, trak.end, 'mdia');
    const mdhd = mdia && await find(read, mdia.start, mdia.end, 'mdhd');
    const hdlr = mdia && await find(read, mdia.start, mdia.end, 'hdlr');
    if (!mdhd || !hdlr) continue;
    const head = await read(mdhd.start, 36);
    const long = head[0] === 1;
    const scale = uint(head, long ? 20 : 12, 4);
    const packed = uint(head, long ? 32 : 20, 2);
    const language = String.fromCharCode(...[10, 5, 0].map((n) => ((packed >> n) & 31) + 96));
    const kind = text(await read(hdlr.start, 12), 8, 4);
    if (kind === 'sbtl' || kind === 'subt' || kind === 'text') { addLanguage(t, 'subtitles', language); continue; }
    if (kind === 'soun') addLanguage(t, 'audioLanguages', language);
    if (kind === 'vide' && scale && !t.duration) t.duration = uint(head, long ? 24 : 16, long ? 8 : 4) / scale;
    const minf = mdia && await find(read, mdia.start, mdia.end, 'minf');
    const stbl = minf && await find(read, minf.start, minf.end, 'stbl');
    const stsd = stbl && await find(read, stbl.start, stbl.end, 'stsd');
    if (!stbl || !stsd) continue;
    if (kind !== 'vide' && kind !== 'soun') continue;
    const b = await read(stsd.start + 8, Math.min(stsd.end - stsd.start - 8, 4096));
    const codec = text(b, 4, 4);
    if (kind === 'vide' && !t.resolution) {
      t.resolution = resolutionName(uint(b, 32, 2), uint(b, 34, 2));
      const size = Math.min(uint(b, 0, 4), b.length);
      let transfer: number | undefined;
      let dolby = /^dv/.test(codec);
      let setup: Uint8Array | undefined;
      for (let p = 86; p + 8 <= size;) {
        const n = uint(b, p, 4);
        const type = text(b, p + 4, 4);
        if (n < 8) break;
        if (type === 'colr' && text(b, p + 8, 4).startsWith('ncl')) transfer = uint(b, p + 14, 2);
        if (type === 'hvcC') setup = b.subarray(p + 8, p + n);
        if (type === 'dvcC' || type === 'dvvC') dolby = true;
        p += n;
      }
      t.hdr = dolby ? 'Dolby Vision' : hdrName(transfer) ?? hdrName(hevcTransfer(setup)) ?? (/^avc|^mp4v/.test(codec) ? 'SDR' : undefined);
      t.videoCodec = /^(hvc|hev|dvh)/.test(codec) ? 'HEVC' : /^avc/.test(codec) ? 'H.264' : codec === 'av01' ? 'AV1' : undefined;
      const stts = await find(read, stbl.start, stbl.end, 'stts');
      const step = stts && uint(await read(stts.start, 16), 12, 4);
      if (step) t.fps = roundFps(scale / step);
    } else if (kind === 'soun' && AUDIO[codec]) {
      let real: ReturnType<typeof dolbySound>;
      for (let p = 36, size = Math.min(uint(b, 0, 4), b.length); p + 8 <= size;) {
        const n = uint(b, p, 4);
        const type = text(b, p + 4, 4);
        if (n < 8) break;
        if (type === 'dac3' || type === 'dec3') real = dolbySound(type, b.subarray(p + 8, Math.min(p + n, size)));
        p += n;
      }
      sound.add(real?.atmos ? 'Dolby Atmos' : AUDIO[codec], real?.channels || uint(b, 24, 2));
      t.audio = sound.label;
    }
  } } catch (e) { if (!t.resolution) throw e; delete t.sure; } // geluid niet gevonden: het beeld weten we al
  return t;
}
