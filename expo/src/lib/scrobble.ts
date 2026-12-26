import { useEffect, useRef } from 'react';
import { useSettings } from '@/state/AppState';
import type { DeviceLink } from './deviceLink';
import type { ServiceSync } from './sync';
import { simklLink } from './simkl';
import { simklNow, simklScrobble } from './simklService';
import { simklSync, traktSync } from './syncs';
import { traktLink } from './trakt';
import { leaveAction, traktNow, traktScrobble } from './traktService';

interface Watching { key: string; link: string; percent: number; state?: 'start' | 'pause'; /** Al als bekeken gemeld */ done?: boolean }
/** Even wachten: spoelen en haperen zijn geen pauze */
const SETTLE = 1200;

interface Playing { item: string; /** Er loopt een film of aflevering */ active: boolean; playing: boolean; percent: number; /** Vanaf wanneer Watchtivo het bekeken noemt */ finished(percent: number): boolean; key(): Promise<string | undefined> }
/** Een dienst die live wil weten wat je kijkt */
interface Channel { link: DeviceLink; sync: ServiceSync; now: { get(): string | undefined; set(key?: string): void }; send(link: string, action: 'start' | 'pause' | 'stop', key: string, percent: number): Promise<void> }
const TRAKT: Channel = { link: traktLink, sync: traktSync, now: traktNow, send: traktScrobble };
const SIMKL: Channel = { link: simklLink, sync: simklSync, now: simklNow, send: simklScrobble };

/**
 * Geeft aan Trakt en Simkl door wat je kijkt, terwijl je kijkt: begonnen, op pauze, verder en gestopt.
 * item verandert per film of aflevering; key zoekt het nummer op ("movie:603" of "episode:1399:1:2").
 */
export function useScrobble(watching: Playing) {
  useChannel(TRAKT, watching);
  useChannel(SIMKL, watching);
}

function useChannel(to: Channel, { item, active, playing, percent, finished, key }: Playing) {
  const { link } = to.link.useLink(useSettings().activeProfileID);
  const { progress } = to.sync.useStatus();
  const on = !!link && !!progress && active;
  const now = useRef<Watching>(undefined);
  const latest = useRef({ key, finished, playing });
  latest.current = { key, finished, playing };
  if (now.current && percent > 0) now.current.percent = percent;

  const tell = useRef(() => {
    const w = now.current;
    const state = latest.current.playing ? 'start' : 'pause';
    if (!w || w.state === state || (!w.state && state === 'pause')) return;
    w.state = state;
    // Uitgekeken: meteen als bekeken melden, ook als je de speler nog open laat staan
    w.done = state === 'pause' && latest.current.finished(w.percent);
    to.send(w.link, w.done ? 'stop' : state, w.key, w.percent).catch(() => {});
  }).current;

  useEffect(() => {
    if (!on) return;
    let alive = true;
    const start = { percent };
    latest.current.key().then((k) => {
      if (!alive || !k) return;
      now.current = { key: k, link, percent: start.percent };
      to.now.set(k);
      tell();
    }).catch(() => {});
    return () => {
      alive = false;
      const w = now.current;
      now.current = undefined;
      if (!w) return;
      const free = () => { if (to.now.get() === w.key) to.now.set(undefined); };
      if (!w.state || w.done) { free(); return; }
      to.send(w.link, leaveAction(w.percent, latest.current.finished(w.percent)), w.key, w.percent).catch(() => {}).finally(free);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, link, item]);

  useEffect(() => { const t = setTimeout(tell, SETTLE); return () => clearTimeout(t); }, [playing, tell]);
}
