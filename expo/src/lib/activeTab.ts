import { useEffect, useRef, useSyncExternalStore } from 'react';

/** Welk tabblad je nu ziet. Alle tabbladen bestaan tegelijk; zo weet elk blad wanneer het in beeld komt. */
let active = '';
/** Ligt er een ander scherm over het tabblad heen (infopagina, speler, zoeken)? */
let covered = false;
const listeners = new Set<() => void>();
const TABS = ['films', 'series', 'live', 'settings', 'find'];

export function setActivePath(path: string) {
  const first = path.split('/')[1] ?? '';
  const tab = first === '' ? 'index' : TABS.includes(first) ? first : undefined;
  const next = tab ?? active;
  if (next === active && covered === !tab) return;
  active = next;
  covered = !tab;
  listeners.forEach((l) => l());
}
export function clearActiveTab() { active = ''; covered = false; listeners.forEach((l) => l()); }
/** Tik op de tabbalk. Sta je al op dat tabblad, dan gaat de pagina terug naar boven. */
const again = new Map<string, Set<() => void>>();
export function pressTab(tab: string) { if (tab === active && !covered) again.get(tab)?.forEach((up) => up()); }
export function useTabAgain(tab: string | undefined, up: () => void) {
  const latest = useRef(up);
  latest.current = up;
  useEffect(() => {
    if (!tab) return;
    const run = () => latest.current();
    const all = again.get(tab) ?? new Set();
    again.set(tab, all.add(run));
    return () => { all.delete(run); };
  }, [tab]);
}
export const getActiveTab = () => active;
export const subscribeTab = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Is dit tabblad gekozen? */
export const useTabActive = (tab: string) => useSyncExternalStore(subscribeTab, () => active === tab);
/** Zie je een tabblad, en niet een scherm dat eroverheen ligt? */
export const useTabsOnTop = () => useSyncExternalStore(subscribeTab, () => !!active && !covered);
/** Is dit tabblad gekozen én echt te zien? */
export const useTabVisible = (tab: string) => useSyncExternalStore(subscribeTab, () => active === tab && !covered);
/** Ben je op dit tabblad, ligt er een pagina overheen, of zit je op een ander tabblad? */
export const useTabPlace = (tab: string) => useSyncExternalStore(subscribeTab, () => (!active || (active === tab && !covered) ? 'here' : active === tab ? 'covered' : 'away'));
