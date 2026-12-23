import { fetchWithTimeout, J, type Json } from './utils';

export interface MdbAccount { name?: string; used?: number; limit?: number }

/** Controleert een sleutel van MDBList en geeft terug van welk account hij is. */
export async function mdbAccount(key: string): Promise<MdbAccount | 'invalid' | 'offline'> {
  try {
    const res = await fetchWithTimeout(`https://api.mdblist.com/user?apikey=${encodeURIComponent(key.trim())}`, {}, 15000);
    if (res.status >= 400 && res.status < 500 && res.status !== 429) return 'invalid';
    if (!res.ok) return 'offline';
    const json = (await res.json()) as Json;
    if (json.user_id === undefined && json.api_requests === undefined) return 'invalid';
    return { name: J.str(json.user_name) ?? J.str(json.username), used: J.int(json.api_requests_count), limit: J.int(json.api_requests) };
  } catch {
    return 'offline';
  }
}
