import { PlaylistError } from './playlist';
import type { Playlist } from './types';
import { fetchWithTimeout } from './utils';

export type FailureCode = 'network' | 'server' | 'http' | 'auth' | 'expired' | 'empty' | 'url' | 'invalid' | 'unknown';
export interface PlaylistFailure { playlist: Pick<Playlist, 'id' | 'name'>; code: FailureCode; status?: number; expiresAt?: number }

type NoticeIcon = 'cloud-off-outline' | 'lock-outline' | 'calendar-remove-outline' | 'folder-off-outline' | 'wifi-off' | 'server-off' | 'calendar-alert' | 'alert-outline';
/** Foutmelding in de meldingsbalk. Met actie blijft hij staan tot je tikt of veegt. */
export interface Notice {
  title: string;
  detail: string;
  icon: NoticeIcon;
  /** warning = meestal tijdelijk, error = je moet zelf iets doen */
  tone: 'warning' | 'error';
  action?: { type: 'retry'; ids: readonly string[] } | { type: 'account'; id: string };
}

export function toFailure(playlist: Playlist, e: unknown): PlaylistFailure {
  if (e instanceof PlaylistError) return { playlist, code: e.code, status: e.status, expiresAt: e.expiresAt };
  return { playlist, code: 'unknown' };
}

/** Echt geen internet, of ligt het alleen aan de server van de playlist? */
export async function isOffline(): Promise<boolean> {
  const reach = (url: string) => fetchWithTimeout(url, { method: 'HEAD' }, 5000).then(() => true, () => false);
  const results = await Promise.all([reach('https://www.apple.com'), reach('https://api.themoviedb.org')]);
  return !results.some(Boolean);
}

const day = (ms: number) => new Date(ms).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });

function single(f: PlaylistFailure): Notice {
  const { name, id } = f.playlist;
  const retry = { type: 'retry', ids: [id] } as const;
  const account = { type: 'account', id } as const;
  switch (f.code) {
    case 'auth': return { title: 'Inloggen mislukt', detail: `Controleer je gegevens van ${name}`, icon: 'lock-outline', tone: 'error', action: account };
    case 'expired': return { title: 'Abonnement verlopen', detail: `${name} is verlopen${f.expiresAt ? ` op ${day(f.expiresAt)}` : ''}`, icon: 'calendar-remove-outline', tone: 'error', action: account };
    case 'empty': return { title: 'Playlist is leeg', detail: 'Geen films, series of zenders gevonden', icon: 'folder-off-outline', tone: 'warning' };
    case 'server': return { title: 'Storing bij je aanbieder', detail: `Probeer het later opnieuw · fout ${f.status}`, icon: 'server-off', tone: 'warning', action: retry };
    case 'url': return { title: 'Playlist niet opgehaald', detail: `De link van ${name} klopt niet`, icon: 'cloud-off-outline', tone: 'error', action: account };
    case 'http': return { title: 'Playlist niet opgehaald', detail: `${name} gaf fout ${f.status}`, icon: 'cloud-off-outline', tone: 'warning', action: retry };
    case 'invalid': return { title: 'Playlist niet opgehaald', detail: `${name} stuurde een ongeldig antwoord`, icon: 'cloud-off-outline', tone: 'warning', action: retry };
    case 'network': return { title: 'Playlist niet opgehaald', detail: `${name} reageert niet`, icon: 'cloud-off-outline', tone: 'warning', action: retry };
    default: return { title: 'Playlist niet opgehaald', detail: `Er ging iets mis bij ${name}`, icon: 'cloud-off-outline', tone: 'warning', action: retry };
  }
}

/** Welke melding hoort bij deze mislukte playlists? */
export function describeFailures(failures: PlaylistFailure[], total: number, offline: boolean, hasContent: boolean): Notice | undefined {
  if (!failures.length) return undefined;
  if (offline) {
    return { title: 'Geen internet', detail: hasContent ? 'Je ziet de laatst opgehaalde inhoud' : 'Controleer je verbinding', icon: 'wifi-off', tone: 'warning' };
  }
  if (total === 1) return single(failures[0]);
  const ok = total - failures.length;
  const first = failures[0];
  const { name, id } = first.playlist;
  // Eén playlist waar je zelf iets aan moet doen: naar dat account; anders opnieuw proberen
  const own = failures.length === 1 && (first.code === 'auth' || first.code === 'expired' || first.code === 'url');
  const detail = failures.length > 1 ? `${failures.length} playlists konden niet worden opgehaald`
    : first.code === 'auth' ? `Inloggen bij ${name} mislukt`
    : first.code === 'expired' ? `${name} is verlopen`
    : first.code === 'empty' ? `${name} is leeg`
    : `${name} kon niet worden opgehaald`;
  return {
    title: ok ? `${ok} van ${total} playlists vernieuwd` : 'Playlists niet opgehaald',
    detail, icon: 'alert-outline', tone: own ? 'error' : 'warning',
    action: own ? { type: 'account', id } : { type: 'retry', ids: failures.map((f) => f.playlist.id) },
  };
}

export const epgNotice = (playlistRefreshed: boolean): Notice => ({
  title: 'Tv-gids niet bijgewerkt',
  detail: playlistRefreshed ? 'Je playlist is wel vernieuwd' : 'De tv-gids kon niet worden opgehaald',
  icon: 'calendar-alert', tone: 'warning',
});
