import { resolutionName } from './probeParse';
import AsyncStorage from '@/lib/store';
import type { AccountInfo, Channel, StreamTech, Episode, LibrarySnapshot, MediaCategory, MediaKind, Movie, Playlist, Programme, Series } from './types';
import { JellyfinClient } from './jellyfin';
import { m3uCatchup } from './catchup';
import { tidy } from './epg';
import type { FailureCode } from './refreshErrors';
import { inSlices, mapped } from './slices';
import { cleanTitle, fetchWithTimeout, J, type Json, normalize } from './utils';

export class PlaylistError extends Error {
  constructor(message: string, readonly code: FailureCode = 'unknown', readonly status?: number, readonly expiresAt?: number) { super(message); }
}
export const httpError = (status: number) => new PlaylistError(ERR.http(status), status === 401 ? 'auth' : status >= 500 ? 'server' : 'http', status);

const ERR = {
  invalidURL: 'De URL is ongeldig. Controleer het adres en probeer het opnieuw.',
  auth: 'Inloggen mislukt. Controleer je gebruikersnaam en wachtwoord.',
  empty: 'De playlist bevat geen films, series of zenders.',
  http: (code: number) => `De server gaf een foutmelding (HTTP ${code}).`,
  network: 'Geen verbinding met de server. Controleer de URL en je internetverbinding.',
};

// Onthouden hoe groot downloads vorige keer waren, zodat de voortgang ook klopt
// als de server geen bestandsgrootte meestuurt (gecomprimeerde antwoorden).
const SIZES_KEY = 'watchtivo.downloadSizes';
const sizes: Record<string, number> = {};
AsyncStorage.getItem(SIZES_KEY).then((raw) => { if (raw) Object.assign(sizes, JSON.parse(raw)); }).catch(() => {});
const sizeKey = (url: string) => {
  const m = url.match(/^https?:\/\/([^/?#]+)([^?#]*)(?:\?(?:.*[&?])?action=([a-z_]+))?/i);
  return m ? `${m[1]}${m[2]}:${m[3] ?? ''}` : url.slice(0, 120);
};

/** Download met voortgang (0–1). Grote playlists en EPG's kunnen tientallen MB zijn. */
export function downloadText(url: string, onProgress?: (fraction: number) => void, timeout = 180000, maxBytes?: number): Promise<string> {
  const key = sizeKey(url);
  const expected = sizes[key];
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.timeout = timeout;
    let loaded = 0;
    xhr.onprogress = (e) => {
      loaded = e.loaded;
      if (maxBytes && e.loaded > maxBytes) { xhr.abort(); reject(new PlaylistError('Het bestand is te groot.')); return; }
      if (e.lengthComputable && e.total > 0) onProgress?.(e.loaded / e.total);
      else if (expected) onProgress?.(Math.min(0.97, e.loaded / expected));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const size = loaded || xhr.responseText.length;
        if (size > 0 && sizes[key] !== size) {
          sizes[key] = size;
          AsyncStorage.setItem(SIZES_KEY, JSON.stringify(sizes)).catch(() => {});
        }
        onProgress?.(1);
        resolve(xhr.responseText);
      }
      else reject(httpError(xhr.status));
    };
    xhr.onerror = () => reject(new PlaylistError(ERR.network, 'network'));
    xhr.ontimeout = () => reject(new PlaylistError(ERR.network, 'network'));
    xhr.send();
  });
}

async function getText(url: string, timeout = 90000): Promise<string> {
  let res: Response;
  try {
    res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Watchtivo/1.0' } }, timeout);
  } catch {
    throw new PlaylistError(ERR.network, 'network');
  }
  if (!res.ok) throw httpError(res.status);
  return res.text();
}

// MARK: Xtream Codes

export const AUDIO_NAMES: Record<string, string> = {
  eac3: 'Dolby Digital+', ac3: 'Dolby Digital', truehd: 'Dolby TrueHD', dts: 'DTS', aac: 'AAC', mp3: 'MP3', opus: 'Opus', flac: 'FLAC',
};
export const VIDEO_NAMES: Record<string, string> = { h264: 'H.264', hevc: 'HEVC', h265: 'HEVC', av1: 'AV1', mpeg4: 'MPEG-4', vp9: 'VP9' };
export const LANG2: Record<string, string> = { dut: 'NL', nld: 'NL', nl: 'NL', eng: 'EN', en: 'EN', ger: 'DE', deu: 'DE', de: 'DE', fre: 'FR', fra: 'FR', fr: 'FR', spa: 'ES', es: 'ES', ita: 'IT', it: 'IT', tur: 'TR', tr: 'TR', ara: 'AR', ar: 'AR', pol: 'PL', pl: 'PL', por: 'PT', pt: 'PT' };

/** Haalt resolutie, HDR, audio, taal, codec en grootte uit Xtream-"info" (get_vod_info / afleveringen). */
function techFromInfo(info: Json | undefined): StreamTech | undefined {
  if (!info) return undefined;
  const video = J.obj(info.video);
  const audio = J.obj(info.audio);
  const t: StreamTech = {};
  t.resolution = resolutionName(J.int(video?.width) ?? 0, J.int(video?.height) ?? 0);
  const transfer = (J.str(video?.color_transfer) ?? '').toLowerCase();
  const codec = (J.str(video?.codec_name) ?? '').toLowerCase();
  // Alleen SDR als het er echt staat: veel aanbieders laten dit leeg, ook bij HDR
  t.hdr = /dovi|dolby ?vision/i.test(JSON.stringify(video?.side_data_list ?? '')) || /^dv/.test(J.str(video?.codec_tag_string) ?? '') ? 'Dolby Vision'
    : transfer.includes('2084') ? 'HDR10' : transfer.includes('b67') ? 'HLG'
    : /709|170m|470|601|srgb/.test(transfer) || ['h264', 'mpeg4', 'mpeg2video'].includes(codec) ? 'SDR' : undefined;
  const vc = (J.str(video?.codec_name) ?? '').toLowerCase();
  // Hoesafbeeldingen (png/jpg) zijn geen echte videocodec
  if (vc && !['png', 'mjpeg', 'jpeg', 'bmp', 'gif'].includes(vc)) t.videoCodec = VIDEO_NAMES[vc] ?? vc.toUpperCase();
  const ac = (J.str(audio?.codec_name) ?? '').toLowerCase();
  const ch = J.int(audio?.channels);
  const profile = (J.str(audio?.profile) ?? '').toLowerCase();
  const audioName = profile.includes('atmos') ? 'Dolby Atmos' : AUDIO_NAMES[ac] ?? ac.toUpperCase();
  if (ac) t.audio = `${audioName}${ch ? ` ${ch >= 8 ? '7.1' : ch >= 6 ? '5.1' : ch === 2 ? '2.0' : `${ch}ch`}` : ''}`;
  const lang = (J.str(J.obj(audio?.tags)?.language) ?? '').toLowerCase();
  if (lang && LANG2[lang]) t.languages = [LANG2[lang]];
  const bitrate = J.num(info.bitrate); // kbit/s
  const secs = J.num(info.duration_secs);
  if (bitrate && secs) t.sizeBytes = (bitrate * 1000 / 8) * secs;
  return Object.values(t).some((v) => v !== undefined) ? t : undefined;
}

function fromBase64(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const bytes = atob(value.replace(/\s/g, ''));
    let hex = '';
    for (let i = 0; i < bytes.length; i++) hex += `%${bytes.charCodeAt(i).toString(16).padStart(2, '0')}`;
    return decodeURIComponent(hex).trim() || undefined;
  } catch {
    return value.trim() || undefined;
  }
}

export class XtreamClient {
  readonly base: string;

  constructor(server: string, readonly username: string, readonly password: string) {
    let s = server.trim();
    if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
    for (const marker of ['/player_api.php', '/get.php', '/xmltv.php']) {
      const i = s.toLowerCase().indexOf(marker);
      if (i >= 0) s = s.slice(0, i);
    }
    s = s.replace(/\/+$/, '');
    if (!/^https?:\/\/[^/]+/i.test(s)) throw new PlaylistError(ERR.invalidURL, 'url');
    this.base = s;
    this.username = username.trim();
  }

  private enc = (s: string) => encodeURIComponent(s);
  movieURL = (id: string, ext?: string) => `${this.base}/movie/${this.enc(this.username)}/${this.enc(this.password)}/${id}.${ext ?? 'mp4'}`;
  episodeURL = (id: string, ext?: string) => `${this.base}/series/${this.enc(this.username)}/${this.enc(this.password)}/${id}.${ext ?? 'mp4'}`;
  liveURL = (id: string) => `${this.base}/live/${this.enc(this.username)}/${this.enc(this.password)}/${id}.m3u8`;

  get epgURL() {
    return `${this.base}/xmltv.php?${new URLSearchParams({ username: this.username, password: this.password }).toString()}`;
  }

  private async api(action?: string, extra: Record<string, string> = {}, onProgress?: (f: number) => void): Promise<unknown> {
    const params = new URLSearchParams({ username: this.username, password: this.password, ...extra });
    if (action) params.set('action', action);
    const url = `${this.base}/player_api.php?${params.toString()}`;
    const text = onProgress ? await downloadText(url, onProgress, 180000) : await getText(url);
    try {
      return JSON.parse(text);
    } catch {
      throw new PlaylistError('De server stuurde een ongeldig antwoord. Is dit wel een Xtream-server?', 'invalid');
    }
  }

  /** Lijsten die de server niet goed terugstuurde; daarvan blijft de vorige inhoud staan */
  private failed = new Set<string>();
  /** Tijdzone van de server, nodig om terug te kijken */
  private zone?: string;

  private async list(action: string, onProgress?: (f: number) => void): Promise<Json[]> {
    for (let attempt = 0; ; attempt++) {
      const result = await this.api(action, {}, onProgress);
      if (Array.isArray(result)) return result.filter((x): x is Json => !!J.obj(x));
      const obj = J.obj(result);
      // Een drukke server stuurt soms alleen de accountgegevens terug in plaats van de lijst
      if (obj && !obj.user_info) return Object.values(obj).filter((x): x is Json => !!J.obj(x));
      if (attempt) { this.failed.add(action); return []; }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  async authenticate() {
    const result = J.obj(await this.api());
    const info = J.obj(result?.user_info);
    this.zone = J.str(J.obj(result?.server_info)?.timezone);
    const status = (J.str(info?.status) ?? '').toLowerCase();
    const exp = (J.int(info?.exp_date) ?? 0) * 1000;
    if (status === 'expired' || (exp > 0 && exp < Date.now() && status !== 'active')) {
      throw new PlaylistError('Je abonnement is verlopen.', 'expired', undefined, exp || undefined);
    }
    if (J.int(info?.auth) !== 1) throw new PlaylistError(ERR.auth, 'auth');
  }

  /** Hele tv-gids van één zender, met de dagen die al geweest zijn. Namen en teksten staan in base64. */
  async channelGuide(streamID: string): Promise<Programme[]> {
    const obj = J.obj(await this.api('get_simple_data_table', { stream_id: streamID }));
    const rows = Array.isArray(obj?.epg_listings) ? obj.epg_listings : [];
    const out: Programme[] = [];
    for (const row of rows) {
      const o = J.obj(row);
      const start = (J.int(o?.start_timestamp) ?? 0) * 1000;
      const stop = (J.int(o?.stop_timestamp) ?? 0) * 1000;
      const title = fromBase64(J.str(o?.title));
      if (start && stop > start && title) out.push({ start, stop, title, desc: fromBase64(J.str(o?.description))?.replace(/\s+/g, ' ') });
    }
    return tidy(out);
  }

  /** Technische gegevens van een film (get_vod_info). */
  async vodTech(streamID: string): Promise<StreamTech | undefined> {
    const obj = J.obj(await this.api('get_vod_info', { vod_id: streamID }));
    return techFromInfo(J.obj(obj?.info));
  }

  /** Status, verloopdatum en verbindingen van het account. */
  async accountInfo(): Promise<AccountInfo> {
    const obj = J.obj(await this.api());
    const u = J.obj(obj?.user_info);
    if (!u) throw new PlaylistError('Geen accountgegevens ontvangen.');
    const date = (v: unknown) => { const n = J.int(v); return n ? n * 1000 : undefined; };
    const formats = Array.isArray(u.allowed_output_formats) ? (u.allowed_output_formats as unknown[]).map(String) : undefined;
    return {
      status: J.str(u.status),
      createdAt: date(u.created_at),
      expiresAt: date(u.exp_date),
      activeConnections: J.int(u.active_cons),
      maxConnections: J.int(u.max_connections),
      formats,
    };
  }

  async loadLibrary(onProgress?: (fraction: number) => void): Promise<LibrarySnapshot> {
    // Gewichten per onderdeel voor de voortgangsmelding
    const weights = [0.05, 0.05, 0.3, 0.05, 0.25, 0.05, 0.25];
    const done = weights.map(() => 0);
    const report = (i: number) => (f: number) => {
      done[i] = Math.max(done[i], f);
      onProgress?.(done.reduce((sum, d, j) => sum + d * weights[j], 0));
    };
    await this.authenticate();
    report(0)(1);
    const [vc, vs, sc, sl, lc, ls] = await Promise.all([
      this.list('get_vod_categories', report(1)),
      this.list('get_vod_streams', report(2)),
      this.list('get_series_categories', report(3)),
      this.list('get_series', report(4)),
      this.list('get_live_categories', report(5)),
      this.list('get_live_streams', report(6)),
    ]);
    const snapshot: LibrarySnapshot = {
      categories: [...categories(vc, 'movie'), ...categories(sc, 'series'), ...categories(lc, 'live')],
      movies: (await inSlices(mapped(vs, (o) => this.parseMovie(o))))!,
      series: (await inSlices(mapped(sl, (o) => this.parseSeries(o))))!,
      channels: (await inSlices(mapped(ls, (o) => this.parseChannel(o))))!,
      loadedAt: Date.now(),
      epgURL: this.epgURL,
    };
    const bad = (...actions: string[]) => actions.some((a) => this.failed.has(a));
    const incomplete: MediaKind[] = [
      ...(bad('get_vod_streams', 'get_vod_categories') ? ['movie' as const] : []),
      ...(bad('get_series', 'get_series_categories') ? ['series' as const] : []),
      ...(bad('get_live_streams', 'get_live_categories') ? ['live' as const] : []),
    ];
    if (incomplete.length) snapshot.incomplete = incomplete;
    if (!snapshot.movies.length && !snapshot.series.length && !snapshot.channels.length) throw new PlaylistError(ERR.empty, 'empty');
    return snapshot;
  }

  async episodes(seriesID: string): Promise<Episode[]> {
    const obj = J.obj(await this.api('get_series_info', { series_id: seriesID }));
    const raw = obj?.episodes;
    const groups: unknown[] = Array.isArray(raw) ? raw : J.obj(raw) ? Object.values(raw as Json) : [];
    const episodes: Episode[] = [];
    for (const group of groups) {
      const entries = Array.isArray(group) ? group : [group];
      for (const e of entries) {
        const ep = this.parseEpisode(J.obj(e));
        if (ep) episodes.push(ep);
      }
    }
    return episodes.sort((a, b) => a.season - b.season || a.number - b.number);
  }

  private parseMovie(o: Json): Movie | undefined {
    const id = J.str(o.stream_id);
    const name = J.str(o.name);
    if (!id || !name) return undefined;
    const c = cleanTitle(name);
    const cat = J.str(o.category_id);
    const rating = J.num(o.rating);
    return {
      id: `movie-${id}`,
      name,
      title: c.title,
      year: c.year ?? J.int(o.year),
      posterURL: J.url(o.stream_icon),
      categoryID: cat ? `movie-${cat}` : undefined,
      streamURL: this.movieURL(id, J.str(o.container_extension)),
      container: J.str(o.container_extension),
      streamID: id,
      added: J.date(o.added),
      rating: rating && rating > 0 ? rating : undefined,
      tmdbID: J.int(o.tmdb) ?? J.int(o.tmdb_id),
      genre: J.str(o.genre),
    };
  }

  private parseSeries(o: Json): Series | undefined {
    const id = J.str(o.series_id);
    const name = J.str(o.name);
    if (!id || !name) return undefined;
    const c = cleanTitle(name);
    const cat = J.str(o.category_id);
    const release = J.str(o.releaseDate ?? o.release_date);
    const rating = J.num(o.rating);
    const backdrop = Array.isArray(o.backdrop_path) ? J.url(o.backdrop_path[0]) : J.url(o.backdrop_path);
    return {
      id: `series-${id}`,
      sourceID: id,
      name,
      title: c.title,
      year: c.year ?? (release ? Number(release.slice(0, 4)) || undefined : undefined),
      posterURL: J.url(o.cover),
      backdropURL: backdrop,
      plot: J.str(o.plot),
      categoryID: cat ? `series-${cat}` : undefined,
      added: J.date(o.last_modified),
      rating: rating && rating > 0 ? rating : undefined,
      tmdbID: J.int(o.tmdb) ?? J.int(o.tmdb_id),
      genre: J.str(o.genre),
      episodes: [],
    };
  }

  private parseChannel(o: Json): Channel | undefined {
    const id = J.str(o.stream_id);
    const name = J.str(o.name);
    if (!id || !name) return undefined;
    const all = Array.isArray(o.category_ids) ? (o.category_ids as unknown[]).map((x) => String(x)) : [];
    const cat = J.str(o.category_id) ?? all[0];
    // Een zender kan in meer mappen staan
    const also = all.filter((x) => x && x !== cat).map((x) => `live-${x}`);
    return {
      id: `live-${id}`,
      name,
      number: J.int(o.num),
      logoURL: J.url(o.stream_icon),
      categoryID: cat ? `live-${cat}` : undefined,
      ...(also.length ? { alsoIn: also } : {}),
      streamURL: this.liveURL(id),
      epgID: J.str(o.epg_channel_id),
      added: J.date(o.added),
      ...(J.int(o.tv_archive) === 1 ? { catchup: { days: J.int(o.tv_archive_duration) || 1, zone: this.zone } } : {}),
    };
  }

  private parseEpisode(e: Json | undefined): Episode | undefined {
    const id = J.str(e?.id);
    if (!e || !id) return undefined;
    const info = J.obj(e.info);
    const number = J.int(e.episode_num) ?? 0;
    const duration = J.num(info?.duration_secs);
    return {
      id: `ep-${id}`,
      title: J.str(e.title) ?? `Aflevering ${number}`,
      season: J.int(e.season) ?? 1,
      number,
      streamURL: this.episodeURL(id, J.str(e.container_extension)),
      imageURL: J.url(info?.movie_image) ?? J.url(info?.cover_big),
      plot: J.str(info?.plot),
      duration: duration && duration > 0 ? duration : undefined,
      airDate: J.str(info?.releasedate) ?? J.str(info?.air_date) ?? J.str(info?.release_date),
      container: J.str(e.container_extension),
      tech: techFromInfo(info),
    };
  }
}

function categories(list: Json[], kind: MediaKind): MediaCategory[] {
  return list
    .map((o) => {
      const id = J.str(o.category_id);
      const name = J.str(o.category_name);
      return id && name ? { id: `${kind}-${id}`, name, kind } : undefined;
    })
    .filter((x): x is MediaCategory => !!x);
}

// MARK: M3U

const VIDEO_EXT = new Set(['mp4', 'mkv', 'avi', 'mov', 'm4v', 'wmv', 'flv', 'webm']);
const ATTR = /([A-Za-z0-9_-]+)="([^"]*)"/g;
const EPISODE = /^(.*?)[\s._-]*S(\d{1,2})\s*[._-]?\s*E(\d{1,3})/i;
/** Andere schrijfwijzen, alleen voor regels waarvan al vaststaat dat het een aflevering is */
const EPISODE_LOOSE = [/^(.*?)[\s._-]*(?:season|seizoen)\s*(\d{1,2}).*?(?:episode|aflevering|afl|ep)\.?\s*(\d{1,3})/i, /^(.*?)[\s._-]+(\d{1,2})x(\d{1,3})\b/i];
const looseEpisode = (name: string) => EPISODE_LOOSE.map((r) => name.match(r)).find((m) => m?.[1].trim());

/**
 * Klopt het adres en de inlog? Snelle controle zonder de inhoud op te halen.
 * Bij M3U is het genoeg dat de server het bestand begint te sturen.
 */
export async function checkPlaylist({ kind, server, username, ...rest }: Playlist, password: string): Promise<void> {
  if (kind === 'jellyfin') { const client = new JellyfinClient({ kind, server, username, ...rest }, password); await client.open(); await client.logout(); return; }
  if (kind === 'xtream') { await new XtreamClient(server, username, password).authenticate(); return; }
  const url = server.trim();
  if (!/^https?:\/\//i.test(url)) throw new PlaylistError(ERR.invalidURL, 'url');
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (error?: PlaylistError) => {
      if (settled) return;
      settled = true;
      if (error) reject(error); else resolve();
      xhr.abort();
    };
    xhr.open('GET', url);
    xhr.timeout = 90000;
    xhr.onreadystatechange = () => {
      if (xhr.readyState < 2 || !xhr.status) return;
      finish(xhr.status >= 200 && xhr.status < 300 ? undefined : httpError(xhr.status));
    };
    xhr.onerror = () => finish(new PlaylistError(ERR.network, 'network'));
    xhr.ontimeout = () => finish(new PlaylistError(ERR.network, 'network'));
    xhr.send();
  });
}

export async function loadM3U(url: string, onProgress?: (fraction: number) => void): Promise<LibrarySnapshot> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) throw new PlaylistError(ERR.invalidURL, 'url');
  const text = await downloadText(trimmed, (f) => onProgress?.(f * 0.9), 240000);
  const snapshot = (await inSlices(parseM3U(text)))!;
  if (!snapshot.movies.length && !snapshot.series.length && !snapshot.channels.length) throw new PlaylistError(ERR.empty, 'empty');
  return snapshot;
}

interface M3UEntry { line: string; name: string; logo?: string; group?: string; attrs: Record<string, string>; sort: 'movie' | 'series' | 'live' | 'video'; ep?: RegExpMatchArray }

function* parseM3U(text: string): Generator<void, LibrarySnapshot> {
  const snapshot: LibrarySnapshot = { movies: [], series: [], channels: [], categories: [], loadedAt: Date.now() };
  const cats = new Map<string, MediaCategory>();
  const buckets = new Map<string, { name: string; poster?: string; category?: string; episodes: Episode[] }>();
  let pending: { name: string; attrs: Record<string, string> } | undefined;
  const entries: M3UEntry[] = [];
  let channelNumber = 0;
  const head: Record<string, string> = {};

  const categoryID = (group: string | undefined, kind: MediaKind) => {
    if (!group) return undefined;
    // Een map met alleen tekens die wegvallen (zoals ★★★) houdt zijn eigen naam, anders belanden ze allemaal in één map
    const id = `${kind}-${normalize(group) || group.trim()}`;
    if (!cats.has(id)) cats.set(id, { id, name: group, kind });
    return id;
  };

  let n = 0;
  for (let from = 0; from < text.length;) {
    const at = text.indexOf('\n', from);
    const line = text.slice(from, at < 0 ? text.length : at).trim();
    from = at < 0 ? text.length : at + 1;
    if (++n % 60 === 0) yield;
    if (!line) continue;
    if (line.startsWith('#EXTM3U')) {
      for (const m of line.matchAll(ATTR)) head[m[1].toLowerCase()] = m[2];
      const tvg = line.match(/(?:url-tvg|x-tvg-url)="([^"]+)"/i)?.[1];
      if (tvg) snapshot.epgURL = tvg.split(',')[0].trim();
      continue;
    }
    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      for (const m of line.matchAll(ATTR)) attrs[m[1].toLowerCase()] = m[2];
      const lastQuote = line.lastIndexOf('"');
      const comma = line.indexOf(',', lastQuote >= 0 ? lastQuote : 0);
      pending = { name: comma >= 0 ? line.slice(comma + 1).trim() : '', attrs };
      continue;
    }
    if (/^#EXTGRP:/i.test(line)) { if (pending && !pending.attrs['group-title']) pending.attrs['group-title'] = line.slice(8).trim(); continue; }
    if (line.startsWith('#')) continue;
    if (!/^https?:\/\//i.test(line)) {
      pending = undefined;
      continue;
    }
    const entry = pending ?? { name: line.split('/').pop() ?? line, attrs: {} };
    pending = undefined;

    const displayName = entry.name || entry.attrs['tvg-name'] || line;
    const logo = J.url(entry.attrs['tvg-logo']);
    const group = entry.attrs['group-title'];
    const path = line.split('?')[0].toLowerCase();
    const ext = path.includes('.') ? path.slice(path.lastIndexOf('.') + 1) : '';
    const ep = displayName.match(EPISODE) ?? undefined;
    // Het adres zegt meestal zelf wat het is; anders kijken we verderop naar de hele map
    const sort = path.includes('/series/') ? 'series' : path.includes('/movie/') ? 'movie' : VIDEO_EXT.has(ext) ? 'video' : 'live';
    entries.push({ line, name: displayName, logo, group, attrs: entry.attrs, sort, ep: ep?.[1].trim() ? ep : undefined });
  }

  // Films en series zonder herkenbaar adres: een map is óf films óf series, naar wat er het meest in staat
  const votes = new Map<string, number>();
  for (const e of entries) {
    if (!e.group || e.sort === 'live') continue;
    const vote = e.sort === 'series' ? 1 : e.sort === 'movie' ? -1 : e.ep ? 1 : -1;
    votes.set(e.group, (votes.get(e.group) ?? 0) + vote);
  }
  for (const { line, name, logo, group, attrs, sort, ep } of entries) {
    if (++n % 40 === 0) yield;
    if (sort === 'live') {
      channelNumber += 1;
      snapshot.channels.push({
        id: `live-${line}`,
        name,
        number: J.int(attrs['tvg-chno']) ?? channelNumber,
        logoURL: logo,
        categoryID: categoryID(group, 'live'),
        streamURL: line,
        epgID: attrs['tvg-id'],
        catchup: m3uCatchup(attrs, head),
      });
      continue;
    }
    const isSeries = sort === 'series' || (sort === 'video' && (group ? (votes.get(group) ?? 0) > 0 : !!ep));
    if (!isSeries) {
      const c = cleanTitle(name);
      snapshot.movies.push({ id: `movie-${line}`, name, title: c.title, year: c.year, posterURL: logo, categoryID: categoryID(group, 'movie'), streamURL: line });
      continue;
    }
    // Geen seizoen en aflevering in de naam? Dan toch bij Series, als losse aflevering
    const match = ep ?? looseEpisode(name);
    const show = match ? match[1].trim() : name;
    const key = normalize(show) || show;
    if (!buckets.has(key)) buckets.set(key, { name: show, poster: logo, category: categoryID(group, 'series'), episodes: [] });
    const list = buckets.get(key)!.episodes;
    list.push({ id: `ep-${line}`, title: name, season: match ? Number(match[2]) : 1, number: match ? Number(match[3]) : list.length + 1, streamURL: line, imageURL: logo });
  }

  for (const [key, b] of buckets) {
    if (++n % 40 === 0) yield;
    const c = cleanTitle(b.name);
    snapshot.series.push({
      id: `series-m3u-${key}`,
      sourceID: key,
      name: b.name,
      title: c.title,
      year: c.year,
      posterURL: b.poster,
      categoryID: b.category,
      episodes: b.episodes.sort((x, y) => x.season - y.season || x.number - y.number),
    });
  }
  const order: Record<MediaKind, number> = { movie: 0, series: 1, live: 2 };
  snapshot.categories = [...cats.values()].sort((a, b) => order[a.kind] - order[b.kind]); // binnen een soort de volgorde van de playlist
  return snapshot;
}
