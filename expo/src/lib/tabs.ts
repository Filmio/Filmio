import type { TabID } from './prefs';
import { type Prefs, TABS_DEFAULT } from './prefs';

/** Onderdelen die in de tabbalk kunnen staan. Instellingen staat er altijd. */
export const TAB_ITEMS: Record<TabID, { label: string; icon: string; sf: string; md: string }> = {
  index: { label: 'Start', icon: 'home', sf: 'house.fill', md: 'home' },
  films: { label: 'Films', icon: 'film', sf: 'film', md: 'movie' },
  series: { label: 'Series', icon: 'albums', sf: 'play.rectangle.on.rectangle.fill', md: 'video_library' },
  live: { label: 'Live', icon: 'tv', sf: 'tv.fill', md: 'live_tv' },
  find: { label: 'Zoeken', icon: 'search', sf: 'magnifyingglass', md: 'search' },
};
export const ALL_TABS = Object.keys(TAB_ITEMS) as TabID[];
/** Alleen onderdelen waar iets te zien is; nooit een lege balk. */
export function visibleTabs(tabs: TabID[], hasVOD: boolean, hasLive: boolean): TabID[] {
  const ok = (t: TabID) => (t === 'films' || t === 'series' ? hasVOD : t === 'live' ? hasLive : true);
  const list = tabs.filter((t) => t in TAB_ITEMS && ok(t));
  return list.length ? list : TABS_DEFAULT.filter(ok);
}
export const firstTab = (prefs: Prefs, tabs: TabID[]) => (tabs.includes(prefs.startPage) ? prefs.startPage : tabs[0]);
