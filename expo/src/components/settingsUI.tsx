import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { type ReactNode, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAmbientURL, subscribeAmbient } from '@/lib/utils';
import { BlurredBackdrop } from './MediaHome';
import { FadeIn } from './motion';
import { Rise } from './TabEnter';
import { useTabAgain } from '@/lib/activeTab';
import { Theme } from './theme';
import { Glass, GlassMenu, type MenuAnchor } from './ui';

export type SettingsIcon =
  /** Eigen plaatje, bijvoorbeeld het logo van een dienst */
  | { image: number }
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

/** Glazen kaart met optionele kop in hoofdletters. */
export function SettingsCard({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <FadeIn style={{ gap: 8 }}>
      <View style={{ borderRadius: 30, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' }}>
        <BlurView intensity={25} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.07)' }]} />
        {title ? (
          <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 15, fontWeight: '600', letterSpacing: 2, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 6 }}>
            {title.toUpperCase()}
          </Text>
        ) : <View style={{ height: 6 }} />}
        <View style={{ paddingBottom: 6 }}>{children}</View>
      </View>
      {footer ? <Text style={{ color: Theme.secondaryText, fontSize: 13, paddingHorizontal: 20 }}>{footer}</Text> : null}
    </FadeIn>
  );
}

export function SettingsRow({ icon, label, subtitle, value, onPress, onLongPress, last, destructive, right, chevron = true, dimmed }: {
  icon?: SettingsIcon; label: string; subtitle?: string; value?: string; onPress?: () => void; onLongPress?: () => void; last?: boolean;
  destructive?: boolean; right?: ReactNode; chevron?: boolean; /** Nog niet te gebruiken */ dimmed?: boolean;
}) {
  const color = destructive ? '#FF6B5E' : '#fff';
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} disabled={!onPress && !onLongPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: subtitle ? 72 : 54, paddingHorizontal: 18, paddingVertical: subtitle ? 10 : 0, opacity: dimmed ? 0.4 : 1 }}>
        {icon ? (
          <View style={subtitle
            ? { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', marginRight: 14 }
            : { width: 34, alignItems: 'center', marginRight: 12 }}>
            {'image' in icon ? <Image source={icon.image} style={{ width: 30, height: 30 }} /> : 'ion' in icon
              ? <Ionicons name={icon.ion} size={subtitle ? 23 : 26} color={color} />
              : <MaterialCommunityIcons name={icon.mci} size={subtitle ? 24 : 28} color={color} />}
          </View>
        ) : null}
        {subtitle ? (
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color, fontSize: 18, fontWeight: '500' }}>{label}</Text>
            <Text numberOfLines={2} style={{ color: Theme.secondaryText, fontSize: 14, marginTop: 2 }}>{subtitle}</Text>
          </View>
        ) : (
          <Text numberOfLines={2} style={{ color, fontSize: 18, flex: 1 }}>{label}</Text>
        )}
        {value ? <Text numberOfLines={2} style={{ color: Theme.secondaryText, fontSize: 16, marginLeft: 8, maxWidth: icon ? '40%' : '48%', textAlign: 'right' }}>{value}</Text> : null}
        {right}
        {chevron && onPress ? <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" style={{ marginLeft: 3, marginRight: -6 }} /> : null}
      </View>
      {!last ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginLeft: icon ? (subtitle ? 74 : 64) : 18, marginRight: 18 }} /> : null}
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

const Line = () => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 18 }} />;
const rowText = { color: '#fff', fontSize: 18 } as const;

function RowLabel({ label, subtitle, dimmed }: { label: string; subtitle?: string; dimmed?: boolean }) {
  return (
    <View style={{ flex: 1, paddingRight: 10, opacity: dimmed ? 0.4 : 1 }}>
      <Text style={rowText}>{label}</Text>
      {subtitle ? <Text style={{ color: Theme.secondaryText, fontSize: 13.5, lineHeight: 18, marginTop: 2 }}>{subtitle}</Text> : null}
    </View>
  );
}

/** Rij met een schakelaar. */
export function SwitchRow({ label, subtitle, value, onChange, last, disabled }: { label: string; subtitle?: string; value: boolean; onChange(v: boolean): void; last?: boolean; disabled?: boolean }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 18, paddingVertical: 9 }}>
        <RowLabel label={label} subtitle={subtitle} dimmed={disabled} />
        <SettingsSwitch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
      </View>
      {last ? null : <Line />}
    </>
  );
}

/** Rij met een keuzemenu dat bij de rij openklapt. Met below staat de keuze onder de naam. */
export function PickerRow<T extends string>({ label, value, options, onChange, last, disabled, below, icon }: {
  label: string; value: T; options: readonly { value: T; label: string; disabled?: boolean }[]; onChange(v: T): void; last?: boolean; disabled?: boolean; below?: boolean; icon?: SettingsIcon;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const current = options.find((o) => o.value === value)?.label ?? '';
  const choice = (
    <View ref={ref} collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: disabled ? 0.35 : 1, ...(below ? { alignSelf: 'flex-start' } : { maxWidth: icon ? '42%' : label.length < 14 ? '66%' : '54%' }) }}>
      <Text numberOfLines={1} style={{ color: below ? '#fff' : Theme.secondaryText, fontSize: 17, flexShrink: 1 }}>{current}</Text>
      <Ionicons name="chevron-expand" size={17} color={below ? '#fff' : Theme.secondaryText} />
    </View>
  );
  return (
    <>
      <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`${label}, ${current}`}
        onPress={() => ref.current?.measureInWindow((x: number, y: number, width: number, height: number) => setAnchor({ x, y, width, height }))}
        style={({ pressed }) => ({ backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
        {below ? (
          <View style={{ paddingHorizontal: 18, paddingVertical: 13, gap: 7 }}><Text style={rowText}>{label}</Text><View style={{ paddingLeft: 10 }}>{choice}</View></View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 18, paddingVertical: 9 }}>
            {icon && !('image' in icon) ? <View style={{ width: 34, marginRight: 12, alignItems: 'center' }}>{'ion' in icon ? <Ionicons name={icon.ion} size={24} color="#fff" /> : <MaterialCommunityIcons name={icon.mci} size={26} color="#fff" />}</View> : null}
            <Text style={[rowText, { flex: 1, paddingRight: 10 }]}>{label}</Text>{choice}
          </View>
        )}
      </Pressable>
      {last ? null : <Line />}
      <GlassMenu anchor={anchor} onClose={() => setAnchor(undefined)} align={below ? 'left' : 'right'} width={234} selected={value} options={options.map((o) => ({ value: o.value as string, label: o.label, disabled: o.disabled }))} onSelect={(v) => onChange(v as T)} />
    </>
  );
}

/** Rij met min en plus. */
export function StepperRow({ label, text, onMinus, onPlus, last, disabled }: { label: string; text: string; onMinus?(): void; onPlus?(): void; last?: boolean; disabled?: boolean }) {
  const button = (name: 'remove' | 'add', press: (() => void) | undefined, what: string) => (
    <Pressable disabled={!press || disabled} onPress={() => { Haptics.selectionAsync().catch(() => {}); press?.(); }} accessibilityLabel={`${label} ${what}`} hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => ({ width: 44, height: 32, alignItems: 'center', justifyContent: 'center', opacity: !press ? 0.3 : 1, backgroundColor: pressed ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
      <Ionicons name={name} size={19} color="#fff" />
    </Pressable>
  );
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 18, paddingVertical: 9, opacity: disabled ? 0.4 : 1 }}>
        <RowLabel label={label} />
        <Text style={{ color: Theme.secondaryText, fontSize: 17, marginRight: 10, fontVariant: ['tabular-nums'] }}>{text}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' }}>
          {button('remove', onMinus, 'verlagen')}
          <View style={{ width: StyleSheet.hairlineWidth, height: 18, backgroundColor: 'rgba(255,255,255,0.35)' }} />
          {button('add', onPlus, 'verhogen')}
        </View>
      </View>
      {last ? null : <Line />}
    </>
  );
}

/** Alleen informatie: naam, uitleg en een waarde rechts. */
export function InfoRow({ label, subtitle, value, last }: { label: string; subtitle?: string; value: string; last?: boolean }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 18, paddingVertical: 10 }}>
        <RowLabel label={label} subtitle={subtitle} />
        <Text style={{ color: Theme.secondaryText, fontSize: 17, fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
      {last ? null : <Line />}
    </>
  );
}
