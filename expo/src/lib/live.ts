import AsyncStorage from '@/lib/store';
import { useMemo, useSyncExternalStore } from 'react';
import { getPrefs, type Prefs, setPrefs, usePref } from './prefs';
import type { Channel, LibrarySnapshot, MediaCategory, MediaKind, Playlist } from './types';

/** Weergave en recent bekeken zenders van Live, en de mappen van Live, Films en Series. Elk profiel heeft eigen gegevens. */
export type LiveView = 'list' | 'grid' | 'guide';

interface FolderPref { name?: string; hidden?: boolean }

export interface LiveState {
  view: LiveView;
  /** Eigen naam / verborgen, per vaste mapsleutel */
  folders: Record<string, FolderPref>;
  /** Eigen volgorde van mapsleutels, per playlist */
  order: Record<string, string[]>;
  /** Laatst bekeken zenders, nieuwste eerst */
  recent: string[];
  /** Eigen naam van een zender, per vaste zendersleutel */
  channelNames: Record<string, string>;
  /** Map (of vast onderdeel) die je het laatst open had */
  folder?: string;
}

interface LiveFolder {
  key: string;
  name: string;
  /** Naam zoals de playlist hem geeft */
  original: string;
  hidden: boolean;
  channels: Channel[];
}
export interface LiveGroup { playlistID: string; name: string; folders: LiveFolder[] }

const EMPTY: LiveState = { view: 'list', folders: {}, order: {}, recent: [], channelNames: {} };
const MAX_RECENT = 50;
const MAX_ADDED = 100;

const storageKey = (id: string) => (id === 'default' ? 'watchtivo.live' : `watchtivo.live.${id}`);
let profile = 'default';
let state = EMPTY;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setLiveProfile(id: string) {
  if (id === profile && loading) return;
  profile = id;
  state = EMPTY;
  loading = AsyncStorage.getItem(storageKey(id))
    .then((raw) => { if (raw && profile === id) state = { ...EMPTY, ...(JSON.parse(raw) as Partial<LiveState>) }; })
    .catch(() => {})
    .then(() => { if (profile === id) emit(); });
}

/** Wijzigt pas nadat de bewaarde gegevens zijn gelezen, zodat er niets wordt overschreven. */
async function update(change: (s: LiveState) => LiveState) {
  const id = profile;
  if (!loading) setLiveProfile(id);
  await loading;
  if (profile !== id) return;
  state = change(state);
  emit();
  AsyncStorage.setItem(storageKey(id), JSON.stringify(state)).catch(() => {});
}

// MARK: Mappen met dezelfde naam
/**
 * Staat "Netflix" twee keer in dezelfde playlist, dan is dat in de app één map. De eerste geeft de sleutel;
 * hier staat welke er nog meer bij horen, zodat verbergen en hernoemen voor allemaal geldt.
 */
const members = new Map<string, string[]>();
const sameName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
function joinSame<T extends { key: string; name: string; hidden: boolean }>(list: T[], join: (all: T[]) => T): T[] {
  const byName = new Map<string, T[]>();
  for (const f of list) {
    const same = byName.get(sameName(f.name));
    if (same) same.push(f); else byName.set(sameName(f.name), [f]);
  }
  return [...byName.values()].map((all) => {
    if (all.length < 2) { members.delete(all[0].key); return all[0]; }
    members.set(all[0].key, all.map((f) => f.key));
    // Verborgen delen tellen niet mee, tenzij de hele map verborgen is
    const shown = all.filter((f) => !f.hidden);
    return { ...join(shown.length ? shown : all), key: all[0].key, name: all[0].name, hidden: !shown.length };
  });
}
/** Categorienummers van een map, met die van mappen met dezelfde naam erbij. */
export function folderCategories(key: string, categories: MediaCategory[], folders: LiveState['folders']): { name?: string; ids: string[] } {
  const own = categories.find((c) => c.key === key);
  if (!own) return { ids: [] };
  const name = folders[key]?.name ?? own.name;
  return { name, ids: categories.filter((c) => c.key === key || (c.kind === own.kind && c.playlistID === own.playlistID && sameName((c.key && folders[c.key]?.name) || c.name) === sameName(name))).map((c) => c.id) };
}

const patchFolder = (key: string, patch: FolderPref) => update((s) => {
  const folders = { ...s.folders };
  for (const k of members.get(key) ?? [key]) folders[k] = { ...folders[k], ...patch };
  return { ...s, folders };
});

export const setLiveView = (view: LiveView) => update((s) => ({ ...s, view }));
export const setLiveFolder = (folder: string) => update((s) => ({ ...s, folder }));
export const renameFolder = (key: string, name: string | undefined) => patchFolder(key, { name: name?.trim() || undefined });
export const setFolderHidden = (key: string, hidden: boolean) => patchFolder(key, { hidden: hidden || undefined });
/** Zelf een volgorde maken zet de sortering van de mappen weer op handmatig. */
export const setFolderOrder = (playlistID: string, keys: string[]) => {
  if (!/:(movie|series)$/.test(playlistID) && getPrefs().channelFolderSort !== 'manual') setPrefs({ channelFolderSort: 'manual' });
  return update((s) => ({ ...s, order: { ...s.order, [playlistID]: keys } }));
};
/** Veel mappen in één keer tonen of verbergen. */
export const setFoldersHidden = (changes: Record<string, boolean>) => update((s) => {
  const folders = { ...s.folders };
  for (const [key, hidden] of Object.entries(changes)) for (const k of members.get(key) ?? [key]) folders[k] = { ...folders[k], hidden: hidden || undefined };
  return { ...s, folders };
});
/** Sleutel voor de volgorde: live gebruikt alleen de playlist, films en series krijgen hun soort erbij. */
export const orderKey = (playlistID: string, kind: MediaKind) => (kind === 'live' ? playlistID : `${playlistID}:${kind}`);
/** Zonder naam komt de naam uit de playlist terug. */
export const renameChannel = (key: string, name?: string) => update((s) => {
  const channelNames = { ...s.channelNames };
  if (name) channelNames[key] = name; else delete channelNames[key];
  return { ...s, channelNames };
});
export const useChannelNames = () => useLiveState().channelNames;

export const addRecentChannel = (key: string) => update((s) => ({ ...s, recent: [key, ...s.recent.filter((k) => k !== key)].slice(0, MAX_RECENT) }));
export const deleteLiveProfile = (id: string) => { AsyncStorage.removeItem(storageKey(id)).catch(() => {}); };

export function useLiveState(): LiveState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
}

/** Eigen volgorde toepassen; nieuwe mappen komen achter de map waar ze in de playlist na staan. */
function applyOrder(source: string[], order: string[] | undefined): string[] {
  if (!order?.length) return source;
  const known = new Set(source);
  const out = order.filter((k) => known.has(k));
  const placed = new Set(out);
  source.forEach((k, i) => {
    if (placed.has(k)) return;
    out.splice(i ? out.indexOf(source[i - 1]) + 1 : 0, 0, k);
    placed.add(k);
  });
  return out;
}

const collator = new Intl.Collator('nl', { numeric: true, sensitivity: 'base' });
const byName = (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);
type FolderSort = Prefs['channelFolderSort'];
const sortFolders = <T extends { name: string }>(list: T[], sort: FolderSort) => (sort === 'manual' || sort === 'default' ? list : [...list].sort(sort === 'az' ? byName : (a, b) => byName(b, a)));

/** Zenders in de gekozen volgorde (Instellingen → Live tv). Overal hetzelfde: lijst, grid, tv-gids en zappen. */
function sortChannels(list: Channel[], sort: Prefs['channelSort']): Channel[] {
  if (sort === 'manual') return list;
  if (sort === 'number') return [...list].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9));
  return [...list].sort(sort === 'az' ? byName : (a, b) => byName(b, a));
}

export function favoriteChannels(groups: LiveGroup[], favorites: ReadonlySet<string>, sort: Prefs['channelFavSort']): Channel[] {
  const list = visibleChannels(groups).filter((c) => favorites.has(c.id));
  if (sort === 'az') return list.sort(byName);
  if (sort === 'added') { const at = new Map([...favorites].map((id, i) => [id, i])); return list.sort((a, b) => at.get(b.id)! - at.get(a.id)!); }
  return list;
}

function buildGroups(snapshot: LibrarySnapshot, playlists: Playlist[], s: Pick<LiveState, 'folders' | 'order'>): LiveGroup[] {
  if (!playlists.length) return [];
  const byCategory = new Map<string, Channel[]>();
  const live = new Map(snapshot.categories.filter((c) => c.kind === 'live').map((c) => [c.id, c]));
  for (const c of snapshot.channels) {
    const id = c.categoryID && live.has(c.categoryID) ? c.categoryID : `none|${c.playlistID}`;
    const list = byCategory.get(id);
    if (list) list.push(c); else byCategory.set(id, [c]);
    for (const other of c.alsoIn ?? []) {
      if (other === id || !live.has(other)) continue;
      const more = byCategory.get(other);
      if (more) more.push(c); else byCategory.set(other, [c]);
    }
  }
  const groups: LiveGroup[] = [];
  for (const p of playlists) {
    if (p.enabled === false || p.showLive === false) continue;
    const found = new Map<string, LiveFolder>();
    const add = (key: string, original: string, channels: Channel[] | undefined) => {
      if (!channels?.length || found.has(key)) return;
      const pref = s.folders[key];
      found.set(key, { key, original, name: pref?.name ?? original, hidden: !!pref?.hidden, channels });
    };
    for (const c of live.values()) if (c.playlistID === p.id && c.key) add(c.key, c.name, byCategory.get(c.id));
    add(`${p.id}|none`, 'Overig', byCategory.get(`none|${p.id}`));
    const joined = new Map(joinSame([...found.values()], (all) => ({ ...all[0], channels: [...new Set(all.flatMap((f) => f.channels))] })).map((f) => [f.key, f]));
    groups.push({ playlistID: p.id, name: p.name, folders: applyOrder([...joined.keys()], s.order[p.id]).map((k) => joined.get(k)!) });
  }
  return groups;
}

/** Laatste uitkomst: Live en de speler vragen precies hetzelfde. Zo hoeft een zender openen niet te wachten op het uitzoeken van alle mappen. */
let made: { from: unknown[]; groups: LiveGroup[] } | undefined;
export function useLiveGroups(snapshot: LibrarySnapshot, playlists: Playlist[]): LiveGroup[] {
  const { folders, order } = useLiveState();
  const sort = usePref('channelFolderSort');
  const channelSort = usePref('channelSort');
  return useMemo(() => {
    const from = [snapshot, playlists, folders, order, sort, channelSort];
    if (made && made.from.every((x, i) => x === from[i])) return made.groups;
    const groups = buildGroups(snapshot, playlists, { folders, order: sort === 'default' ? {} : order }).map((g) => ({ ...g, folders: sortFolders(g.folders, sort).map((f) => ({ ...f, channels: sortChannels(f.channels, channelSort) })) }));
    if (playlists.length) made = { from, groups };
    return groups;
  }, [snapshot, playlists, folders, order, sort, channelSort]);
}

/** Alle zenders uit mappen die niet verborgen zijn. */
export const visibleChannels = (groups: LiveGroup[]) => [...new Set(groups.flatMap((g) => g.folders.filter((f) => !f.hidden).flatMap((f) => f.channels)))];

/** Voor 'Alle zenders': als één lijst in de gekozen volgorde, dus niet per map. */
export const allChannels = (groups: LiveGroup[], sort: Prefs['channelSort']) => sortChannels(visibleChannels(groups), sort);

export function recentlyWatched(channels: Channel[], recent: string[]): Channel[] {
  const byKey = new Map(channels.map((c) => [c.key, c]));
  return recent.map((k) => byKey.get(k)).filter((c): c is Channel => !!c);
}

export const recentlyAdded = (channels: Channel[]) =>
  channels.filter((c) => c.added).sort((a, b) => (b.added ?? 0) - (a.added ?? 0)).slice(0, MAX_ADDED);

/**
 * Sommige playlists (M3U) vermelden niet wanneer een zender is toegevoegd. Dan vergelijken we
 * met de vorige keer. Lijkt meer dan de helft nieuw, dan zijn alleen de adressen veranderd.
 */
export function* stampNewChannels(next: LibrarySnapshot, previous: LibrarySnapshot | undefined): Generator<void, void> {
  if (!previous) return;
  for (const [list, before] of [[next.channels, previous.channels], [next.movies, previous.movies], [next.series, previous.series]] as [{ id: string; added?: number }[], { id: string; added?: number }[]][]) {
    if (!before.length || list.every((x) => x.added)) continue;
    const old = new Map<string, number | undefined>();
    for (let i = 0; i < before.length; i++) { old.set(before[i].id, before[i].added); if (i % 300 === 299) yield; }
    const plausible = list.filter((x) => !old.has(x.id)).length <= list.length / 2;
    yield;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (!x.added) x.added = old.has(x.id) ? old.get(x.id) : plausible ? next.loadedAt : undefined;
      if (i % 300 === 299) yield;
    }
  }
}

// MARK: Mappen van elk soort (voor het menu bij Films en Series, en Inhoud bewerken)

export interface MediaFolder { key: string; name: string; original: string; hidden: boolean; count: number; categoryID?: string }
export interface MediaGroup { playlistID: string; name: string; folders: MediaFolder[] }

/** counts: aantal titels per mapsleutel, ook van verborgen mappen. Lege mappen worden overgeslagen. */
function buildMediaGroups(kind: MediaKind, categories: MediaCategory[], counts: Map<string, number>, playlists: Playlist[], s: Pick<LiveState, 'folders' | 'order'>): MediaGroup[] {
  const groups: MediaGroup[] = [];
  for (const p of playlists) {
    if (p.enabled === false || (kind === 'live' ? p.showLive : p.showVOD) === false) continue;
    const found = new Map<string, MediaFolder>();
    const add = (key: string, original: string, categoryID?: string) => {
      const count = counts.get(key);
      if (!count || found.has(key)) return;
      const pref = s.folders[key];
      found.set(key, { key, original, name: pref?.name ?? original, hidden: !!pref?.hidden, count, categoryID });
    };
    for (const c of categories) if (c.kind === kind && c.playlistID === p.id && c.key) add(c.key, c.name, c.id);
    if (kind === 'live') add(`${p.id}|none`, 'Overig');
    const joined = new Map(joinSame([...found.values()], (all) => ({ ...all[0], count: all.reduce((n, f) => n + f.count, 0) })).map((f) => [f.key, f]));
    if (joined.size) groups.push({ playlistID: p.id, name: p.name, folders: applyOrder([...joined.keys()], s.order[orderKey(p.id, kind)]).map((k) => joined.get(k)!) });
  }
  return groups;
}

export function useMediaGroups(kind: MediaKind, library: { snapshot: LibrarySnapshot; folderCounts: Map<string, number>; playlists: Playlist[] }): MediaGroup[] {
  const { folders, order } = useLiveState();
  const { snapshot, folderCounts, playlists } = library;
  const live = usePref('channelFolderSort');
  // Films en series: altijd je eigen volgorde uit Inhoud bewerken
  const sort = kind === 'live' ? live : 'manual';
  return useMemo(() => buildMediaGroups(kind, snapshot.categories, folderCounts, playlists, { folders, order: sort === 'default' ? {} : order }).map((g) => ({ ...g, folders: sortFolders(g.folders, sort) })), [kind, snapshot, folderCounts, playlists, folders, order, sort]);
}

/** Verborgen mappen van films en series, als vaste tekst (verandert alleen als er echt iets wijzigt). */
export function useHiddenMedia(): string {
  const { folders } = useLiveState();
  return useMemo(() => Object.keys(folders).filter((k) => folders[k].hidden && /\|(movie|series)-/.test(k)).sort().join('\n'), [folders]);
}
