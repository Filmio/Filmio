import { useEffect, useRef } from 'react';
import { useLibrary, useUserData } from '@/state/AppState';

/** Zoveel series per keer: van elke serie moeten de afleveringen bij je aanbieder worden opgehaald */
const PER_RUN = 12;

/** Laatste aflevering uit? Dan krijgt de serie meteen een vinkje op de poster, ook als de speler al dicht is of je hem los hebt aangevinkt. */
export function SeriesSeen() {
  const library = useLibrary();
  const user = useUserData();
  const latest = useRef({ library, user });
  latest.current = { library, user };
  /** Van elke serie hoeveel afleveringen er gezien waren toen dit is nagekeken */
  const checked = useRef(new Map<string, number>());
  const ready = !!user.loadedProfile && library.snapshot.loadedAt > 0;
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const t = setTimeout(async () => {
      const { library: lib, user: data } = latest.current;
      const seen = new Map<string, number>();
      for (const p of Object.values(data.progress).sort((a, b) => b.updatedAt - a.updatedAt)) {
        if (p.seriesID && data.watched.has(p.id) && !data.watched.has(p.seriesID)) seen.set(p.seriesID, (seen.get(p.seriesID) ?? 0) + 1);
      }
      for (const [id, count] of [...seen].filter(([id, count]) => checked.current.get(`${data.loadedProfile}|${id}`) !== count).slice(0, PER_RUN)) {
        const series = lib.seriesByID(id);
        const list = series ? await lib.episodes(series).catch(() => []) : [];
        if (!alive) return;
        if (!list.length) continue;
        checked.current.set(`${data.loadedProfile}|${id}`, count);
        if (list.every((e) => latest.current.user.watched.has(e.id))) latest.current.user.markWatched(id);
      }
    }, 600);
    return () => { alive = false; clearTimeout(t); };
  }, [ready, user.loadedProfile, user.watched]);
  return null;
}
