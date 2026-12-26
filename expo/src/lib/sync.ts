import AsyncStorage from '@/lib/store';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useLibrary, useSettings, useUserData } from '@/state/AppState';
import { planProgress, planSync, planWatched, type Position, SyncError } from './syncPlan';
import * as TMDB from './tmdb';
import { type Episode, isFinished, type Series, type TMDBItem, type WatchProgress } from './types';
import { J, type Json, normalize, tmdbBackdrop } from './utils';

/** Favorieten, kijkvoortgang en bekeken titels gelijk houden met een dienst (MDBList, Trakt, Simkl). Elk profiel kiest zelf wat er meedoet. */
const IDS_KEY = 'watchtivo.mdbSync.ids';
/** Zo vaak kijken we bij de dienst of er iets is veranderd, zolang de app open is */
const EVERY = 5 * 60_000;
/** Terug in de app: meteen kijken, behalve als dat net al is gebeurd */
const RECENT = 10_000;
/** Kijkvoortgang en bekeken titels ook zonder teken van verandering af en toe helemaal nalopen */
const FULL = 30 * 60_000;
/** Zoveel series per keer: van elke serie moeten de afleveringen bij je aanbieder worden opgehaald */
const SERIES_PER_RUN = 12;

export type SyncPart = 'on' | 'progress' | 'watched';
interface Saved {
  /** Favorieten (heette in 1.27 gewoon "aan") */
  on?: boolean; progress?: boolean; watched?: boolean;
  both: Record<string, string>;
  sent?: Record<string, string>; dropped?: string[];
  /** Wat er na de vorige keer aan voortgang en bekeken titels bekend was */
  playing?: string[]; seen?: string[];
  /** Van welke series al is nagekeken of je ze helemaal hebt gezien, met het aantal afleveringen dat de dienst toen kende */
  counted?: Record<string, number>;
  /** Wat de dienst de vorige keer op Verder kijken had staan, met de tijd erbij */
  shown?: Record<string, number>;
  /** En hoe ver je daar toen was */
  shownPercent?: Record<string, number>;
  /** Vorige keer opeens bijna alles weg: pas geloven als het de volgende keer nog zo is */
  vanished?: string[];
  /** Hier weggehaald en daar ook verwijderd, maar daar nog niet zien verdwijnen */
  cleared?: Record<string, number>;
  /** Staat wel bij de dienst, maar niet in je playlists */
  missing?: string[];
  /** Zoveel favorieten passen er niet meer bij */
  over?: number;
  at?: number;
  /** Toen begon het synchroniseren: wat je daarna keek, zat er nog niet bij */
  began?: number;
}
export interface SyncStatus { profile?: string; on?: boolean; progress?: boolean; watched?: boolean; busy: boolean; error?: string; at?: number; missing?: string[]; over?: number }
export interface RemotePosition extends Position { playback?: number; item: TMDBItem; season?: number; number?: number; minutes?: number }
export interface RemoteSeen { item: TMDBItem; at: number }

/** Wat elke dienst moet kunnen. auth hoort bij het gekoppelde account; keys zijn "movie:603", "series:1399" of "episode:1399:1:2". */
export interface SyncService {
  name: string;
  /** Begin van de opslagsleutel */
  store: string;
  /** Hoe de lijst met favorieten daar heet */
  listName: string;
  /** Verandert zodra er daar iets verandert */
  activity(auth: string): Promise<string | undefined>;
  fetchList(auth: string): Promise<Map<string, TMDBItem>>;
  /** Geeft terug wat er echt is verstuurd; size = hoeveel er nu op de lijst staan */
  send(auth: string, action: 'add' | 'remove', keys: string[], size: number): Promise<string[]>;
  fetchPlaying(auth: string): Promise<Map<string, RemotePosition>>;
  sendPosition(auth: string, key: string, percent: number): Promise<void>;
  clearPosition(auth: string, key: string, playback?: number): Promise<void>;
  fetchSeen(auth: string): Promise<Map<string, RemoteSeen>>;
  sendSeen(auth: string, keys: string[], when: (key: string) => number): Promise<void>;
  /** Wordt deze titel op dit moment al live doorgegeven door de speler? */
  watching?(key: string): boolean;
  /** Staat er wel, maar op een andere lijst (bekeken, bezig): dan is een favoriet daar niet weggehaald en hoeft hij er niet bij */
  elsewhere?(key: string): TMDBItem | undefined;
  /** Zo vaak kijken (ms) als de dienst dat minder vaak wil */
  every?: number;
  /** Laat niet altijd weten dat er iets van Verder kijken is gehaald: dan elke keer zelf kijken */
  quietPlaying?: boolean;
  /** Zoveel dagen blijft een plek daar staan */
  keeps?: number;
  /** Bewaart per film of serie maar één plek waar je gebleven bent */
  onePerTitle?: boolean;
}

export const asItem = (id: number, kind: 'movie' | 'series', o?: Json): TMDBItem => {
  const title = J.str(o?.title) ?? J.str(o?.name) ?? '';
  const year = J.int(o?.release_year) ?? J.int(o?.year);
  return { id, mediaType: kind, title, originalTitle: title, overview: '', voteAverage: 0, releaseDate: year ? `${year}-01-01` : undefined };
};
export const episodeBody = (key: string) => { const [, id, season, number] = key.split(':'); return { id: Number(id), season: Number(season), number: Number(number) }; };

/**
 * Diensten geven Engelse titels, je playlist vaak Nederlandse. Titels die we niet herkennen zoeken we daarom op hun nummer op,
 * met de titel in jouw taal erbij. Per keer een aantal; de rest volgt de keer erna.
 */
const translated = new Map<string, TMDBItem>();
const TRANSLATE_PER_RUN = 60;
async function translate(items: [string, TMDBItem][]) {
  const list = items.filter(([k]) => !translated.has(k)).slice(0, TRANSLATE_PER_RUN);
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(async ([k, item]) => { const found = await TMDB.resolve(item.id, '', undefined, item.mediaType).catch(() => undefined); if (found) translated.set(k, found); }));
  }
}

let ids: Record<string, number> | undefined;
/** TMDB-nummer van een titel uit je playlist; zonder nummer alleen als de naam precies klopt. */
async function tmdbNumber(x: { id: string; title: string; year?: number; tmdbID?: number }, kind: 'movie' | 'series'): Promise<number | undefined> {
  if (x.tmdbID) return x.tmdbID;
  ids ??= JSON.parse((await AsyncStorage.getItem(IDS_KEY).catch(() => null)) ?? '{}') as Record<string, number>;
  if (ids[x.id]) return ids[x.id];
  const item = await TMDB.resolve(undefined, x.title, x.year, kind).catch(() => undefined);
  if (!item || ![item.title, item.originalTitle].some((t) => normalize(t) === normalize(x.title))) return undefined;
  ids[x.id] = item.id;
  AsyncStorage.setItem(IDS_KEY, JSON.stringify(ids)).catch(() => {});
  return item.id;
}

/** Maakt de synchronisatie voor één dienst. useLink geeft het gekoppelde account van het actieve profiel; leeg = niet gekoppeld. */
export function createSync(service: SyncService, useLink: () => string) {
  const storageKey = (profile: string) => `${service.store}.${profile}`;
  let status: SyncStatus = { busy: false };
  const listeners = new Set<() => void>();
  const show = (patch: Partial<SyncStatus>) => { status = { ...status, ...patch }; listeners.forEach((l) => l()); };
  const useStatus = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => status);

  let request = () => {};
  const syncNow = () => request();

  async function load(profile: string): Promise<Saved> {
    try { return { both: {}, ...(JSON.parse((await AsyncStorage.getItem(storageKey(profile))) ?? '{}') as Partial<Saved>) }; } catch { return { both: {} }; }
  }
  const save = (profile: string, s: Saved) => AsyncStorage.setItem(storageKey(profile), JSON.stringify(s)).catch(() => {});

  async function setSync(profile: string, part: SyncPart, on: boolean) {
    const old = await load(profile);
    // Opnieuw aanzetten begint schoon: dan wordt er alleen aangevuld en niets verwijderd
    await save(profile, { ...old, [part]: on, ...(part === 'on' ? { both: {}, sent: {}, dropped: [] } : part === 'progress' ? { playing: [], shown: {}, shownPercent: {}, vanished: [], cleared: {} } : { seen: [], counted: {} }) });
    if (status.profile === profile) show({ [part]: on, error: undefined });
    if (on) request();
  }
  /** Net gekoppeld: alles doet mee voor dit profiel. */
  async function startSync(profile: string) {
    await forgetSync(profile);
    await save(profile, { on: true, progress: true, watched: true, both: {} });
    if (status.profile === profile) show({ on: true, progress: true, watched: true });
  }
  /** Bij ontkoppelen: vergeten wat er gelijk stond. Alles in Watchtivo en bij de dienst blijft staan. */
  async function forgetSync(profile: string) {
    await AsyncStorage.removeItem(storageKey(profile)).catch(() => {});
    show({ error: undefined, at: undefined, missing: undefined, over: undefined });
  }

  /** Draait mee zolang de app open is: bij het opstarten, na elke wijziging, als je terugkomt in de app en verder elke vijf minuten. */
  function Sync() {
    const { activeProfileID, profiles } = useSettings();
    const auth = useLink();
    const library = useLibrary();
    const user = useUserData();
    const latest = useRef({ auth, activeProfileID, library, user });
    latest.current = { auth, activeProfileID, library, user };
    /** Bij het wisselen van profiel begint dit onderdeel opnieuw; wat nog loopt voor het vorige profiel moet dan stoppen */
    const here = useRef(true);
    useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
    const running = useRef(false);
    const again = useRef(false);
    /** Er is iets veranderd dat nog niet bij de dienst staat */
    const dirty = useRef(false);
    const ready = !!auth && user.loadedProfile === activeProfileID && library.snapshot.loadedAt > 0;
    const single = profiles.length === 1;
    /** Laatste stand bij de dienst en wanneer alles voor het laatst is nagelopen */
    const seenActivity = useRef<string>(undefined);
    const fullAt = useRef(0);
    const confirming = useRef(false);
    /** Zoveel titels hebben een plek waar je gebleven bent */
    const visible = useRef(0);

    /** light: favorieten altijd, de rest alleen als er iets veranderd is */
    const run = async (light = false) => {
      const { auth: key, activeProfileID: profile, library: lib, user: data } = latest.current;
      if (!key || data.loadedProfile !== profile || !lib.snapshot.loadedAt) return;
      if (running.current) { again.current = true; return; }
      running.current = true;
      try {
        const saved = await load(profile);
        const wants = { on: saved.on ?? single, progress: saved.progress ?? saved.on ?? single, watched: saved.watched ?? saved.on ?? single };
        if (!wants.on && !wants.progress && !wants.watched) return;
        show({ busy: true });
        const started = Date.now();
        // Intussen van profiel gewisseld of ontkoppeld: niets meer doen
        const same = () => here.current && latest.current.activeProfileID === profile && latest.current.auth === key;
        const next: Saved = { ...saved };
        const movieOf = (item: TMDBItem) => { const other = translated.get(`movie:${item.id}`); return lib.ownMovie(item) ?? (other && lib.ownMovie(other)); };
        const seriesOf = (item: TMDBItem) => { const other = translated.get(`series:${item.id}`); return lib.ownSeries(item) ?? (other && lib.ownSeries(other)); };
        const own = (item: TMDBItem) => (item.mediaType === 'movie' ? movieOf(item) : seriesOf(item))?.id;
        const now = wants.progress || wants.watched ? await service.activity(key).catch(() => undefined) : undefined;
        const rest = !light || dirty.current || !now || now !== seenActivity.current || Date.now() - fullAt.current > FULL;
        let sent = false;
        /** Er is iets weg bij de dienst, maar nog maar één keer gezien */
        let doubt = false;
        /** Er zijn nog series die in deze ronde niet aan de beurt kwamen */
        let more = false;

        if (wants.on) {
          const local = new Map<string, string>();
          for (const [list, kind] of [[lib.movies, 'movie'], [lib.series, 'series']] as const) {
            const mine = list.filter((x) => data.favorites.has(x.id));
            for (let i = 0; i < mine.length; i += 4) {
              await Promise.all(mine.slice(i, i + 4).map(async (x) => { const n = await tmdbNumber(x, kind); if (n) local.set(`${kind}:${n}`, x.id); }));
            }
          }
          const remote = await service.fetchList(key);
          if (!same()) return;
          for (const k of [...local.keys(), ...Object.keys(saved.both)]) { const item = remote.has(k) ? undefined : service.elsewhere?.(k); if (item) remote.set(k, item); }
          await translate([...remote].filter(([k, item]) => !local.has(k) && !saved.both[k] && !own(item)));
          if (!same()) return;
          next.missing = [...remote].filter(([k, item]) => !local.has(k) && !saved.both[k] && !own(item)).map(([, item]) => translated.get(`${item.mediaType}:${item.id}`)?.title ?? item.title).filter(Boolean);
          const plan = planSync({
            local, favorites: data.favorites, remote: new Set(remote.keys()), before: saved.both, sent: saved.sent, dropped: new Set(saved.dropped),
            find: (k) => own(remote.get(k)!),
          });
          if (plan.removeRemote.length) await service.send(key, 'remove', plan.removeRemote, remote.size);
          // Nieuwste favorieten eerst: is er niet genoeg plek, dan gaan die voor
          const order = [...data.favorites];
          const add = plan.addRemote.sort((a, b) => order.indexOf(plan.sent[b]) - order.indexOf(plan.sent[a]));
          const added = new Set(add.length ? await service.send(key, 'add', add, remote.size - plan.removeRemote.length) : []);
          next.over = add.length - added.size || undefined;
          plan.sent = Object.fromEntries(Object.entries(plan.sent).filter(([k]) => added.has(k)));
          sent = added.size > 0 || plan.removeRemote.length > 0;
          if (!same()) return;
          // Nieuw gestuurde titels gelden pas als "staat aan beide kanten" als de lijst van de dienst ze de volgende keer laat zien
          next.both = plan.both;
          next.sent = plan.sent;
          next.dropped = plan.dropped;
          if (plan.addLocal.length || plan.removeLocal.length) latest.current.user.changeFavorites(plan.addLocal, plan.removeLocal);
          await save(profile, next);
        }

        const positions = wants.progress && (rest || !!service.quietPlaying);
        const marks = wants.watched && rest;
        if (positions || marks) {
          // Bij elke titel waar je aan begonnen bent het nummer zoeken: films op zichzelf, afleveringen via hun serie
          const movies = new Map(lib.movies.map((m) => [m.id, m]));
          const series = new Map(lib.series.map((x) => [x.id, x]));
          const entries = Object.values(data.progress).filter((p) => p.kind !== 'live' && p.duration > 0).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 400);
          const keyOf = async (p: WatchProgress) => {
            if (p.kind === 'movie') { const m = movies.get(p.id); const n = m && (await tmdbNumber(m, 'movie')); return n ? `movie:${n}` : undefined; }
            const part = p.subtitle?.match(/S(\d+)\D+E(\d+)/);
            const x = p.seriesID ? series.get(p.seriesID) : undefined;
            const n = x && part ? await tmdbNumber(x, 'series') : undefined;
            return n && part ? `episode:${n}:${Number(part[1])}:${Number(part[2])}` : undefined;
          };
          const known = new Map<string, WatchProgress>();
          for (const p of entries) { const k = await keyOf(p); if (k && !known.has(k)) known.set(k, p); }
          // Afleveringen per serie één keer ophalen
          const lists = new Map<string, Promise<Episode[]>>();
          const episodesOf = (x: Series) => { let l = lists.get(x.id); if (!l) { l = latest.current.library.episodes(x).catch(() => []); lists.set(x.id, l); } return l; };

          if (positions) {
            const local = new Map([...known].filter(([, p]) => p.position > 20 && !p.dismissed && !isFinished(p)).map(([k, p]) => [k, { percent: (p.position / p.duration) * 100, at: p.updatedAt }]));
            const remote = await service.fetchPlaying(key);
            if (!same()) return;
            const since = saved.began ?? saved.at ?? 0;
            const removed = new Map(Object.entries(saved.cleared ?? {}));
            for (const [k, p] of known) if (p.dismissed) removed.set(k, p.dismissedAt ?? Math.max(p.updatedAt, since) + 60_000);
            const plan = planProgress({ local, remote, before: new Set(saved.playing), shown: saved.shown ?? {}, shownPercent: saved.shownPercent, removed, since, keeps: service.keeps });
            // Een dienst laat een plek soms even niet zien, bijvoorbeeld vlak na het kijken. Pas als hij twee keer weg is, telt het
            const sure = plan.drop.filter((k) => saved.vanished?.includes(k));
            const unsure = plan.drop.filter((k) => !saved.vanished?.includes(k));
            next.vanished = unsure;
            doubt = unsure.length > 0;
            const dropped = new Set(sure.filter((k) => !service.watching?.(k)));
            const parts = [...remote.keys()].map((k) => k.split(':', 2).join(':'));
            for (const k of [...dropped]) {
              // De hele serie is daar weg: dan ook geen oudere aflevering ervan laten opduiken
              const title = k.split(':', 2).join(':');
              if (k.startsWith('episode:') && !parts.includes(title)) for (const other of local.keys()) if (other.startsWith(`${title}:`) && !service.watching?.(other)) dropped.add(other);
            }
            const pulled: WatchProgress[] = [];
            const done = new Set<string>();
            for (const k of plan.pull.sort((a, b) => remote.get(b)!.at - remote.get(a)!.at).slice(0, 40)) {
              const r = remote.get(k)!;
              const mine = known.get(k);
              // Net afgekeken op dit toestel: dat is nieuwer dan wat de dienst nog weet
              if (mine && isFinished(mine) && mine.updatedAt >= r.at) { plan.clear.push(k); continue; }
              const entry = mine ? { ...mine, dismissed: undefined, dismissedAt: undefined } : await (async (): Promise<WatchProgress | undefined> => {
                if (r.item.mediaType === 'movie') {
                  const m = movieOf(r.item);
                  const minutes = r.minutes ?? (m ? (await TMDB.detailsOrUndefined(r.item))?.runtime : undefined);
                  return m?.streamURL && minutes ? { id: m.id, kind: 'movie', title: m.title, imageURL: m.posterURL, streamURL: m.streamURL, position: 0, duration: minutes * 60, updatedAt: 0 } : undefined;
                }
                const x = seriesOf(r.item);
                const e = x ? (await episodesOf(x)).find((v) => v.season === r.season && v.number === r.number) : undefined;
                const seconds = e?.duration ?? (r.minutes ? r.minutes * 60 : undefined);
                return x && e?.streamURL && seconds ? { id: e.id, kind: 'series', title: x.title, subtitle: `S${e.season} · E${e.number}`, imageURL: e.imageURL ?? x.backdropURL ?? x.posterURL ?? tmdbBackdrop(r.item), streamURL: e.streamURL, seriesID: x.id, position: 0, duration: seconds, updatedAt: 0 } : undefined;
              })();
              if (!entry) continue;
              done.add(k);
              pulled.push({ ...entry, position: (r.percent / 100) * entry.duration, updatedAt: r.at || started });
            }
            const titles = new Set<string>();
            const push = plan.push.filter((k) => !service.watching?.(k) && !dropped.has(k)).sort((a, b) => local.get(b)!.at - local.get(a)!.at)
              // De nieuwste aflevering telt; een oudere zou die overschrijven
              .filter((k) => { const title = k.split(':', 2).join(':'); if (!service.onePerTitle || !titles.has(title)) { titles.add(title); return true; } return false; });
            for (const k of push.slice(0, 40)) await service.sendPosition(key, k, local.get(k)!.percent);
            for (const k of plan.clear) {
              const r = remote.get(k)!;
              // Staat de titel nu niet in je bibliotheek (map verborgen, playlist uit), dan heb je hem niet zelf weggehaald
              if (!own(r.item)) { done.add(k); continue; }
              if (!service.watching?.(k)) await service.clearPosition(key, k, r.playback);
            }
            if (!same()) return;
            if (pulled.length) latest.current.user.mergeProgress(pulled);
            // Bijna uit en daar weg: bij de dienst telt hij als bekeken
            const done80 = [...dropped].filter((k) => (local.get(k)?.percent ?? 0) >= 80).flatMap((k) => known.get(k)?.id ?? []);
            if (done80.length) latest.current.user.markWatchedAll(done80);
            if (dropped.size) latest.current.user.dismissAll([...dropped].flatMap((k) => known.get(k)?.id ?? []), since);
            next.cleared = Object.fromEntries(plan.clear.map((k) => [k, removed.get(k) ?? started]));
            const kept = unsure;
            next.shown = Object.fromEntries([...[...remote].filter(([k]) => local.has(k) || done.has(k)).map(([k, r]) => [k, r.at] as const), ...kept.map((k) => [k, saved.shown![k]] as const)]);
            next.shownPercent = Object.fromEntries([...[...remote].filter(([k]) => k in next.shown!).map(([k, r]) => [k, r.percent] as const), ...kept.map((k) => [k, saved.shownPercent![k]] as const)]);
            next.playing = [...new Set([...local.keys(), ...done])].filter((k) => !dropped.has(k) && !push.slice(40).includes(k));
          }

          if (marks) {
            const remote = await service.fetchSeen(key);
            if (!same()) return;
            const mine = new Set([...known].filter(([, p]) => data.watched.has(p.id)).map(([k]) => k));
            for (const m of lib.movies) if (data.watched.has(m.id)) { const n = await tmdbNumber(m, 'movie'); if (n) mine.add(`movie:${n}`); }
            // Wat je nu kijkt, meldt de speler zelf: anders staat het er dubbel
            for (const k of mine) if (service.watching?.(k)) mine.delete(k);
            const before = new Set(saved.seen);
            const plan = planWatched(mine, new Set(remote.keys()), before);
            if (plan.push.length) await service.sendSeen(key, plan.push, (k) => known.get(k)?.updatedAt ?? started);
            const seen = new Set([...before, ...mine]);
            const mark: string[] = [];
            const shows = new Set<number>();
            const touched = new Map<string, Series>();
            const amount: Record<string, number> = {};
            for (const [k, r] of remote) if (k.startsWith('episode:')) amount[r.item.id] = (amount[r.item.id] ?? 0) + 1;
            const counted = { ...saved.counted };
            const fresh = (id: number) => counted[id] !== amount[id];
            // Series die nog niet zijn nagekeken gaan voor: anders houden afleveringen die je aanbieder niet heeft de rest tegen
            const turn = (k: string) => { const { item } = remote.get(k)!; return item.mediaType === 'series' && !fresh(item.id) ? 1 : 0; };
            for (const k of plan.pull.sort((a, b) => turn(a) - turn(b) || remote.get(b)!.at - remote.get(a)!.at)) {
              const { item } = remote.get(k)!;
              if (item.mediaType === 'movie') { const m = movieOf(item); if (m) { mark.push(m.id); seen.add(k); } continue; }
              const x = seriesOf(item);
              if (!x || (!shows.has(item.id) && shows.size >= SERIES_PER_RUN)) continue; // de rest komt de volgende keer
              shows.add(item.id);
              touched.set(x.id, x);
              const part = episodeBody(k);
              const e = (await episodesOf(x)).find((v) => v.season === part.season && v.number === part.number);
              if (e) { mark.push(e.id); seen.add(k); }
            }
            // Series die nu helemaal gezien zijn, krijgen zelf ook een vinkje. Ook als alle afleveringen er al eerder stonden
            for (const r of new Map([...remote].filter(([k]) => k.startsWith('episode:')).map(([, r]) => [r.item.id, r])).values()) {
              const x = fresh(r.item.id) ? seriesOf(r.item) : undefined;
              if (!x || shows.has(r.item.id) || data.watched.has(x.id)) continue;
              if (shows.size >= SERIES_PER_RUN) { more = true; break; }
              shows.add(r.item.id);
              touched.set(x.id, x);
            }
            const marked = new Set(mark);
            for (const x of touched.values()) { const list = await episodesOf(x); if (list.length && list.every((e) => data.watched.has(e.id) || marked.has(e.id))) mark.push(x.id); }
            let reached = false;
            for (const id of shows) { const x = seriesOf([...remote.values()].find((r) => r.item.id === id && r.item.mediaType === 'series')!.item); if (x && (await episodesOf(x)).length) { counted[id] = amount[id]; reached = true; } }
            // Geeft je aanbieder nu niets terug, dan niet blijven vragen
            more = more && reached;
            next.counted = counted;
            if (!same()) return;
            if (mark.length) latest.current.user.markWatchedAll(mark);
            next.seen = [...seen];
          }
        }

        // Tijdens het synchroniseren kan er een schakelaar zijn omgezet: die keuze blijft staan
        const { on, progress, watched } = await load(profile);
        if (!same()) return;
        await save(profile, { ...next, on, progress, watched, at: Date.now(), began: started });
        if (rest || doubt) { dirty.current = doubt || more; seenActivity.current = now; fullAt.current = Date.now(); }
        show({ at: Date.now(), error: undefined, missing: next.missing, over: next.over });
        if (more) setTimeout(() => { if (here.current) runRef.current(true); }, 5000);
        // Net iets doorgegeven: even later nakijken of het er echt staat. Pas dan telt een wijziging op de website weer als nieuw
        if ((sent || doubt) && !confirming.current) { confirming.current = true; setTimeout(() => { if (here.current) runRef.current(true); }, 12_000); } else confirming.current = false;
      } catch (e) {
        confirming.current = false;
        if (here.current) show({ error: e instanceof SyncError ? e.message : `Geen verbinding met ${service.name}` });
      } finally {
        running.current = false;
        show({ busy: false });
        if (again.current && here.current) { again.current = false; setTimeout(() => runRef.current(), 1500); }
      }
    };
    const runRef = useRef(run);
    runRef.current = run;

    useEffect(() => { request = () => { runRef.current(); }; return () => { request = () => {}; }; }, []);
    useEffect(() => {
      let alive = true;
      load(activeProfileID).then((s) => { if (alive) show({ profile: activeProfileID, on: s.on ?? single, progress: s.progress ?? s.on ?? single, watched: s.watched ?? s.on ?? single, at: s.at, missing: s.missing, over: s.over, error: undefined }); });
      seenActivity.current = undefined; fullAt.current = 0;
      return () => { alive = false; };
    }, [activeProfileID, single, auth]);
    // Kort wachten, zodat een paar hartjes achter elkaar samen gaan
    useEffect(() => {
      if (!ready) return;
      const t = setTimeout(() => runRef.current(), 4000);
      return () => clearTimeout(t);
    }, [ready, activeProfileID, user.favorites]);
    // Tijdens het kijken wordt de positie elke 15 seconden bewaard: pas versturen als je gestopt bent
    useEffect(() => {
      if (!ready) return;
      dirty.current = true;
      // Iets weggehaald: dat gaat er meteen achteraan
      const count = Object.values(user.progress).filter((p) => !p.dismissed).length;
      const less = count < visible.current;
      visible.current = count;
      const t = setTimeout(() => runRef.current(), less ? 1500 : 20_000);
      return () => clearTimeout(t);
    }, [ready, user.progress]);
    useEffect(() => {
      const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && (dirty.current || Date.now() - (status.at ?? 0) > (service.every ?? RECENT))) runRef.current(true); });
      // iOS zet de app op de achtergrond stil: dan loopt de klok niet en wordt er bij terugkomst meteen gekeken
      const timer = setInterval(() => { if (AppState.currentState !== 'background') runRef.current(true); }, service.every ?? EVERY);
      return () => { sub.remove(); clearInterval(timer); };
    }, []);
    return null;
  }

  return { service, useStatus, syncNow, setSync, startSync, forgetSync, Sync };
}
export type ServiceSync = ReturnType<typeof createSync>;
