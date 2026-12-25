export type MediaKind = 'movie' | 'series' | 'live';

export interface MediaCategory {
  id: string;
  name: string;
  kind: MediaKind;
  /** Naam zoals in de playlist, als name is opgeschoond */
  raw?: string;
  playlistID?: string;
  /** Vaste sleutel (los van de volgorde van playlists) */
  key?: string;
}

/** Technische gegevens van een stream (voor "Kies bron"). */
export interface StreamTech {
  resolution?: string;
  hdr?: string;
  audio?: string;
  languages?: string[];
  videoCodec?: string;
  sizeBytes?: number;
  /** Uit het bestand zelf: talen van het geluid en de ondertitels, voluit in het Nederlands */
  audioLanguages?: string[];
  subtitles?: string[];
  /** Van alle sporen is de taal bekend: pas dan mag je zeggen dat een taal ontbreekt */
  sure?: { audio: boolean; subtitles: boolean };
  fps?: number;
  /** Seconden */
  duration?: number;
}

export interface Movie {
  id: string;
  name: string;
  title: string;
  year?: number;
  posterURL?: string;
  categoryID?: string;
  streamURL?: string;
  added?: number; // unix ms
  rating?: number;
  tmdbID?: number;
  /** Genres zoals de aanbieder ze noemt */
  genre?: string;
  /** Bestandstype, bv. mkv of mp4 */
  container?: string;
  /** Xtream stream_id (voor get_vod_info) */
  streamID?: string;
  /** Uit welke playlist deze film komt */
  playlistID?: string;
  /** Staat in geen enkele playlist */
  outside?: boolean;
}

export interface Episode {
  id: string;
  title: string;
  season: number;
  number: number;
  streamURL?: string;
  imageURL?: string;
  plot?: string;
  duration?: number; // seconden
  airDate?: string; // YYYY-MM-DD
  container?: string;
  tech?: StreamTech;
}

export interface Series {
  id: string;
  sourceID: string;
  name: string;
  title: string;
  year?: number;
  posterURL?: string;
  backdropURL?: string;
  plot?: string;
  categoryID?: string;
  added?: number;
  rating?: number;
  tmdbID?: number;
  /** Genres zoals de aanbieder ze noemt */
  genre?: string;
  /** Uit welke playlist deze serie komt (nodig om afleveringen op te halen). */
  playlistID?: string;
  episodes: Episode[]; // alleen gevuld bij M3U
  /** Staat in geen enkele playlist */
  outside?: boolean;
}

export interface Channel {
  id: string;
  name: string;
  /** Naam zoals in de playlist, als name is opgeschoond */
  raw?: string;
  number?: number;
  logoURL?: string;
  categoryID?: string;
  /** Andere mappen waar deze zender ook in staat */
  alsoIn?: string[];
  streamURL?: string;
  epgID?: string;
  added?: number; // unix ms
  /** Terugkijken: zoveel dagen bewaart de aanbieder uitzendingen. Zonder mode volgens Xtream; zone = tijdzone van de server */
  catchup?: { days: number; mode?: string; source?: string; zone?: string };
  playlistID?: string;
  /** Vaste sleutel (los van de volgorde van playlists) */
  key?: string;
}

export interface LibrarySnapshot {
  movies: Movie[];
  series: Series[];
  channels: Channel[];
  categories: MediaCategory[];
  loadedAt: number;
  /** Onderdelen die de server deze keer niet goed terugstuurde */
  incomplete?: MediaKind[];
  /** XMLTV-adres voor de tv-gids (EPG) */
  epgURL?: string;
}

export interface Programme {
  start: number;
  stop: number;
  title: string;
  /** Korte omschrijving (alleen voor programma's van de komende uren) */
  desc?: string;
  /** Beeld uit de tv-gids, als de aanbieder dat meestuurt */
  image?: string;
}

export const emptySnapshot = (): LibrarySnapshot => ({ movies: [], series: [], channels: [], categories: [], loadedAt: 0 });

export type PlaylistKind = 'xtream' | 'm3u' | 'jellyfin';

/** Hoe vaak een playlist automatisch wordt vernieuwd. */
export type PlaylistRefresh = 'general' | 'manual' | 'startup' | '4h' | '6h' | '8h' | '12h' | '24h' | '36h';

export const PLAYLIST_REFRESH: { value: PlaylistRefresh; label: string; ms: number }[] = [
  { value: 'manual', label: 'Handmatig', ms: -1 },
  { value: 'startup', label: 'Bij iedere start', ms: 0 },
  { value: '4h', label: 'Elke 4 uur', ms: 4 * 3600_000 },
  { value: '6h', label: 'Elke 6 uur', ms: 6 * 3600_000 },
  { value: '8h', label: 'Elke 8 uur', ms: 8 * 3600_000 },
  { value: '12h', label: 'Elke 12 uur', ms: 12 * 3600_000 },
  { value: '24h', label: 'Elke 24 uur', ms: 24 * 3600_000 },
  { value: '36h', label: 'Elke 36 uur', ms: 36 * 3600_000 },
];

export interface Playlist {
  id: string;
  name: string;
  kind: PlaylistKind;
  server: string;
  username: string;
  /** Account aan/uit (standaard aan). */
  enabled?: boolean;
  /** Live tv van deze playlist tonen (standaard aan). */
  showLive?: boolean;
  /** Films en series van deze playlist tonen (standaard aan). */
  showVOD?: boolean;
  /** Films, series en zenders automatisch vernieuwen */
  refresh?: PlaylistRefresh;
  /** Tv-gids automatisch vernieuwen (standaard bij iedere start) */
  epgRefresh?: PlaylistRefresh;
  /** Oud veld (eigen tv-gids); wordt als aangepaste bron behandeld. */
  epgURL?: string;
  /** Tv-gids van de provider gebruiken (standaard aan). */
  epgProvider?: boolean;
  /** Extra (aangepaste) EPG-bronnen. */
  epgSources?: EPGSource[];
  /** Jellyfin: favorieten van de server overnemen (standaard aan), jouw favorieten op de server zetten (standaard uit) en kijkvoortgang gelijk houden (standaard aan) */
  favoritesIn?: boolean;
  favoritesOut?: boolean;
  syncProgress?: boolean;
}

export interface EPGSource {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
}

/** Aangepaste EPG-bronnen van een playlist (inclusief het oude epgURL-veld). */
export const customEPGSources = (p: Playlist): EPGSource[] =>
  p.epgSources ?? (p.epgURL ? [{ id: 'legacy', name: 'Eigen EPG', url: p.epgURL, enabled: true }] : []);

/** Gegevens van een account bij de aanbieder of op de server. */
export interface AccountInfo {
  status?: string;
  createdAt?: number;
  expiresAt?: number;
  activeConnections?: number;
  maxConnections?: number;
  formats?: string[];
  /** Jellyfin: naam en versie van de server */
  server?: string;
  version?: string;
}

export interface WatchProgress {
  id: string;
  kind: MediaKind;
  title: string;
  subtitle?: string;
  imageURL?: string;
  logoURL?: string;
  streamURL: string;
  seriesID?: string;
  position: number;
  duration: number;
  updatedAt: number;
  /** Uit Verder kijken gehaald; komt terug zodra je weer verder kijkt */
  dismissed?: boolean;
}

export interface PlaybackRequest {
  itemID: string;
  kind: MediaKind;
  url: string;
  title: string;
  subtitle?: string;
  imageURL?: string;
  logoURL?: string;
  seriesID?: string;
  startAt?: number;
  /** Live: de lijst waaruit je de zender koos ('favorites' of een map), voor vorige en volgende zender */
  listID?: string;
  /** Teruggekeken uitzending: niet bij Verder kijken zetten */
  archive?: boolean;
  /** Bij een teruggekeken uitzending: zender en programma, voor de tv-gids van toen in de speler */
  aired?: { channelID: string; name: string; logoURL?: string; programme: Programme };
}

export const progressFraction = (p: WatchProgress) => (p.duration > 0 ? Math.min(Math.max(p.position / p.duration, 0), 1) : 0);
export const remainingMinutes = (p: WatchProgress) => Math.max(0, Math.round((p.duration - p.position) / 60));
export const isFinished = (p: WatchProgress) => p.duration > 0 && p.position / p.duration > 0.93;

// MARK: TMDB

export interface TMDBItem {
  id: number;
  mediaType: 'movie' | 'series';
  title: string;
  originalTitle: string;
  overview: string;
  posterPath?: string;
  backdropPath?: string;
  voteAverage: number;
  releaseDate?: string;
  genreIDs?: number[];
}

export interface TMDBDetails {
  runtime?: number;
  genres: string[];
  certification?: string;
  logoURL?: string;
  /** Poster en achtergrond zonder tekst erop */
  cleanPoster?: string;
  cleanBackdrop?: string;
  imdbID?: string;
  tagline?: string;
  overview?: string;
  cast: string[];
  seasonCount?: number;
}

export interface Ratings {
  imdb?: number;
  tmdb?: number;
  rottenTomatoes?: number;
  popcorn?: number;
  metacritic?: number;
  letterboxd?: number;
  trakt?: number;
}

export interface DetailSubject {
  movie?: Movie;
  series?: Series;
  tmdb?: TMDBItem;
}

export interface PosterItem {
  id: string;
  title: string;
  posterURL?: string;
  rank?: number;
  subject: DetailSubject;
}

export interface HeroEntry {
  id: string;
  title: string;
  imageURL?: string;
  year?: number;
  kind: MediaKind;
  logoURL?: string;
  meta: string;
  ratings: Ratings;
  overview: string;
  subject: DetailSubject;
}
