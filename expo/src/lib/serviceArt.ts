import { File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import AsyncStorage from '@/lib/store';

/**
 * Eigen foto per streamingdienst (Bewerken → Diensten, ingedrukt houden). Zonder foto wisselt de tegel zelf van beeld.
 * We bewaren alleen de bestandsnaam: de map van de app krijgt bij een update van iOS soms een ander adres.
 */
const KEY = 'watchtivo.serviceImages';
let names: Record<string, string> = {};
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const ready = AsyncStorage.getItem(KEY).then((raw) => { names = raw ? (JSON.parse(raw) as Record<string, string>) : {}; changed(); }).catch(() => {});

const drop = (name?: string) => {
  if (!name) return;
  try { const f = new File(Paths.document, name); if (f.exists) f.delete(); } catch { /* opruimen is optioneel */ }
};

/** uri: de gekozen foto; zonder uri weer wisselende beelden. */
export async function setServiceImage(id: string, uri?: string) {
  await ready;
  const { [id]: old, ...rest } = names;
  let next = rest;
  if (uri) {
    const name = `service-${id}-${Date.now()}.jpg`;
    await new File(uri).copy(new File(Paths.document, name));
    next = { ...rest, [id]: name };
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  names = next;
  drop(old);
  changed();
}

/** Adres van de eigen foto per dienst. */
export function useServiceImages(): Record<string, string> {
  const [now, setNow] = useState(names);
  useEffect(() => {
    const l = () => setNow(names);
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  }, []);
  return Object.fromEntries(Object.entries(now).map(([id, name]) => [id, new File(Paths.document, name).uri]));
}
