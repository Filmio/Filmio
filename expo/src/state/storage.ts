import AsyncStorage, { APP_NAME, OLD_NAME } from '@/lib/store';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { inSlices } from '@/lib/slices';
import type { LibrarySnapshot } from '@/lib/types';

export const Keys = {
  playlists: 'watchtivo.playlists',
  progress: 'watchtivo.progress',
  favorites: 'watchtivo.favorites',
  watched: 'watchtivo.watched',
  watchlist: 'watchtivo.watchlist',
  mdblistKey: 'watchtivo.mdblistKey',
  profileImage: 'watchtivo.profileImage',
  profiles: 'watchtivo.profiles',
  activeProfile: 'watchtivo.activeProfile',
  showWhoOnStart: 'watchtivo.showWhoOnStart',
  showPosterTitles: 'watchtivo.showPosterTitles',
  refreshPolicy: 'watchtivo.refreshPolicy',
};

export async function readJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

export const readString = (key: string) => AsyncStorage.getItem(key).then((v) => v ?? '').catch(() => '');
export const writeString = (key: string, value: string) => AsyncStorage.setItem(key, value).catch(() => {});

// Wachtwoorden in de iOS-sleutelhanger
const secureKey = (playlistID: string, name = APP_NAME) => `${name}_pw_${playlistID.replace(/[^A-Za-z0-9._-]/g, '')}`;
const dropOldPassword = (playlistID: string) => SecureStore.deleteItemAsync(secureKey(playlistID, OLD_NAME)).catch(() => {});
export async function savePassword(playlistID: string, password: string) {
  await SecureStore.setItemAsync(secureKey(playlistID), password);
  await dropOldPassword(playlistID);
}
export async function loadPassword(playlistID: string): Promise<string> {
  const now = await SecureStore.getItemAsync(secureKey(playlistID));
  if (now !== null) return now;
  // Nog van vóór de naamswijziging: meteen verhuizen, en de oude pas weghalen als de nieuwe er staat
  const old = await SecureStore.getItemAsync(secureKey(playlistID, OLD_NAME));
  if (old !== null) await savePassword(playlistID, old).catch(() => {});
  return old ?? '';
}
export async function deletePassword(playlistID: string) {
  await SecureStore.deleteItemAsync(secureKey(playlistID)).catch(() => {});
  await dropOldPassword(playlistID);
}

// Bibliotheek als bestand (kan groot zijn). In de documentenmap: de cachemap kan iOS zomaar leegmaken,
// en dan begint de app zonder inhoud.
const cacheFile = (playlistID: string) => new File(Paths.document, `library-${playlistID}.json`);
const oldCacheFile = (playlistID: string) => new File(Paths.cache, `library-${playlistID}.json`);

export async function readSnapshot(playlistID: string): Promise<LibrarySnapshot | undefined> {
  try {
    let file = cacheFile(playlistID);
    if (!file.exists) file = oldCacheFile(playlistID);
    if (!file.exists) return undefined;
    return JSON.parse(await file.text()) as LibrarySnapshot;
  } catch {
    return undefined;
  }
}

/** Als JSON.stringify, maar in stukjes: een grote bibliotheek is tientallen MB. */
function* asText(snapshot: LibrarySnapshot): Generator<void, string> {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) continue;
    if (!Array.isArray(value)) { parts.push(`${JSON.stringify(key)}:${JSON.stringify(value)}`); continue; }
    const pieces: string[] = [];
    for (let i = 0; i < value.length; i += 150) { pieces.push(JSON.stringify(value.slice(i, i + 150)).slice(1, -1)); yield; }
    parts.push(`${JSON.stringify(key)}:[${pieces.join(',')}]`);
  }
  return `{${parts.join(',')}}`;
}

/** needed: false = de playlist is intussen verwijderd. */
export async function writeSnapshot(playlistID: string, snapshot: LibrarySnapshot, needed: () => boolean = () => true) {
  try {
    const text = await inSlices(asText(snapshot), needed);
    if (!text) return;
    const file = cacheFile(playlistID);
    if (!file.exists) file.create();
    await file.write(text);
    const old = oldCacheFile(playlistID);
    if (old.exists) old.delete();
  } catch {
    // cache is optioneel
  }
}

export function deleteSnapshot(playlistID: string) {
  try {
    for (const file of [cacheFile(playlistID), oldCacheFile(playlistID)]) if (file.exists) file.delete();
  } catch {
    // negeren
  }
}

/** Opslagsleutel per profiel; het eerste profiel ('default') gebruikt de bestaande sleutel. */
export const profileKey = (base: string, profileID: string) => (profileID === 'default' ? base : `${base}.${profileID}`);
