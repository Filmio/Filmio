import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { KIND_ICONS, KIND_NAMES } from '@/components/PlaylistForm';
import { BigButton } from '@/components/settings/LinkedService';
import { SettingsCard, SettingsRow } from '@/components/settingsUI';
import type { AccountInfo, Playlist } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

export const statusNL = (s?: string) => (!s ? '—' : /active/i.test(s) ? 'Actief' : /expired/i.test(s) ? 'Verlopen' : /banned/i.test(s) ? 'Geblokkeerd' : /disabled/i.test(s) ? 'Uitgeschakeld' : s);

type Info = AccountInfo | null | undefined;

/** Stipje: groen = werkt, rood = werkt niet, grijs = uit of nog aan het controleren. */
function state(p: Playlist, info: Info): { color: string; spoken: string; /** Staat erbij als er iets is dat je moet weten */ note?: string } {
  const grey = 'rgba(255,255,255,0.35)';
  if (p.enabled === false) return { color: grey, spoken: 'uit', note: 'Uit' };
  if (info === undefined) return { color: grey, spoken: 'wordt gecontroleerd' };
  if (info === null) return { color: '#FF6B5E', spoken: 'offline' };
  if (info.status && !/active/i.test(info.status)) { const note = statusNL(info.status); return { color: '#FF6B5E', spoken: note, note }; }
  return { color: '#34C759', spoken: 'online' };
}

/** Verbindingen: playlists en mediaservers onder elkaar, met een stipje dat laat zien of ze werken. */
export function AccountsPage() {
  const library = useLibrary();
  const [infos, setInfos] = useState<Record<string, AccountInfo | null>>({});
  useEffect(() => {
    let alive = true;
    for (const p of library.playlists) {
      if (p.kind === 'm3u') { setInfos((prev) => ({ ...prev, [p.id]: library.playlistSnapshot(p.id) ? {} : null })); continue; }
      library.accountInfo(p).then((info) => alive && setInfos((prev) => ({ ...prev, [p.id]: info })))
        .catch(() => alive && setInfos((prev) => ({ ...prev, [p.id]: null })));
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.playlists]);

  const groups = [
    { title: 'Playlist', list: library.playlists.filter((p) => p.kind !== 'jellyfin') },
    { title: 'Mediaserver', list: library.playlists.filter((p) => p.kind === 'jellyfin') },
  ].filter((g) => g.list.length);

  return (
    <>
      {groups.map(({ title, list }) => (
        <SettingsCard key={title} title={title}>
          {list.map((p, i) => {
            const { color, spoken, note } = state(p, infos[p.id]);
            return (
              <SettingsRow key={p.id} icon={KIND_ICONS[p.kind]} label={p.name} subtitle={note ? `${KIND_NAMES[p.kind]} · ${note}` : KIND_NAMES[p.kind]} last={i === list.length - 1}
                onPress={() => router.push({ pathname: '/account', params: { id: p.id } })}
                right={<View accessible accessibilityLabel={spoken} style={{ width: 9, height: 9, borderRadius: 5, marginLeft: 10, marginRight: 5, backgroundColor: color }} />} />
            );
          })}
        </SettingsCard>
      ))}
      <BigButton icon="add" light label="Account toevoegen" onPress={() => router.push('/add-account')} />
    </>
  );
}
