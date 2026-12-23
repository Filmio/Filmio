import AsyncStorage from '@/lib/store';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { newEpisodeText } from './reminders';
import { nextEpisode } from './tmdb';

/** Melding op de dag dat er een nieuwe aflevering verwacht wordt van een serie die je volgt. */
const KEY = 'watchtivo.episodeAlerts';
export interface EpisodeAlert { id: string; title: string; season: number; episode: number; at: number }
let alerts: EpisodeAlert[] = [];
const listeners = new Set<() => void>();
const show = (next: EpisodeAlert[]) => { alerts = next; listeners.forEach((l) => l()); };
// Eerdere versies bewaarden alleen de nummers van de meldingen
const read = async () => (JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as (string | EpisodeAlert)[]);
read().then((list) => { if (!alerts.length) show(list.filter((x): x is EpisodeAlert => typeof x === 'object')); }).catch(() => {});
/** De meldingen voor nieuwe afleveringen die nu klaarstaan. */
export const useEpisodeAlerts = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => alerts);

export async function askPermission(): Promise<boolean> {
  try {
    let p = await Notifications.getPermissionsAsync();
    if (!p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
    return p.granted;
  } catch { return false; }
}

const cancel = async () => {
  const ids = (await read()).map((x) => (typeof x === 'string' ? x : x.id));
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  await AsyncStorage.removeItem(KEY);
};

let busy = false;
/** Zet de meldingen opnieuw klaar; followed zijn de series die je volgt (Verder kijken en Favorieten). */
export async function planEpisodeAlerts(enabled: boolean, followed: { title: string; tmdbID?: number; year?: number }[]) {
  if (busy) return;
  busy = true;
  try {
    if (enabled && !(await Notifications.getPermissionsAsync()).granted) return;
    const found = enabled ? await Promise.all(followed.slice(0, 20).map(async (s) => ({ s, next: await nextEpisode(s).catch(() => undefined) }))) : [];
    await cancel();
    const planned: EpisodeAlert[] = [];
    for (const { s, next } of found) {
      if (!next) continue;
      const [y, m, d] = next.airDate.split('-').map(Number);
      const at = new Date(y, m - 1, d, 18, 0, 0);
      if (!(at.getTime() > Date.now()) || at.getTime() > Date.now() + 30 * 864e5) continue;
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: 'Watchtivo', body: newEpisodeText(s.title, next.season, next.number), sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
      planned.push({ id, title: s.title, season: next.season, episode: next.number, at: at.getTime() });
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(planned));
    show(planned);
  } catch { /* meldingen zijn optioneel */ } finally { busy = false; }
}
