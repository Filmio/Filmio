import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@/lib/store';
import { jellyfin, type ServerState, type ServerTitle } from '@/lib/jellyfin';
import { planSync } from '@/lib/syncPlan';
import * as TMDB from '@/lib/tmdb';
import { isFinished, type Movie, type Playlist, type Series, type TMDBItem, type WatchProgress } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';

/** Zo vaak kijken of er op de server iets is veranderd */
const EVERY = 5 * 60_000;
/** Zoveel favorieten zonder nummer op de server zoeken we per keer op */
const LOOK_UP = 10;
interface Saved { both: Record<string, string>; sent: Record<string, string>; dropped: string[] }
const storeKey = (p: Playlist) => `watchtivo.jellyfinSync.${p.id}`;

/** Houdt favorieten en kijkvoortgang gelijk met je Jellyfin-servers, zoals ingesteld bij het account. */
export function JellyfinSync() {
  const library = useLibrary();
  const user = useUserData();
  const latest = useRef({ library, user });
  latest.current = { library, user };
  const servers = library.playlists.filter((p) => p.kind === 'jellyfin' && p.enabled !== false && p.showVOD !== false);
  const ready = library.homeReady && !!user.loadedProfile && servers.length > 0;
  const wanted = servers.map((p) => [p.id, p.favoritesIn, p.favoritesOut, p.syncProgress].join()).join('|');

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    let busy = false;
    const tried = new Set<string>();

    /** Titels in je bibliotheek die op deze server staan: nummer op de server → titel in de app */
    const known = (p: Playlist) => {
      const { library: lib } = latest.current;
      const out = new Map<string, Movie | Series>();
      for (const m of lib.movies) for (const v of lib.movieVariants(m.id)) if (v.playlistID === p.id && v.streamID) out.set(v.streamID, m);
      for (const x of lib.series) for (const v of lib.seriesVariants(x.id)) if (v.playlistID === p.id && v.sourceID) out.set(v.sourceID, x);
      return out;
    };
    /** De titel in de app die hierbij hoort; staat hij in geen enkele playlist, dan onthouden we hem apart */
    const adopt = (own: Map<string, Movie | Series>, title: ServerTitle, tmdb: TMDBItem): string | undefined => {
      const { library: lib } = latest.current;
      const hit = own.get(title.serverID) ?? (tmdb.id || tmdb.title ? (title.movie ? lib.ownMovie(tmdb) : lib.ownSeries(tmdb)) : undefined);
      if (hit) return hit.id;
      const kind = title.movie ? 'movie' : 'series';
      const id = `${kind}-${tmdb.id ? `tmdb${tmdb.id}` : `jf${title.serverID}`}`;
      if (!(kind === 'movie' ? lib.movieByID(id) : lib.seriesByID(id))) lib.remember(title.movie ? { movie: { ...title.movie, id, categoryID: undefined, outside: true } } : { series: { ...title.series!, id, categoryID: undefined, outside: true } });
      return id;
    };

    const favorites = async (p: Playlist) => {
      const pull = p.favoritesIn !== false;
      const push = p.favoritesOut === true;
      if (!pull && !push) return;
      const server = jellyfin(p);
      const list = await server.favorites();
      if (!alive) return;
      const { user: data, library: lib } = latest.current;
      const own = known(p);
      const local = new Map([...own].filter(([, x]) => data.favorites.has(x.id)).map(([id, x]) => [id, x.id]));
      const remote = new Map(list.map((x) => [x.title.serverID, x]));
      const saved = JSON.parse((await AsyncStorage.getItem(storeKey(p)).catch(() => null)) ?? '{"both":{},"sent":{},"dropped":[]}') as Saved;
      for (const [id, x] of remote) { const mine = adopt(own, x.title, x.tmdb); if (mine && data.favorites.has(mine)) local.set(id, mine); }
      if (push) {
        // Favorieten uit een andere playlist: kijken of de server ze ook heeft
        const there = new Set(local.values());
        const rest = [...data.favorites].filter((id) => !there.has(id) && !tried.has(id)).flatMap((id) => { const x = lib.movieByID(id) ?? lib.seriesByID(id); return x ? [x] : []; }).slice(0, LOOK_UP);
        for (const x of rest) {
          tried.add(x.id);
          const item = await TMDB.resolve(x.tmdbID, x.title, x.year, 'episodes' in x ? 'series' : 'movie').catch(() => undefined);
          const hit = item && (await server.find(item, async () => (await TMDB.detailsOrUndefined(item))?.imdbID).catch(() => undefined));
          if (hit) local.set(hit.serverID, x.id);
          if (!alive) return;
        }
      }
      const plan = planSync({ local, favorites: data.favorites, remote: new Set(remote.keys()), before: saved.both, sent: saved.sent, dropped: new Set(saved.dropped), find: (id) => { const x = remote.get(id); return x && adopt(own, x.title, x.tmdb); } });
      const next: Saved = { both: plan.both, sent: {}, dropped: plan.dropped };
      if (push) {
        for (const id of plan.removeRemote) await server.setFavorite(id, false);
        for (const id of plan.addRemote) if (await server.setFavorite(id, true)) next.sent[id] = local.get(id)!;
      }
      if (!alive) return;
      await AsyncStorage.setItem(storeKey(p), JSON.stringify(next)).catch(() => {});
      if (pull && (plan.addLocal.length || plan.removeLocal.length)) latest.current.user.changeFavorites(plan.addLocal, plan.removeLocal);
    };

    const progress = async (p: Playlist) => {
      if (p.syncProgress === false) return;
      const { busy: watching, seen } = await jellyfin(p).watching();
      if (!alive) return;
      const { library: lib, user: data } = latest.current;
      const own = known(p);
      /** Hoe deze film of aflevering in de app heet */
      const place = async (x: ServerState): Promise<{ id: string; seriesID?: string } | undefined> => {
        const title = adopt(own, x.title, x.tmdb);
        if (!title) return undefined;
        if (!x.episode) return { id: title };
        const show = lib.seriesByID(title);
        // Komt de serie uit een andere playlist, dan hebben de afleveringen daar een ander nummer
        const mine = show && show.playlistID !== p.id ? (await lib.episodes(show).catch(() => [])).find((e) => e.season === x.episode!.season && e.number === x.episode!.number) : undefined;
        return { id: mine?.id ?? `ep-${x.episode.id}`, seriesID: title };
      };
      const entries: WatchProgress[] = [];
      for (const x of watching) {
        if (x.position < 20 || !x.duration || !x.at) continue;
        const to = await place(x);
        const now = to && data.progress[to.id];
        if (!to || (now && (now.updatedAt >= x.at || Math.abs(now.position - x.position) < 5))) continue;
        // Stond hij hier al, dan alleen de plek bijwerken: logo, beeld en bron blijven van jou
        if (now) { entries.push({ ...now, position: (x.position / x.duration) * now.duration, updatedAt: x.at, dismissed: undefined }); continue; }
        const show = to.seriesID ? lib.seriesByID(to.seriesID) : undefined;
        const url = x.episode ? (await lib.episodes(show ?? { ...x.title.series!, id: to.seriesID! }).catch(() => [])).find((e) => e.season === x.episode!.season && e.number === x.episode!.number)?.streamURL : lib.movieByID(to.id)?.streamURL ?? x.title.movie?.streamURL;
        if (!url) continue;
        entries.push({ id: to.id, kind: x.kind, title: show?.title ?? x.title.movie?.title ?? x.tmdb.title, ...(x.episode ? { subtitle: `S${x.episode.season} · E${x.episode.number}`, seriesID: to.seriesID } : {}), imageURL: x.image, streamURL: url, position: x.position, duration: x.duration, updatedAt: x.at });
      }
      const done: string[] = [];
      for (const x of seen) {
        const to = await place(x);
        const now = to && data.progress[to.id];
        // Kijk je hem hier op dit moment opnieuw, dan geen vinkje
        if (to && !data.watched.has(to.id) && !(now && !isFinished(now) && now.updatedAt > x.at)) done.push(to.id);
      }
      if (!alive) return;
      if (entries.length) latest.current.user.mergeProgress(entries);
      if (done.length) latest.current.user.markWatchedAll(done);
    };

    const run = async () => {
      if (busy) return;
      busy = true;
      for (const p of latest.current.library.playlists.filter((x) => servers.some((y) => y.id === x.id))) {
        // Lukt één onderdeel niet, dan gaat de rest gewoon door
        await favorites(p).catch(() => {});
        if (alive) await progress(p).catch(() => {});
      }
      busy = false;
    };
    const first = setTimeout(run, 4000);
    const timer = setInterval(run, EVERY);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') run(); });
    return () => { alive = false; clearTimeout(first); clearInterval(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, wanted, library.snapshot.loadedAt, user.loadedProfile]);
  return null;
}
