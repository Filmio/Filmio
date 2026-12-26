import { clearTitles } from '@/lib/posters';
import { META_LANGUAGES, type Prefs, setPrefs, usePrefs } from '@/lib/prefs';
import { clearMetadata } from '@/lib/tmdb';
import { tvdbReady } from '@/lib/tvdb';
import { router } from 'expo-router';
import { Loader } from '@/components/Loader';
import { openSettingsPage, PickerRow, SettingsCard, SettingsRow, SwitchRow } from '@/components/settingsUI';
import { useLibrary } from '@/state/AppState';
import { usePreparedHints } from './LookPages';

/** "vandaag, 09:36", "gisteren, 21:05" of "12 december, 08:00". */
function when(ms: number): string {
  if (!ms) return 'nog niet';
  const d = new Date(ms);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ago = Math.round((day(new Date()) - day(d)) / 864e5);
  const time = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  return `${ago === 0 ? 'vandaag' : ago === 1 ? 'gisteren' : d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })}, ${time}`;
}

const set = <K extends keyof Prefs>(key: K) => (value: Prefs[K]) => setPrefs({ [key]: value });

export function ContentPage() {
  usePreparedHints();
  const library = useLibrary();
  const prefs = usePrefs();
  const busy = library.isLoading;
  const spinner = <Loader />;
  return (
    <>
      <SettingsCard title="Vernieuwen" footer={library.error}>
        <SettingsRow icon={{ ion: 'sync-outline' }} label="Inhoud vernieuwen" subtitle={`Laatst bijgewerkt: ${when(library.checkedAt)}`} chevron={false} right={busy && !library.epgLoading ? spinner : null} onPress={busy ? undefined : () => library.refresh()} />
        <SettingsRow icon={{ ion: 'calendar-outline' }} label="EPG vernieuwen" subtitle={`Laatst bijgewerkt: ${when(library.epgAt)}`} chevron={false} right={library.epgLoading ? spinner : null} onPress={busy ? undefined : () => library.refreshEPG()} last />
      </SettingsCard>
      <SettingsCard title="Bewerken">
        <SettingsRow icon={{ ion: 'options-outline' }} label="Inhoud bewerken" onPress={() => router.push('/edit-content')} />
        <SettingsRow icon={{ mci: 'view-dashboard-outline' }} label="Overzicht bewerken" onPress={() => openSettingsPage('overzicht')} />
        <SettingsRow icon={{ ion: 'pricetag-outline' }} label="Labels verbergen" onPress={() => openSettingsPage('labels')} last />
      </SettingsCard>
      <SettingsCard title="Metadata">
        <PickerRow icon={{ ion: 'globe-outline' }} label="Taal" value={prefs.metaLang} options={META_LANGUAGES} onChange={(metaLang) => { if (metaLang === prefs.metaLang) return; setPrefs({ metaLang }); clearMetadata(); clearTitles(); }} />
        <PickerRow icon={{ ion: 'server-outline' }} label="Bron" value={prefs.posterSource} onChange={set('posterSource')} options={[{ value: 'tmdb', label: 'TMDB' }, { value: 'playlist', label: 'Provider' }]} />
        <PickerRow icon={{ ion: 'albums-outline' }} label="Afleveringen" value={tvdbReady ? prefs.episodeSource : 'tmdb'} onChange={(episodeSource) => { if (episodeSource === prefs.episodeSource) return; setPrefs({ episodeSource }); clearMetadata(); }}
          options={[{ value: 'tmdb', label: 'TMDB' }, ...(tvdbReady ? [{ value: 'tvdb' as const, label: 'TVDB' }] : [])]} last />
      </SettingsCard>
      <SettingsCard title="Films en series">
        <PickerRow icon={{ ion: 'film-outline' }} label="Titels sorteren" value={prefs.titleSort} onChange={set('titleSort')} options={[{ value: 'recent', label: 'Recent toegevoegd' }, { value: 'az', label: 'Naam A–Z' }, { value: 'year', label: 'Jaar' }, { value: 'rating', label: 'Beoordeling' }, { value: 'playlist', label: 'Volgorde playlist' }]} />
        <PickerRow icon={{ ion: 'heart-outline' }} label="Favorieten sorteren" value={prefs.titleFavSort} onChange={set('titleFavSort')} options={[{ value: 'default', label: 'Standaard' }, { value: 'added', label: 'Laatst toegevoegd' }, { value: 'az', label: 'Naam A–Z' }, { value: 'year', label: 'Jaar' }]} />
        <SwitchRow icon={{ ion: 'sparkles-outline' }} label="Anime verbergen" value={prefs.hideAnime} onChange={set('hideAnime')} />
        <SwitchRow icon={{ ion: 'lock-closed-outline' }} label="Adult verbergen" value={prefs.hideAdult} onChange={set('hideAdult')} last />
      </SettingsCard>
    </>
  );
}

export function LayoutPages() {
  const open = (kind: 'movie' | 'series') => router.push({ pathname: '/edit-layout', params: { kind } });
  return (
    <SettingsCard>
      <SettingsRow icon={{ ion: 'film-outline' }} label="Films" onPress={() => open('movie')} />
      <SettingsRow icon={{ ion: 'albums-outline' }} label="Series" onPress={() => open('series')} last />
    </SettingsCard>
  );
}
