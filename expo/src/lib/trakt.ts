import { createLink } from './deviceLink';
import { TRAKT_ID } from './keys';
import { fetchWithTimeout, J, type Json } from './utils';

/** Koppeling met Trakt */
const AUTH = 'https://auth.trakt.tv/oauth';
const API = 'https://api.trakt.tv';
export const traktReady = TRAKT_ID.length > 0;

const post = (path: string, body: object) => fetchWithTimeout(`${AUTH}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 20000);
const headers = (access: string) => ({ 'Content-Type': 'application/json', 'User-Agent': 'Watchtivo', 'trakt-api-version': '2', 'trakt-api-key': TRAKT_ID, Authorization: `Bearer ${access}` });

export const traktLink = createLink({
  id: 'trakt',
  name: 'Trakt',
  page: 'https://auth.trakt.tv/activate',
  askCode: () => post('/device/code', { client_id: TRAKT_ID }),
  askToken: (code) => post('/device/token', { code, client_id: TRAKT_ID }),
  notYet: async ({ status }) => (status === 418 ? 'denied' : status === 429 ? 'slow' : status === 404 || status === 409 || status === 410 ? 'expired' : 'wait'),
  renew: (refresh_token) => post('/token', { refresh_token, client_id: TRAKT_ID, redirect_uri: 'urn:ietf:wg:oauth:2.0:oob', grant_type: 'refresh_token' }),
  revoke: (token) => post('/revoke', { token, client_id: TRAKT_ID }),
  url: (path) => `${API}${path}`,
  headers,
  account: async (access) => J.str(J.obj(((await (await fetchWithTimeout(`${API}/users/settings`, { headers: headers(access) }, 15000)).json()) as Json).user)?.username),
  problem: (status) => (status === 423 ? 'Je Trakt-account is geblokkeerd' : undefined),
  busy: async (res) => (res.status === 429 ? (Number(res.headers.get('retry-after')) || 5) * 1000 : undefined),
});
export const traktCall = traktLink.call;
