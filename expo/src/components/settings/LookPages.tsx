import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, AppState, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { DragRow } from '@/components/DragRow';
import { openSettingsPage, PickerRow, SettingsCard, SettingsHeading, SettingsRow, SwitchRow } from '@/components/settingsUI';
import { channelCleaner, cleanCategories, loadHints, readyHints } from '@/lib/cleanNames';
import type { LibrarySnapshot, MediaCategory } from '@/lib/types';
import { getPrefs, type Prefs, setPrefs, type TabID, TABS_DEFAULT, usePrefs } from '@/lib/prefs';
import { ALL_TABS, TAB_ITEMS } from '@/lib/tabs';
import { resolve } from '@/lib/tmdb';
import type { PosterItem } from '@/lib/types';
import { PosterCard } from '@/components/ui';
import { posterFromMovie, posterFromSeries } from '@/lib/utils';
import { useLibrary, useSettings } from '@/state/AppState';
import { Segments } from '@/components/SetupStep';
import { BigButton } from './LinkedService';

const set = <K extends keyof Prefs>(key: K) => (value: Prefs[K]) => setPrefs({ [key]: value });
const PREVIEW_GAP = 10;
/** Een paar posters uit je eigen bibliotheek, precies zoals ze op Films staan: ze veranderen mee met de keuzes eronder. */
function PosterPreview() {
  const { movies, series } = useLibrary();
  const [width, setWidth] = useState(0);
  const count = width > 520 ? 6 : 4;
  const own = useMemo(() => {
    const found: PosterItem[] = [];
    for (const m of movies) { if (found.length >= 6) break; if (m.posterURL || m.tmdbID) found.push(posterFromMovie(m)); }
    for (const x of series) { if (found.length >= 6) break; if (x.posterURL || x.tmdbID) found.push(posterFromSeries(x)); }
    return found;
  }, [movies, series]);
  // Voor het cijfer van TMDB zijn de gegevens van de titel nodig; tot die er zijn staan de posters er al
  const [full, setFull] = useState<PosterItem[]>();
  useEffect(() => {
    let alive = true;
    Promise.all(own.map(async (p) => {
      const { movie, series: show } = p.subject;
      const x = movie ?? show;
      const tmdb = x && await resolve(x.tmdbID, x.title, x.year, movie ? 'movie' : 'series');
      return !tmdb ? p : movie ? posterFromMovie(movie, tmdb) : show ? posterFromSeries(show, tmdb) : p;
    })).then((list) => { if (alive) setFull(list); }).catch(() => {});
    return () => { alive = false; };
  }, [own]);
  const items = full?.length === own.length ? full : own;
  if (items.length < 4) return null;
  return (
    <SettingsCard title="Live preview">
      <View pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', gap: PREVIEW_GAP, padding: 14, minHeight: 130 }}>
        {width ? items.slice(0, count).map((x) => <PosterCard key={x.id} item={x} width={(width - 28 - PREVIEW_GAP * (count - 1)) / count} />) : null}
      </View>
    </SettingsCard>
  );
}

/** De balk zoals hij nu is ingedeeld, met de pagina waarmee de app opent opgelicht. */
function TabPreview({ tabs, start }: { tabs: TabID[]; start: TabID }) {
  return (
    <View accessible accessibilityLabel={`Tab bar: ${tabs.map((t) => TAB_ITEMS[t].label).join(', ')}, Instellingen`} style={{ flexDirection: 'row', margin: 14, padding: 4, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.1)' }}>
      {[...tabs.map((t) => ({ key: t as string, label: TAB_ITEMS[t].label })), { key: 'settings', label: 'Instellingen' }].map((t) => (
        <View key={t.key} style={{ flexGrow: 1, height: 38, borderRadius: 19, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.key === start ? 'rgba(0,0,0,0.42)' : 'transparent' }}>
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: tabs.length > 3 ? 11.5 : 13.5, fontWeight: '600' }}>{t.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function LookPage() {
  const prefs = usePrefs();
  const settings = useSettings();
  const start = prefs.tabs.includes(prefs.startPage) ? prefs.startPage : prefs.tabs[0];
  return (
    <>
      <PosterPreview />
      <SettingsCard title="Posters">
        <SwitchRow icon={{ ion: 'text-outline' }} label="Titel onder poster" value={settings.showPosterTitles} onChange={settings.setShowPosterTitles} />
        <PickerRow icon={{ ion: 'star-outline' }} label="Rating" value={prefs.posterScore} onChange={set('posterScore')} last options={[{ value: 'none', label: 'Geen' }, { value: 'imdb', label: 'IMDb' }, { value: 'tmdb', label: 'TMDB' }, { value: 'rt', label: 'Rotten Tomatoes' }]} />
      </SettingsCard>
      <SettingsCard title="Tab bar">
        <TabPreview tabs={prefs.tabs} start={start} />
        <SettingsRow icon={{ ion: 'reorder-three-outline' }} label="Tabs en volgorde" onPress={() => openSettingsPage('tabbalk')} />
        <PickerRow icon={{ ion: 'home-outline' }} label="Startscherm" value={start} onChange={set('startPage')} last options={prefs.tabs.map((t) => ({ value: t, label: TAB_ITEMS[t].label }))} />
      </SettingsCard>
      <SettingsCard title="Interface">
        <SettingsRow icon={{ mci: 'layers-outline' }} label="Theme" value="Frosted glass" onPress={() => openSettingsPage('thema')} />
        <PickerRow icon={{ ion: 'language-outline' }} label="App-taal" value="nl" options={[{ value: 'nl', label: 'Nederlands' }]} onChange={() => {}} />
        <PickerRow icon={{ ion: 'time-outline' }} label="Time format" value={prefs.clock} onChange={set('clock')} last options={[{ value: '24', label: '24-uurs (13:00)' }, { value: '12', label: '12-uurs (1:00 pm)' }]} />
      </SettingsCard>
    </>
  );
}

/** Streepjes en strepen: die werken wel, maar staan niet als knop onder Verborgen. */
const isLine = (label: string) => /^[-_|=~¦‖｜≡≣☰☱-☷Ξ三\u2010-\u2015\u2212\u2500-\u257F\u2758-\u275A\uFE0E\uFE0F\s]+$/u.test(label);
/** Eén los teken, zoals ★ of #: iets groter, anders valt het weg. */
const isSign = (label: string) => /^[^\p{L}\p{N}\s]$/u.test(label);

const Pill = ({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress(): void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={on ? `${label} weer tonen` : `${label} verbergen${count ? `, ${count} keer gevonden` : ''}`}
    style={({ pressed }) => ({ height: 38, borderRadius: 19, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? '#fff' : 'rgba(255,255,255,0.13)', opacity: pressed ? 0.6 : 1 })}>
    {on ? null : <Ionicons name="add" size={17} color="#fff" style={{ marginLeft: -3 }} />}
    <Text style={{ color: on ? '#111' : '#fff', fontSize: isSign(label) ? 20 : 15.5, lineHeight: 24, fontWeight: isSign(label) ? '700' : '600' }}>{label}</Text>
    {on ? <Ionicons name="close" size={16} color="#111" style={{ marginRight: -3 }} /> : <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13 }}>{count}</Text>}
  </Pressable>
);
const pills = { flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 12 } as const;

/** Twee namen die het verschil goed laten zien: liefst waar het meeste verdwijnt. */
function examples(list: { from: string; to: string }[]): { from: string; to: string }[] {
  const found: { from: string; to: string }[] = [];
  for (const x of list) {
    if (x.from === x.to || x.from.length > 34 || found.some((f) => f.to === x.to)) continue;
    found.push(x);
    found.sort((a, b) => (b.from.length - b.to.length) - (a.from.length - a.to.length));
    found.length = Math.min(found.length, 2);
  }
  return found;
}

type LabelTab = 'channels' | 'folders';
const labelNames = (snapshot: LibrarySnapshot, tab: LabelTab) => () => (tab === 'folders' ? snapshot.categories : snapshot.channels).map((x) => x.raw ?? x.name);
/** Alvast rekenen als Uiterlijk opengaat, dan staan de suggesties klaar. */
export function usePreparedHints() {
  const { snapshot, contentKey } = useLibrary();
  useEffect(() => {
    const t = setTimeout(() => { loadHints(`folders|${contentKey}`, labelNames(snapshot, 'folders'), false); loadHints(`channels|${contentKey}`, labelNames(snapshot, 'channels'), true); }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey]);
}

/** Teksten zoals HD en 4K uit namen halen (ontwerp A1): apart voor zenders en voor mappen, met suggesties uit de playlist. */
export function LabelsPage() {
  const { snapshot, contentKey } = useLibrary();
  const [tab, setTab] = useState<LabelTab>('channels');
  const folders = tab === 'folders';
  // Op deze pagina verandert alles meteen; de rest van de app volgt als je even niet tikt of teruggaat
  const [chosen, setChosen] = useState(() => ({ channels: getPrefs().hiddenLabels, folders: getPrefs().hiddenFolderLabels }));
  const labels = chosen[tab];
  const visible = labels.filter((l) => !isLine(l));
  const waiting = useRef<{ timer?: ReturnType<typeof setTimeout>; value?: typeof chosen }>({}).current;
  const commit = () => {
    clearTimeout(waiting.timer);
    if (waiting.value) setPrefs({ hiddenLabels: waiting.value.channels, hiddenFolderLabels: waiting.value.folders });
    waiting.value = undefined;
  };
  const save = (next: string[]) => {
    const value = { ...chosen, [tab]: next };
    setChosen(value);
    waiting.value = value;
    clearTimeout(waiting.timer);
    waiting.timer = setTimeout(commit, 1200);
  };
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state !== 'active') commit(); });
    return () => { sub.remove(); commit(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Voorbeeld uit een greep van de namen, los van de rest van de app
  const sample = useMemo(() => {
    if (folders) return [...snapshot.categories].sort((a, b) => Number(b.kind === 'live') - Number(a.kind === 'live')).slice(0, 400);
    const step = Math.max(1, Math.floor(snapshot.channels.length / 600));
    return snapshot.channels.filter((_, i) => i % step === 0).slice(0, 600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folders, contentKey]);
  const shown = useMemo(() => {
    if (!labels.length) return [];
    if (folders) return examples(cleanCategories(sample.map((x) => ({ ...(x as MediaCategory), name: x.raw ?? x.name })), labels).map((x) => ({ from: x.raw ?? x.name, to: x.name })));
    const clean = channelCleaner(labels);
    return examples(sample.map((x) => { const from = x.raw ?? x.name; return { from, to: clean(from) }; }));
  }, [sample, labels, folders]);
  const hintKey = `${tab}|${contentKey}`;
  const [, redraw] = useState(0);
  const hints = readyHints(hintKey);
  useEffect(() => {
    if (readyHints(hintKey)) return;
    let alive = true;
    // Eerst de pagina laten openschuiven, dan pas zoeken
    const t = setTimeout(() => { loadHints(hintKey, labelNames(snapshot, tab), tab === 'channels').then(() => { if (alive) redraw((n) => n + 1); }); }, 350);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintKey]);
  const free = (hints ?? []).filter((h) => !labels.some((l) => l.toLowerCase() === h.label.toLowerCase())).slice(0, 200);
  const addOwn = () => Alert.prompt('Eigen tekst toevoegen', `Deze tekst verdwijnt uit de namen van ${folders ? 'mappen' : 'zenders'}.`, [
    { text: 'Annuleren', style: 'cancel' },
    { text: 'Toevoegen', onPress: (text?: string) => {
      const label = text?.trim();
      if (label && !labels.some((l) => l.toLowerCase() === label.toLowerCase())) save([label, ...labels]);
    } },
  ], 'plain-text', '', undefined, { userInterfaceStyle: 'dark' });
  return (
    <>
      <Segments value={tab} options={[{ value: 'channels', label: 'Zenders' }, { value: 'folders', label: 'Mappen' }]} onChange={setTab} />
      {shown.length ? (
        <SettingsCard title="Voorbeeld">
          <View style={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 14, gap: 12 }}>
            {shown.map((x) => (
              <View key={x.from} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text numberOfLines={1} style={{ flex: 1, color: 'rgba(255,255,255,0.5)', fontSize: 16 }}>{x.from}</Text>
                <Ionicons name="arrow-forward" size={15} color="rgba(255,255,255,0.35)" />
                <Text numberOfLines={1} style={{ maxWidth: '46%', color: '#fff', fontSize: 16 }}>{x.to}</Text>
              </View>
            ))}
          </View>
        </SettingsCard>
      ) : null}
      <SettingsCard title="Verborgen">
        <View style={pills}>
          {visible.map((l) => <Pill key={l} label={l} on onPress={() => save(labels.filter((x) => x !== l))} />)}
          {visible.length ? null : <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 16 }}>{labels.length ? 'Alleen streepjes' : 'Niets verborgen'}</Text>}
        </View>
      </SettingsCard>
      {!hints ? (
        <SettingsCard title={folders ? 'Gevonden in je mappen' : 'Gevonden in je zenders'}><Loader style={{ marginVertical: 14 }} /></SettingsCard>
      ) : free.length ? (
        <SettingsCard title={folders ? 'Gevonden in je mappen' : 'Gevonden in je zenders'}>
          <View style={pills}>{free.map((h) => <Pill key={h.label} label={h.label} count={h.count} on={false} onPress={() => save([...labels, h.label])} />)}</View>
        </SettingsCard>
      ) : null}
      <BigButton icon="add" light label="Eigen tekst toevoegen" onPress={addOwn} />
      {labels.length ? <BigButton label="Alles weer tonen" onPress={() => save([])} /> : null}
    </>
  );
}

export function ThemePage() {
  return (
    <SettingsCard>
      <SettingsRow label="Frosted glass (dynamisch)" chevron={false} last right={<Ionicons name="checkmark" size={22} color="#fff" />} />
    </SettingsCard>
  );
}

const box = { borderRadius: 28, padding: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' } as const;

/** Onderdeel onder de balk: sleep het de balk in, of tik om het achteraan te zetten. */
function TabChip({ tab, onMove, onDrop, onTap }: { tab: TabID; /** Midden van de knop, in het venster */ onMove(x: number, y: number): void; onDrop(): void; onTap(): void }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const at = useRef(new Animated.ValueXY()).current;
  const middle = useRef<{ x: number; y: number }>(undefined);
  const [active, setActive] = useState(false);
  const latest = useRef({ onMove, onDrop, onTap });
  latest.current = { onMove, onDrop, onTap };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      middle.current = undefined;
      box.current?.measureInWindow((x, y, w, h) => { middle.current = { x: x + w / 2, y: y + h / 2 }; });
      setActive(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    },
    onPanResponderMove: (_, g) => {
      at.setValue({ x: g.dx, y: g.dy });
      if (middle.current) latest.current.onMove(middle.current.x + g.dx, middle.current.y + g.dy);
    },
    onPanResponderRelease: (_, g) => {
      setActive(false);
      if (Math.hypot(g.dx, g.dy) < 8) { at.setValue({ x: 0, y: 0 }); latest.current.onTap(); return; }
      Animated.spring(at, { toValue: { x: 0, y: 0 }, useNativeDriver: false, speed: 20, bounciness: 4 }).start();
      latest.current.onDrop();
    },
    onPanResponderTerminate: () => {
      setActive(false);
      Animated.spring(at, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
      latest.current.onMove(-1000, -1000);
    },
  })).current;
  return (
    // De buitenste laag blijft liggen, zodat de plek klopt als je hem opnieuw vastpakt
    <View ref={box} collapsable={false} style={{ zIndex: active ? 2 : 0 }}>
      <Animated.View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel={`${TAB_ITEMS[tab].label} aan de balk toevoegen`} onAccessibilityTap={onTap}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 9, height: 42, borderRadius: 21, paddingHorizontal: 16, backgroundColor: active ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.12)', transform: [...at.getTranslateTransform(), { scale: active ? 1.08 : 1 }] }}>
        <Ionicons name={TAB_ITEMS[tab].icon as 'home'} size={18} color="#fff" />
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{TAB_ITEMS[tab].label}</Text>
      </Animated.View>
    </View>
  );
}

export function TabsPage() {
  const { tabs } = usePrefs();
  const { width } = useWindowDimensions();
  const rest = ALL_TABS.filter((t) => t !== 'index' && !tabs.includes(t));
  /** Plek in de balk waar je een onderdeel boven houdt */
  const [gap, setGap] = useState<number>();
  const bar = useRef<ComponentRef<typeof View>>(null);
  const dragging = useRef(false);
  const sizeFor = (count: number) => Math.min(84, (Math.min(width, 720) - 32 - 24 - 12) / (count + 1));
  const size = sizeFor(tabs.length + (gap === undefined ? 0 : 1));
  const hover = (x: number, y: number) => { dragging.current = true; bar.current?.measureInWindow((bx, by, bw, bh) => {
    if (!dragging.current) return;
    // Zo breed is een vak als het nieuwe onderdeel erbij staat
    const slot = sizeFor(tabs.length + 1);
    const left = bx + bw / 2 - (slot * (tabs.length + 2)) / 2;
    const over = y > by - 45 && y < by + bh + 12;
    const next = over ? Math.max(0, Math.min(tabs.length, Math.floor((x - left) / slot))) : undefined;
    if (next !== gap) { if (next !== undefined) Haptics.selectionAsync().catch(() => {}); setGap(next); }
  }); };
  const add = (t: TabID, index: number) => { dragging.current = false; setGap(undefined); setPrefs({ tabs: [...tabs.slice(0, index), t, ...tabs.slice(index)] }); };
  const item = (t: { label: string; icon: string }, dimmed?: boolean) => (
    <View style={{ alignItems: 'center', gap: 4, opacity: dimmed ? 0.4 : 1 }}>
      <Ionicons name={t.icon as 'home'} size={23} color="#fff" />
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 10.5, fontWeight: '600' }}>{t.label}</Text>
    </View>
  );
  const remove = (id: string) => {
    if (tabs.length < 2) { Alert.alert('Minstens één onderdeel', 'Naast Instellingen moet er een onderdeel in de balk blijven.'); return; }
    setPrefs({ tabs: tabs.filter((t) => t !== id) });
  };
  return (
    <>
      <View>
        <SettingsHeading title="Tab bar" />
        <View style={box}>
          <View ref={bar} collapsable={false} style={{ alignSelf: 'center', flexDirection: 'row', borderRadius: 32, paddingHorizontal: 6, backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' }}>
            <DragRow key={tabs.length} ids={tabs} size={size} height={62} gap={gap} onChange={(ids) => setPrefs({ tabs: ids as TabID[] })} onRemove={remove} render={(id) => item(TAB_ITEMS[id as TabID])} />
            <View style={{ width: size, height: 62, alignItems: 'center', justifyContent: 'center' }}>{item({ label: 'Instellingen', icon: 'settings-sharp' }, true)}</View>
          </View>
        </View>
      </View>
      <View>
        <SettingsHeading title="Niet in de balk" />
        <View style={[box, { flexDirection: 'row', flexWrap: 'wrap', gap: 10, minHeight: 66 }]}>
          {rest.map((t) => (
            <TabChip key={t} tab={t} onMove={hover} onDrop={() => { if (gap !== undefined) add(t, gap); dragging.current = false; }} onTap={() => add(t, tabs.length)} />
          ))}
          {rest.length ? null : <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 15, padding: 10 }}>Alles staat in de balk.</Text>}
        </View>
        <Text style={{ color: 'rgba(255,255,255,0.58)', fontSize: 14, paddingHorizontal: 20, marginTop: 10 }}>Sleep onderdelen in, uit of binnen de balk.</Text>
      </View>
      <BigButton label="Standaard herstellen" onPress={() => setPrefs({ tabs: TABS_DEFAULT, startPage: 'films' })} />
    </>
  );
}
