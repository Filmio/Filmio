import AsyncStorage from '@/lib/store';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { getPrefs } from './prefs';

/** Herinneringen voor programma's uit de tv-gids: een melding op het toestel zelf. */
const KEY = 'watchtivo.reminders';
let items: Record<string, { id: string; start: number; title?: string; channel?: string; /** Aflevering van een serie, bijvoorbeeld "S1 · E3" */ episode?: string; art?: string; /** Elke dag rond dezelfde tijd */ daily?: boolean }> = {};
const listeners = new Set<() => void>();
const set = (next: typeof items) => {
  items = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {});
};
const loaded = AsyncStorage.getItem(KEY).then((raw) => {
  if (!raw) return;
  // Herinneringen van programma's die al geweest zijn, opruimen
  items = Object.fromEntries(Object.entries(JSON.parse(raw) as typeof items).filter(([, v]) => v.daily || v.start > Date.now()));
  listeners.forEach((l) => l());
}).catch(() => {});

if (Platform.OS !== 'web') {
  // Ook een melding tonen als je Watchtivo op dat moment open hebt
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
}

export const useReminders = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => items);
export const reminderKey = (channelKey: string, start: number) => `${channelKey}@${start}`;

type Result = 'on' | 'off' | 'denied' | 'failed' | 'disabled';
const EARLY = 5 * 60_000;
/** Elke dag op deze tijd; de datum doet er niet toe */
export const dailyKey = (channelKey: string, start: number) => { const d = new Date(start); return `${channelKey}@dagelijks-${d.getHours()}:${d.getMinutes()}`; };
/** Eerstvolgende keer van een dagelijkse herinnering. */
export function nextDaily(start: number): number {
  const d = new Date(start);
  const now = new Date();
  d.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** Zet een herinnering aan of uit. Geeft terug wat er is gebeurd. */
export async function toggleReminder(key: string, programme: { title: string; start: number }, channel: string, daily = false): Promise<Result> {
  await loaded;
  const existing = items[key];
  if (existing) {
    const { [key]: _, ...rest } = items;
    set(rest);
    await Notifications.cancelScheduledNotificationAsync(existing.id).catch(() => {});
    return 'off';
  }
  if (!getPrefs().notifyReminders) return 'disabled';
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
    if (!permission.granted) return 'denied';
    if (daily) {
      const at = new Date(programme.start - EARLY);
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: 'Watchtivo', body: `Zet je klaar! ${programme.title} begint zo op ${channel}`, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: at.getHours(), minute: at.getMinutes() },
      });
      set({ ...items, [key]: { id, start: programme.start, title: programme.title, channel, daily: true } });
      return 'on';
    }
    // Vijf minuten van tevoren; begint het eerder, dan bij de start
    const at = Math.max(programme.start - EARLY, Date.now() + 2000);
    const early = programme.start - at >= 60_000;
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: 'Watchtivo', body: early ? `Zet je klaar! ${programme.title} begint zo op ${channel}` : `${programme.title} begint nu op ${channel}`, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(early ? at : Math.max(programme.start, Date.now() + 2000)) },
    });
    set({ ...items, [key]: { id, start: programme.start, title: programme.title, channel } });
    return 'on';
  } catch {
    return 'failed';
  }
}

/** Tekst van de melding bij een nieuwe aflevering (ontwerp D) */
export const newEpisodeText = (series: string, season: number, episode: number) => `Popcorn klaar? Er is een nieuwe ${series} (S${season} · E${episode})`;

export const episodeKey = (seriesID: number, season: number, number: number) => `tv${seriesID}-${season}-${number}@`;

/** Herinnering op de dag dat een aflevering uitkomt, om 18:00. Is dat al voorbij, dan de volgende ochtend om 10:00. */
export async function toggleEpisodeReminder(key: string, e: { series: string; season: number; number: number; airDate: string; art?: string }): Promise<Result> {
  await loaded;
  if (items[key]) { await cancelReminder(key); return 'off'; }
  if (!getPrefs().notifyReminders) return 'disabled';
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
    if (!permission.granted) return 'denied';
    const [y, m, d] = e.airDate.split('-').map(Number);
    let at = new Date(y, m - 1, d, 18, 0, 0);
    if (at.getTime() <= Date.now()) { at = new Date(); at.setDate(at.getDate() + 1); at.setHours(10, 0, 0, 0); }
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: 'Watchtivo', body: newEpisodeText(e.series, e.season, e.number), sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    set({ ...items, [key]: { id, start: at.getTime(), title: e.series, episode: `S${e.season} · E${e.number}`, art: e.art } });
    return 'on';
  } catch {
    return 'failed';
  }
}

/** Eén herinnering weghalen. */
export async function cancelReminder(key: string) {
  await loaded;
  const old = items[key];
  if (!old) return;
  const { [key]: _, ...rest } = items;
  set(rest);
  await Notifications.cancelScheduledNotificationAsync(old.id).catch(() => {});
}

/** Alle herinneringen weghalen (Instellingen → Meldingen → Herinneringen uit). */
export async function cancelReminders() {
  await loaded;
  const old = Object.values(items);
  set({});
  await Promise.all(old.map((x) => Notifications.cancelScheduledNotificationAsync(x.id).catch(() => {})));
}
