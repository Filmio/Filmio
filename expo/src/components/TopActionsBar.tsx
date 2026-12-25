import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { profileOpening, useSettings } from '@/state/AppState';
import { MENU_ROW, MorphBar, MorphRow } from './MorphBar';
import { landed, switchProfile, useLandingSpot } from './ProfileIntro';
import { Theme } from './theme';
import { ProfileAvatar } from './ui';

const TITLE = 32;
const LINE = 9;

/** Zoeken en profiel rechtsboven. Tik op je profiel en de knop groeit uit tot het menu om te wisselen. */
export function TopActionsBar() {
  const settings = useSettings();
  const spot = useLandingSpot();
  // Kies je een profiel, dan vliegt de foto hierheen; tot die tijd is zijn plek leeg
  const avatar = <Animated.View style={{ opacity: landed }}><ProfileAvatar size={30} profile={settings.activeProfile} index={settings.profiles.indexOf(settings.activeProfile)} /></Animated.View>;
  const search = <Ionicons name="search" size={25} color="#fff" />;
  return (
    <MorphBar width={106} height={46}
      face={<View style={styles.bar}><View style={styles.icon}>{search}</View>{avatar}</View>}
      rows={(close) => ({
        height: TITLE + (settings.profiles.length + 1) * MENU_ROW + LINE,
        content: (
          <>
            <Text style={{ height: TITLE, color: 'rgba(255,255,255,0.55)', fontSize: 13.5, fontWeight: '500', paddingHorizontal: 24, paddingTop: 9 }}>Profielen</Text>
            {settings.profiles.map((p, i) => (
              <MorphRow key={p.id} icon={<ProfileAvatar size={25} profile={p} index={i} />} label={p.name} checked={p.id === settings.activeProfileID} onPress={() => close(() => { if (p.id !== settings.activeProfileID) switchProfile({ opening: profileOpening(p.id), onSwitch: () => settings.selectProfile(p.id) }); })} />
            ))}
            <View style={{ height: LINE, justifyContent: 'center', marginHorizontal: 24 }}><View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.25)' }} /></View>
            <MorphRow icon={<Ionicons name="people-outline" size={20} color="#fff" />} label="Profielen beheren" onPress={() => close(() => router.push({ pathname: '/settings-page', params: { page: 'profielen' } }))} />
          </>
        ),
      })}>
      {(open) => (
        <View style={styles.bar}>
          <Pressable onPress={() => router.push('/search')} hitSlop={8} accessibilityLabel="Zoeken" style={styles.icon}>{search}</Pressable>
          <Pressable onPress={() => (settings.showWhoOnStart ? open() : router.push({ pathname: '/settings-page', params: { page: 'profielen' } }))} hitSlop={8} accessibilityLabel={`Profiel: ${settings.activeProfile.name}`}><View ref={spot} collapsable={false}>{avatar}</View></Pressable>
        </View>
      )}
    </MorphBar>
  );
}

const styles = StyleSheet.create({
  bar: { width: 106, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 14, paddingRight: 8 },
  icon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
});

export function ScreenHeader({ title, top }: { title: string; top: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Theme.pad, paddingTop: top + 6, paddingBottom: 8 }}>
      <Text style={{ color: '#fff', fontSize: 34, fontWeight: '700' }}>{title}</Text>
      <TopActionsBar />
    </View>
  );
}
