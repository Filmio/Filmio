import type { MediaCategory } from './types';

/**
 * Namen uit de playlist netjes tonen (Instellingen → Uiterlijk → Zenderlabels en categorieën verbergen).
 * Zonder eigen keuzes verandert er niets. De oorspronkelijke naam blijft altijd bewaard in `raw`, want genres, bronnen en zoeken kijken daar ook naar.
 */

/** Lijsten die eerdere versies vanzelf invulden; dat waren geen keuzes van de gebruiker. */
const FILLED_IN = ['SD,HD,HD+,FHD,UHD,4K,8K,720p,1080p,HDR', 'SD,HD,HD+,FHD,UHD,4K,8K,720p,1080p,HDR,SDR'];
export const ownChoice = (labels: readonly string[]) => !FILLED_IN.includes(labels.join());

const SEP = '\\-|:·•│┃｜¦❘‖–—';
/** Icoontjes en versiering. Bewust met vaste reeksen: niet elke telefoon kent de verzamelnaam voor emoji. */
const ICONS = /[\u2190-\u21FF\u2300-\u24FF\u2580-\u27BF\u2900-\u297F\u2B00-\u2BFF\u200B-\u200F\uFE0E\uFE0F\u20E3\u{1F000}-\u{1FAFF}]/gu;
/** Sierletters: boven de regel (ᴴᴰ, ⁴ᴷ), kleine hoofdletters (ʜᴅ), vet of breed (𝗛𝗗, ＨＤ) en in een blokje (🅷🅳) */
const RAISED = /[\u00B2\u00B3\u00B9\u2070-\u209C\u0262\u026A\u0274\u0280\u028F\u0299\u029C\u029F\u02B0-\u02B8\u02E0-\u02E4\u1D00-\u1D6A\uA730\uA731\uFF0B\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A\u{1D400}-\u{1D7FF}\u{1F130}-\u{1F149}\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}]+/gu;
const SMALL_CAPS = new Map([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ'].map((c, i) => [c, 'ABCDEFGHIJKLMNOPRSTUVWYZ'[i]]));
/** Sierletters als gewone letters: ʜᴅ wordt HD. */
const plainLetters = (text: string) => [...text.normalize('NFKC')].map((c) => {
  const code = c.codePointAt(0)!;
  const block = [0x1f130, 0x1f150, 0x1f170].find((from) => code >= from && code < from + 26);
  return block ? String.fromCharCode(65 + code - block) : SMALL_CAPS.get(c) ?? c;
}).join('');
/** Deze staan vaak vast aan een cijfer: NPO1HD */
const GLUED = /^(?:[FU]?HD|SD)$/i;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Eén zoekpatroon voor alle labels; langste eerst, zodat HD+ niet als HD wordt gezien. */
function labelPattern(labels: readonly string[]): RegExp | undefined {
  const list = [...new Set(labels.map((l) => l.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  // Een letter of cijfer aan de rand hoort bij een heel woord; bij een teken zoals | of ★ maakt het niet uit wat ernaast staat
  const one = (l: string) => {
    // Een los teken: hele rijtjes (####) in één keer. Een streepje of schuine streep midden in een woord blijft (Spider-Man, 24/7)
    if (/^[-–—/]$/.test(l)) return `(?:(?<![\\p{L}\\p{N}])${escape(l)}+|${escape(l)}+(?![\\p{L}\\p{N}]))`;
    if (/^[^\p{L}\p{N}\s]$/u.test(l)) return `${escape(l)}+`;
    return `${GLUED.test(l) ? '(?<!\\p{L})' : /^[\p{L}\p{N}]/u.test(l) ? '(?<![\\p{L}\\p{N}])' : ''}${escape(l).replace(/\s+/g, '\\s*')}${/[\p{L}\p{N}+]$/u.test(l) ? '(?![\\p{L}\\p{N}]|\\+(?![\\p{L}\\p{N}]))' : ''}`;
  };
  if (!list.length) return undefined;
  const any = `(?:${list.map(one).join('|')})`;
  // Ook het teken ertussen hoort erbij: 4K/SDR, UHD + HDR
  return new RegExp(`(?:(?<=[\\p{L}\\p{N}])[-/+&_])?${any}(?:\\s*[-/+&,_]\\s*${any})*(?:[-/+&_](?=[\\p{L}\\p{N}]))?`, 'giu');
}

/** Lege haakjes, dubbele streepjes en losse tekens die na het weghalen overblijven. */
const tidy = (s: string) => s
  .replace(/[([{]\s*[)\]}]/g, ' ')
  // *HD* laat twee sterretjes achter
  .replace(/(?<=^|\s)([*#~=_]+)\s+\1(?=\s|$)/g, ' ')
  .replace(new RegExp(`(?:\\s+[${SEP}/]+)+(?=\\s)`, 'g'), (m) => ` ${m.trim().split(/\s+/)[0]}`)
  .replace(/\s\+(?=\s|$)/g, ' ')
  .replace(new RegExp(`^[\\s${SEP}/&,_]+|[\\s${SEP}/&,_]+$`, 'g'), '')
  .replace(/\s{2,}/g, ' ')
  .trim();

function dropLabels(name: string, pattern: RegExp | undefined): string {
  if (!pattern) return name;
  // ᴴᴰ alleen als gewone letters lezen als dat een label is; anders blijft het staan zoals het was
  const plain = name.replace(RAISED, (m) => { const t = plainLetters(m); pattern.lastIndex = 0; return t.replace(pattern, '').trim() ? m : ' '; });
  return plain.replace(pattern, ' ');
}

/** Zendernamen: de gekozen labels weg en gewone letters in plaats van HOOFDLETTERS. Zonder keuzes blijft alles zoals het was. */
export function channelCleaner(labels: readonly string[]): (name: string) => string {
  const pattern = labelPattern(labels);
  return (name) => {
    if (!pattern) return name;
    const next = dropLabels(name, pattern);
    return normalCase((next === name ? name : tidy(next)) || name);
  };
}

/** Afkortingen die in hoofdletters horen. */
const CAPS = new Set(('TV VOD NL BE DE UK USA US VS EU EK WK HBO NPO RTL SBS BBC ITV CNN ESPN MTV NBA NFL NHL MLB UFC WWE F1 KNVB UEFA FIFA PPV DVD VIP 3D IMAX IMDB TMDB DC BVN VRT VTM ARD ZDF ORF SRF RAI TNT AMC FX NBC ABC CBS PBS '
  + 'LGBTQ DJ SF XXX XL EPG FM AM FR ES IT PT PL TR AR '
  + 'AVROTROS EO KRO NCRV NOS NTR VPRO VARA BNN RTV AXN TLC TCM ID NGC HGTV CNBC TVE ATV TRT NTV DAZN UEL UCL WNBA '
  + 'HEVC UHD FHD QHD SDR HDR DV PPV DTS AAC AVC OD OTT IPTV LQ HQ').split(' '));
const SMALL = new Set(['en', 'de', 'het', 'een', 'van', 'voor', 'met', 'uit', 'op', 'in', 'of', 'the', 'and', 'for', 'und', 'der', 'die', 'et', 'la', 'le']);

/** "ACTIE & AVONTUUR" wordt "Actie & Avontuur"; woorden die al gewoon geschreven zijn blijven zoals ze zijn. */
function normalCase(name: string): string {
  let first = true;
  return name.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (word) => {
    const start = first;
    first = false;
    const lower = word.toLowerCase();
    const upper = word.toUpperCase();
    if (word === upper && word !== lower) {
      if (!start && SMALL.has(lower)) return lower;
      const letters = word.replace(/[^\p{L}]/gu, '');
      // Afkortingen (VTM, AT5, 4K) blijven staan; FILM1 en 24KITCHEN zijn gewone woorden
      if (CAPS.has(upper) || (/\d/.test(word) && letters.length < 4) || (word.length > 1 && !/[AEIOUYÀ-Ý]/.test(upper))) return word;
      const at = word.search(/\p{L}/u);
      if (at > 0) return lower.slice(0, at) + upper.charAt(at) + lower.slice(at + 1);
      return upper.charAt(0) + lower.slice(1);
    }
    return start && word === lower ? upper.charAt(0) + word.slice(1) : word;
  });
}

/** Land of taal voorop: "NL | Actie", "[EN] Actie", "|DE| Actie". */
// Een streepje telt alleen met een spatie ernaast, anders verliest SCI-FI zijn begin
const PREFIX = new RegExp(`^[\\s${SEP}]*[\\[(]?\\s*([A-Z]{2,3}|MULTI|VOD|SERIES|MOVIES|FILMS)(?:\\s*[\\])]\\s*[${SEP}]?|\\s+-|-(?=\\s)|\\s*[${SEP.slice(2)}])\\s*(?=\\S)`, 'u');

/** Mapnamen: geen land voorop, geen icoontjes, geen labels en geen HOOFDLETTERS. */
function cleanCategory(name: string, pattern: RegExp | undefined): { text: string; prefix?: string } {
  let text = name.replace(ICONS, ' ').replace(/^[\s#*=~_.]+|[\s#*=~_]+$/g, '');
  const prefix = text.match(PREFIX);
  if (prefix) text = text.slice(prefix[0].length);
  text = normalCase(tidy(dropLabels(text, pattern)));
  // Bestaat de naam alleen uit dingen die weg mogen, dan blijft hij zoals hij was
  return /[\p{L}\p{N}]/u.test(text) ? { text, prefix: prefix && dropLabels(prefix[1], pattern).trim() && !KNOWN.test(prefix[1]) ? prefix[1] : undefined } : { text: name };
}

/**
 * Alle mappen van een playlist, zodra er iets gekozen is om te verbergen. Zouden "NL | Actie" en "EN | Actie" daarna hetzelfde heten, dan komt het land
 * er weer bij: "Actie (NL)" en "Actie (EN)".
 */
export function cleanCategories(list: MediaCategory[], labels: readonly string[]): MediaCategory[] {
  if (!labels.length) return list;
  const pattern = labelPattern(labels);
  const done = list.map((c) => cleanCategory(c.name, pattern));
  const prefixes = new Map<string, Set<string>>();
  list.forEach((c, i) => {
    const d = done[i];
    const key = `${c.kind}|${d.text.toLowerCase()}`;
    const seen = prefixes.get(key);
    if (seen) seen.add(d.prefix ?? ''); else prefixes.set(key, new Set([d.prefix ?? '']));
  });
  return list.map((c, i) => {
    const d = done[i];
    const same = prefixes.get(`${c.kind}|${d.text.toLowerCase()}`)!.size > 1;
    return { ...c, name: same && d.prefix ? `${d.text} (${d.prefix})` : d.text, raw: c.name };
  });
}

// MARK: Suggesties

export interface LabelHint { label: string; count: number }
/** Woorden die vrijwel altijd een toevoeging zijn en geen deel van de naam. */
const KNOWN = /^(?:SD|(?:HD|FHD|UHD)(?:\+|TV)?|QHD|[248]K\+?|\d{3,4}[PI]|HDR(?:10\+?)?|SDR|HLG|DV|DOVI|FULLHD|10BIT|HEVC|[HX]\.?26[45]|AVC|MPEG[24]|AV1|\d{2}FPS|RAW|VIP|BACKUP|BK|LOW|LQ|HQ|SQ|PPV|24\/7|MULTI|DUAL|SUBS?|ATMOS|DOLBY|TRUEHD|DTS|E?AC-?3|DDP?|AAC|[57]\.1|WEB-?DL|WEB-?RIP|WEB|BLU-?RAY|BDRIP|REMUX|HDCAM|HDTS|CAM|TEST|ULTRA|ALT|MAIN|GOLD|PREMIUM|NEW|NIEUW|OTT|SAT|IPTV|OD|VOD)$/i;
/** Losse tekens die playlists als versiering gebruiken. */
const SIGNS = ['|', '#', '_', '*', '~', '=', '•', '│', '┃'];
const DASHES = ['-', '–', '—'];
const LOOSE_DASH = /(?<![\p{L}\p{N}])[-–—]|[-–—](?![\p{L}\p{N}])/gu;
const CODE = new RegExp(`^[\\s${SEP}]*([A-Z]{2,4})\\s*([|:·•│┃｜¦❘‖–—]|-(?=\\s))`, 'u');

const SPECIAL = /[^\x20-\x7E]/;
/** Teksten uit de namen van de playlist die je waarschijnlijk niet wilt zien, de meest voorkomende eerst. */
function* labelSteps(names: string[], codes: boolean): Generator<void, LabelHint[]> {
  const counts = new Map<string, LabelHint>();
  const add = (label: string) => {
    const key = label.toUpperCase();
    const hit = counts.get(key);
    if (hit) hit.count += 1; else counts.set(key, { label, count: 1 });
  };
  const prefixes = new Set<string>();
  const extra = new Map<string, number>();
  const plain: string[] = [];
  const bare: string[] = [];
  for (let i = 0; i < names.length; i++) {
    const n = SPECIAL.test(names[i]) ? names[i].replace(RAISED, (m) => ` ${plainLetters(m)} `) : names[i];
    plain.push(n);
    bare.push(n.replace(CODE, '').trim().toUpperCase());
    if (i % 1500 === 1499) yield;
  }
  const known = new Set(bare);
  yield;
  for (let i = 0; i < plain.length; i++) {
    if (i % 500 === 499) yield;
    const name = plain[i];
    const code = codes ? name.match(CODE) : null;
    if (code) { const label = `${code[1]}${code[2] === ':' ? '' : ' '}${code[2]}`; prefixes.add(label.toUpperCase()); add(label); }
    const words = new Set(name.split(/[\s()[\]{}|│┃｜¦❘‖]+/).map((w) => w.replace(/^[-:·•–—,.]+|[-:·•–—,.]+$/g, '')).filter((w) => w.length > 1 && w.length < 13));
    for (const w of [...words]) {
      if (KNOWN.test(w)) continue;
      // Aan elkaar geplakt, zoals 4K/SDR, 4K-HDR of UHD_SDR: de delen die een toevoeging zijn los bekijken
      // Ook met een teken of icoontje ertegenaan (*HD*, HD★) of vast aan een cijfer (NPO1HD)
      const parts = w.split(/[^\p{L}\p{N}]+/u).filter((x) => KNOWN.test(x));
      const glued = w.match(/\d([FU]?HD|SD)$/i);
      if (glued) parts.push(glued[1]);
      if (parts.length) { words.delete(w); parts.forEach((x) => words.add(x)); }
    }
    for (const w of new Map([...words].map((w) => [w.toUpperCase(), w])).values()) add(w);
    if (SPECIAL.test(name)) for (const icon of new Set(name.match(ICONS) ?? [])) if (icon.trim() && !/[\u200B-\u200F\uFE0E\uFE0F]/.test(icon)) { prefixes.add(icon); add(icon); }
    for (const sign of SIGNS) if (name.includes(sign)) { prefixes.add(sign); add(sign); }
    if (/[-–—]/.test(name)) { const dashes: string[] = name.match(LOOSE_DASH) ?? []; for (const sign of DASHES) if (dashes.includes(sign)) { prefixes.add(sign); add(sign); } }
    // Bij mappen: korte codes voorop of achteraan die vaker voorkomen
    if (!codes) {
      const list = name.split(/[\s|│┃:]+/).filter(Boolean);
      for (const w of new Set<string>([list[0], list[list.length - 1]])) if (list.length > 1 && /^[A-Z]{2,3}$/.test(w)) extra.set(w, (extra.get(w) ?? 0) + 1);
    }
    // Bestaat dezelfde naam ook zonder het laatste woord ("NPO 1" en "NPO 1 GEO"), dan is dat woord een toevoeging
    const cut = bare[i].lastIndexOf(' ');
    if (cut > 0 && known.has(bare[i].slice(0, cut).trim())) {
      const last = bare[i].slice(cut + 1).replace(/^[([{]+|[)\]}]+$/g, '');
      if (/\p{L}/u.test(last) && last.length > 1) extra.set(last, (extra.get(last) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([key]) => prefixes.has(key) || KNOWN.test(key) || (extra.get(key) ?? 0) >= (codes ? 3 : 2))
    .map(([, hint]) => hint)
    // Beeldkwaliteit en dergelijke eerst, zodat HD niet onder tientallen landcodes verdwijnt
    .sort((a, b) => Number(KNOWN.test(b.label)) - Number(KNOWN.test(a.label)) || b.count - a.count);
}

const answers = new Map<string, LabelHint[]>();
const running = new Map<string, Promise<LabelHint[]>>();
/** Suggesties in kleine stukjes berekenen, zodat de app ondertussen vloeiend blijft. Het antwoord wordt onthouden tot de playlist verandert. */
export const readyHints = (key: string) => answers.get(key);
export function loadHints(key: string, names: () => string[], codes: boolean): Promise<LabelHint[]> {
  const have = answers.get(key);
  if (have) return Promise.resolve(have);
  const busy = running.get(key);
  if (busy) return busy;
  const task = (async () => {
    const steps = labelSteps(names(), codes);
    for (;;) {
      const step = steps.next();
      if (step.done) {
        if (answers.size > 5) answers.clear();
        answers.set(key, step.value);
        running.delete(key);
        return step.value;
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  })();
  running.set(key, task);
  return task;
}
