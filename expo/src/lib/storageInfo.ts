import AsyncStorage from '@/lib/store';
import * as Files from 'expo-file-system/legacy';
import { Image } from 'expo-image';

export interface StorageInfo { images: number; info: number; web: number; other: number; library: number; downloads: number; /** Nog vrij op het toestel */ free?: number }
/** Opgezochte gegevens die vanzelf opnieuw worden opgehaald. */
const INFO_KEYS = /^watchtivo\.(ratings|tmdbPosters|tmdbTitles|discover|tile|genre)/;

async function size(uri: string): Promise<number> {
  const info = await Files.getInfoAsync(uri).catch(() => undefined);
  if (!info?.exists) return 0;
  if (!info.isDirectory) return info.size ?? 0;
  const names = await Files.readDirectoryAsync(uri).catch(() => [] as string[]);
  const base = uri.endsWith('/') ? uri : `${uri}/`;
  const sizes = await Promise.all(names.map((n) => size(base + encodeURI(n))));
  return sizes.reduce((a, b) => a + b, 0);
}

export async function readStorage(): Promise<StorageInfo> {
  const free = await Files.getFreeDiskStorageAsync().catch(() => undefined);
  const out: StorageInfo = { free, images: 0, info: 0, web: 0, other: 0, library: 0, downloads: 0 };
  const cache = Files.cacheDirectory;
  if (cache) {
    for (const n of await Files.readDirectoryAsync(cache).catch(() => [] as string[])) {
      const s = await size(cache + encodeURI(n));
      if (/watchtivo-catalogue|sdimage|hackemist|expo-?image|imagepicker/i.test(n)) out.images += s;
      else if (/^(\w+-xmltv|library-)/.test(n)) out.library += s;
      else if (/fscacheddata|cache\.db|webkit|http/i.test(n)) out.web += s;
      else out.other += s;
    }
  }
  const documents = Files.documentDirectory;
  if (documents) {
    for (const n of await Files.readDirectoryAsync(documents).catch(() => [] as string[])) {
      if (n === 'downloads') out.downloads += await size(documents + n);
      else if (/^(library-|\w+-(home|epg)-)/.test(n)) out.library += await size(documents + encodeURI(n));
    }
  }
  const keys = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((k) => INFO_KEYS.test(k));
  for (const [, v] of await AsyncStorage.multiGet(keys).catch(() => [] as readonly [string, string | null][])) out.info += v?.length ?? 0;
  return out;
}

/** Wist alleen wat vanzelf terugkomt; playlists, profielen, tv-gids en downloads blijven staan. */
export async function clearCache() {
  await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]).catch(() => {});
  const keys = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((k) => INFO_KEYS.test(k));
  await AsyncStorage.multiRemove(keys).catch(() => {});
  const cache = Files.cacheDirectory;
  if (!cache) return;
  for (const n of await Files.readDirectoryAsync(cache).catch(() => [] as string[])) {
    // Alleen onze eigen tijdelijke bestanden en afbeeldingen, niets van andere onderdelen
    if (/watchtivo-catalogue|sdimage|hackemist|expo-?image|imagepicker/i.test(n)) await Files.deleteAsync(cache + encodeURI(n), { idempotent: true }).catch(() => {});
  }
}
export const megabytes = (bytes: number) => (bytes < 1000 ? `${bytes} bytes` : bytes < 1e6 ? `${Math.round(bytes / 1e3)} kB` : bytes < 1e9 ? `${(bytes / 1e6).toFixed(bytes < 1e8 ? 1 : 0).replace('.', ',')} MB` : `${(bytes / 1e9).toFixed(bytes < 1e11 ? 1 : 0).replace('.', ',')} GB`);
