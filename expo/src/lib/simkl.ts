import Constants from 'expo-constants';
import { createLink } from './deviceLink';
import { SIMKL_ID } from './keys';
import { fetchWithTimeout, J, type Json } from './utils';

/** Koppeling met Simkl */
const API = 'https://api.simkl.com';
export const simklReady = SIMKL_ID.length > 0;

const version = Constants.expoConfig?.version ?? '1.0';
/** Simkl wil bij elk verzoek weten welke app het is */
const url = (path: string) => `${API}${path}${path.includes('?') ? '&' : '?'}${new URLSearchParams({ client_id: SIMKL_ID, 'app-name': 'watchtivo', 'app-version': version }).toString()}`;
const agent = `Watchtivo/${version}`;
const headers = (access: string) => ({ 'Content-Type': 'application/json', 'User-Agent': agent, Authorization: `Bearer ${access}` });
const post = (path: string, fields: Record<string, string>) => fetchWithTimeout(url(path), {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': agent }, body: new URLSearchParams({ client_id: SIMKL_ID, ...fields }).toString(),
}, 20000);
/** Reden van een geweigerd verzoek; het antwoord zelf blijft leesbaar */
const reason = async (res: Response) => J.str(((await res.clone().json().catch(() => ({}))) as Json).error);

export const simklLink = createLink({
  id: 'simkl',
  name: 'Simkl',
  page: 'https://simkl.com/pin',
  askCode: () => post('/oauth2/device', { scope: 'media:read media:write' }),
  askToken: (device_code) => post('/oauth2/token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code }),
  notYet: async (res) => { const why = await reason(res); return why === 'slow_down' || res.status === 429 ? 'slow' : why === 'expired_token' ? 'expired' : why === 'access_denied' ? 'denied' : 'wait'; },
  renew: (refresh_token) => post('/oauth2/token', { grant_type: 'refresh_token', refresh_token }),
  revoke: (token) => post('/oauth2/revoke', { token }),
  url,
  headers,
  account: async (access) => J.str(J.obj(((await (await fetchWithTimeout(url('/users/settings'), { method: 'POST', headers: headers(access), body: '{}' }, 15000)).json()) as Json).user)?.name),
  problem: (status) => (status === 412 ? 'Simkl herkent Watchtivo niet' : undefined),
  // Na een wijziging houdt Simkl het account even vast; dat heet daar ook "rate_limit"
  busy: async (res) => (res.status === 429 || (res.status === 400 && await reason(res) === 'rate_limit') ? (Number(res.headers.get('retry-after')) || 21) * 1000 : undefined),
});
