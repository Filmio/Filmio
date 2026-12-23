import { Redirect } from 'expo-router';
import { MediaHome } from '@/components/MediaHome';
import { usePrefs } from '@/lib/prefs';
import { firstTab, visibleTabs } from '@/lib/tabs';
import { useLibrary } from '@/state/AppState';

let opened = false;

/** Start. Staat hij niet in de tabbalk, of kies je een andere opstartpagina, dan opent de app daar. */
export default function HomeScreen() {
  const library = useLibrary();
  const prefs = usePrefs();
  const active = library.playlists.filter((p) => p.enabled !== false);
  const tabs = visibleTabs(prefs.tabs, active.some((p) => p.showVOD !== false), active.some((p) => p.showLive !== false));
  const first = firstTab(prefs, tabs);
  if (!tabs.includes('index') || (!opened && first !== 'index')) {
    opened = true;
    const target = first === 'index' ? tabs[0] : first;
    return <Redirect href={`/${target}`} />;
  }
  opened = true;
  return <MediaHome kind="all" />;
}
