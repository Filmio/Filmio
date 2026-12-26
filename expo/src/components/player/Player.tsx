import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNow } from '@/components/live/parts';
import { reduceMotion } from '@/components/motion';
import { ButtonGlass, type MenuAnchor } from '@/components/ui';
import { nowAndNext } from '@/lib/epg';
import { addRecentChannel, allChannels, favoriteChannels, useLiveGroups } from '@/lib/live';
import { type Aspect, setPlayerPrefs, usePlayerPrefs } from '@/lib/playerSession';
import { type Channel, type Episode, isFinished, type PlaybackRequest, type Programme } from '@/lib/types';
import { shiftedLive } from '@/lib/catchup';
import { localFile, useDownloads } from '@/lib/downloads';
import { autoSubtitle, heardIn } from '@/lib/autoSubtitles';
import { findTrack, languageName, LANGUAGES, trackNames, usePrefs } from '@/lib/prefs';
import { type Chapter, chapterSegments, episodeSegments, merge, type Segment, segmentAt, timelineMarks } from '@/lib/segments';
import { type ChosenSubtitle, chosenSubtitle, type Cue, keepSubtitle, type OnlineSubtitle, onlineSubtitlesReady, openSubtitle, searchSubtitles, SubtitleError, type SubtitleTarget, useCue } from '@/lib/openSubtitles';
import { audioNames } from '@/lib/sound';
import { formatSize, sameSource, sortSources, techFromName } from '@/lib/sources';
import * as TMDB from '@/lib/tmdb';
import { episodeDisplayTitle, metaLine, stash, tmdbYear } from '@/lib/utils';
import { SubtitleText } from '@/components/SubtitleText';
import { useLibrary, useUserData } from '@/state/AppState';
import { AppleSurface } from './AppleSurface';
import { useFreeRotation } from '@/lib/orientation';
import { DEVICE, isPad } from '@/lib/pad';
import { serverItem, withoutVersion } from '@/lib/jellyfin';
import { useScrobble } from '@/lib/scrobble';
import { channelSources } from '@/components/live/sources';
import { castAvailable, connectCast, findDevices, stopCast, useCast } from '@/lib/cast';
import { Blackout, type BlackoutHandle, CLOSING } from './Blackout';
import { CastSurface } from './CastSurface';
import { ChannelGuide } from './ChannelGuide';
import { ArchiveBottom, CenterButtons, LiveBottom, type ToolProps, TopBar, VodBottom } from './Controls';
import { appleCanOpen, engineAvailable, engineOrder, fileType, preferredEngine } from './engines';
import { EpisodePanel } from './EpisodePanel';
import { type MenuItem, PlayerMenu } from './Menu';
import { NativeSurface } from './NativeSurface';
import { type PauseInfo, PauseScreen } from './PauseScreen';
import { CARD_HEIGHT, NextCard, type NextInfo } from './NextCard';
import { type Skip, SkipPill } from './SkipPill';
import { type Origin, StreamInfoSheet } from './StreamInfoSheet';
import { SwipeLayer, SwipePill, type SwipePillHandle } from './SwipeLayer';
import { SkipFlash, type SkipFlashHandle, TapLayer } from './TapLayer';
import { ENGINE_NAMES, type EngineID, type SurfaceHandle, type TrackState } from './types';

const HIDE_AFTER = 4000;
/** Zo lang (ms) blijft de titel van de volgende aflevering minstens staan */
const TITLE_TIME = 1600;
/** Komt er geen beeld, dan gaat het donker na zoveel ms toch weg: bij de volgende aflevering en bij overslaan */
const DARK_NEXT = 25_000;
const DARK_SEEK = 6000;
/** Valt een zender weg, dan zo lang wachten voor elke nieuwe poging; daarna pas een foutmelding */
const REVIVE = [400, 1500, 4000, 8000];
const REVIVE_WINDOW = 120_000;
/** Zo lang bewaart een speler zonder eigen geheugen een zender nog wel tijdens een pauze */
const SHORT_PAUSE = 40;
const BUFFERS = [0, 5, 10, 30, 60];
const ASPECTS: [Aspect, string][] = [['contain', 'Origineel'], ['cover', 'Beeld vullen'], ['fill', 'Uitrekken']];
const NO_TRACKS: TrackState = { audio: [], subtitles: [] };

/** Zo lang (ms) blijft het laadicoon bij live tv weg */
const LIVE_LOADER_DELAY = 2500;
/** Na zo lang (ms) pauze verschijnt het pauzescherm bij films en series */
const PAUSE_SCREEN_DELAY = 10_000;

/** Speler voor films, series en live tv, met eigen bediening boven op Apple, KSPlayer of AetherEngine. */
export function Player({ request: first }: { request: PlaybackRequest }) {
  const live = first.kind === 'live';
  const [request, setRequest] = useState(first);
  const library = useLibrary();
  const { record, progress, watched, favorites, markWatched, startAgain } = useUserData();
  const prefs = usePlayerPrefs();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  const choices = usePrefs();
  const engineChoice = live ? choices.engineLive : choices.engineVOD;
  // Staat de titel op het toestel, dan die gebruiken
  const downloads = useDownloads();
  const saved = localFile(request.itemID);
  // Kan de speler het gedownloade bestand niet openen (.ts in Expo Go), dan gewoon streamen
  const file = saved && (engineOrder().some((e) => e !== 'apple') || appleCanOpen(saved)) ? saved : undefined;
  const url = file ?? request.url;
  /** In de speler gekozen: geldt alleen tot je de speler sluit, Instellingen blijft zoals het is */
  const [onceEngine, setOnceEngine] = useState<EngineID>();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const engines = useMemo(() => engineOrder(onceEngine ?? preferredEngine(live), !!onceEngine), [engineChoice, live, onceEngine]);
  const [engineIndex, setEngineIndex] = useState(0);
  const engine = engines[Math.min(engineIndex, engines.length - 1)];
  /** Ophogen = stream opnieuw openen */
  const [attempt, setAttempt] = useState(0);
  const surface = useRef<SurfaceHandle>(null);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState<string>();
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState({ position: first.startAt ?? 0, duration: 0 });
  const [tracks, setTracks] = useState<TrackState>(NO_TRACKS);
  const [cue, setCue] = useState('');
  const [aspect, setAspect] = useState<Aspect>('contain');

  // MARK: Kijkpositie bewaren (alleen films en series)
  const last = useRef({ position: 0, duration: 0 });
  const saveRef = useRef(() => {});
  saveRef.current = () => {
    const { position, duration } = last.current;
    if (!live && position > 0 && duration > 0) record(request, position, duration);
  };
  useEffect(() => {
    const t = setInterval(() => saveRef.current(), 15000);
    return () => { clearInterval(t); saveRef.current(); };
  }, []);

  // MARK: Bediening tonen en verbergen
  const [visible, setVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [menu, setMenu] = useState<{ kind: 'subtitles' | 'audio' | 'more' | 'cast'; anchor: MenuAnchor }>();
  const [panel, setPanel] = useState<'episodes' | 'info' | 'guide'>();
  const [scrubbing, setScrubbing] = useState(false);
  const [activity, setActivity] = useState(0);
  const touch = useCallback(() => { setVisible(true); setActivity((n) => n + 1); }, []);
  const busy = !!menu || !!panel || scrubbing || (!locked && (!playing || !started));
  useEffect(() => {
    if (!visible || busy) return;
    const t = setTimeout(() => setVisible(false), HIDE_AFTER);
    return () => clearTimeout(t);
  }, [visible, busy, activity]);
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => { Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }).start(); }, [visible, opacity]);

  const [hint, setHint] = useState<string>();
  const [sleepAtEnd, setSleepAtEnd] = useState(false);
  useEffect(() => { if (!hint) return; const t = setTimeout(() => setHint(undefined), 2500); return () => clearTimeout(t); }, [hint]);

  // MARK: Draaien
  const sideways = useRef(landscape);
  sideways.current = landscape;
  useFreeRotation();
  /** Eerst rechtop draaien en dan pas sluiten: tegelijk kan het scherm blijven hangen. Maar één keer, ook bij dubbel tikken. */
  const leaving = useRef(false);
  const exit = (go: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    if (!sideways.current || isPad) { go(); return; }
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    setTimeout(go, 450);
  };
  const rotate = () => {
    touch();
    ScreenOrientation.lockAsync(landscape ? ScreenOrientation.OrientationLock.PORTRAIT_UP : ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => setHint('Draaien lukt niet op dit toestel'));
  };

  // MARK: Streamkwaliteit: hoe vaak hapert het beeld?
  const stalls = useRef<number[]>([]);
  const quality = () => { const n = stalls.current.filter((t) => Date.now() - t < 60_000).length; return n === 0 ? 3 : n < 3 ? 2 : 1; };
  /** Laatste keer springen of pauzeren: laden daarna telt niet als haperen */
  const lastAction = useRef(Date.now());

  // MARK: Weggevallen zender vanzelf opnieuw openen
  /** Zender die al eens heeft gespeeld: die bestaat dus, en dan is opnieuw proberen zinvol */
  const ran = useRef<string>(undefined);
  const revivals = useRef<number[]>([]);
  const reviving = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Staat hij op pauze omdat jij dat wilde? */
  const wantsPlay = useRef(true);
  useEffect(() => () => clearTimeout(reviving.current), []);
  /** false = vaak genoeg geprobeerd */
  const revive = () => {
    if (!live || casting) return false;
    if (reviving.current) return true;
    const recent = revivals.current.filter((t) => Date.now() - t < REVIVE_WINDOW);
    if (recent.length >= REVIVE.length) return false;
    setStatus('loading');
    reviving.current = setTimeout(() => { revivals.current = [...recent, Date.now()]; restart(); }, REVIVE[recent.length]);
    return true;
  };

  // MARK: Snel doorzappen: pas verbinden als je even blijft hangen
  const [held, setHeld] = useState(false);
  const lastZap = useRef(0);
  const holding = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(holding.current), []);

  // MARK: Live tv verder kijken vanaf je pauze
  /** Zender die niet live speelt maar vanaf een eerder moment, uit de opname van de aanbieder. from = tijdstip bij 0 seconden */
  const [shift, setShift] = useState<{ url: string; from: number; startAt: number; openedAt: number }>();
  /** Net hervat: zoveel seconden liep je toen achter. Springt de speler naar live, dan zie je dat hieraan */
  const resumed = useRef<{ behind: number; at: number }>(undefined);
  /** Weggevallen tijdens een pauze: pas opnieuw openen als je verder kijkt */
  const dropped = useRef(false);
  const goLive = (message?: string) => {
    reset(0);
    setAttempt((n) => n + 1);
    if (message) setHint(message);
  };
  /** Het moment dat nu in beeld is */
  const moment = (late = behind) => Date.now() - late * 1000;
  /** false = de aanbieder bewaart deze zender niet */
  const openShift = (at: number, index = engineIndex) => {
    const oldest = Date.now() - choices.liveWindow * 60_000;
    const next = channel && choices.liveRewind && !casting ? shiftedLive(channel, Math.max(at, oldest)) : undefined;
    if (!next) return false;
    reset(0);
    const startAt = Math.max(0, (Math.max(at, oldest) - next.from) / 1000);
    setShift({ ...next, startAt, openedAt: Date.now() });
    lag.current = next.from / 1000;
    last.current = { position: startAt, duration: 0 };
    setBehind(Math.max(0, Math.round((Date.now() - Math.max(at, oldest)) / 1000)));
    setEngineIndex(index);
    setAttempt((n) => n + 1);
    return true;
  };

  const reset = (startAt: number) => {
    setShift(undefined);
    resumed.current = undefined;
    dropped.current = false;
    clearTimeout(reviving.current);
    reviving.current = undefined;
    wantsPlay.current = true;
    chosenTracks.current = { audio: false, subtitles: false, byHand: false };
    wantedSubtitle.current = { tries: 0 };
    setStatus('loading'); setErrorText(undefined); setStarted(false); setPlaying(true); setCue(''); setTracks(NO_TRACKS);
    stalls.current = [];
    lag.current = undefined;
    openedAt.current = undefined;
    setBehind(0);
    setTime((t) => ({ position: startAt, duration: t.duration }));
  };
  /** Dezelfde stream opnieuw openen, vanaf waar je was. */
  const restart = (index = engineIndex) => {
    if (shift && openShift(moment(), index)) return;
    const at = live ? 0 : last.current.position || request.startAt || 0;
    reset(at);
    setRequest({ ...request, startAt: at });
    setEngineIndex(index);
    setAttempt((n) => n + 1);
  };
  const switchTo = (next: PlaybackRequest) => {
    setSegments([]); setChapters([]); skipped.current = undefined;
    saveRef.current();
    last.current = { position: 0, duration: 0 };
    reset(next.startAt ?? 0);
    ran.current = undefined;
    revivals.current = [];
    if (live) {
      clearTimeout(holding.current);
      const quick = Date.now() - lastZap.current < 900;
      lastZap.current = Date.now();
      setHeld(quick);
      if (quick) holding.current = setTimeout(() => setHeld(false), 300);
    }
    setTime({ position: next.startAt ?? 0, duration: 0 });
    setEngineIndex(0);
    setRequest(next);
    touch();
  };

  // MARK: Chromecast
  const cast = useCast();
  const onTV = !!cast.device;
  const [casting, setCasting] = useState(onTV);
  useEffect(() => {
    // Verbonden of verbroken: op het andere scherm verder waar je was
    if (onTV === casting) return;
    restart(0);
    setCasting(onTV);
    setHint(onTV ? `Verbonden met ${cast.device?.name}` : `Verder op je ${DEVICE}`);
    touch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onTV]);
  useEffect(() => { if (cast.message) { setHint(cast.message); touch(); } }, [cast.message, touch]);
  const openCast = (anchor: MenuAnchor) => {
    if (!castAvailable) { setHint('Chromecast werkt alleen in de eigen Watchtivo-app'); touch(); return; }
    findDevices();
    setMenu({ kind: 'cast', anchor });
  };
  const castItems: MenuItem[] = [
    ...cast.devices.map((d) => ({ key: d.id, label: cast.connecting === d.id ? `${d.name}…` : d.name, icon: 'television' as const, checked: cast.device?.id === d.id, onPress: () => { if (cast.device?.id !== d.id) connectCast(d); } })),
    ...(cast.devices.length ? [] : [{ key: 'none', label: 'Zoeken naar tv\'s…', icon: 'television' as const, dimmed: true, stay: true }]),
    ...(cast.device ? [{ key: 'stop', label: 'Stoppen op de tv', icon: 'cast-off' as const, onPress: stopCast }] : []),
  ];

  // MARK: Live tv
  const now = useNow();
  const groups = useLiveGroups(library.snapshot, live ? library.playlists : []);
  const channel = useMemo(() => (live ? library.snapshot.channels.find((c) => c.id === request.itemID) : undefined), [live, library.snapshot, request.itemID]);
  const folder = useMemo(() => (channel ? groups.flatMap((g) => g.folders).find((f) => f.channels.some((c) => c.id === channel.id)) : undefined), [groups, channel]);
  const kept = channel?.epgID ? library.epg[channel.epgID] : undefined;
  // Staat er in de tv-gids van de app niets (meer) voor nu, dan bij de aanbieder zelf kijken
  const [asked, setAsked] = useState<{ channel: string; list: Programme[] }>();
  const missing = !!channel && !nowAndNext(kept, now).now;
  useEffect(() => {
    if (!channel || !missing) return;
    let alive = true;
    const t = setTimeout(() => { library.channelGuide(channel).then((list) => { if (alive) setAsked({ channel: channel.id, list }); }).catch(() => {}); }, 1200);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id, missing]);
  const programmes = missing && asked?.channel === channel?.id && asked?.list.length ? asked.list : kept;
  const guide = nowAndNext(programmes, now);
  // Terugkijken: de tv-gids van die dag erbij zoeken, voor het programma van toen en wat erna kwam
  const aired = request.aired;
  const airedChannel = useMemo(() => (aired ? library.snapshot.channels.find((c) => (c.key ?? c.id) === aired.channelID) : undefined), [aired, library.snapshot]);
  const [airedGuide, setAiredGuide] = useState<Programme[]>();
  useEffect(() => {
    if (!airedChannel) return;
    let alive = true;
    library.channelGuide(airedChannel).then((list) => { if (alive) setAiredGuide(list); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airedChannel?.id]);
  const guideChannel = channel ?? airedChannel;
  const openChannel = (c: Channel) => {
    setPanel(undefined);
    if (!c.streamURL || c.id === request.itemID) return;
    if (c.key) addRecentChannel(c.key);
    switchTo({ itemID: c.id, kind: 'live', url: c.streamURL, title: c.name, imageURL: c.logoURL, listID: request.listID });
  };
  // Zappen in dezelfde lijst en volgorde als waar je de zender koos
  const chosen = useMemo(() => request.listID === 'all' ? allChannels(groups, choices.channelSort) : request.listID === 'favorites' ? favoriteChannels(groups, favorites, choices.channelFavSort) : groups.flatMap((g) => g.folders).find((f) => f.key === request.listID)?.channels, [groups, favorites, request.listID, choices.channelFavSort, choices.channelSort]);
  const zapList = useMemo(() => {
    const list = chosen?.some((c) => c.id === request.itemID) ? chosen : folder?.channels ?? [];
    return list.filter((c) => c.streamURL);
  }, [chosen, folder, request.itemID]);
  const zap = (step: 1 | -1) => {
    const list = zapList;
    if (list.length < 2) return undefined;
    const i = list.findIndex((c) => c.id === request.itemID);
    return () => openChannel(list[(i + step + list.length) % list.length]);
  };
  /** Achterstand op live: kloktijd min speeltijd, vergeleken met het kleinste verschil tot nu toe */
  const lag = useRef<number>(undefined);
  const [behind, setBehind] = useState(0);
  const livePaused = live && started && !playing && status === 'ready';
  // Tijdens een pauze loopt de achterstand door, ook als de speler zelf niets meer laat weten
  useEffect(() => {
    if (!livePaused) return;
    let from = Date.now();
    const t = setInterval(() => {
      const passed = Math.floor((Date.now() - from) / 1000);
      if (passed < 1) return;
      from += passed * 1000;
      setBehind((b) => b + passed);
    }, 250);
    return () => clearInterval(t);
  }, [livePaused]);
  /** Sinds wanneer deze zender loopt: vanaf dan is er een buffer om in terug te spoelen */
  const openedAt = useRef<number>(undefined);
  const canBack = live ? Math.min(choices.liveWindow * 60, shift ? Infinity : openedAt.current ? (Date.now() - openedAt.current) / 1000 : 0) - behind : Infinity;

  // MARK: Afleveringen
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  useEffect(() => {
    const series = request.seriesID ? library.seriesByID(request.seriesID) : undefined;
    if (!series) return;
    let alive = true;
    library.episodes(series).then((list) => { if (alive) setEpisodes(list); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.seriesID]);
  // Uit een andere versie gestart: dan is het nummer anders, maar het seizoen en de aflevering niet
  const place = /S(\d+)\D+E(\d+)/.exec(request.subtitle ?? '');
  const episode = episodes.find((e) => e.id === request.itemID) ?? (place ? episodes.find((e) => e.season === Number(place[1]) && e.number === Number(place[2])) : undefined);

  // MARK: Bekeken-vinkje
  const begun = useRef<string>(undefined);
  useEffect(() => {
    // Opnieuw begonnen aan iets wat je al had gezien: het vinkje vervalt tot het weer uit is
    if (live || request.archive || !started || begun.current === request.itemID) return;
    begun.current = request.itemID;
    startAgain(request.seriesID ? [request.itemID, request.seriesID] : [request.itemID]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, request.itemID]);
  const allSeen = !!request.seriesID && episodes.length > 0 && episodes.every((e) => watched.has(e.id));
  // Alle afleveringen gezien? Dan krijgt de serie zelf ook een vinkje
  useEffect(() => { if (allSeen && request.seriesID && begun.current === request.itemID) markWatched(request.seriesID); }, [allSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  const subtitle = episode ? `S${episode.season}: E${episode.number} · ${episodeDisplayTitle(episode.title, episode.number)}` : request.subtitle;
  /** Dezelfde aflevering in alle versies van de serie */
  const versions = async (e: Episode) => (await Promise.all(library.seriesVariants(request.seriesID ?? '').map(async (v) => ({ v, eps: await library.episodes(v).catch(() => [] as Episode[]) }))))
    .flatMap(({ v, eps }) => { const x = eps.find((y) => y.season === e.season && y.number === e.number); return x?.streamURL ? [{ v, e: x, url: x.streamURL }] : []; });
  /** Van een Jellyfin-server alle versies, zodat ook daar de beste wordt gekozen */
  const allVersions = async (e: Episode, again = false) => (await Promise.all((await versions(e)).map(async (x) => {
    if (!library.onServer(x.v.playlistID)) return [x];
    const list = await library.versions(x.v.playlistID, x.e.id.replace(/^ep-/, ''), again).catch(() => []);
    return list.length ? list.map((y) => ({ v: { ...x.v, name: y.name }, e: { ...x.e, tech: y.tech }, url: y.url })) : [x];
  }))).flat();
  const picking = useRef<string>(undefined);
  /** Aflevering meteen afspelen, in de versie die bovenaan staat volgens Instellingen → Speler → Bronnen sorteren */
  const pickEpisode = async (e: Episode) => {
    setPanel(undefined);
    const { streamURL } = e;
    if (!streamURL || e.id === episode?.id || darkNow.current?.item === e.id) return;
    picking.current = e.id;
    const found = allVersions(e).catch(() => []);
    const title = (nextMeta?.id === e.id ? nextMeta.title : undefined) ?? episodeDisplayTitle(e.title, e.number);
    await goDark({ item: e.id, line: `S${e.season}: E${e.number}`, title }, async () => playEpisode({ ...e, streamURL }, await found));
  };
  const playEpisode = (e: Episode & { streamURL: string }, list: Awaited<ReturnType<typeof allVersions>>) => {
    // Ondertussen iets anders gekozen
    if (picking.current !== e.id || closed.current) return;
    const [best] = sortSources(list.map(({ v, e: x, url }) => ({ id: v.id, url, playlistName: '', rawName: v.name, tech: x.tech, play: () => {} })));
    const p = progress[e.id];
    switchTo({ ...request, itemID: e.id, url: best?.url ?? e.streamURL, subtitle: `S${e.season} · E${e.number}`, imageURL: e.imageURL ?? request.imageURL, startAt: p && !isFinished(p) ? p.position : 0 });
    if (darkNow.current) setVisible(false);
  };

  // MARK: Even donker: tussen twee afleveringen en bij het overslaan van een intro
  const blackout = useRef<BlackoutHandle>(null);
  /** item = de aflevering die eraan komt; target = de plek waar hij naartoe springt */
  type Dark = { run: number; /** Helemaal donker sinds */ since?: number; item?: string; line?: string; title?: string; target?: number; near?: number };
  const [dark, setDark] = useState<Dark>();
  const darkNow = useRef<Dark>(undefined);
  darkNow.current = dark;
  const darkRuns = useRef(0);
  const [reached, setReached] = useState(false);
  const fading = useRef<ReturnType<typeof setInterval>>(undefined);
  /** Geluid in stapjes weg of terug */
  const fadeSound = (on: boolean, duration: number) => {
    clearInterval(fading.current);
    const steps = 6;
    let n = 0;
    fading.current = setInterval(() => {
      n += 1;
      surface.current?.setVolume(volume.current * (on ? n : steps - n) / steps);
      if (n >= steps) clearInterval(fading.current);
    }, duration / steps);
  };
  useEffect(() => () => clearInterval(fading.current), []);
  const goDark = async (info: Omit<Dark, 'run' | 'since'>, then: () => void | Promise<void>) => {
    // Op de tv of op pauze: dan gewoon meteen
    if (casting || !started || !playing) { await then(); return; }
    const run = ++darkRuns.current;
    setReached(false);
    setVisible(false);
    setDark({ ...info, run });
    fadeSound(false, CLOSING - 60);
    await blackout.current?.close();
    if (closed.current || darkRuns.current !== run) return;
    clearInterval(fading.current);
    setDark({ ...info, run, since: Date.now() });
    await then();
  };
  const arrived = !!dark?.since && status === 'ready' && (dark.item ? request.itemID === dark.item && started : reached);
  useEffect(() => {
    if (!dark?.since) return;
    const failed = status === 'error';
    const least = dark.item ? TITLE_TIME : 0;
    const t = setTimeout(() => {
      if (!arrived) touch();
      fadeSound(true, 500);
      blackout.current?.open().then((done) => { if (done && !closed.current) setDark((d) => (d?.run === dark.run ? undefined : d)); });
    }, failed ? 0 : arrived ? Math.max(120, dark.since + least - Date.now()) : Math.max(0, dark.since + (dark.item ? DARK_NEXT : DARK_SEEK) - Date.now()));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark, arrived, status === 'error']);

  // MARK: Intro overslaan en volgende aflevering
  const [published, setSegments] = useState<Segment[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const segments = useMemo(() => merge(request.seriesID ? chapterSegments(chapters, time.duration) : [], published), [chapters, published, time.duration, request.seriesID]);
  const marks = useMemo(() => timelineMarks(chapters, segments, time.duration), [chapters, segments, time.duration]);
  const skipped = useRef<Segment>(undefined);
  /** TMDB-nummer van deze film of serie, voor introtijden en online ondertitels */
  const findOwn = () => (request.seriesID ? library.seriesByID(request.seriesID) : library.movieByID(request.itemID));
  const findTMDB = async (): Promise<number | undefined> => {
    const own = findOwn();
    if (own?.tmdbID) return own.tmdbID;
    return (await TMDB.resolve(undefined, own?.title ?? request.title, own?.year, request.seriesID ? 'series' : 'movie'))?.id;
  };
  const wantsSegments = choices.skipIntro || choices.nextButton;
  const known = started && time.duration > 0;
  useEffect(() => {
    if (!episode || !known || !wantsSegments) return;
    let alive = true;
    findTMDB().then((id) => (id ? episodeSegments(id, episode.season, episode.number, time.duration, () => TMDB.seriesIMDb(id)) : [])).then((list) => { if (alive) setSegments(list); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode?.id, known, wantsSegments]);
  const following = episode ? episodes.slice(episodes.indexOf(episode) + 1).find((e) => e.streamURL) : undefined;
  const intro = choices.skipIntro && status === 'ready' ? segmentAt(segments, time.position) : undefined;
  const credits = segments.find((s) => s.kind === 'credits' && s.start > time.duration * 0.5);
  /** Automatisch = bij de aftiteling, of een halve minuut voor het einde als we die niet kennen */
  const nextFrom = choices.nextBefore ? time.duration - choices.nextBefore : credits?.start ?? time.duration - 30;
  const showNext = !!following && choices.nextButton && time.duration > 120 && time.position >= nextFrom && !sleepAtEnd;
  /** "Aftiteling" gekozen: de kaart blijft weg voor deze aflevering */
  const [noCard, setNoCard] = useState<string>();
  const [nextMeta, setNextMeta] = useState<{ id: string; title?: string; image?: string }>();
  const nextSoon = !!following && choices.nextButton && time.duration > 120 && time.position >= nextFrom - 60;
  useEffect(() => {
    // Beeld en titel van de volgende alvast ophalen
    if (!nextSoon || !following) return;
    let alive = true;
    findTMDB().then((id) => (id ? TMDB.seasonEpisodes(id, following.season) : [])).then((list) => {
      const m = list.find((x) => x.number === following.number);
      // Het beeld alvast klaarzetten: anders verspringt de kaart als het binnenkomt
      const image = m?.stillURL ?? following.imageURL;
      if (image) Image.prefetch(image).catch(() => {});
      if (alive) setNextMeta({ id: following.id, title: m?.name, image: m?.stillURL });
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextSoon, following?.id]);
  const nextInfo: NextInfo | undefined = showNext && following && noCard !== request.itemID ? {
    id: following.id, line: `S${following.season}: E${following.number}`,
    title: (nextMeta?.id === following.id ? nextMeta.title : undefined) ?? episodeDisplayTitle(following.title, following.number),
    image: (nextMeta?.id === following.id ? nextMeta.image : undefined) ?? following.imageURL ?? request.imageURL,
  } : undefined;
  const autoSkip = intro?.kind === 'recap' ? choices.autoSkipRecap : choices.autoSkipIntro;
  const skipSegment = (s: Segment) => {
    skipped.current = s;
    const target = s.end!;
    goDark({ target, near: Math.max(3, Math.min(12, (target - time.position) / 2)) }, () => { seek(target); setVisible(false); }).catch(() => {});
  };
  useEffect(() => {
    // Eén keer per intro, zodat je hem met terugspoelen alsnog kunt bekijken
    if (!intro || !autoSkip || skipped.current === intro) return;
    skipSegment(intro);
    setHint(intro.kind === 'recap' ? 'Samenvatting overgeslagen' : 'Intro overgeslagen');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro, autoSkip]);

  // MARK: Pauzescherm: een poos op pauze, dan logo en beschrijving
  const vod = !live && !request.archive;
  const paused = vod && started && !playing && status === 'ready';
  const atEnd = time.duration > 0 && time.position > time.duration - 2;
  const canRest = paused && !casting && !atEnd && !locked && !menu && !panel && !scrubbing;
  const [resting, setResting] = useState(false);
  useEffect(() => {
    // Elke tik begint opnieuw te tellen
    setResting(false);
    if (!canRest) return;
    const t = setTimeout(() => { setResting(true); setVisible(false); }, PAUSE_SCREEN_DELAY);
    return () => clearTimeout(t);
  }, [canRest, activity]);
  const loadPauseInfo = async (): Promise<PauseInfo> => {
    const own = findOwn();
    const item = await TMDB.resolve(own?.tmdbID, own?.title ?? request.title, own?.year, request.seriesID ? 'series' : 'movie');
    const [details, season] = await Promise.all([
      item ? TMDB.detailsOrUndefined(item) : undefined,
      item && episode ? TMDB.seasonEpisodes(item.id, episode.season) : [],
    ]);
    const meta = season.find((e) => e.number === episode?.number);
    const about = item?.overview || details?.overview || (own && 'plot' in own ? own.plot : undefined);
    return {
      logoURL: details?.logoURL ?? request.logoURL,
      line: episode ? `S${episode.season}: E${episode.number} · ${meta?.name ?? episodeDisplayTitle(episode.title, episode.number)}` : metaLine(tmdbYear(item) ?? own?.year, details, 'movie'),
      plot: meta?.overview || episode?.plot || about,
    };
  };


  // MARK: Trakt en Simkl: doorgeven wat je kijkt, terwijl je kijkt
  useScrobble({
    item: `${request.itemID}|${episode?.id ?? ''}`, active: vod && known && (!request.seriesID || !!episode), playing,
    percent: time.duration > 0 ? (time.position / time.duration) * 100 : 0, finished: (percent) => percent > 93,
    key: async () => { const id = await findTMDB(); return !id ? undefined : request.seriesID ? episode && `episode:${id}:${episode.season}:${episode.number}` : `movie:${id}`; },
  });

  // MARK: Taal van geluid en ondertiteling (Instellingen → Speler)
  const chosenTracks = useRef<{ audio: boolean; subtitles: boolean; /** Zelf een ondertitel gekozen of uitgezet: dan blijft de app eraf */ byHand: boolean; /** Bij welk geluid de ondertitel is gekozen */ heard?: boolean; /** Net gekozen geluid: de speler meldt soms nog even het vorige */ audioID?: string; at?: number }>({ audio: false, subtitles: false, byHand: false });
  /** De ondertitel die aan hoort te staan. Een groot bestand is soms nog aan het openen en vergeet de keuze: dan nog eens vragen */
  const wantedSubtitle = useRef<{ id?: string; tries: number }>({ tries: 0 });
  const selectAudio = (id: string) => { Object.assign(chosenTracks.current, { audioID: id, at: Date.now() }); surface.current?.selectAudio(id); };
  const selectSubtitle = (id?: string) => { wantedSubtitle.current = { id, tries: 0 }; surface.current?.selectSubtitle(id); };
  // MARK: Ondertitels van OpenSubtitles
  const canSearch = onlineSubtitlesReady && vod && !casting;
  const [online, setOnline] = useState<ChosenSubtitle & { itemID: string; cues: Cue[] }>();
  const mine = online?.itemID === request.itemID && !casting ? online : undefined;
  const onlineCue = useCue(mine?.cues, time.position, playing && status === 'ready' && !scrubbing, mine?.offset ?? 0);
  /** Resultaten per taal; undefined = nog aan het zoeken */
  const [results, setResults] = useState<Record<string, OnlineSubtitle[] | 'failed' | undefined>>({});
  const targetKey = `${request.itemID}|${episode?.id ?? ''}`;
  useEffect(() => { setResults({}); }, [targetKey]);
  /** Naam van deze versie, met die van het bestand erachter */
  const fileName = () => `${library.movieVariants(request.itemID).find((m) => m.streamURL === request.url)?.name ?? ''} ${request.url.split(/[?#]/)[0].split('/').pop() ?? ''}`;
  const lookFor = async (language: string) => {
    if (Array.isArray(results[language])) return;
    setResults((r) => ({ ...r, [language]: undefined }));
    const put = (list: OnlineSubtitle[] | 'failed') => setResults((r) => ({ ...r, [language]: list }));
    try {
      const id = await findTMDB();
      if (!id || (request.seriesID && !episode)) { put([]); return; }
      const target: SubtitleTarget = episode ? { tmdb: id, season: episode.season, episode: episode.number } : { tmdb: id };
      put(await searchSubtitles(target, language, fileName()));
    } catch { put('failed'); }
  };
  const showOnline = async (choice: ChosenSubtitle, itemID: string, quiet = false) => {
    try {
      if (!quiet) setHint('Ondertitel ophalen…');
      const cues = await openSubtitle(choice.fileID);
      selectSubtitle(undefined);
      setCue('');
      setTracks((t) => ({ ...t, subtitleID: undefined }));
      setOnline({ ...choice, itemID, cues });
      keepSubtitle(itemID, choice).catch(() => {});
      if (!quiet) setHint(`${choice.label} staat aan`);
    } catch (e) {
      if (!quiet) setHint(e instanceof SubtitleError ? e.message : 'Deze ondertitel is niet op te halen');
    }
  };
  /** Ondertitel die bij de instelling en het geluid past; geeft terug wat er nu aan staat */
  const followAudio = (t: TrackState) => {
    chosenTracks.current.subtitles = true;
    chosenTracks.current.heard = heardIn(t, choices.subtitleLang);
    const { wanted, id } = autoSubtitle(t, choices, live);
    if (id) { if (id !== t.subtitleID) selectSubtitle(id); return id; }
    if (wanted || (!t.subtitleID && !wantedSubtitle.current.id)) return t.subtitleID;
    selectSubtitle(undefined);
    setCue('');
    return undefined;
  };
  const stopOnline = () => { if (!online) return; setOnline(undefined); keepSubtitle(online.itemID).catch(() => {}); };
  const shiftOnline = (by: number) => {
    if (!mine) return;
    const offset = by ? Math.round((mine.offset + by) * 10) / 10 : 0;
    setOnline({ ...mine, offset });
    keepSubtitle(mine.itemID, { fileID: mine.fileID, label: mine.label, offset }).catch(() => {});
  };
  useEffect(() => {
    // De vorige keer een ondertitel gekozen? Dan staat die er weer
    if (!canSearch) return;
    let alive = true;
    const itemID = request.itemID;
    chosenSubtitle(itemID).then((c) => { if (alive && c) showOnline(c, itemID, true); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.itemID, canSearch]);

  const onTracks = (t: TrackState) => {
    const next = { ...t };
    // Staat er een ondertitel van OpenSubtitles aan, dan die uit het bestand niet ook nog
    if (mine) {
      chosenTracks.current.subtitles = true;
      chosenTracks.current.byHand = true;
      wantedSubtitle.current = { tries: 0 };
      if (t.subtitleID) surface.current?.selectSubtitle(undefined);
      next.subtitleID = undefined;
    }
    // AetherEngine meldt de sporen soms voordat hij weet welk er speelt; te vroeg kiezen laat hem de zender opnieuw laden
    if (!chosenTracks.current.audio && t.audio.length > 1 && (t.audioID || engine !== 'aether')) {
      chosenTracks.current.audio = true;
      const track = findTrack(t.audio, choices.audioLang);
      if (track && track.id !== t.audioID) { selectAudio(track.id); next.audioID = track.id; }
    }
    if (Date.now() - (chosenTracks.current.at ?? 0) < 3000) next.audioID = chosenTracks.current.audioID;
    // Soms is pas later bekend welk geluid er speelt: dan nog eens kijken
    const { subtitles: done, byHand, heard } = chosenTracks.current;
    const now = heardIn(next, choices.subtitleLang);
    if (t.subtitles.length && !byHand && (!done || (now !== undefined && now !== heard))) next.subtitleID = followAudio(next);
    else {
      const want = wantedSubtitle.current;
      if (want.id && want.id !== t.subtitleID && t.subtitles.some((x) => x.id === want.id)) {
        if (want.tries < 3) { want.tries += 1; surface.current?.selectSubtitle(want.id); }
        next.subtitleID = want.id;
      }
    }
    setTracks(next);
  };

  // MARK: Andere bronnen (zelfde titel of zender in een andere kwaliteit of playlist)
  interface OtherSource { id: string; label: string; /** Beeld en grootte */ note?: string; url: string; /** Playlist of server waar hij vandaan komt */ from?: string; channel?: Channel }
  const [sources, setSources] = useState<OtherSource[]>([]);
  /** Titel met beeld en grootte erachter; is daar niets over bekend, dan de naam die de aanbieder eraan gaf */
  const sourceOf = (name: string, tech: Episode['tech'], address: string, from: string | undefined, i: number): OtherSource => {
    const t = { ...techFromName(name), ...tech };
    const note = [[t.resolution, t.hdr === 'SDR' ? undefined : t.hdr].filter(Boolean).join(' '), formatSize(t.sizeBytes)].filter(Boolean).join(' · ');
    return { id: `${address}|${i}`, label: note ? request.title : name, note: note || undefined, url: address, from };
  };
  const loadSources = async () => {
    if (live) {
      setSources(channel ? channelSources(channel, library).map((x) => ({ ...x, from: x.channel.playlistID })) : []);
    } else if (request.seriesID) {
      if (!episode) return;
      const list = (all: Awaited<ReturnType<typeof allVersions>>) => all.map((x, i) => sourceOf(x.v.name, x.e.tech, x.url, x.v.playlistID, i));
      const known = await versions(episode);
      setSources(list(known));
      // De server zoekt ondertussen naar de nieuwste links
      if (known.some((x) => library.onServer(x.v.playlistID))) setSources(list(await allVersions(episode, true)));
    } else {
      const known = library.movieVariants(request.itemID).filter((m) => m.streamURL);
      const all = known.map((m, i) => ({ mine: !library.onServer(m.playlistID), source: sourceOf(m.name, undefined, m.streamURL!, m.playlistID, i) }));
      setSources(all.map((x) => x.source));
      // Speelt hij van de server, dan staat het nummer in het adres; ook als de film in geen playlist staat
      const theirs = new Map(known.filter((m) => library.onServer(m.playlistID) && m.streamID).map((m) => [m.streamID!, m.playlistID]));
      const here = serverItem(request.url);
      if (here) theirs.set(here.item, here.playlist);
      if (!theirs.size) return;
      const lists = await Promise.all([...theirs].map(([item, playlist]) => library.versions(playlist, item, true).then((l) => l.map((x) => ({ x, playlist }))).catch(() => [])));
      const found = lists.flat().map(({ x, playlist }, i) => sourceOf(x.name, x.tech, x.url, playlist, known.length + i));
      if (found.length) setSources([...all.filter((x) => x.mine).map((x) => x.source), ...found]);
    }
  };
  const pickSource = (s: (typeof sources)[number]) => {
    if (s.url === request.url) return;
    if (s.channel) { openChannel(s.channel); return; }
    const at = last.current.position || request.startAt || 0;
    switchTo({ ...request, url: s.url, startAt: at });
  };

  // MARK: Slaaptimer
  const [sleep, setSleep] = useState<{ minutes: number; at: number }>();
  const leave = () => exit(() => { if (router.canGoBack()) router.back(); else router.replace('/'); });
  useEffect(() => {
    if (!sleep) return;
    const t = setTimeout(() => { surface.current?.pause(); leave(); }, Math.max(0, sleep.at - Date.now()));
    return () => clearTimeout(t);
  }, [sleep]);

  const current = useRef(request);
  current.current = request;
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);
  /** De server kent dit nummer niet meer: zoek dezelfde bron opnieuw op, en anders neemt de server de eerste die er wel is. */
  const findAgain = async (was: PlaybackRequest, other: string, startAt: number) => {
    const here = serverItem(was.url);
    const list = here ? await Promise.race([library.versions(here.playlist, here.item, true).catch(() => []), new Promise<never[]>((done) => setTimeout(() => done([]), 20_000))]) : [];
    // Ondertussen iets anders gekozen
    if (current.current !== was || closed.current) return;
    const again = sameSource(was.seriesID ?? was.itemID, list);
    switchTo({ ...was, url: again && again.url !== was.url ? again.url : other, startAt });
  };

  // Verder met een bron van je server: ondertussen kijken of hij daar nog zo heet, dan hoef je niet op een foutmelding te wachten
  useEffect(() => {
    const was = current.current;
    const here = was.startAt && !live && !file ? serverItem(was.url) : undefined;
    const version = was.url.match(/[?&]mediaSourceId=([^&]+)/i)?.[1];
    if (!here || !version) return;
    library.versions(here.playlist, here.item).then((list) => {
      if (current.current !== was || closed.current || ran.current === was.itemID || !list.length || list.some((x) => x.url.includes(version))) return;
      const again = sameSource(was.seriesID ?? was.itemID, list);
      if (again) switchTo({ ...was, url: again.url });
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // MARK: Meldingen van de speler
  const onStatus = (next: 'loading' | 'ready' | 'error', message?: string) => {
    if (next === 'error' && live && !casting && !wantsPlay.current && started) {
      // Tijdens een pauze: laat staan wat er staat en open de zender pas weer als je verder kijkt
      dropped.current = true;
      return;
    }
    if (next === 'error' && shift && engineIndex + 1 >= engines.length) {
      goLive('Pauze niet bewaard, je kijkt live');
      return;
    }
    if (next === 'error' && casting) {
      setErrorText(message);
    } else if (next === 'error') {
      const known = ran.current === request.itemID;
      if (known && revive()) return;
      // Volgende speler proberen, vanaf waar je was
      if (engineIndex + 1 < engines.length) { restart(engineIndex + 1); return; }
      // Vaak is de vorige zender op de server nog niet afgesloten: één keer opnieuw
      if (!known && !revivals.current.length && (engine !== 'apple' || appleCanOpen(request.url)) && revive()) return;
      // De gekozen versie bestaat op de server niet meer: dan de eerste die er wel is
      const other = withoutVersion(request.url);
      if (other) { setStatus('loading'); findAgain(request, other, time.position || request.startAt || 0); return; }
      setErrorText(engine === 'apple' && !appleCanOpen(request.url)
        ? `Dit is een .${fileType(request.url)}-bestand. Dat speelt pas in de eigen Watchtivo-app, niet in Expo Go.`
        : message ?? 'Deze stream kan niet worden afgespeeld.');
      saveRef.current();
    } else if (next === 'loading' && started && Date.now() - lastAction.current > 5000) stalls.current.push(Date.now());
    if (next === 'ready') { setStarted(true); ran.current = request.itemID; openedAt.current ??= Date.now(); }
    setStatus(next);
  };
  // Blijft het hangen zonder foutmelding, dan niet eindeloos laten draaien: de andere speler proberen, of zeggen wat er is
  useEffect(() => {
    if (casting || held || status !== 'loading') return;
    // AetherEngine probeert het zelf ook een tijdje
    const patience = !live ? 40_000 : ran.current !== request.itemID ? 30_000 : engine === 'aether' ? 25_000 : 12_000;
    const t = setTimeout(() => { if (wantsPlay.current && !reviving.current) onStatus('error', live ? 'De zender reageert niet.' : 'De server reageert niet.'); }, patience);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, casting, held, status, engine, request.itemID, attempt]);
  /** Een zender staat er meestal zo: het laadicoon komt bij live tv pas als het echt langer duurt */
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!live || status !== 'loading') return;
    const t = setTimeout(() => setSlow(true), LIVE_LOADER_DELAY);
    return () => clearTimeout(t);
  }, [live, status, request.itemID]);
  const showLoader = status === 'loading' && (!live || slow);
  /** Hoe vaak de tijd verder liep terwijl er nog "laden" stond */
  const moving = useRef({ position: -1, steps: 0 });
  const onTime = (position: number, duration: number) => {
    // Loopt de tijd gewoon door, dan speelt het: een speler vergeet dat soms te melden en dan bleef het laadrondje staan
    const step = position - moving.current.position;
    moving.current = { position, steps: status === 'loading' && step > 0.05 && step < 3 ? moving.current.steps + 1 : 0 };
    if (moving.current.steps >= 2) { moving.current.steps = 0; onStatus('ready'); }
    last.current = { position, duration };
    // Na het overslaan: speelt hij op de nieuwe plek, dan mag het beeld weer op
    const d = darkNow.current;
    if (d?.since && d.target !== undefined && Math.abs(position - d.target) < d.near!) setReached(true);
    // Bij live tv is er geen tijdbalk: één keer per seconde bijwerken is genoeg
    if (!scrubbing) setTime((t) => (live && Math.floor(t.position) === Math.floor(position) ? t : { position, duration }));
    if (live) {
      const difference = Date.now() / 1000 - position;
      lag.current = shift ? shift.from / 1000 : Math.min(lag.current ?? difference, difference);
      let late = Math.max(0, Math.round(difference - lag.current));
      // Verder achter dan de zender openstaat kan niet: dan begon de speler opnieuw te tellen
      if (!shift && openedAt.current && late > (Date.now() - openedAt.current) / 1000 + 30) { lag.current = difference; late = 0; }
      const from = resumed.current;
      if (from && !shift) {
        const since = (Date.now() - from.at) / 1000;
        if (since > 10) resumed.current = undefined;
        else if (late < from.behind - 6) {
          // De speler sprong naar live, omdat de zender maar kort bewaard blijft
          resumed.current = undefined;
          if (openShift(from.at - from.behind * 1000)) return;
          setHint('Pauze niet bewaard, je kijkt live');
        }
      }
      setBehind(late);
    }
  };
  /** quiet: de bediening niet tevoorschijn halen (dubbel tikken op het beeld) */
  const seek = (seconds: number, quiet = false) => {
    const target = Math.max(0, !live && time.duration ? Math.min(time.duration - 1, seconds) : seconds);
    lastAction.current = Date.now();
    resumed.current = undefined;
    surface.current?.seek(target);
    if (live) setBehind((b) => Math.max(0, Math.round(b - (target - last.current.position))));
    setTime((t) => ({ ...t, position: target }));
    last.current = { ...last.current, position: target };
    if (quiet) setActivity((n) => n + 1); else touch();
  };
  /** Bij live tv niet verder terug dan de buffer (sinds je de zender opende, tot het ingestelde maximum), en niet verder vooruit dan nu. */
  const skip = (seconds: number, quiet?: boolean) => {
    if (live && shift) {
      // Bijna bij: dan gewoon weer live. Verder terug dan de opname begint: die eerder openen
      if (seconds > 0 && behind - seconds < 20) { goLive(); return; }
      if (seconds < 0 && last.current.position + seconds < 0) { openShift(moment() + seconds * 1000); return; }
    }
    seek((live ? last.current.position : time.position) + (!live ? seconds : seconds > 0 ? Math.min(seconds, behind) : -Math.min(-seconds, Math.max(0, canBack))), quiet);
  };
  /** Verder kijken na een pauze bij live tv, vanaf waar je stopte */
  const resume = () => {
    const holds = engine === 'aether' && choices.liveRewind;
    if ((dropped.current || (!shift && !holds && behind > SHORT_PAUSE)) && openShift(moment())) return true;
    if (dropped.current) { goLive('Pauze niet bewaard, je kijkt live'); return true; }
    resumed.current = choices.liveRewind && !shift ? { behind, at: Date.now() } : undefined;
    return false;
  };
  /** Tijdens het laden van een zender staat het beeld even stil, maar hij is niet op pauze */
  const going = playing || (live && status === 'loading' && wantsPlay.current);
  const toggle = () => {
    lastAction.current = Date.now();
    if (live && !casting && !going && resume()) { touch(); return; }
    if (going) surface.current?.pause();
    else if (!live && time.duration && time.position > time.duration - 2) { surface.current?.seek(0); surface.current?.play(); }
    else surface.current?.play();
    setPlaying(!going);
    wantsPlay.current = !going;
    touch();
  };
  // MARK: Beeld boven de tijdbalk
  /** Veel abonnementen staan maar één verbinding toe; een tweede zou de film dan afbreken */
  const [second, setSecond] = useState(false);
  useEffect(() => {
    setSecond(false);
    if (!vod || casting || !started) return;
    if (file || serverItem(request.url)) { setSecond(true); return; }
    const host = (address: string) => address.match(/^https?:\/\/([^/]+)/i)?.[1].toLowerCase();
    const from = library.playlists.find((p) => p.kind === 'xtream' && host(p.server) === host(request.url));
    if (!from) return;
    let alive = true;
    // Even wachten: dan telt de aanbieder deze film zelf ook mee. Is alles bezet, dan later nog eens kijken:
    // een vorige film of zender telt vaak nog een tijdje mee
    const checks: ReturnType<typeof setTimeout>[] = [];
    const check = () => library.accountInfo(from).then((a) => {
      const most = a.maxConnections ?? 1;
      if (!alive || (most > 1 && most <= (a.activeConnections ?? 1))) return;
      checks.forEach(clearTimeout);
      setSecond(most > 1);
    }).catch(() => {});
    checks.push(...[8, 40, 100, 200].map((s) => setTimeout(check, s * 1000)));
    return () => { alive = false; checks.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vod, casting, started, file, request.url]);
  const secondNow = useRef(second);
  secondNow.current = second;
  const loadStill = useCallback((seconds: number) => surface.current?.still?.(seconds, secondNow.current) ?? Promise.resolve(undefined), []);
  const preview = useMemo(() => (casting ? undefined : { source: url, load: loadStill }), [casting, url, loadStill]);
  const scrub = (on: boolean) => { setScrubbing(on); if (!on) surface.current?.endStills?.(); };

  // MARK: Vegen voor geluid en helderheid
  const swipePill = useRef<SwipePillHandle>(null);
  const skipFlash = useRef<SkipFlashHandle>(null);
  /** Geluid van de film of zender zelf, van 0 tot 1; blijft gelden als je zapt of de volgende aflevering start */
  const volume = useRef(1);
  const toldLoudest = useRef(false);

  const surfaceProps = {
    ref: surface, startVolume: volume.current, url: shift?.url ?? url, title: request.title, subtitle: live ? guide.now?.title : subtitle, artwork: request.imageURL, live: live && (!shift || engine === 'apple'), startAt: shift?.startAt ?? request.startAt ?? 0, aspect, prefs,
    onStatus, onTracks,
    onPlaying: (on: boolean) => {
      // Hervat vanaf het vergrendelscherm of je koptelefoon
      if (on && live && !wantsPlay.current) { wantsPlay.current = true; if (choices.liveRewind && !shift) resumed.current = { behind, at: Date.now() }; }
      setPlaying(on);
    },
    onCue: setCue, onTime, onChapters: setChapters,
    onEnd: () => {
      // Een zender houdt niet op: de verbinding is verbroken
      if (live && !casting && !wantsPlay.current) { dropped.current = true; return; }
      if (live && shift) {
        // Aan het eind van wat er was opgenomen: ondertussen is er meer bij gekomen
        if (Date.now() - shift.openedAt > 60_000 && behind > 60 && openShift(moment())) return;
        goLive();
        return;
      }
      if (live && revive()) return;
      setPlaying(false); saveRef.current();
      if (sleepAtEnd) leave(); else if (following && choices.autoNext) pickEpisode(following); else setVisible(true);
    },
  };
  const surfaceKey = `${casting ? 'cast' : engine}|${request.itemID}|${shift?.url ?? url}|${attempt}`;
  void downloads;

  // MARK: Menu's
  const native = engine !== 'apple';
  const pickEngine = (id: 'aether' | 'ksplayer') => {
    if (!engineAvailable(id)) { setHint(`${ENGINE_NAMES[id]} werkt niet in Expo Go`); return; }
    if (id === engine) return;
    setOnceEngine(id);
    restart(0);
  };
  const nativeOption = (key: 'hardware' | 'deinterlace', label: string, icon: MenuItem['icon']): MenuItem =>
    ({ key, label, icon, checked: prefs[key], stay: true, onPress: () => { setPlayerPrefs({ [key]: !prefs[key] }); restart(); } });
  /** Waar een bron vandaan komt: een download, je server of een playlist */
  const originOf = (address: string): Origin | undefined => {
    if (address === request.url && file) return { kind: 'Download', name: 'Op dit toestel' };
    const host = (x: string) => x.match(/^https?:\/\/([^/]+)/i)?.[1].toLowerCase();
    const server = serverItem(address)?.playlist;
    const owner = server ?? library.playlists.find((p) => p.kind === 'xtream' && host(p.server) === host(address))?.id
      ?? library.movieVariants(request.itemID).find((m) => m.streamURL === address)?.playlistID
      ?? (channel ?? airedChannel ?? (request.seriesID ? library.seriesByID(request.seriesID) : library.movieByID(request.itemID)))?.playlistID;
    return originOfList(owner);
  };
  const originOfList = (id?: string): Origin | undefined => {
    const list = library.playlists.find((p) => p.id === id);
    return list ? { kind: list.kind === 'jellyfin' ? 'Jellyfin' : 'Playlist', name: list.name } : undefined;
  };
  /** Per playlist of server een kopje met de bronnen eronder */
  const sourceItems: MenuItem[] = [...new Set(sources.map((s) => s.from))].flatMap((from) => {
    const origin = originOfList(from);
    return [
      { key: `van-${from}`, heading: true, label: origin ? `${origin.kind} · ${origin.name}` : 'Overig', icon: origin?.kind === 'Jellyfin' ? 'server' as const : 'playlist-play' as const },
      ...sources.filter((s) => s.from === from).map((s) => ({ key: s.id, label: s.label, note: s.note, checked: s.url === request.url, onPress: () => pickSource(s) })),
    ];
  });
  const others = sources.length > 1 || (sources.length === 1 && sources[0].url !== request.url);
  const names = useMemo(() => (menu?.kind === 'audio' ? audioNames(tracks.audio, fileName()) : menu?.kind === 'subtitles' ? trackNames(tracks.subtitles) : []), [menu?.kind, tracks.audio, tracks.subtitles]); // eslint-disable-line react-hooks/exhaustive-deps
  const moreItems: MenuItem[] = [
    ...(guideChannel ? [{ key: 'guide', label: 'TV-gids', icon: 'calendar-month-outline' as const, onPress: () => setPanel('guide') }] : []),
    { key: 'info', label: 'Stream info', icon: 'information-outline', onPress: () => setPanel('info') },
    { key: 'sources', label: 'Andere bronnen', icon: 'access-point', wide: others, items: others
      ? sourceItems
      : [{ key: 'none', label: 'Geen andere bronnen', dimmed: true, stay: true }] },
    { key: 'sleep', label: 'Slaaptimer', icon: 'moon-waning-crescent', items: [
      { key: 'off', label: 'Uit', checked: !sleep && !sleepAtEnd, onPress: () => { setSleep(undefined); setSleepAtEnd(false); } },
      ...[15, 30, 45, 60, 90].map((m) => ({ key: String(m), label: `${m} minuten`, checked: sleep?.minutes === m, onPress: () => { setSleepAtEnd(false); setSleep({ minutes: m, at: Date.now() + m * 60_000 }); setHint(`Watchtivo stopt over ${m} minuten`); } })),
      ...(live
        ? guide.now ? [{ key: 'end', label: 'Einde programma', checked: sleep?.minutes === -1, onPress: () => { setSleep({ minutes: -1, at: guide.now!.stop }); setHint('Watchtivo stopt na dit programma'); } }] : []
        : [{ key: 'end', label: episode ? 'Einde aflevering' : 'Einde film', checked: sleepAtEnd, onPress: () => { setSleep(undefined); setSleepAtEnd(true); } }]),
    ] },
    // Buffer, beeld en speler gelden alleen op de iPhone
    ...(casting ? [] : [{ key: 'buffer', label: 'Netwerkbuffer', icon: 'arrow-down-circle-outline', items: BUFFERS.map((b) => ({ key: String(b), label: b ? `${b} seconden` : 'Automatisch', checked: prefs.buffer === b, onPress: () => { setPlayerPrefs({ buffer: b }); if (native) restart(); } })) } as MenuItem]),
    ...(casting ? [] : [{ key: 'picture', label: 'Beeld', icon: 'monitor', items: [
      // Apple regelt deze twee zelf; bij KSPlayer kun je ze aan- en uitzetten
      ...(engine === 'ksplayer' ? [nativeOption('hardware', 'Hardwareversnelling', 'chip'), nativeOption('deinterlace', 'Deinterlacing', 'view-agenda-outline')] : []),
      { key: 'aspect', label: 'Beeldverhouding', icon: 'aspect-ratio', items: ASPECTS.map(([id, label]) => ({ key: id, label, checked: aspect === id, onPress: () => setAspect(id) })) },
    ] } as MenuItem]),
    ...(casting ? [] : [{ key: 'engine', label: 'Speler', icon: 'play-box-outline', items: (['aether', 'ksplayer'] as const).map((id) => ({ key: id, label: ENGINE_NAMES[id], checked: id === engine, dimmed: !engineAvailable(id), onPress: () => pickEngine(id) })) } as MenuItem]),
  ];
  /** 1 of 0,5 s */
  const seconds = (n: number) => `${n.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
  /** De taal uit Instellingen → Speler; staat daar niets, dan die van de app. Andere talen staan onder Andere taal */
  const firstLanguage = choices.subtitleLang || choices.metaLang.slice(0, 2);
  /** Wat er in deze taal is gevonden: de naam van de taal, met erachter hoe vaak hij is opgehaald */
  const onlineItems = (language: string): MenuItem[] => {
    const list = results[language];
    const label = languageName(language) ?? language;
    if (list === undefined) return [{ key: 'busy', label: 'Zoeken…', dimmed: true, stay: true }];
    if (list === 'failed') return [{ key: 'again', label: 'Zoeken lukt niet, probeer opnieuw', stay: true, onPress: () => search(language) }];
    if (!list.length) return [{ key: 'none', label: `Geen ondertitels in het ${label}`, dimmed: true, stay: true }];
    return list.map((s) => ({ key: String(s.fileID), label, note: s.uses.toLocaleString('nl-NL'), noteIcon: 'download', checked: mine?.fileID === s.fileID, onPress: () => { showOnline({ fileID: s.fileID, label, offset: 0 }, request.itemID).catch(() => {}); } }));
  };
  const search = (language: string) => { lookFor(language).catch(() => {}); };
  const menuItems: MenuItem[] = menu?.kind === 'cast' ? castItems : menu?.kind === 'subtitles'
    ? [
        ...(canSearch ? [{ key: 'search', label: 'OpenSubtitles', icon: 'web' as const, noteIcon: mine ? 'check' as const : undefined, onOpen: () => search(firstLanguage), items: [
          ...onlineItems(firstLanguage),
          { key: 'languages', label: 'Andere taal', icon: 'translate' as const, items: LANGUAGES.filter((l) => l.code !== firstLanguage).map((l) => ({ key: l.code, label: l.name, onOpen: () => search(l.code), items: onlineItems(l.code) })) },
        ] } satisfies MenuItem] : []),
        ...(mine ? [
          { key: 'shift', label: 'Gelijkzetten', icon: 'timer-outline' as const, note: seconds(mine.offset), items: [
            { key: 'now', label: mine.offset ? `Staat ${seconds(Math.abs(mine.offset))} ${mine.offset > 0 ? 'later' : 'eerder'}` : 'Staat gelijk met de film', dimmed: true, stay: true },
            ...([-0.5, -0.1, 0.1, 0.5] as const).map((by) => ({ key: String(by), label: `${seconds(Math.abs(by))} ${by > 0 ? 'later' : 'eerder'}`, icon: (by > 0 ? 'plus' : 'minus') as MenuItem['icon'], stay: true, onPress: () => shiftOnline(by) })),
            { key: 'zero', label: 'Weer op 0,0 s', icon: 'restore' as const, dimmed: !mine.offset, stay: true, onPress: () => shiftOnline(0) },
          ] },
        ] satisfies MenuItem[] : []),
        { key: 'off', label: 'Uit', checked: !tracks.subtitleID && !mine, onPress: () => { chosenTracks.current.byHand = true; stopOnline(); selectSubtitle(undefined); setCue(''); setTracks((t) => ({ ...t, subtitleID: undefined })); } },
        ...tracks.subtitles.map((t, i) => ({ key: t.id, label: names[i], checked: tracks.subtitleID === t.id, onPress: () => { chosenTracks.current.byHand = true; stopOnline(); selectSubtitle(t.id); setTracks((x) => ({ ...x, subtitleID: t.id })); } })),
      ]
    : menu?.kind === 'audio'
      ? tracks.audio.map((t, i) => ({ key: t.id, label: names[i], checked: tracks.audioID === t.id, onPress: () => {
        selectAudio(t.id);
        const next = { ...tracks, audioID: t.id };
        // Automatisch: ondertitels gaan mee met de taal die je kiest
        if (tracks.subtitles.length && !chosenTracks.current.byHand) next.subtitleID = followAudio(next);
        setTracks(next);
      } }))
      : moreItems;
  const openTracks = (kind: 'subtitles' | 'audio') => (anchor: MenuAnchor) => {
    if (!tracks[kind].length && !(kind === 'subtitles' && canSearch)) { setHint(kind === 'audio' ? 'Geen andere audiosporen' : 'Geen ondertiteling beschikbaar'); touch(); return; }
    setMenu({ kind, anchor });
  };

  const tools: ToolProps = {
    landscape, onEpisodes: episodes.length > 1 ? () => setPanel('episodes') : undefined, onSubtitles: openTracks('subtitles'), onAudio: openTracks('audio'),
    onMore: (anchor) => { loadSources().catch(() => {}); setMenu({ kind: 'more', anchor }); }, onRotate: rotate,
  };
  const ready = status === 'ready';
  const canSkip = (ready || started) && (!live || (choices.liveRewind && !casting));
  const canForward = !live || behind > 5;
  const skipBack = live ? choices.liveStep : choices.back;
  const skipForward = live ? choices.liveStep : choices.forward;
  /** Dubbel tikken om te spoelen kan alleen als het beeld gekanteld is */
  const doubleTap = landscape && canSkip && !locked && status !== 'error';
  // Staat de bediening in beeld, dan is er geen plek voor de kaart: dan de kleine knop
  const card = !dark && !visible && !locked && !resting && !menu && !panel ? nextInfo : undefined;
  const skipButton = !dark && !card && !locked && !resting && !menu && !panel && (!!intro || (showNext && visible));
  const skipPill: Skip | undefined = !skipButton ? undefined
    : showNext && following ? { id: `next-${episode?.id}`, label: 'Volgende aflevering', from: nextFrom, to: time.duration, onPress: () => pickEpisode(following) }
    : intro ? { id: `${intro.kind}-${intro.start}`, label: intro.kind === 'recap' ? 'Samenvatting overslaan' : 'Intro overslaan', from: intro.start, to: intro.end! - 1, onPress: () => skipSegment(intro) }
    : undefined;
  // Ondertitels schuiven rustig mee als de bediening verschijnt of verdwijnt
  const controls = visible && !locked && panel !== 'episodes';
  const cueShift = useRef(new Animated.Value(0)).current;
  /** Rechtop staat de aflevering op een eigen regel; wat boven de knoppen hangt, schuift dan mee */
  const extra = !landscape && !live && subtitle ? 22 : 0;
  const cueTo = -((controls ? 106 + extra : 0) + (card ? CARD_HEIGHT + 12 : skipButton ? 52 : 0));
  useEffect(() => { Animated.timing(cueShift, { toValue: cueTo, duration: reduceMotion() ? 0 : 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [cueTo, cueShift]);
  const shownCue = mine ? onlineCue : cue;
  const cueMargin = choices.subtitleStyle.system ? 0 : choices.subtitleStyle.margin;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar hidden animated />
      {status !== 'error' && !held ? (casting ? <CastSurface key={surfaceKey} request={request} {...surfaceProps} /> : engine === 'apple' ? <AppleSurface key={surfaceKey} {...surfaceProps} /> : <NativeSurface key={surfaceKey} engine={engine} {...surfaceProps} />) : null}
      {shownCue && !resting ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: insets.left + 24, right: insets.right + 24, bottom: insets.bottom + 24 + cueMargin, alignItems: 'center', transform: [{ translateY: cueShift }] }}>
          <SubtitleText text={shownCue} style={choices.subtitleStyle} />
        </Animated.View>
      ) : null}

      {vod ? <PauseScreen key={`${request.itemID}|${episode?.id}`} show={resting} paused={paused} title={request.title} load={loadPauseInfo} remaining={time.duration - time.position} landscape={landscape} /> : null}

      {vod ? <Blackout ref={blackout} line={dark?.line} title={dark?.title} waiting={!!dark?.since && !arrived} quiet={visible} /> : null}

      <SwipeLayer enabled={landscape && !locked && !casting && !menu && !panel && status !== 'error'} startVolume={volume.current} pill={swipePill}
        onStart={() => setVisible(false)}
        onVolume={(v) => { volume.current = v; surface.current?.setVolume(v); }}
        onLoudest={() => { if (!toldLoudest.current) { toldLoudest.current = true; setHint(`Nog harder? Gebruik de knoppen op je ${DEVICE}`); } }}>
        <TapLayer label={visible ? 'Bediening verbergen' : 'Bediening tonen'} flash={skipFlash} back={doubleTap && canBack > 5 ? skipBack : undefined} forward={doubleTap && canForward ? skipForward : undefined}
          onTap={() => (visible ? setVisible(false) : touch())} onSkip={(seconds) => skip(seconds, true)} />
      </SwipeLayer>

      {/* Bij live tv blijft de pauzeknop staan: de ring draait eromheen */}
      {showLoader && live ? <View pointerEvents="none" style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}><Loader size={78} /></View> : null}

      <Animated.View pointerEvents={visible ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity }]}>
        {locked ? (
          <Pressable onPress={() => { setLocked(false); touch(); }} accessibilityLabel="Bediening ontgrendelen" style={{ position: 'absolute', top: insets.top + 8, left: insets.left + 24 }}>
            <ButtonGlass style={{ height: 47, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18 }}>
              <Ionicons name="lock-closed" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Ontgrendelen</Text>
            </ButtonGlass>
          </Pressable>
        ) : panel === 'episodes' ? null : (
          <>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
            <TopBar onLeave={leave} onLock={() => { setLocked(true); touch(); }} casting={casting} onCast={openCast} />
            {status !== 'error' ? (
              <CenterButtons playing={going} loading={!live && status === 'loading'} live={live} back={skipBack} forward={skipForward} showSkip={canSkip} canForward={canForward} canBack={canBack > 5}
                onToggle={toggle} onSkip={(seconds) => skip(seconds)} onPrevious={live ? zap(-1) : undefined} onNext={live ? zap(1) : undefined} />
            ) : null}
            {live
              ? <LiveBottom name={request.title} logo={request.imageURL} now={now} behind={livePaused || behind > 5 ? behind : undefined} paused={livePaused} programmes={programmes} {...tools} />
              : aired ? <ArchiveBottom name={aired.name} logo={aired.logoURL} programme={aired.programme} programmes={airedGuide} position={time.position} onSeek={seek} onScrub={setScrubbing} {...tools} />
              : <VodBottom title={request.title} subtitle={subtitle} position={time.position} duration={time.duration} marks={marks} preview={preview} onSeek={seek} onScrub={scrub} {...tools} />}
          </>
        )}
      </Animated.View>

      <SkipPill skip={skipPill} position={time.position} playing={playing && ready} right={insets.right + 24} bottom={Math.max(insets.bottom, 12) + (visible ? 142 + extra : 46)} />

      <NextCard next={card} left={time.duration - time.position} total={time.duration - nextFrom} auto={choices.autoNext} playing={playing && ready} right={insets.right + 24} bottom={Math.max(insets.bottom, 14) + 10} width={Math.min(356, width - insets.left - insets.right - 48)}
        onPlay={() => { if (following) pickEpisode(following).catch(() => {}); }} onDismiss={() => setNoCard(request.itemID)} />

      {showLoader && !live && !dark ? <View pointerEvents="none" style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}><Loader size={42} /></View> : null}
      {status === 'error' ? (
        <View pointerEvents="box-none" style={[styles.center, { paddingHorizontal: 40 }]}>
          <Ionicons name="alert-circle" size={40} color="#FFA94D" />
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginTop: 10 }}>Afspelen mislukt</Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 15, textAlign: 'center', marginTop: 6 }}>{errorText}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Pressable onPress={() => { revivals.current = []; restart(0); }} style={[styles.pill, { backgroundColor: '#fff' }]}><Text style={{ color: '#000', fontWeight: '700' }}>Opnieuw</Text></Pressable>
            {casting ? <Pressable onPress={stopCast}><ButtonGlass style={styles.pill}><Text style={{ color: '#fff', fontWeight: '700' }}>{`Op ${DEVICE}`}</Text></ButtonGlass></Pressable> : null}
            <Pressable onPress={leave}><ButtonGlass style={styles.pill}><Text style={{ color: '#fff', fontWeight: '700' }}>Sluiten</Text></ButtonGlass></Pressable>
          </View>
        </View>
      ) : null}

      <SkipFlash ref={skipFlash} />
      <SwipePill ref={swipePill} top={insets.top + 14} />
      {hint ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 70, left: 0, right: 0, alignItems: 'center' }}>
          <ButtonGlass style={{ paddingHorizontal: 18, paddingVertical: 10 }}><Text style={{ color: '#fff', fontSize: 15, fontWeight: '500' }}>{hint}</Text></ButtonGlass>
        </View>
      ) : null}
      {menu ? <PlayerMenu items={menuItems} anchor={menu.anchor} onClose={() => { setMenu(undefined); touch(); }} /> : null}
      {panel === 'episodes' ? <EpisodePanel episodes={episodes} currentID={episode?.id ?? request.itemID} watched={watched} progress={progress} now={time} fallback={request.imageURL} tmdb={findTMDB} onPick={pickEpisode} onClose={() => setPanel(undefined)} /> : null}
      {panel === 'info' ? <StreamInfoSheet load={() => surface.current?.info() ?? Promise.resolve({})} quality={quality()} engine={casting ? 'Chromecast' : ENGINE_NAMES[engine]} origin={originOf(request.url)} onClose={() => setPanel(undefined)} /> : null}
      {panel === 'guide' && guideChannel ? (
        <ChannelGuide channel={guideChannel} name={guideChannel.name} now={now} at={aired?.programme.start} onClose={() => setPanel(undefined)}
          onReplay={(r) => router.replace({ pathname: '/player', params: { key: stash(r) } })}
          // Terug naar het live-moment als je achterloopt of op pauze staat
          onWatch={() => {
            if (airedChannel?.streamURL) {
              if (airedChannel.key) addRecentChannel(airedChannel.key);
              router.replace({ pathname: '/player', params: { key: stash({ itemID: airedChannel.id, kind: 'live', url: airedChannel.streamURL, title: airedChannel.name, imageURL: airedChannel.logoURL } satisfies PlaybackRequest) } });
            } else if (behind > 5) goLive(); else if (!playing) toggle(); }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 22, height: 40, borderRadius: 20, justifyContent: 'center' },
});
