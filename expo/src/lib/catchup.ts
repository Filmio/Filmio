import type { Channel, PlaybackRequest, Programme } from './types';
import { groupKey } from './utils';

/**
 * Terugkijken: sommige aanbieders bewaren uitzendingen een aantal dagen. Xtream meldt dat per zender (tv_archive),
 * een M3U-playlist met de velden catchup, catchup-days en catchup-source.
 */
const DAY = 864e5;
const two = (n: number) => String(n).padStart(2, '0');

/** Velden uit een M3U-regel; head = dezelfde velden boven in het bestand, die voor alle zenders gelden. */
export function m3uCatchup(attrs: Record<string, string>, head: Record<string, string>): Channel['catchup'] {
  const mode = (attrs.catchup ?? attrs['catchup-type'] ?? head.catchup ?? head['catchup-type'] ?? '').toLowerCase();
  const days = Number(attrs['catchup-days'] ?? attrs['tvg-rec'] ?? attrs.timeshift ?? head['catchup-days']) || 0;
  const source = attrs['catchup-source'] ?? head['catchup-source'];
  if (/^(0|none|disabled|false)$/.test(mode) || (!mode && !days && !source)) return undefined;
  return { days: days || 7, mode: mode || (source ? 'default' : 'shift'), source };
}

/** Naam zonder land en kwaliteit, om dezelfde zender op een andere plek te vinden */
export const channelBase = (name: string) => groupKey(name.replace(/^\s*[A-Z]{2,3}\s*[|:\-–┃│]+\s*/, '').replace(/\b(4k|uhd|fhd|hd|sd|hevc|h\.?265|1080p?|720p?|50\s?fps|raw|low|backup)\b/gi, ' '));
/** Land uit "NL | NPO 1", uit de naam van de map of uit het nummer in de tv-gids ("npo1.nl") */
const landOf = (c: Channel, folder?: string) => (/^\s*([A-Z]{2,3})\s*[|:\-–┃│]/.exec(c.raw ?? c.name)?.[1] ?? /^\W*([A-Z]{2,3})\s*[|:\-–┃│]/.exec(folder ?? '')?.[1] ?? /\.([a-z]{2})$/i.exec(c.epgID ?? '')?.[1])?.toUpperCase();

/**
 * Bewaart de aanbieder een zender in de ene map wel en in de andere niet, dan krijgt die andere het terugkijken erbij.
 * Alleen bij echt dezelfde zender: zelfde naam en zelfde land.
 */
export function* shareCatchup(channels: Channel[], folders: Map<string, string>): Generator<void, void> {
  const folderOf = (c: Channel) => (c.categoryID ? folders.get(c.categoryID) : undefined);
  const kept = new Map<string, Channel[]>();
  let n = 0;
  for (const c of channels) {
    if (!c.catchup || !c.streamURL) continue;
    const name = channelBase(c.raw ?? c.name);
    const same = kept.get(name);
    if (same) same.push(c); else if (name) kept.set(name, [c]);
    if (++n % 60 === 0) yield;
  }
  if (!kept.size) return;
  for (const c of channels) {
    if (++n % 60 === 0) yield;
    if (c.catchup) continue;
    const list = kept.get(channelBase(c.raw ?? c.name));
    if (!list) continue;
    const land = landOf(c, folderOf(c));
    const fits = list.filter((x) => {
      const other = landOf(x, folderOf(x));
      if (land && other) return land === other;
      return !c.epgID || !x.epgID || c.epgID.toLowerCase() === x.epgID.toLowerCase();
    });
    // Liefst uit dezelfde playlist, en anders die het langst bewaart
    const twin = fits.sort((a, b) => Number(b.playlistID === c.playlistID) - Number(a.playlistID === c.playlistID) || b.catchup!.days - a.catchup!.days)[0];
    if (twin) c.catchup = { ...twin.catchup!, url: twin.streamURL, twin: twin.id };
  }
}

/** Kloktijd in de tijdzone van de server; zonder tijdzone die van je iPhone. */
function parts(ms: number, zone?: string): string[] {
  try {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
    return [p.year, p.month, p.day, two(Number(p.hour) % 24), p.minute, p.second];
  } catch {
    if (zone) return parts(ms);
    const d = new Date(ms);
    return [String(d.getFullYear()), two(d.getMonth() + 1), two(d.getDate()), two(d.getHours()), two(d.getMinutes()), two(d.getSeconds())];
  }
}

function fill(text: string, p: Programme): string {
  const start = Math.floor(p.start / 1000), stop = Math.floor(p.stop / 1000), now = Math.floor(Date.now() / 1000);
  const [Y, m, d, H, M, S] = parts(p.start);
  const values: Record<string, string | number> = { utc: start, start, utcend: stop, end: stop, lutc: now, now, timestamp: now, duration: stop - start, offset: now - start, Y, m, d, H, M, S };
  return text.replace(/\$?\{(\w+)(?::([^}]*))?\}/g, (whole, key: string, extra?: string) => {
    const value = values[key];
    if (value === undefined) return whole;
    // {duration:60} is de duur in minuten, {utc:YmdHMS} een datum in die vorm
    if (extra && Number(extra)) return String(Math.floor(Number(value) / Number(extra)));
    if (extra) { const at = Object.fromEntries('YmdHMS'.split('').map((k, i) => [k, parts(Number(value) * 1000)[i]])); return extra.replace(/[YmdHMS]/g, (k) => at[k]); }
    return String(value);
  });
}

/** whole = als één bestand, om te bewaren. Kan de aanbieder dat niet, dan komt er een adres met losse stukjes terug. */
function archiveURL(channel: Channel, p: Programme, whole = false): string | undefined {
  const { catchup } = channel;
  const url = catchup?.url ?? channel.streamURL;
  if (!catchup || !url) return undefined;
  const start = Math.floor(p.start / 1000);
  const seconds = Math.round((p.stop - p.start) / 1000);
  switch (catchup.mode) {
    case undefined: case 'xc': {
      const m = url.match(/^(https?:\/\/.+?)\/(?:live\/)?([^/]+)\/([^/]+)\/(\d+)(?:\.\w+)?$/i);
      if (!m) return undefined;
      const [Y, mo, d, H, M] = parts(p.start, catchup.zone);
      // Iets langer, want programma's lopen vaak uit
      return `${m[1]}/timeshift/${m[2]}/${m[3]}/${Math.ceil(seconds / 60) + 5}/${Y}-${mo}-${d}:${H}-${M}/${m[4]}.${whole ? 'ts' : 'm3u8'}`;
    }
    case 'append': return url + fill(catchup.source ?? '', p);
    case 'flussonic': case 'flussonic-hls': case 'fs':
      if (whole && /\.m3u8/i.test(url)) return url.replace(/\/[^/?]+\.m3u8/i, `/archive-${start}-${seconds}.mp4`);
      if (catchup.source) return fill(catchup.source, p);
      return /\.m3u8/i.test(url) ? url.replace(/\/([^/?]+)\.m3u8/i, `/$1-${start}-${seconds}.m3u8`) : undefined;
    default:
      if (catchup.source) return /^https?:/i.test(catchup.source) ? fill(catchup.source, p) : url + fill(catchup.source, p);
      return `${url}${url.includes('?') ? '&' : '?'}utc=${start}&lutc=${Math.floor(Date.now() / 1000)}`;
  }
}

/** Is dit programma voorbij en nog bewaard bij de aanbieder? */
export const canReplay = (channel: Channel, p: Programme, now: number) => !!channel.catchup && p.stop <= now && p.start >= now - channel.catchup.days * DAY;

export function replayRequest(channel: Channel, p: Programme, when: string): PlaybackRequest | undefined {
  const url = archiveURL(channel, p);
  const channelID = channel.key ?? channel.id;
  return url ? {
    itemID: `archive|${channelID}|${p.start}`, kind: 'movie', archive: true, url, title: p.title, subtitle: `${channel.name} · ${when}`, imageURL: channel.logoURL,
    aired: { channelID, name: channel.name, logoURL: channel.logoURL, programme: p },
  } : undefined;
}

/** Dezelfde uitzending om op je iPhone te bewaren, met een vaste datum in plaats van 'gisteren'. */
export function keepRequest(channel: Channel, p: Programme, when: string, image?: string): PlaybackRequest | undefined {
  const request = replayRequest(channel, p, when);
  const url = archiveURL(channel, p, true);
  return request && url ? { ...request, url, imageURL: image } : undefined;
}

/**
 * Een zender die nu bezig is openen vanaf een eerder moment, bijvoorbeeld waar je op pauze drukte.
 * from = het moment waarop de opname begint: sommige aanbieders kennen alleen hele minuten.
 */
export function shiftedLive(channel: Channel, moment: number): { url: string; from: number } | undefined {
  if (!channel.catchup || moment < Date.now() - channel.catchup.days * DAY) return undefined;
  const whole = !channel.catchup.mode || channel.catchup.mode === 'xc';
  const from = whole ? Math.floor(moment / 60_000) * 60_000 : Math.floor(moment / 1000) * 1000;
  const url = archiveURL(channel, { start: from, stop: Date.now(), title: '' });
  return url ? { url, from } : undefined;
}
