import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAmbientURL, subscribeAmbient } from '@/lib/utils';
import { BlurredBackdrop } from './MediaHome';
import { FadeIn, reduceMotion } from './motion';
import { Rise } from './TabEnter';
import { useTabAgain } from '@/lib/activeTab';
import { Theme } from './theme';
import { Glass, GlassBack, GlassMenu, type MenuAnchor } from './ui';

export type SettingsIcon =
  | { ion: keyof typeof Ionicons.glyphMap }
  | { mci: keyof typeof MaterialCommunityIcons.glyphMap };

export function useAmbientURL() {
  return useSyncExternalStore(subscribeAmbient, getAmbientURL);
}

/** Schermopbouw zoals het ontwerp: wazige achtergrond, titel in het midden, glazen kaarten. */
export function SettingsScreen({ title, children, showBack, ownKeyboard, backdrop, fit, enter }: { /** Hoofdpagina van een tabblad: de inhoud komt binnen als je het tabblad opent */ enter?: boolean; /** Past op één scherm: niet meeveren en geen extra ruimte onderaan */ fit?: boolean; /** Eigen achtergrond in plaats van de wazige sfeer */ backdrop?: ReactNode; title: string; children: ReactNode; showBack?: boolean; /** De pagina schuift zelf al op voor het toetsenbord */ ownKeyboard?: boolean }) {
  const insets = useSafeAreaInsets();
  const ambient = useAmbientURL();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const page = useRef<any>(null);
  useTabAgain(enter ? 'settings' : undefined, () => page.current?.scrollTo({ y: 0, animated: true }));
  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      {backdrop ?? <BlurredBackdrop url={ambient} heroHeight={700} />}
      <ScrollView
        ref={page}
        keyboardDismissMode="on-drag"
        // Het veld waarin je typt blijft boven het toetsenbord, en een knop werkt meteen bij de eerste tik
        automaticallyAdjustKeyboardInsets={!ownKeyboard}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        alwaysBounceVertical={!fit}
        contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: fit ? Math.max(insets.bottom, 12) + 4 : Theme.tabBarSpace, paddingHorizontal: 16, gap: 28, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      >
        {/* Titel zonder balk, gewoon bovenaan de pagina */}
        <View style={{ height: 52, alignItems: 'center', justifyContent: 'center' }}>
          <Text numberOfLines={title.length > 26 ? 2 : 1} style={{ color: '#fff', fontSize: title.length > 26 ? 18 : 20, fontWeight: '700', textAlign: 'center', maxWidth: '68%' }}>{title}</Text>
          {showBack ? (
            <Pressable onPress={() => router.back()} style={{ position: 'absolute', left: 0 }} accessibilityLabel="Terug">
              <Glass style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="chevron-back" size={24} color="#fff" style={{ marginLeft: -2 }} />
              </Glass>
            </Pressable>
          ) : null}
        </View>
        {enter ? <Rise style={{ gap: 28 }}>{children}</Rise> : children}
      </ScrollView>
    </View>
  );
}

/** Kop boven een kaart, met eventueel een knop aan de rechterkant. */
export function SettingsHeading({ title, action }: { title: string; action?: { label: string; onPress(): void } }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingHorizontal: 6, paddingBottom: 11 }}>
      <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, color: '#fff', fontSize: 21, fontWeight: '700' }}>{title}</Text>
      {action ? <Pressable onPress={action.onPress} hitSlop={12} accessibilityRole="button"><Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{action.label}</Text></Pressable> : null}
    </View>
  );
}

/** Glazen kaart met een grote kop erboven. */
export function SettingsCard({ title, action, footer, children }: { title?: string; action?: { label: string; onPress(): void }; footer?: string; children: ReactNode }) {
  return (
    <FadeIn>
      {title ? <SettingsHeading title={title} action={action} /> : null}
      <View style={{ borderRadius: 28, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)', paddingVertical: 4 }}>
        <GlassBack radius={28} dim={0.07} blur={25} />
        {children}
      </View>
      {footer ? <Text style={{ color: Theme.secondaryText, fontSize: 13, paddingHorizontal: 20, marginTop: 8 }}>{footer}</Text> : null}
    </FadeIn>
  );
}

/** Zo ver staat de tekst van de rand: met en zonder icoon ervoor */
const TEXT_AT = 59;
/** Los icoon vooraan in een rij */
function RowIcon({ icon, color = '#fff' }: { icon: SettingsIcon; color?: string }) {
  return (
    <View style={{ width: 27, marginRight: 14, alignItems: 'center' }}>
      {'ion' in icon ? <Ionicons name={icon.ion} size={25} color={color} /> : <MaterialCommunityIcons name={icon.mci} size={26} color={color} />}
    </View>
  );
}
export const Line = ({ icon }: { icon?: unknown }) => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: icon ? TEXT_AT : 18, marginRight: 18 }} />;

export function SettingsRow({ icon, label, subtitle, value, onPress, onLongPress, last, destructive, right, chevron = true }: {
  icon?: SettingsIcon; label: string; subtitle?: string; value?: string; onPress?: () => void; onLongPress?: () => void; last?: boolean;
  destructive?: boolean; right?: ReactNode; chevron?: boolean;
}) {
  const color = destructive ? '#FF6B5E' : '#fff';
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} disabled={!onPress && !onLongPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: subtitle ? 66 : 57, paddingHorizontal: 18, paddingVertical: 8 }}>
        {icon ? <RowIcon icon={icon} color={color} /> : null}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ color, fontSize: 18 }}>{label}</Text>
          {subtitle ? <Text numberOfLines={2} style={{ color: Theme.secondaryText, fontSize: 14, marginTop: 2 }}>{subtitle}</Text> : null}
        </View>
        {value ? <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 17, marginLeft: 10, maxWidth: '55%', textAlign: 'right' }}>{value}</Text> : null}
        {right}
        {chevron && onPress ? <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" style={{ marginLeft: 5, marginRight: -5 }} /> : null}
      </View>
      {last ? null : <Line icon={icon} />}
    </Pressable>
  );
}

export const openSettingsPage = (page: string) => router.push({ pathname: '/settings-page', params: { page } });

/** Invoerveld in een glazen kaart (zoals Account bewerken). */
export function SettingsField({ last, ...props }: React.ComponentProps<typeof TextInput> & { last?: boolean }) {
  return (
    <View>
      <TextInput placeholderTextColor="rgba(255,255,255,0.4)" autoCapitalize="none" autoCorrect={false} {...props}
        style={{ color: '#fff', fontSize: 19, minHeight: 58, paddingHorizontal: 20, paddingVertical: 14 }} />
      {!last ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 18 }} /> : null}
    </View>
  );
}

/** Schakelaar voor in een rij: vaste maat zodat hij netjes verticaal gecentreerd staat. */
export function SettingsSwitch(props: React.ComponentProps<typeof Switch>) {
  return (
    <View style={{ height: 34, minWidth: 54, alignItems: 'flex-end', justifyContent: 'center', marginLeft: 12 }}>
      <Switch trackColor={{ true: '#65C466', false: 'rgba(255,255,255,0.2)' }} ios_backgroundColor="rgba(255,255,255,0.2)" {...props} />
    </View>
  );
}

const rowText = { color: '#fff', fontSize: 18 } as const;

function RowLabel({ label, subtitle, dimmed }: { label: string; subtitle?: string; dimmed?: boolean }) {
  return (
    <View style={{ flex: 1, paddingRight: 10, opacity: dimmed ? 0.4 : 1 }}>
      <Text style={rowText}>{label}</Text>
      {subtitle ? <Text style={{ color: Theme.secondaryText, fontSize: 13.5, lineHeight: 18, marginTop: 2 }}>{subtitle}</Text> : null}
    </View>
  );
}

/** Kaart die open- en dichtklapt; dicht staat eronder wat er gekozen is. */
export function FoldCard({ icon, title, summary, open, onToggle, children }: { icon: SettingsIcon; title: string; summary: string; open: boolean; onToggle(): void; children: ReactNode }) {
  const [height, setHeight] = useState(0);
  const v = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => { Animated.timing(v, { toValue: open ? 1 : 0, duration: reduceMotion() ? 0 : 260, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(); }, [open, v]);
  return (
    <View style={{ borderRadius: 28, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' }}>
      <GlassBack radius={28} dim={0.07} blur={25} />
      <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); onToggle(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}, ${summary}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', height: 72, paddingHorizontal: 18, backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
        <RowIcon icon={icon} />
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={rowText}>{title}</Text>
          <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 14, marginTop: 2 }}>{summary}</Text>
        </View>
        <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}><Ionicons name="chevron-down" size={20} color="rgba(255,255,255,0.5)" /></Animated.View>
      </Pressable>
      {/* Dicht doet de inhoud niet mee: niet aan te tikken en niet voor te lezen */}
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} style={{ height: v.interpolate({ inputRange: [0, 1], outputRange: [0, height] }), opacity: v, overflow: 'hidden' }}>
        <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingBottom: 6 }}>{children}</View>
      </Animated.View>
    </View>
  );
}

/** Rij met een schakelaar. */
export function SwitchRow({ icon, label, subtitle, value, onChange, last, disabled }: { icon?: SettingsIcon; label: string; subtitle?: string; value: boolean; onChange(v: boolean): void; last?: boolean; disabled?: boolean }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 57, paddingHorizontal: 18, paddingVertical: 9 }}>
        {icon ? <View style={{ opacity: disabled ? 0.4 : 1 }}><RowIcon icon={icon} /></View> : null}
        <RowLabel label={label} subtitle={subtitle} dimmed={disabled} />
        <SettingsSwitch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
      </View>
      {last ? null : <Line icon={icon} />}
    </>
  );
}

/** Rij met een keuzemenu dat bij de rij openklapt. */
export function PickerRow<T extends string>({ label, value, options, onChange, last, disabled, icon }: {
  label: string; value: T; options: readonly { value: T; label: string; disabled?: boolean }[]; onChange(v: T): void; last?: boolean; disabled?: boolean; icon?: SettingsIcon;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const current = options.find((o) => o.value === value)?.label ?? '';
  return (
    <>
      <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`${label}, ${current}`}
        onPress={() => ref.current?.measureInWindow((x: number, y: number, width: number, height: number) => setAnchor({ x, y, width, height }))}
        style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 57, paddingHorizontal: 18, paddingVertical: 9, opacity: disabled ? 0.4 : 1 }}>
          {icon ? <RowIcon icon={icon} /> : null}
          <Text style={[rowText, { flex: 1, paddingRight: 10 }]}>{label}</Text>
          <View ref={ref} collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '66%' }}>
            <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 17, flexShrink: 1 }}>{current}</Text>
            <Ionicons name="chevron-expand" size={17} color={Theme.secondaryText} style={{ marginRight: -3 }} />
          </View>
        </View>
      </Pressable>
      {last ? null : <Line icon={icon} />}
      <GlassMenu anchor={anchor} onClose={() => setAnchor(undefined)} align="right" width={234} selected={value} options={options.map((o) => ({ value: o.value as string, label: o.label, disabled: o.disabled }))} onSelect={(v) => onChange(v as T)} />
    </>
  );
}

/** Rij met min en plus. */
export function StepperRow({ icon, label, text, onMinus, onPlus, last, disabled }: { icon?: SettingsIcon; label: string; text: string; onMinus?(): void; onPlus?(): void; last?: boolean; disabled?: boolean }) {
  const button = (name: 'remove' | 'add', press: (() => void) | undefined, what: string) => (
    <Pressable disabled={!press || disabled} onPress={() => { Haptics.selectionAsync().catch(() => {}); press?.(); }} accessibilityLabel={`${label} ${what}`} hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => ({ width: 44, height: 32, alignItems: 'center', justifyContent: 'center', opacity: !press ? 0.3 : 1, backgroundColor: pressed ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
      <Ionicons name={name} size={19} color="#fff" />
    </Pressable>
  );
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 57, paddingHorizontal: 18, paddingVertical: 9, opacity: disabled ? 0.4 : 1 }}>
        {icon ? <RowIcon icon={icon} /> : null}
        <RowLabel label={label} />
        <Text style={{ color: Theme.secondaryText, fontSize: 17, marginRight: 10, fontVariant: ['tabular-nums'] }}>{text}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' }}>
          {button('remove', onMinus, 'verlagen')}
          <View style={{ width: StyleSheet.hairlineWidth, height: 18, backgroundColor: 'rgba(255,255,255,0.35)' }} />
          {button('add', onPlus, 'verhogen')}
        </View>
      </View>
      {last ? null : <Line icon={icon} />}
    </>
  );
}
