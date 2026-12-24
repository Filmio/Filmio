import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { SyncError } from './syncPlan';
import { fetchWithTimeout, J, type Json } from './utils';

/**
 * Koppeling met een dienst (Trakt, Simkl) via een code op de website van die dienst; de app ziet je wachtwoord nooit.
 * De toegang verloopt elke week en wordt vanzelf vernieuwd. Elk profiel koppelt zelf; de toegang staat in de sleutelhanger.
 */
interface Token { access: string; refresh: string; /** ms */ expires: number; /** Uniek per koppeling */ link: string; name?: string }
export interface DeviceCode { device: string; code: string; url: string; every: number; until: number }
export type PollAnswer = 'linked' | 'wait' | 'slow' | 'denied' | 'expired';

/** Wat er per dienst verschilt */
export interface LinkConfig {
  id: string;
  name: string;
  /** Pagina op de website waar je de code invult, als de dienst er zelf geen meegeeft */
  page: string;
  askCode(): Promise<Response>;
  askToken(device: string): Promise<Response>;
  /** Antwoord zolang er nog geen toegang is */
  notYet(res: Response): Promise<Exclude<PollAnswer, 'linked'>>;
  renew(refresh: string): Promise<Response>;
  revoke(access: string): Promise<unknown>;
  /** Volledig adres en kopregels van een verzoek */
  url(path: string): string;
  headers(access: string): Record<string, string>;
  account(access: string): Promise<string | undefined>;
  /** Eigen uitleg bij een antwoord dat een fout is */
  problem?(status: number): string | undefined;
  /** Bezet: zo lang wachten (ms) en dan nog een keer; undefined = geen bezet-antwoord */
  busy(res: Response): Promise<number | undefined>;
}
type Method = 'GET' | 'POST' | 'DELETE';
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function createLink(service: LinkConfig) {
  let session: { profile: string; token?: Token; /** De sleutelhanger is gelezen */ read?: boolean } | undefined;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const secureKey = (profile: string) => `watchtivo_${service.id}_${profile.replace(/[^A-Za-z0-9._-]/g, '')}`;
  const write = (profile: string, token: Token) => SecureStore.setItemAsync(secureKey(profile), JSON.stringify(token)).catch(() => {});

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
  /** De koppeling van dit profiel; leeg = niet gekoppeld of nog aan het lezen. */
  function useLink(profile: string): { link: string; name?: string; ready: boolean } {
    useEffect(() => { openProfile(profile); }, [profile]);
    const token = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => (session?.profile !== profile ? undefined : session.token ?? !!session.read));
    return typeof token === 'object' ? { link: token.link, name: token.name, ready: true } : { link: '', ready: !!token };
  }

  /** Geeft terug welke koppeling er is verbroken */
  async function forget(profile: string): Promise<string | undefined> {
    const token = session?.profile === profile ? session.token : await SecureStore.getItemAsync(secureKey(profile)).then((raw) => (raw ? (JSON.parse(raw) as Token) : undefined)).catch(() => undefined);
    if (session?.profile === profile) { session = { profile, read: true }; emit(); }
    await SecureStore.deleteItemAsync(secureKey(profile)).catch(() => {});
    // Ook bij de dienst afmelden, zodat Watchtivo daar niet als gekoppelde app blijft staan
    if (token) service.revoke(token.access).catch(() => {});
    return token?.link;
  }

  const asToken = (json: Json, link: string, old?: Token): Token | undefined => {
    const access = J.str(json.access_token);
    const refresh = J.str(json.refresh_token) ?? old?.refresh;
    return access && refresh ? { access, refresh, expires: Date.now() + (J.int(json.expires_in) ?? 86400) * 1000, link, name: old?.name } : undefined;
  };

  // MARK: Koppelen met een code

  async function getCode(): Promise<DeviceCode | undefined> {
    try {
      const res = await service.askCode();
      if (!res.ok) return undefined;
      const json = (await res.json()) as Json;
      const device = J.str(json.device_code);
      const code = J.str(json.user_code);
      if (!device || !code) return undefined;
      const url = J.str(json.verification_uri_complete) ?? J.str(json.verification_url) ?? J.str(json.verification_uri) ?? service.page;
      return { device, code, url, every: Math.max(1, J.int(json.interval) ?? 5) * 1000, until: Date.now() + (J.int(json.expires_in) ?? 600) * 1000 };
    } catch {
      return undefined;
    }
  }

  /** Eén keer vragen of de code al is goedgekeurd. before: klaarzetten voordat de koppeling zichtbaar wordt. */
  async function poll(profile: string, code: DeviceCode, before: () => Promise<void>): Promise<PollAnswer> {
    if (Date.now() > code.until) return 'expired';
    let res: Response;
    try { res = await service.askToken(code.device); } catch { return 'wait'; }
    if (!res.ok) return service.notYet(res);
    const token = asToken((await res.json()) as Json, Date.now().toString(36));
    if (!token) return 'wait';
    // Naam van het account; lukt dat niet, dan is de koppeling er toch
    token.name = await service.account(token.access).catch(() => undefined);
    await write(profile, token);
    await before();
    session = { profile, token };
    emit();
    return 'linked';
  }

  // MARK: Verkeer

  /** Een vernieuwing kan maar één keer: iedereen wacht dus op dezelfde */
  let renewing: Promise<Token> | undefined;
  function renew(mine: NonNullable<typeof session>): Promise<Token> {
    renewing ??= (async () => {
      const old = mine.token!;
      const res = await service.renew(old.refresh);
      if (res.status === 400 || res.status === 401) throw new SyncError(`Koppel ${service.name} opnieuw`);
      const token = res.ok ? asToken((await res.json()) as Json, old.link, old) : undefined;
      if (!token) throw new SyncError(`${service.name} geeft geen antwoord`);
      // Eerst bewaren: de oude is nu ongeldig
      await write(mine.profile, token);
      mine.token = token;
      emit();
      return token;
    })().finally(() => { renewing = undefined; });
    return renewing;
  }

  /** Diensten staan één wijziging per seconde toe */
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const mine = turn.then(job, job);
    turn = mine.catch(() => {}).then(() => pause(1100));
    return mine;
  };

  /** link = de koppeling waarmee begonnen is; intussen ontkoppeld of van profiel gewisseld, dan stopt het hier. ok = antwoorden die geen fout zijn */
  async function call(link: string, method: Method, path: string, body?: object, ok: number[] = []): Promise<{ status: number; json: unknown; headers: Headers }> {
    const go = async (): Promise<Response> => {
      const mine = session;
      if (!mine?.token || mine.token.link !== link) throw new SyncError(`${service.name} is niet gekoppeld`);
      const token = mine.token.expires - Date.now() < 3600_000 ? await renew(mine) : mine.token;
      const ask = (access: string) => fetchWithTimeout(service.url(path), { method, headers: service.headers(access), ...(body ? { body: JSON.stringify(body) } : {}), ...(method === 'GET' ? { cache: 'no-store' as const } : {}) }, 25000);
      let res = await ask(token.access);
      if (res.status === 401) res = await ask((mine.token.access !== token.access ? mine.token : await renew(mine)).access);
      const wait = await service.busy(res);
      if (wait !== undefined && wait <= 30_000) { await pause(wait); res = await ask((mine.token ?? token).access); }
      return res;
    };
    const res = await (method === 'GET' ? go() : inTurn(go));
    if (!res.ok && !ok.includes(res.status)) {
      throw new SyncError(res.status === 401 ? `Koppel ${service.name} opnieuw` : service.problem?.(res.status)
        ?? (res.status === 403 ? `${service.name} laat Watchtivo nu niet toe` : res.status === 429 ? `${service.name} heeft het druk, straks opnieuw` : method === 'GET' ? `${service.name} geeft geen antwoord` : `Opslaan bij ${service.name} is niet gelukt`));
    }
    const text = await res.text();
    let json: unknown;
    try { json = text.trim() ? JSON.parse(text) : undefined; } catch { json = undefined; }
    return { status: res.status, json, headers: res.headers };
  }

  return { useLink, forget, getCode, poll, call };
}
export type DeviceLink = ReturnType<typeof createLink>;
