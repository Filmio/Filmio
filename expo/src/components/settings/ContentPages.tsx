import { clearTitles } from '@/lib/posters';
import { META_LANGUAGES, type Prefs, setPrefs, usePrefs } from '@/lib/prefs';
import { clearMetadata } from '@/lib/tmdb';
import { tvdbReady } from '@/lib/tvdb';
import { router } from 'expo-router';
import { openSettingsPage, PickerRow, SettingsCard, SettingsRow, SwitchRow } from '@/components/settingsUI';
import { usePreparedHints } from './LookPages';

const set = <K extends keyof Prefs>(key: K) => (value: Prefs[K]) => setPrefs({ [key]: value });

export function ContentPage() {
  usePreparedHints();
  const prefs = usePrefs();
  return (
    <>
      <SettingsCard title="Home">
        <SettingsRow icon={{ mci: 'view-dashboard-outline' }} label="Rijen en volgorde" onPress={() => openSettingsPage('overzicht')} />
        <SettingsRow icon={{ ion: 'folder-outline' }} label="Groepen beheren" onPress={() => router.push('/edit-content')} />
        <SettingsRow icon={{ ion: 'pricetag-outline' }} label="Labels verwijderen" onPress={() => openSettingsPage('labels')} last />
      </SettingsCard>
      <SettingsCard title="Metadata">
        <PickerRow icon={{ ion: 'globe-outline' }} label="Metadata-taal" value={prefs.metaLang} options={META_LANGUAGES} onChange={(metaLang) => { if (metaLang === prefs.metaLang) return; setPrefs({ metaLang }); clearMetadata(); clearTitles(); }} />
        <PickerRow icon={{ ion: 'server-outline' }} label="Films en series" value={prefs.posterSource} onChange={set('posterSource')} options={[{ value: 'tmdb', label: 'TMDB' }, { value: 'playlist', label: 'Provider' }]} />
        <PickerRow icon={{ ion: 'albums-outline' }} label="Afleveringen" value={tvdbReady ? prefs.episodeSource : 'tmdb'} onChange={(episodeSource) => { if (episodeSource === prefs.episodeSource) return; setPrefs({ episodeSource }); clearMetadata(); }}
          options={[{ value: 'tmdb', label: 'TMDB' }, ...(tvdbReady ? [{ value: 'tvdb' as const, label: 'TVDB' }] : [])]} last />
      </SettingsCard>
      <SettingsCard title="Sortering">
        <PickerRow icon={{ ion: 'film-outline' }} label="Titels" value={prefs.titleSort} onChange={set('titleSort')} options={[{ value: 'recent', label: 'Recent toegevoegd' }, { value: 'az', label: 'Naam A–Z' }, { value: 'year', label: 'Jaar' }, { value: 'rating', label: 'Beoordeling' }, { value: 'playlist', label: 'Volgorde playlist' }]} />
        <PickerRow icon={{ ion: 'heart-outline' }} label="Favorieten" value={prefs.titleFavSort} onChange={set('titleFavSort')} options={[{ value: 'default', label: 'Standaard' }, { value: 'added', label: 'Laatst toegevoegd' }, { value: 'az', label: 'Naam A–Z' }, { value: 'year', label: 'Jaar' }]} last />
      </SettingsCard>
      <SettingsCard title="Filter">
        <SwitchRow icon={{ ion: 'sparkles-outline' }} label="Anime verbergen" value={prefs.hideAnime} onChange={set('hideAnime')} />
        <SwitchRow icon={{ ion: 'lock-closed-outline' }} label="18+ verbergen" value={prefs.hideAdult} onChange={set('hideAdult')} last />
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
