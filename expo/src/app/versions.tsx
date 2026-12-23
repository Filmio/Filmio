import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { SettingsScreen } from '@/components/settingsUI';
import { Theme } from '@/components/theme';
import { type Release, type ReleaseItem, RELEASES, releaseDate } from '@/lib/changelog';

function Section({ title, icon, color, items }: { title: string; icon: keyof typeof Ionicons.glyphMap; color: string; items?: ReleaseItem[] }) {
  if (!items?.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <Ionicons name={icon} size={18} color={color} />
        <Text accessibilityRole="header" style={{ color, fontSize: 15, fontWeight: '700' }}>{title}</Text>
      </View>
      {items.map((item) => (
        <View key={item.title} style={{ gap: 2 }}>
          <Text style={{ color: '#fff', fontSize: 17, lineHeight: 23, fontWeight: '600' }}>{item.title}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16, lineHeight: 22 }}>{item.text}</Text>
        </View>
      ))}
    </View>
  );
}

function VersionRow({ release, first, open, onToggle }: { release: Release; first: boolean; open: boolean; onToggle(): void }) {
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [height, setHeight] = useState(0);
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) setMounted(true);
    const a = Animated.timing(anim, { toValue: open ? 1 : 0, duration: 280, easing: Easing.inOut(Easing.cubic), useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [open, anim]);

  return (
    <View>
      {first ? null : <View style={{ height: StyleSheet.hairlineWidth, marginHorizontal: 18, backgroundColor: 'rgba(255,255,255,0.16)' }} />}
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Version ${release.version}, ${release.title}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 15, backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: '#fff', fontSize: 19, fontWeight: '600' }}>Version {release.version}</Text>
          <Text style={{ color: Theme.secondaryText, fontSize: 14 }}>{releaseDate(release)}</Text>
        </View>
        <Animated.View style={{ transform: [{ rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
          <Ionicons name="chevron-down" size={20} color={Theme.secondaryText} />
        </Animated.View>
      </Pressable>
      {mounted ? (
        <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          style={{ height: anim.interpolate({ inputRange: [0, 1], outputRange: [0, height] }), opacity: anim, overflow: 'hidden' }}>
          <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 18, paddingTop: 4, paddingBottom: 24, gap: 24 }}>
            <View style={{ gap: 4 }}>
              <Text style={{ color: '#fff', fontSize: 18, lineHeight: 24, fontWeight: '600' }}>{release.title}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16, lineHeight: 22 }}>{release.intro}</Text>
            </View>
            <Section title="New" icon="add-circle" color="#7ED37F" items={release.added} />
            <Section title="Improved" icon="arrow-up-circle" color="#7FB2FF" items={release.improved} />
            <Section title="Fixed" icon="checkmark-circle" color="#FFB765" items={release.fixed} />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Alle versies van Watchtivo; tik op een versie om de uitleg eronder open te klappen (één tegelijk). */
export default function VersionsScreen() {
  const [open, setOpen] = useState<string | undefined>(RELEASES[0].version);
  return (
    <SettingsScreen title="Versies" showBack>
      <View style={{ borderRadius: 26, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' }}>
        {RELEASES.map((r, i) => (
          <VersionRow key={r.version} release={r} first={i === 0} open={open === r.version} onToggle={() => setOpen((cur) => (cur === r.version ? undefined : r.version))} />
        ))}
      </View>
    </SettingsScreen>
  );
}
