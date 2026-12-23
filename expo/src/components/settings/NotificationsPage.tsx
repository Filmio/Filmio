import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { SettingsCard, SettingsSwitch } from '@/components/settingsUI';
import { askPermission, useEpisodeAlerts } from '@/lib/episodeAlerts';
import { setPrefs, usePrefs } from '@/lib/prefs';
import { cancelReminder, cancelReminders, nextDaily, useReminders } from '@/lib/reminders';
import { posterFromSeries } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

const Line = ({ left }: { left: number }) => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: left, marginRight: 18 }} />;

const clock = (t: number) => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
function day(t: number): string {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const tomorrow = new Date(start); tomorrow.setDate(start.getDate() + 1);
  const after = new Date(start); after.setDate(start.getDate() + 2);
  if (t < tomorrow.getTime()) return 'Vandaag';
  if (t < after.getTime()) return 'Morgen';
  const text = new Date(t).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  return text[0].toUpperCase() + text.slice(1);
}

/** Meldingen (ontwerp A): twee schakelaars en daaronder wat er gepland staat. */
export function NotificationsPage() {
  const prefs = usePrefs();
  const library = useLibrary();
  const reminders = useReminders();
  const alerts = useEpisodeAlerts();
  const turn = async (key: 'notifyReminders' | 'notifyEpisodes', on: boolean) => {
    if (on && !(await askPermission())) {
      Alert.alert('Meldingen staan uit', 'Zet meldingen voor deze app aan bij Instellingen op je iPhone.', [{ text: 'Annuleren', style: 'cancel' }, { text: 'Instellingen', onPress: () => { Linking.openSettings().catch(() => {}); } }]);
      return;
    }
    if (key === 'notifyReminders' && !on && planned.some((p) => p.remove)) {
      Alert.alert('Herinneringen uitzetten?', 'Je geplande herinneringen worden verwijderd.', [{ text: 'Annuleren', style: 'cancel' }, { text: 'Uitzetten', style: 'destructive', onPress: () => { setPrefs({ notifyReminders: false }); cancelReminders(); } }]);
      return;
    }
    setPrefs({ [key]: on });
  };

  const now = Date.now();
  const planned = [
    ...Object.entries(reminders).filter(([, r]) => r.daily || r.start > now).map(([key, r]) => {
      if (r.episode) return { key, at: r.start, title: r.title ?? 'Serie', sub: [day(r.start), r.episode], art: r.art, fit: 'cover' as const, icon: 'albums-outline' as const, remove: () => { cancelReminder(key); } };
      const channelKey = key.slice(0, key.lastIndexOf('@'));
      const channel = library.snapshot.channels.find((c) => (c.key ?? c.id) === channelKey);
      const name = r.channel ?? channel?.name;
      return { key, at: r.daily ? nextDaily(r.start) : r.start, title: r.title ?? name ?? 'Programma', sub: [`${r.daily ? 'Elke dag' : day(r.start)} ${clock(r.start)}`, r.title ? name : undefined], art: channel?.logoURL, fit: 'contain' as const, icon: 'tv-outline' as const, remove: () => { cancelReminder(key); } };
    }),
    ...(prefs.notifyEpisodes ? alerts : []).filter((a) => a.at > now).map((a) => {
      const series = library.series.find((s) => s.title === a.title);
      return { key: a.id, at: a.at, title: a.title, sub: [day(a.at), `S${a.season} · E${a.episode}`], art: series ? posterFromSeries(series).posterURL : undefined, fit: 'cover' as const, icon: 'albums-outline' as const, remove: undefined };
    }),
  ].sort((a, b) => a.at - b.at);

  const toggle = (key: 'notifyReminders' | 'notifyEpisodes', label: string, icon: keyof typeof Ionicons.glyphMap) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingHorizontal: 18, gap: 14 }}>
      <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}><Ionicons name={icon} size={22} color="#fff" /></View>
      <Text style={{ flex: 1, color: '#fff', fontSize: 18 }}>{label}</Text>
      <SettingsSwitch value={prefs[key]} onValueChange={(v) => turn(key, v)} accessibilityLabel={label} />
    </View>
  );
  return (
    <>
      <SettingsCard>
        {toggle('notifyReminders', 'Herinneringen', 'notifications-outline')}
        <Line left={74} />
        {toggle('notifyEpisodes', 'Nieuwe afleveringen', 'tv-outline')}
      </SettingsCard>
      <SettingsCard title="Gepland">
        {!planned.length ? <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 17, paddingHorizontal: 20, paddingVertical: 14 }}>Niets gepland</Text> : null}
        {planned.map((p, i) => (
          <View key={p.key}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 10 }}>
              <View style={{ width: 64, height: 46, borderRadius: 11, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' }}>
                {p.art ? <Image source={p.art} style={p.fit === 'cover' ? StyleSheet.absoluteFill : { width: 48, height: 34 }} contentFit={p.fit} /> : <Ionicons name={p.icon} size={21} color="rgba(255,255,255,0.6)" />}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>{p.title}</Text>
                <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14 }}>{p.sub.filter(Boolean).join(' · ')}</Text>
              </View>
              {p.remove ? <Pressable onPress={p.remove} hitSlop={12} accessibilityLabel={`Herinnering voor ${p.title} verwijderen`}><Ionicons name="close" size={22} color="rgba(255,255,255,0.7)" /></Pressable> : null}
            </View>
            {i < planned.length - 1 ? <Line left={96} /> : null}
          </View>
        ))}
      </SettingsCard>
    </>
  );
}
