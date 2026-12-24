import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { TRAKT_ID } from './keys';
import { SyncError } from './syncPlan';
import { fetchWithTimeout, J, type Json } from './utils';

/**
 * Koppeling met Trakt. Inloggen gaat met een code op de website van Trakt; de app ziet je wachtwoord nooit.
 * De toegang verloopt elke week en wordt vanzelf vernieuwd. Elk profiel koppelt zelf; de toegang staat in de sleutelhanger.
 */
const AUTH = 'https://auth.trakt.tv/oauth';
const API = 'https://api.trakt.tv';
const REDIRECT = 'urn:ietf:wg:oauth:2.0:oob';
export const traktReady = TRAKT_ID.length > 0;

interface Token { access: string; refresh: string; /** ms */ expires: number; /** Uniek per koppeling */ link: string; name?: string }
let session: { profile: string; token?: Token; /** De sleutelhanger is gelezen */ read?: boolean } | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const secureKey = (profile: string) => `watchtivo_trakt_${profile.replace(/[^A-Za-z0-9._-]/g, '')}`;

/** De koppeling van dit profiel; leeg = niet gekoppeld of nog aan het lezen. */
export function useTrakt(profile: string): { link: string; name?: string; ready: boolean } {
  useEffect(() => { openProfile(profile); }, [profile]);
  const token = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => (session?.profile !== profile ? undefined : session.token ?? !!session.read));
  return typeof token === 'object' ? { link: token.link, name: token.name, ready: true } : { link: '', ready: !!token };
}
async function openProfile(profile: string) {
  if (session?.profile === profile) return;
  const mine: typeof session = { profile };
  session = mine;
  emit();
  const raw = await SecureStore.getItemAsync(secureKey(profile)).catch(() => null);
  if (session !== mine || mine.token) return;
  mine.read = true;
  try { if (raw) mine.token = JSON.parse(raw) as Token; } catch { /* onleesbaar: opnieuw koppelen */ }
  emit();
}
const write = (profile: string, token: Token) => SecureStore.setItemAsync(secureKey(profile), JSON.stringify(token)).catch(() => {});

export async function forgetTrakt(profile: string) {
  const token = session?.profile === profile ? session.token : undefined;
  if (session?.profile === profile) { session = { profile, read: true }; emit(); }
  await SecureStore.deleteItemAsync(secureKey(profile)).catch(() => {});
  // Ook bij Trakt afmelden, zodat Watchtivo daar niet als gekoppelde app blijft staan
  if (token) post('/revoke', { token: token.access, client_id: TRAKT_ID }).catch(() => {});
}

const post = (path: string, body: object) => fetchWithTimeout(`${AUTH}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 20000);
const asToken = (json: Json, link: string, name?: string): Token | undefined => {
  const access = J.str(json.access_token);
  const refresh = J.str(json.refresh_token);
  return access && refresh ? { access, refresh, expires: Date.now() + (J.int(json.expires_in) ?? 86400) * 1000, link, name } : undefined;
};

// MARK: Koppelen met een code

export interface DeviceCode { device: string; code: string; url: string; every: number; until: number }
export async function traktCode(): Promise<DeviceCode | undefined> {
  try {
    const res = await post('/device/code', { client_id: TRAKT_ID });
    if (!res.ok) return undefined;
    const json = (await res.json()) as Json;
    const device = J.str(json.device_code);
    const code = J.str(json.user_code);
    if (!device || !code) return undefined;
    return { device, code, url: J.str(json.verification_url) ?? 'https://auth.trakt.tv/activate', every: Math.max(1, J.int(json.interval) ?? 5) * 1000, until: Date.now() + (J.int(json.expires_in) ?? 600) * 1000 };
  } catch {
    return undefined;
  }
}

/** Eén keer vragen of de code al is goedgekeurd. before: klaarzetten voordat de koppeling zichtbaar wordt. */
export async function traktPoll(profile: string, code: DeviceCode, before: () => Promise<void>): Promise<'linked' | 'wait' | 'slow' | 'denied' | 'expired'> {
  if (Date.now() > code.until) return 'expired';
  let res: Response;
  try { res = await post('/device/token', { code: code.device, client_id: TRAKT_ID }); } catch { return 'wait'; }
  if (res.status === 418) return 'denied';
  if (res.status === 429) return 'slow';
  if (res.status === 404 || res.status === 409 || res.status === 410) return 'expired';
  if (!res.ok) return 'wait';
  const token = asToken((await res.json()) as Json, Date.now().toString(36));
  if (!token) return 'wait';
  // Naam van het account; lukt dat niet, dan is de koppeling er toch
  token.name = await fetchWithTimeout(`${API}/users/settings`, { headers: headers(token.access) }, 15000)
    .then((r) => r.json() as Promise<Json>).then((j) => J.str(J.obj(j.user)?.username)).catch(() => undefined);
  await write(profile, token);
  await before();
  session = { profile, token };
  emit();
  return 'linked';
}

// MARK: Verkeer

const headers = (access: string) => ({ 'Content-Type': 'application/json', 'User-Agent': 'Watchtivo', 'trakt-api-version': '2', 'trakt-api-key': TRAKT_ID, Authorization: `Bearer ${access}` });

/** Een vernieuwing kan maar één keer: iedereen wacht dus op dezelfde */
let renewing: Promise<Token> | undefined;
function renew(mine: NonNullable<typeof session>): Promise<Token> {
  renewing ??= (async () => {
    const old = mine.token!;
    const res = await post('/token', { refresh_token: old.refresh, client_id: TRAKT_ID, redirect_uri: REDIRECT, grant_type: 'refresh_token' });
    if (res.status === 400 || res.status === 401) throw new SyncError('Koppel Trakt opnieuw');
    const token = res.ok ? asToken((await res.json()) as Json, old.link, old.name) : undefined;
    if (!token) throw new SyncError('Trakt geeft geen antwoord');
    // Eerst bewaren: de oude is nu ongeldig
    await write(mine.profile, token);
    mine.token = token;
    emit();
    return token;
  })().finally(() => { renewing = undefined; });
  return renewing;
}

/** Trakt staat één wijziging per seconde toe */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const mine = turn.then(job, job);
  turn = mine.catch(() => {}).then(() => new Promise((done) => setTimeout(done, 1100)));
  return mine;
};
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** link = de koppeling waarmee begonnen is; intussen ontkoppeld of van profiel gewisseld, dan stopt het hier. ok = antwoorden die geen fout zijn */
export async function traktCall(link: string, method: 'GET' | 'POST' | 'DELETE', path: string, body?: object, ok: number[] = []): Promise<{ status: number; json: unknown; headers: Headers }> {
  const go = async (): Promise<Response> => {
    const mine = session;
    if (!mine?.token || mine.token.link !== link) throw new SyncError('Trakt is niet gekoppeld');
    const token = mine.token.expires - Date.now() < 3600_000 ? await renew(mine) : mine.token;
    const ask = (access: string) => fetchWithTimeout(`${API}${path}`, { method, headers: headers(access), ...(body ? { body: JSON.stringify(body) } : {}), ...(method === 'GET' ? { cache: 'no-store' as const } : {}) }, 25000);
    let res = await ask(token.access);
    if (res.status === 401) res = await ask((mine.token.access !== token.access ? mine.token : await renew(mine)).access);
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after')) || 5;
      if (wait <= 30) { await pause(wait * 1000); res = await ask((mine.token ?? token).access); }
    }
    return res;
  };
  const res = await (method === 'GET' ? go() : inTurn(go));
  if (!res.ok && !ok.includes(res.status)) {
    throw new SyncError(res.status === 401 ? 'Koppel Trakt opnieuw' : res.status === 403 ? 'Trakt laat Watchtivo nu niet toe' : res.status === 423 ? 'Je Trakt-account is geblokkeerd'
      : res.status === 429 ? 'Trakt heeft het druk, straks opnieuw' : method === 'GET' ? 'Trakt geeft geen antwoord' : 'Opslaan bij Trakt is niet gelukt');
  }
  const text = await res.text();
  let json: unknown;
  try { json = text.trim() ? JSON.parse(text) : undefined; } catch { json = undefined; }
  return { status: res.status, json, headers: res.headers };
}
