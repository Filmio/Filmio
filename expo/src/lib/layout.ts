import AsyncStorage from '@/lib/store';
import { useEffect, useState } from 'react';
import { GENRE_ROWS } from './discover';

/** Welke rijen er op de Films- en Seriespagina staan (via de knop "Bewerken"). */
export type FixedRowID = 'continue' | 'services' | 'newEpisodes' | 'trending' | 'because' | 'recentMovies' | 'recentSeries' | 'favorites' | 'surprise' | 'topRated' | 'short' | 'collections' | 'downloads';

/** only: rij bestaat alleen op pagina's met dat soort titels. */
export const FIXED_ROWS: { id: FixedRowID; title: string; icon: string; only?: 'movie' | 'series' }[] = [
  { id: 'continue', title: 'Verder kijken', icon: 'play-circle-outline' },
  { id: 'services', title: 'Streamingdiensten', icon: 'apps-outline' },
  { id: 'newEpisodes', title: 'Nieuwe afleveringen', icon: 'sparkles-outline', only: 'series' },
  { id: 'trending', title: 'Trending', icon: 'flame-outline' },
  { id: 'because', title: 'Omdat je keek', icon: 'bulb-outline' },
  { id: 'recentMovies', title: 'Recente films', icon: 'time-outline', only: 'movie' },
  { id: 'recentSeries', title: 'Recente series', icon: 'albums-outline', only: 'series' },
  { id: 'favorites', title: 'Favorieten', icon: 'heart-outline' },
  { id: 'surprise', title: 'Verras me', icon: 'dice-outline' },
  { id: 'topRated', title: 'Hoogst gewaardeerd', icon: 'star-outline' },
  { id: 'short', title: 'Korte films', icon: 'timer-outline', only: 'movie' },
  { id: 'collections', title: 'Filmreeksen', icon: 'layers-outline', only: 'movie' },
  { id: 'downloads', title: 'Downloads', icon: 'arrow-down-circle-outline' },
];

/** Deze rijen staan er vanaf het begin; de andere zet je zelf aan bij Bewerken */
const START_ROWS = ['continue', 'trending', 'recentMovies', 'recentSeries', 'favorites'];
export const rowOn = (layout: PageLayout | undefined, id: string) => layout?.fixed[id] ?? START_ROWS.includes(id);

export interface PageLayout {
  fixed: Record<string, boolean>;
  genres: Record<string, boolean>;
  /** Streamingdiensten die je hebt uitgezet (false); wat de app nieuw herkent, staat vanzelf aan */
  providers: Record<string, boolean>;
  /** 2 = diensten staan als tegels in één rij; daarvoor had elke dienst een eigen rij */
  v?: 2;
  /** Eigen volgorde per groep. Wat er niet in staat (nieuw in een update) komt achteraan. */
  order?: Partial<Record<LayoutGroup, string[]>>;
}
export type LayoutGroup = 'fixed' | 'genres' | 'providers';

/** Rijen in de volgorde van de gebruiker. Verder kijken staat altijd bovenaan; Streamingdiensten daaronder, tot je hem verschuift. */
export function inOrder<T>(list: T[], keyOf: (x: T) => string, order?: string[]): T[] {
  const at = new Map(order?.map((k, i) => [k, i]));
  const place = (x: T) => (keyOf(x) === 'continue' ? -1 : at.get(keyOf(x)) ?? (keyOf(x) === 'services' ? -0.5 : Number.MAX_SAFE_INTEGER));
  return [...list].sort((a, b) => place(a) - place(b) || 0);
}

const DEFAULT_GENRES = ['Actie', 'Komedie', 'Drama', 'Misdaad', 'Thriller', 'Animatie', 'Familie'];

/** Voor profiel dat nooit iets heeft gekozen en van vóór startLayouts is: die houden de rijen die ze al zagen. */
export const defaultLayout = (kind = 'movie'): PageLayout => ({
  fixed: Object.fromEntries(FIXED_ROWS.map((r) => [r.id, START_ROWS.includes(r.id)])),
  genres: Object.fromEntries(GENRE_ROWS.map((g) => [g.title, kind !== 'all' && DEFAULT_GENRES.includes(g.title)])),
  providers: {},
  v: 2,
});

/** Elk profiel heeft een eigen indeling; het eerste profiel ('default') gebruikt de bestaande sleutels. */
let profile = 'default';
const KEY = (kind: string) => (profile === 'default' ? `watchtivo.layout.${kind}` : `watchtivo.layout.${kind}.${profile}`);
const ck = (kind: string) => `${profile}|${kind}`;
const cacheStore: Record<string, PageLayout> = {};
const cache = new Proxy(cacheStore, {
  get: (t, kind: string) => t[ck(kind)],
  set: (t, kind: string, v: PageLayout) => { t[ck(kind)] = v; return true; },
});
const listeners = new Set<() => void>();

export function setLayoutProfile(id: string) {
  if (id === profile) return;
  profile = id;
  listeners.forEach((l) => l());
}

const introKey = (id: string) => `watchtivo.layoutIntro.${id}`;
/** Uitleg bij Bewerken: één keer per profiel, waar je ook begint (Films of Series). */
export const needsLayoutIntro = async () => (await AsyncStorage.getItem(introKey(profile))) !== '1';
export const layoutIntroSeen = () => { AsyncStorage.setItem(introKey(profile), '1').catch(() => {}); };

export interface LayoutPreset { id: string; title: string; text: string; /** TMDB-genres voor de drie posters */ art: { movie: string; series: string }[]; rows: string[]; genres?: string[] }
/** Kant-en-klare indelingen om mee te beginnen. */
export const LAYOUT_PRESETS: LayoutPreset[] = [
  { id: 'calm', title: 'Rustig', text: 'Verder kijken, Trending, Recent en Favorieten', art: [{ movie: '', series: '' }, { movie: '18', series: '18' }, { movie: '878', series: '10765' }], rows: START_ROWS },
  { id: 'genres', title: 'Per genre', text: 'Ook rijen voor Actie, Komedie, Drama en Misdaad', art: [{ movie: '28', series: '10759' }, { movie: '35', series: '35' }, { movie: '80', series: '80' }], rows: START_ROWS, genres: ['Actie', 'Komedie', 'Drama', 'Misdaad'] },
  { id: 'services', title: 'Per dienst', text: 'De streamingdiensten uit je playlist naast elkaar', art: [{ movie: '53', series: '9648' }, { movie: '14', series: '80' }, { movie: '12', series: '18' }], rows: ['services', ...START_ROWS] },
  { id: 'family', title: 'Gezin', text: 'Familie, Animatie, Avontuur en Filmreeksen', art: [{ movie: '16', series: '16' }, { movie: '10751', series: '10751' }, { movie: '16|12', series: '10762' }], rows: ['continue', 'favorites', 'recentMovies', 'recentSeries', 'collections'], genres: ['Familie', 'Animatie', 'Avontuur'] },
];
export function applyPreset(p: LayoutPreset, kinds: string[]) {
  for (const kind of new Set(kinds)) {
    saveLayout(kind, {
      fixed: Object.fromEntries(FIXED_ROWS.map((r) => [r.id, p.rows.includes(r.id)])),
      genres: Object.fromEntries(GENRE_ROWS.map((g) => [g.title, !!p.genres?.includes(g.title)])),
      providers: {},
      ...(p.genres ? { order: { genres: [...p.genres, ...GENRE_ROWS.map((g) => g.title).filter((t) => !p.genres!.includes(t))] } } : {}),
    });
  }
}

/** Indeling van een verwijderd profiel weghalen. */
export function deleteLayouts(id: string) {
  for (const kind of ['all', 'movie', 'series']) {
    delete cacheStore[`${id}|${kind}`];
    AsyncStorage.removeItem(id === 'default' ? `watchtivo.layout.${kind}` : `watchtivo.layout.${kind}.${id}`).catch(() => {});
  }
  AsyncStorage.removeItem(introKey(id)).catch(() => {});
}

/**
 * Een nieuw profiel begint met alleen de vaste rijen (Verder kijken, Trending, Recente, Favorieten).
 * Categorieën en diensten voegt de gebruiker zelf toe via Bewerken.
 */
export function startLayouts(id: string) {
  for (const kind of ['all', 'movie', 'series']) {
    const layout: PageLayout = { fixed: defaultLayout(kind).fixed, genres: defaultLayout('all').genres, providers: {}, v: 2 };
    cacheStore[`${id}|${kind}`] = layout;
    AsyncStorage.setItem(id === 'default' ? `watchtivo.layout.${kind}` : `watchtivo.layout.${kind}.${id}`, JSON.stringify(layout)).catch(() => {});
  }
  if (id === profile) listeners.forEach((l) => l());
}

async function load(kind: string): Promise<PageLayout> {
  // Vasthouden welk profiel dit is: wissel je tijdens het lezen, dan mag de indeling niet bij het nieuwe profiel terechtkomen
  const slot = ck(kind);
  const storage = KEY(kind);
  if (cacheStore[slot]) return cacheStore[slot];
  try {
    const raw = await AsyncStorage.getItem(storage);
    const saved = raw ? (JSON.parse(raw) as Partial<PageLayout>) : {};
    if (saved.fixed && ('trendingMovies' in saved.fixed || 'trendingSeries' in saved.fixed)) {
      const old = saved.fixed.trendingMovies !== false || saved.fixed.trendingSeries !== false;
      saved.fixed = { trending: old, ...saved.fixed };
      delete saved.fixed.trendingMovies;
      delete saved.fixed.trendingSeries;
    }
    if (saved.fixed && 'recent' in saved.fixed) {
      const old = saved.fixed.recent;
      saved.fixed = { recentMovies: old, recentSeries: old, ...saved.fixed };
      delete saved.fixed.recent;
    }
    const d = defaultLayout(kind);
    if (saved.v !== 2) {
      // Stonden er diensten onder elkaar op de pagina, dan komt daar de rij met tegels voor in de plaats
      const had = saved.providers ? Object.values(saved.providers).some(Boolean) : kind !== 'all';
      saved.fixed = { ...saved.fixed, services: had || !!saved.fixed?.services };
      saved.providers = {};
    }
    cacheStore[slot] = { fixed: { ...d.fixed, ...saved.fixed }, genres: { ...d.genres, ...saved.genres }, providers: saved.providers ?? {}, v: 2, ...(saved.order ? { order: saved.order } : {}) };
  } catch {
    cacheStore[slot] = defaultLayout(kind);
  }
  return cacheStore[slot];
}

export function saveLayout(kind: string, next: PageLayout) {
  const layout = { ...next, v: 2 as const };
  cache[kind] = layout;
  AsyncStorage.setItem(KEY(kind), JSON.stringify(layout)).catch(() => {});
  listeners.forEach((l) => l());
}

export function usePageLayout(kind: string): PageLayout | undefined {
  const [layout, setLayout] = useState<PageLayout | undefined>(cache[kind]);
  useEffect(() => {
    let alive = true;
    const show = () => { const slot = ck(kind); load(kind).then((l) => { if (alive && slot === ck(kind)) setLayout(l); }); };
    show();
    const listener = () => { if (cache[kind]) setLayout(cache[kind]); else show(); };
    listeners.add(listener);
    return () => { alive = false; listeners.delete(listener); };
  }, [kind]);
  return layout;
}
