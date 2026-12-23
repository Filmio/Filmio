import Storage from '@react-native-async-storage/async-storage';

/**
 * Opslag op het toestel. De app heette eerder anders en bewaarde alles onder die naam. Staat er onder de nieuwe naam
 * nog niets, dan lezen we de oude; bij het eerste bewaren verhuist het. Zo raakt niemand iets kwijt.
 * Dit is de enige plek waar de oude naam nog staat. Pas weghalen als iedereen al lang is overgestapt.
 */
export const APP_NAME = 'watchtivo';
export const OLD_NAME = 'watchly';
const oldKey = (key: string) => (key.startsWith(`${APP_NAME}.`) ? OLD_NAME + key.slice(APP_NAME.length) : undefined);
const withOld = (keys: readonly string[]) => keys.flatMap((k) => [k, oldKey(k) ?? []].flat());

const multiGet = async (keys: readonly string[]): Promise<[string, string | null][]> => {
  // Nieuw en oud in één keer lezen: ertussenin kan er dan niets verhuizen
  const found = new Map(await Storage.multiGet(withOld(keys)));
  return keys.map((k) => [k, found.get(k) ?? found.get(oldKey(k) ?? k) ?? null]);
};
const multiRemove = (keys: readonly string[]) => Storage.multiRemove(withOld(keys));
const multiSet = async (pairs: [string, string][]) => {
  await Storage.multiSet(pairs);
  // Pas weg als de nieuwe er echt staat
  await Storage.multiRemove(pairs.flatMap(([k]) => oldKey(k) ?? [])).catch(() => {});
};

const Store = {
  getItem: async (key: string) => (await multiGet([key]))[0][1],
  setItem: (key: string, value: string) => multiSet([[key, value]]),
  removeItem: (key: string) => multiRemove([key]),
  multiGet, multiSet, multiRemove,
  /** Alle sleutels onder de nieuwe naam, ook die nog onder de oude staan */
  getAllKeys: async () => [...new Set((await Storage.getAllKeys()).map((k) => (k.startsWith(`${OLD_NAME}.`) ? APP_NAME + k.slice(OLD_NAME.length) : k)))],
};
export default Store;
