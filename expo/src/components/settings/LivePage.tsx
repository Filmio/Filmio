import { View } from 'react-native';
import { PickerRow, SettingsCard, SettingsHeading, SwitchRow } from '@/components/settingsUI';
import { Segments } from '@/components/SetupStep';
import { setLiveView, useLiveState } from '@/lib/live';
import { type Prefs, setPrefs, usePrefs } from '@/lib/prefs';
import { LiveViewPicker } from './ChoicePictures';

const set = <K extends keyof Prefs>(key: K) => (value: Prefs[K]) => setPrefs({ [key]: value });

/** Instellingen → Live-tv & EPG: alles over zenders bij elkaar. */
export function LivePage() {
  const prefs = usePrefs();
  const { view } = useLiveState();
  return (
    <>
      <View>
        <SettingsHeading title="Openen met" />
        <LiveViewPicker value={view} onChange={setLiveView} />
      </View>
      <SettingsCard title="Zenders">
        <SwitchRow icon={{ ion: 'eye-off-outline' }} label="Zendernamen verbergen" value={prefs.hideChannelNames} onChange={set('hideChannelNames')} />
        <SwitchRow icon={{ ion: 'image-outline' }} label="Logo-achtergrond" value={!prefs.rawLogos} onChange={(on) => setPrefs({ rawLogos: !on })} last />
      </SettingsCard>
      <SettingsCard title="Timeshift">
        <SwitchRow icon={{ ion: 'pause-circle-outline' }} label="Timeshift" value={prefs.liveRewind} onChange={set('liveRewind')} />
        {prefs.liveRewind ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10 }}>
            <Segments value={String(prefs.liveWindow)} options={[10, 30, 60, 90, 120].map((m) => ({ value: String(m), label: m === 120 ? '120 min' : String(m) }))} onChange={(v) => setPrefs({ liveWindow: Number(v) })} />
          </View>
        ) : null}
        <PickerRow icon={{ ion: 'play-back-outline' }} label="Seek-interval" value={String(prefs.liveStep)} disabled={!prefs.liveRewind} onChange={(v) => setPrefs({ liveStep: Number(v) })} options={[10, 15, 30, 60].map((m) => ({ value: String(m), label: `${m} seconden` }))} last />
      </SettingsCard>
      <SettingsCard title="Sortering">
        <PickerRow icon={{ ion: 'tv-outline' }} label="Zenders" value={prefs.channelSort} onChange={set('channelSort')} options={[{ value: 'manual', label: 'Volgorde playlist' }, { value: 'number', label: 'Zendernummer' }, { value: 'az', label: 'Naam A–Z' }, { value: 'za', label: 'Naam Z–A' }]} />
        <PickerRow icon={{ ion: 'heart-outline' }} label="Favorieten" value={prefs.channelFavSort} onChange={set('channelFavSort')} options={[{ value: 'default', label: 'Standaard' }, { value: 'added', label: 'Laatst toegevoegd' }, { value: 'az', label: 'Naam A–Z' }]} />
        <PickerRow icon={{ ion: 'folder-outline' }} label="Groepen" value={prefs.channelFolderSort} onChange={set('channelFolderSort')} last options={[{ value: 'default', label: 'Standaard' }, { value: 'manual', label: 'Handmatig' }, { value: 'az', label: 'Naam A–Z' }, { value: 'za', label: 'Naam Z–A' }]} />
      </SettingsCard>
    </>
  );
}
