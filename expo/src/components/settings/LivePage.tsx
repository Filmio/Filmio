import { PickerRow, SettingsCard, SwitchRow } from '@/components/settingsUI';
import { setLiveView, useLiveState } from '@/lib/live';
import { type Prefs, setPrefs, usePrefs } from '@/lib/prefs';
import { engines } from './PlayerPages';

const set = <K extends keyof Prefs>(key: K) => (value: Prefs[K]) => setPrefs({ [key]: value });

/** Instellingen → Live tv: alles over zenders bij elkaar. */
export function LivePage() {
  const prefs = usePrefs();
  const { view } = useLiveState();
  return (
    <>
      <SettingsCard title="Weergave">
        <PickerRow icon={{ ion: 'tv-outline' }} label="Startweergave" value={view} onChange={(v) => { setLiveView(v); }} options={[{ value: 'list', label: 'Lijst' }, { value: 'grid', label: 'Grid' }, { value: 'guide', label: 'TV-gids' }]} />
        <SwitchRow icon={{ ion: 'eye-off-outline' }} label="Kanaalnamen verbergen" value={prefs.hideChannelNames} onChange={set('hideChannelNames')} />
        <SwitchRow icon={{ ion: 'image-outline' }} label="Originele logo's" value={prefs.rawLogos} onChange={set('rawLogos')} last />
      </SettingsCard>
      <SettingsCard title="Afspelen">
        <PickerRow icon={{ ion: 'tv-outline' }} label="Speler" value={prefs.engineLive} options={engines()} onChange={set('engineLive')} />
        <SwitchRow icon={{ ion: 'pause-circle-outline' }} label="Pauzeren en terugspoelen" value={prefs.liveRewind} onChange={set('liveRewind')} />
        <PickerRow icon={{ ion: 'hourglass-outline' }} label="Maximaal" value={String(prefs.liveWindow)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveWindow: Number(v) })} options={[10, 30, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} minuten` }))} />
        <PickerRow icon={{ ion: 'play-back-outline' }} label="Spoelstap" value={String(prefs.liveStep)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveStep: Number(v) })} options={[10, 15, 30, 60].map((m) => ({ value: String(m), label: `${m} seconden` }))} last />
      </SettingsCard>
      <SettingsCard title="Sorteren">
        <PickerRow icon={{ ion: 'tv-outline' }} label="Zenders" value={prefs.channelSort} onChange={set('channelSort')} options={[{ value: 'manual', label: 'Volgorde playlist' }, { value: 'number', label: 'Zendernummer' }, { value: 'az', label: 'Naam A–Z' }, { value: 'za', label: 'Naam Z–A' }]} />
        <PickerRow icon={{ ion: 'heart-outline' }} label="Favorieten" value={prefs.channelFavSort} onChange={set('channelFavSort')} options={[{ value: 'default', label: 'Standaard' }, { value: 'added', label: 'Laatst toegevoegd' }, { value: 'az', label: 'Naam A–Z' }]} />
        <PickerRow icon={{ ion: 'folder-outline' }} label="Categorieën" value={prefs.channelFolderSort} onChange={set('channelFolderSort')} last options={[{ value: 'default', label: 'Standaard' }, { value: 'manual', label: 'Handmatig' }, { value: 'az', label: 'Naam A–Z' }, { value: 'za', label: 'Naam Z–A' }]} />
      </SettingsCard>
    </>
  );
}
