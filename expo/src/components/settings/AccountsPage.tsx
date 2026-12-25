import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { KIND_ICONS, KIND_NAMES } from '@/components/PlaylistForm';
import { BigButton } from '@/components/settings/LinkedService';
import { SettingsCard, SettingsRow } from '@/components/settingsUI';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import type { AccountInfo, Playlist } from '@/lib/types';
import { useLibrary } from '@/state/AppState';

export const statusNL = (s?: string) => (!s ? '—' : /active/i.test(s) ? 'Actief' : /expired/i.test(s) ? 'Verlopen' : /banned/i.test(s) ? 'Geblokkeerd' : /disabled/i.test(s) ? 'Uitgeschakeld' : s);

type Info = AccountInfo | null | undefined;

/** Stipje: groen = werkt, rood = werkt niet, grijs = uit of nog aan het controleren. */
function state(p: Playlist, info: Info): { color: string; spoken: string; /** Vervangt het soort account als er iets is dat je moet weten */ note?: string } {
  const grey = 'rgba(255,255,255,0.35)';
  if (p.enabled === false) return { color: grey, spoken: 'uit', note: 'Uit' };
  if (info === undefined) return { color: grey, spoken: 'wordt gecontroleerd' };
  if (info === null) return { color: '#FF6B5E', spoken: 'offline' };
  if (info.status && !/active/i.test(info.status)) { const note = statusNL(info.status); return { color: '#FF6B5E', spoken: note, note }; }
  return { color: '#34C759', spoken: 'online' };
}

/** Verbindingen: IPTV en mediaservers onder elkaar, met een stipje dat laat zien of ze werken. */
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
    { title: 'IPTV', list: library.playlists.filter((p) => p.kind !== 'jellyfin') },
    { title: 'Mediaserver', list: library.playlists.filter((p) => p.kind === 'jellyfin') },
  ].filter((g) => g.list.length);

  return (
    <>
      {groups.map(({ title, list }) => (
        <View key={title} style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ color: '#fff', fontSize: 21, fontWeight: '700', paddingHorizontal: 6 }}>{title}</Text>
          <SettingsCard>
            {list.map((p, i) => {
              const { color, spoken, note } = state(p, infos[p.id]);
              return (
                <SettingsRow key={p.id} tall icon={KIND_ICONS[p.kind]} label={p.name} last={i === list.length - 1}
                  onPress={() => router.push({ pathname: '/account', params: { id: p.id } })}
                  right={(
                    <View accessible accessibilityLabel={`${KIND_NAMES[p.kind]}, ${spoken}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 10, marginRight: 8 }}>
                      <Text style={{ color: Theme.secondaryText, fontSize: 15 }}>{note ?? KIND_NAMES[p.kind]}</Text>
                      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
                    </View>
                  )} />
              );
            })}
          </SettingsCard>
        </View>
      ))}
      <BigButton icon="add" label="Account toevoegen" onPress={() => router.push('/add-account')} />
    </>
  );
}
