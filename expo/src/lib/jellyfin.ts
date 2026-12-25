import { deletePassword, loadPassword, savePassword } from '@/state/storage';
import { AUDIO_NAMES, httpError, LANG2, PlaylistError, VIDEO_NAMES } from './playlist';
import { addLanguage, resolutionName, roundFps } from './probeParse';
import type { AccountInfo, Episode, LibrarySnapshot, MediaCategory, MediaKind, Movie, Playlist, Series, StreamTech, TMDBItem } from './types';
import { cleanTitle, fetchWithTimeout, J, type Json, normalize } from './utils';

/**
 * Jellyfin (en servers die hetzelfde werken): inloggen, bibliotheken, versies van een titel en waar je gebleven was.
 * Het wachtwoord en de sessie staan in de sleutelhanger.
 */
const NETWORK = 'Geen verbinding met de server. Controleer het adres en je internetverbinding.';
const TICKS = 1e7; // per seconde
/** Zoveel titels per verzoek */
const PAGE = 500;
/** Een server die steeds maar een stukje teruggeeft heeft eindeloze lijsten: daarvan nemen we zoveel bladzijden per map */
const SHORT_PAGES = 3;
/** Zoveel versies van een film of aflevering komen er hooguit in Kies bron */
const VERSIONS = 5;
/** Bestanden die de speler van Expo Go niet kan openen; een echte Jellyfin kan ze omzetten */
const NEEDS_CONVERSION = /^(mkv|avi|wmv|flv|webm|ts)$/;
const VIEWS: Record<string, MediaKind[]> = { movies: ['movie'], tvshows: ['series'], '': ['movie', 'series'] };

interface Session { base: string; username: string; token: string; userID: string }
export interface SourceVersion { id: string; url: string; name: string; tech?: StreamTech }
/** Een titel zoals de server hem kent */
export interface ServerTitle { playlistID: string; serverID: string; movie?: Movie; series?: Series }
export interface ServerState { id: string; kind: 'movie' | 'series'; title: ServerTitle; tmdb: TMDBItem; episode?: { id: string; season: number; number: number }; position: number; duration: number; at: number; image?: string }

const cleanAddress = (server: string) => server.trim().replace(/[#?].*$/, '').replace(/\/web(\/.*)?$/i, '').replace(/\/+$/, '');
/** Zonder http(s) ervoor proberen we allebei; thuis is dat meestal http */
const addresses = (server: string): string[] => {
  const s = cleanAddress(server);
  if (/^https?:\/\/[^/]+/i.test(s)) return [s];
  if (!s || /\s/.test(s)) return [];
  const home = /^(localhost|\d+\.\d+\.\d+\.\d+|[^/.]+|[^/]+\.local)(:\d+)?(\/|$)/i.test(s) || /:8096(\/|$)/.test(s);
  return home ? [`http://${s}`, `https://${s}`] : [`https://${s}`, `http://${s}`];
};

const extension = (container?: string) => {
  const c = (container ?? '').toLowerCase();
  if (/matroska|mkv/.test(c)) return 'mkv';
  if (/mp4/.test(c)) return 'mp4';
  const first = c.split(',')[0].trim();
  return /^[a-z0-9]{2,5}$/.test(first) ? first : undefined;
};
const yearOf = (o: Json) => J.int(o.ProductionYear) ?? (Number(J.str(o.PremiereDate)?.slice(0, 4)) || undefined);
const time = (v: unknown) => { const t = Date.parse(J.str(v) ?? ''); return Number.isFinite(t) ? t : undefined; };
/** Sommige servers geven de première door als datum van toevoegen; dat zegt niets over wat er nieuw bij staat */
const addedOn = (o: Json) => { const t = time(o.DateCreated); return t && t <= Date.now() && t !== time(o.PremiereDate) ? t : undefined; };
/** ProviderIds staan niet bij elke server op dezelfde manier geschreven */
const provider = (o: Json, name: string) => { const ids = J.obj(o.ProviderIds) ?? {}; const key = Object.keys(ids).find((k) => k.toLowerCase() === name); return key ? J.str(ids[key]) : undefined; };

function techOf(source: Json): StreamTech | undefined {
  const streams = J.arr(source.MediaStreams).map((s) => J.obj(s)).filter((s): s is Json => !!s);
  const video = streams.find((s) => s.Type === 'Video');
  const audio = streams.find((s) => s.Type === 'Audio' && s.IsDefault) ?? streams.find((s) => s.Type === 'Audio');
  const t: StreamTech = {};
  t.resolution = resolutionName(J.int(video?.Width) ?? 0, J.int(video?.Height) ?? 0);
  const range = (J.str(video?.VideoRangeType) ?? J.str(video?.VideoRange) ?? '').toUpperCase();
  t.hdr = range.startsWith('DOVI') ? 'Dolby Vision' : range === 'HDR10PLUS' ? 'HDR10+' : range === 'HDR10' || range === 'HLG' || range === 'HDR' || range === 'SDR' ? range : undefined;
  const vc = (J.str(video?.Codec) ?? '').toLowerCase();
  if (vc) t.videoCodec = VIDEO_NAMES[vc] ?? vc.toUpperCase();
  const ac = (J.str(audio?.Codec) ?? '').toLowerCase();
  const channels = J.int(audio?.Channels);
  if (ac) {
    const name = /atmos/i.test(`${J.str(audio?.Profile) ?? ''} ${J.str(audio?.DisplayTitle) ?? ''}`) ? 'Dolby Atmos' : AUDIO_NAMES[ac] ?? ac.toUpperCase();
    t.audio = `${name}${channels ? ` ${channels >= 8 ? '7.1' : channels >= 6 ? '5.1' : channels === 2 ? '2.0' : `${channels}ch`}` : ''}`;
  }
  const languages = [...new Set(streams.filter((s) => s.Type === 'Audio').map((s) => LANG2[(J.str(s.Language) ?? '').toLowerCase()]).filter(Boolean))];
  if (languages.length) t.languages = languages;
  const rate = J.num(video?.AverageFrameRate) ?? J.num(video?.RealFrameRate);
  if (rate) t.fps = roundFps(rate);
  // Voor het infoknopje: welke talen zitten erin? Heeft de server het bestand zelf, dan heeft hij het ook echt bekeken
  const own = source.IsRemote !== true;
  t.sure = { audio: own && streams.some((s) => s.Type === 'Audio'), subtitles: own && !!video };
  for (const s of streams) {
    const name = `${J.str(s.Title) ?? ''} ${J.str(s.DisplayTitle) ?? ''}`;
    if (s.Type === 'Audio') addLanguage(t, 'audioLanguages', J.str(s.Language) ?? '', name);
    // Losse ondertitels naast het bestand kan de speler nog niet openen
    else if (s.Type === 'Subtitle' && s.IsExternal !== true) addLanguage(t, 'subtitles', J.str(s.Language) ?? '', name);
  }
  const size = J.num(source.Size);
  if (size && size > 0) t.sizeBytes = size;
  const ticks = J.num(source.RunTimeTicks);
  if (ticks) t.duration = ticks / TICKS;
  return Object.values(t).some((v) => v !== undefined) ? t : undefined;
}

export class JellyfinClient {
  private session?: Promise<Session>;
  /** Oudere servers kennen de nieuwe adressen niet */
  private old = false;
  private located = new Map<string, { at: number; found: Promise<ServerTitle | undefined> }>();

  constructor(public playlist: Playlist, private password?: string) {}

  private get device() { return `watchtivo-${this.playlist.id}`; }
  private header(token?: string) {
    return `MediaBrowser Client="Watchtivo", Device="iPhone", DeviceId="${this.device}", Version="1.0.0"${token ? `, Token="${token}"` : ''}`;
  }

  private async login(): Promise<Session> {
    const password = this.password ?? await loadPassword(this.playlist.id);
    const list = addresses(this.playlist.server);
    if (!list.length) throw new PlaylistError('Het adres is ongeldig. Controleer het en probeer het opnieuw.', 'url');
    let problem: PlaylistError | undefined;
    for (const base of list) {
      let res: Response;
      try {
        res = await fetchWithTimeout(`${base}/Users/AuthenticateByName`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: this.header() },
          body: JSON.stringify({ Username: this.playlist.username, Pw: password }),
        }, 20_000);
      } catch {
        problem ??= new PlaylistError(NETWORK, 'network');
        continue;
      }
      if (res.status === 401 || res.status === 403) throw new PlaylistError('Inloggen mislukt. Controleer je gebruikersnaam en wachtwoord.', 'auth');
      if (!res.ok) { problem = res.status === 404 || res.status === 405 ? new PlaylistError('Op dit adres draait geen Jellyfin-server.', 'url') : httpError(res.status); continue; }
      const json = await res.json().then((x) => J.obj(x), () => undefined);
      const token = J.str(json?.AccessToken);
      const userID = J.str(J.obj(json?.User)?.Id);
      if (!token || !userID) { problem = new PlaylistError('Op dit adres draait geen Jellyfin-server.', 'invalid'); continue; }
      const session: Session = { base, username: this.playlist.username, token, userID };
      if (this.password === undefined) await savePassword(`${this.playlist.id}.session`, JSON.stringify(session)).catch(() => {});
      return session;
    }
    throw problem ?? new PlaylistError(NETWORK, 'network');
  }

  /** De bewaarde sessie, of opnieuw inloggen */
  open(): Promise<Session> {
    this.session ??= (async () => {
      const raw = this.password === undefined ? await loadPassword(`${this.playlist.id}.session`).catch(() => '') : '';
      let saved: Session | undefined;
      try { saved = raw ? (JSON.parse(raw) as Session) : undefined; } catch { /* onleesbaar: gewoon opnieuw inloggen */ }
      if (saved && saved.username === this.playlist.username && addresses(this.playlist.server).includes(saved.base)) { this.current = saved; return saved; }
      return (this.current = await this.login());
    })();
    this.session.catch(() => { this.session = undefined; });
    return this.session;
  }
  /** Bekende sessie, om een adres meteen te kunnen maken */
  current?: Session;

  private async request(path: string, params: Record<string, string> = {}, init: RequestInit = {}, timeout = 45_000): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const s = await this.open();
      let res: Response;
      try {
        const query = new URLSearchParams({ userId: s.userID, ...params }).toString();
        res = await fetchWithTimeout(`${s.base}${path.replace('{user}', s.userID)}?${query}`, { ...init, headers: { Accept: 'application/json', Authorization: this.header(s.token), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } }, timeout);
      } catch {
        throw new PlaylistError(NETWORK, 'network');
      }
      if (res.status === 401 && !attempt) {
        // Afgemeld op de server: één keer opnieuw inloggen
        this.session = undefined;
        this.current = undefined;
        await deletePassword(`${this.playlist.id}.session`);
        continue;
      }
      if (res.status === 429 && attempt < 3) { await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); continue; }
      return res;
    }
  }
  private async json(path: string, params?: Record<string, string>, init?: RequestInit, timeout?: number): Promise<Json> {
    const res = await this.request(path, params, init, timeout);
    if (!res.ok) throw httpError(res.status);
    const value = await res.json().then((x) => J.obj(x), () => undefined);
    if (!value) throw new PlaylistError('De server stuurde een ongeldig antwoord.', 'invalid');
    return value;
  }
  /** Eerst het nieuwe adres, op oudere servers het vorige */
  private async either(path: string, before: string, params?: Record<string, string>, init?: RequestInit): Promise<Response> {
    if (!this.old) {
      const res = await this.request(path, params, init);
      if (res.status !== 404 && res.status !== 405) return res;
    }
    const res = await this.request(before, params, init);
    if (res.ok) this.old = true;
    return res;
  }
  private async items(params: Record<string, string>): Promise<{ list: Json[]; total: number }> {
    const json = await this.json('/Items', params);
    const list = J.arr(json.Items).map((x) => J.obj(x)).filter((x): x is Json => !!x);
    return { list, total: J.int(json.TotalRecordCount) ?? list.length };
  }

  private image(s: Session, o: Json, type: 'Primary' | 'Backdrop', width: number): string | undefined {
    const id = J.str(o.Id);
    const tag = type === 'Primary' ? J.str(J.obj(o.ImageTags)?.Primary) : J.str(J.arr(o.BackdropImageTags)[0]);
    return id && tag ? `${s.base}/Items/${id}/Images/${type}?maxWidth=${width}&quality=90&tag=${encodeURIComponent(tag)}` : undefined;
  }
  private streamURL(s: Session, id: string, container?: string, source?: string): string {
    const ext = extension(container);
    const query = new URLSearchParams({ static: 'true', ...(source ? { mediaSourceId: source } : {}), DeviceId: this.device, ApiKey: s.token });
    return `${s.base}/Videos/${id}/stream${ext ? `.${ext}` : ''}?${query.toString()}`;
  }

  private movie(s: Session, o: Json, categoryID?: string): Movie | undefined {
    const id = J.str(o.Id);
    const name = J.str(o.Name);
    if (!id || !name) return undefined;
    const c = cleanTitle(name);
    return {
      id: `movie-${id}`, name, title: c.title, year: yearOf(o) ?? c.year, posterURL: this.image(s, o, 'Primary', 500), categoryID, streamURL: this.streamURL(s, id, J.str(o.Container)),
      added: addedOn(o), rating: J.num(o.CommunityRating), tmdbID: J.int(provider(o, 'tmdb')), genre: J.arr(o.Genres).map(String).join(' / ') || undefined,
      container: extension(J.str(o.Container)), streamID: id, playlistID: this.playlist.id,
    };
  }
  private series(s: Session, o: Json, categoryID?: string): Series | undefined {
    const id = J.str(o.Id);
    const name = J.str(o.Name);
    if (!id || !name) return undefined;
    const c = cleanTitle(name);
    return {
      id: `series-${id}`, sourceID: id, name, title: c.title, year: yearOf(o) ?? c.year, posterURL: this.image(s, o, 'Primary', 500), backdropURL: this.image(s, o, 'Backdrop', 1280),
      plot: J.str(o.Overview), categoryID, added: time(o.DateLastMediaAdded) ?? addedOn(o), rating: J.num(o.CommunityRating), tmdbID: J.int(provider(o, 'tmdb')),
      genre: J.arr(o.Genres).map(String).join(' / ') || undefined, playlistID: this.playlist.id, episodes: [],
    };
  }

  /** Alle films en series uit de bibliotheken van de server */
  async loadLibrary(onProgress?: (fraction: number) => void): Promise<LibrarySnapshot> {
    const s = await this.open();
    const res = await this.either('/UserViews', '/Users/{user}/Views');
    if (!res.ok) throw httpError(res.status);
    const views = J.arr(J.obj(await res.json())?.Items).map((x) => J.obj(x)).flatMap((v) => {
      const id = J.str(v?.Id);
      return id ? (VIEWS[(J.str(v?.CollectionType) ?? '').toLowerCase()] ?? []).map((kind) => ({ id, kind, name: J.str(v?.Name) ?? 'Bibliotheek' })) : [];
    });
    const movies = new Map<string, Movie>();
    const series = new Map<string, Series>();
    const categories: MediaCategory[] = [];
    const failed = new Set<MediaKind>();
    let worst: unknown;
    let done = 0;
    let next = 0;
    const worker = async () => {
      while (next < views.length) {
        const view = views[next++];
        const categoryID = `${view.kind}-${view.id}`;
        let any = false;
        try {
          let start = 0;
          for (let page = 0, short = 0; short < SHORT_PAGES; page++) {
            const { list, total } = await this.items({
              ParentId: view.id, Recursive: 'true', IncludeItemTypes: view.kind === 'movie' ? 'Movie' : 'Series', SortBy: 'SortName', SortOrder: 'Ascending',
              Fields: 'ProviderIds,DateCreated,DateLastMediaAdded,Genres,Overview', StartIndex: String(start), Limit: String(PAGE), EnableImageTypes: 'Primary,Backdrop', ImageTypeLimit: '1',
            });
            let fresh = 0;
            for (const o of list) {
              const id = J.str(o.Id) ?? '';
              const known = view.kind === 'movie' ? movies : series;
              any = true;
              if (known.has(id)) continue;
              const x = view.kind === 'movie' ? this.movie(s, o, categoryID) : this.series(s, o, categoryID);
              if (x) { fresh++; (known as Map<string, Movie | Series>).set(id, x); }
            }
            start += list.length;
            onProgress?.((done + Math.min(1, start / Math.max(1, total))) / views.length);
            if (list.length < PAGE) short++;
            if (!list.length || start >= total || (page > 0 && !fresh)) break;
          }
        } catch (e) {
          worst = e;
          failed.add(view.kind);
        }
        if (any) categories.push({ id: categoryID, name: view.name, kind: view.kind });
        onProgress?.(++done / views.length);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (!movies.size && !series.size) throw worst ?? new PlaylistError('Er staan geen films of series op deze server.', 'empty');
    // De mappen in de volgorde van de server
    const order = new Map(views.map((v, i) => [`${v.kind}-${v.id}`, i]));
    categories.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    return { movies: [...movies.values()], series: [...series.values()], channels: [], categories, loadedAt: Date.now(), ...(failed.size ? { incomplete: [...failed] } : {}) };
  }

  async episodes(seriesID: string): Promise<Episode[]> {
    const s = await this.open();
    const json = await this.json(`/Shows/${encodeURIComponent(seriesID)}/Episodes`, { Fields: 'Overview' });
    const now = Date.now();
    return J.arr(json.Items).map((x) => J.obj(x)).flatMap((o): Episode[] => {
      const id = J.str(o?.Id);
      const airs = time(o?.PremiereDate);
      // Afleveringen die nog moeten komen of op de server ontbreken, kun je niet afspelen
      if (!o || !id || o.LocationType === 'Virtual' || (airs && airs > now)) return [];
      const number = J.int(o.IndexNumber) ?? 0;
      const ticks = J.num(o.RunTimeTicks);
      return [{
        id: `ep-${id}`, title: J.str(o.Name) ?? `Aflevering ${number}`, season: J.int(o.ParentIndexNumber) ?? 1, number, streamURL: this.streamURL(s, id, J.str(o.Container)),
        imageURL: this.image(s, o, 'Primary', 600), plot: J.str(o.Overview), duration: ticks ? ticks / TICKS : undefined, airDate: J.str(o.PremiereDate)?.slice(0, 10), container: extension(J.str(o.Container)),
      }];
    }).sort((a, b) => a.season - b.season || a.number - b.number);
  }

  /** De versies van een film of aflevering; leeg = de server heeft er nu geen */
  async versions(itemID: string, /** Alleen in Expo Go: laat de server omzetten wat de speler daar niet kan */ convert: boolean, /** Opnieuw zoeken, in plaats van wat de server nog weet */ again = false): Promise<SourceVersion[]> {
    const s = await this.open();
    const path = `/Items/${encodeURIComponent(itemID)}/PlaybackInfo`;
    // Servers die zelf links zoeken onthouden die urenlang; met Refresh zoeken ze opnieuw. Een gewone Jellyfin slaat dat woord over
    const asked = again ? await this.request(path, {}, { method: 'POST', body: JSON.stringify({ UserId: s.userID, Refresh: true }) }, 60_000) : undefined;
    const json = asked?.ok ? J.obj(await asked.json()) ?? {} : await this.json(path, {}, undefined, 40_000);
    if (J.str(json.ErrorCode)) return [];
    return J.arr(json.MediaSources).map((x) => J.obj(x)).flatMap((o): SourceVersion[] => {
      const id = J.str(o?.Id);
      if (!o || !id) return [];
      const ext = extension(J.str(o.Container));
      const hls = convert && !!ext && NEEDS_CONVERSION.test(ext) && o.SupportsTranscoding === true;
      const url = hls
        ? `${s.base}/Videos/${itemID}/master.m3u8?${new URLSearchParams({ MediaSourceId: id, VideoCodec: 'h264', AudioCodec: 'aac', SegmentContainer: 'ts', VideoBitRate: '12000000', AudioBitRate: '256000', TranscodingMaxAudioChannels: '2', PlaySessionId: Date.now().toString(36), DeviceId: this.device, ApiKey: s.token }).toString()}`
        : this.streamURL(s, itemID, J.str(o.Container), id);
      const file = J.str(o.Path)?.split(/[?#]/)[0].split(/[/\\]/).pop();
      return [{ id: `${itemID}|${id}`, url, name: [J.str(o.Name), file].filter(Boolean).join(' '), tech: techOf(o) }];
    }).slice(0, VERSIONS);
  }

  /** Staat deze film of serie op de server? Ook als hij niet in een bibliotheek zit, zolang de server hem zelf kan vinden. */
  find(item: TMDBItem, imdb: () => Promise<string | undefined>): Promise<ServerTitle | undefined> {
    const key = `${item.mediaType}-${item.id}`;
    const known = this.located.get(key);
    if (known && Date.now() - known.at < 10 * 60_000) return known.found;
    const found = this.search(item, imdb);
    this.located.set(key, { at: Date.now(), found });
    // Niet gevonden of geen verbinding: straks gewoon opnieuw proberen
    found.then((x) => { if (!x) this.located.delete(key); }, () => { this.located.delete(key); });
    return found;
  }
  private async search(item: TMDBItem, imdb: () => Promise<string | undefined>): Promise<ServerTitle | undefined> {
    const s = await this.open();
    const type = item.mediaType === 'movie' ? 'Movie' : 'Series';
    const year = item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : undefined;
    const names = new Set([normalize(item.title), normalize(item.originalTitle)]);
    let wanted: string | undefined;
    for (const term of new Set([item.title, item.originalTitle])) {
      const { list } = await this.items({ SearchTerm: term, Recursive: 'true', IncludeItemTypes: type, Fields: 'ProviderIds,DateCreated,Genres,Overview', Limit: '30' });
      const options = list.filter((o) => J.str(o.Type) === type);
      if (!options.length) continue;
      wanted ??= options.some((o) => provider(o, 'imdb') && !provider(o, 'tmdb')) ? await imdb().catch(() => undefined) : undefined;
      const hit = options.find((o) => J.int(provider(o, 'tmdb')) === item.id)
        ?? options.find((o) => wanted && provider(o, 'imdb') === wanted)
        // Zonder nummers moet de naam precies kloppen, en het jaar ongeveer
        ?? options.find((o) => !provider(o, 'tmdb') && !(wanted && provider(o, 'imdb')) && names.has(normalize(J.str(o.Name) ?? '')) && (!year || Math.abs((yearOf(o) ?? 0) - year) <= 1));
      if (hit) return this.title(s, hit);
    }
    return undefined;
  }
  private title(s: Session, o: Json): ServerTitle | undefined {
    const serverID = J.str(o.Id);
    if (!serverID) return undefined;
    return { playlistID: this.playlist.id, serverID, ...(J.str(o.Type) === 'Series' ? { series: this.series(s, o) } : { movie: this.movie(s, o) }) };
  }
  private identity(o: Json, kind: 'movie' | 'series'): TMDBItem {
    const title = cleanTitle(J.str(o.Name) ?? '').title;
    const year = yearOf(o);
    return { id: J.int(provider(o, 'tmdb')) ?? 0, mediaType: kind, title, originalTitle: J.str(o.OriginalTitle) ?? title, overview: J.str(o.Overview) ?? '', voteAverage: J.num(o.CommunityRating) ?? 0, releaseDate: year ? `${year}-01-01` : undefined };
  }

  // MARK: Waar je gebleven was

  /** Wat je op de server hebt bekeken of nog kijkt, het nieuwste eerst */
  async watching(): Promise<{ busy: ServerState[]; seen: ServerState[] }> {
    const s = await this.open();
    const fields = 'ProviderIds,DateCreated,Genres,Overview';
    const resume = await this.either('/UserItems/Resume', '/Users/{user}/Items/Resume', { MediaTypes: 'Video', Limit: '40', Fields: fields });
    const busy = resume.ok ? J.arr(J.obj(await resume.json())?.Items).map((x) => J.obj(x)).filter((x): x is Json => !!x) : [];
    const { list } = await this.items({ Recursive: 'true', Filters: 'IsPlayed', IncludeItemTypes: 'Movie,Episode', SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: '200', Fields: fields });
    const state = (o: Json): ServerState[] => {
      const id = J.str(o.Id);
      const user = J.obj(o.UserData);
      const duration = (J.num(o.RunTimeTicks) ?? 0) / TICKS;
      if (!id) return [];
      const base = { id, position: (J.num(user?.PlaybackPositionTicks) ?? 0) / TICKS, duration, at: time(user?.LastPlayedDate) ?? 0, image: J.str(o.Type) === 'Episode' ? this.image(s, o, 'Primary', 780) : this.image(s, o, 'Backdrop', 780) };
      if (J.str(o.Type) !== 'Episode') { const title = this.title(s, o); return title ? [{ ...base, kind: 'movie', title, tmdb: this.identity(o, 'movie') }] : []; }
      const seriesID = J.str(o.SeriesId);
      const season = J.int(o.ParentIndexNumber);
      const number = J.int(o.IndexNumber);
      if (!seriesID || season === undefined || number === undefined) return [];
      // Van een aflevering kennen we alleen de naam van de serie, niet het nummer
      const show: Json = { Id: seriesID, Name: o.SeriesName, Type: 'Series' };
      const title = this.title(s, show);
      return title ? [{ ...base, kind: 'series', title, tmdb: this.identity(show, 'series'), episode: { id, season, number } }] : [];
    };
    return { busy: busy.flatMap(state), seen: list.flatMap(state) };
  }

  async report(action: 'start' | 'progress' | 'stop', url: string, position: number, paused: boolean) {
    if (this.playlist.syncProgress === false) return;
    const id = url.match(/\/Videos\/([^/]+)\//)?.[1];
    if (!id) return;
    const source = url.match(/[?&]mediaSourceId=([^&]+)/i)?.[1];
    await this.request({ start: '/Sessions/Playing', progress: '/Sessions/Playing/Progress', stop: '/Sessions/Playing/Stopped' }[action], {}, {
      method: 'POST', body: JSON.stringify({ ItemId: id, MediaSourceId: source ? decodeURIComponent(source) : id, PositionTicks: Math.round(position * TICKS), IsPaused: paused, CanSeek: true, PlayMethod: 'DirectPlay' }),
    }, 15_000);
  }

  async accountInfo(): Promise<AccountInfo> {
    const info = await this.json('/System/Info/Public', {}, undefined, 15_000);
    // Klopt de sessie nog? Zo niet, dan logt dit opnieuw in
    const res = await this.either('/UserViews', '/Users/{user}/Views');
    if (!res.ok) throw httpError(res.status);
    return { status: 'Active', server: J.str(info.ServerName), version: J.str(info.Version) };
  }
  async logout() {
    const s = this.current;
    this.session = undefined;
    this.current = undefined;
    await deletePassword(`${this.playlist.id}.session`);
    if (s) await fetchWithTimeout(`${s.base}/Sessions/Logout`, { method: 'POST', headers: { Authorization: this.header(s.token) } }, 8000).catch(() => {});
  }
}

const clients = new Map<string, JellyfinClient>();
/** Eén verbinding per account. Andere gegevens? Dan opnieuw inloggen. */
export function jellyfin(p: Playlist): JellyfinClient {
  const known = clients.get(p.id);
  if (known && known.playlist.server === p.server && known.playlist.username === p.username) { known.playlist = p; return known; }
  const client = new JellyfinClient(p);
  clients.set(p.id, client);
  return client;
}
export function forgetJellyfin(id: string) {
  clients.get(id)?.logout().catch(() => {});
  if (!clients.has(id)) deletePassword(`${id}.session`);
  clients.delete(id);
}
const clientOf = (url: string) => { const id = url.match(/[?&]DeviceId=watchtivo-([^&]+)/)?.[1]; return id ? clients.get(decodeURIComponent(id)) : undefined; };

/** Een bewaard adres met de sessie van nu: na opnieuw inloggen werkt de oude niet meer */
export function currentStream(url: string): string {
  const s = clientOf(url)?.current;
  return s ? url.replace(/^.*?(?=\/Videos\/)/, s.base).replace(/([?&]ApiKey=)[^&]*/, `$1${encodeURIComponent(s.token)}`) : url;
}
/** Bestaat de gekozen versie niet meer, dan kiest de server zelf de eerste die er wel is */
export const withoutVersion = (url: string) => (clientOf(url) && /[?&]mediaSourceId=/i.test(url) && /\/stream(\.|\?)/.test(url) ? url.replace(/mediaSourceId=[^&]*&?/i, '') : undefined);
export const reportToServer = (action: 'start' | 'progress' | 'stop', url: string, position: number, paused = false) => { clientOf(url)?.report(action, url, position, paused).catch(() => {}); };
/** Welke titel van welke server er bij dit adres hoort */
export function serverItem(url: string): { item: string; playlist: string } | undefined {
  const item = url.match(/\/Videos\/([^/]+)\//)?.[1];
  const client = clientOf(url);
  return item && client ? { item, playlist: client.playlist.id } : undefined;
}
export const onServer = (url: string) => !!clientOf(url);
