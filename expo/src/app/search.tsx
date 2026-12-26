import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@/lib/store';
import { isPad, TAB_TOP } from '@/lib/pad';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Loader } from '@/components/Loader';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChannelRow } from '@/components/ChannelRow';
import { BlurredBackdrop } from '@/components/MediaHome';
import { useAmbientURL } from '@/components/settingsUI';
import { Bouncy, FadeIn } from '@/components/motion';
import { Theme } from '@/components/theme';
import { Glass, openDetail, openList, PosterCard, setSearchOpen } from '@/components/ui';
import { SECTIONS, TILES, type TileDef, type TileResult } from '@/lib/discover';
import { useLiveGroups } from '@/lib/live';
import { prepareSearch, tileImages, useSearchHome } from '@/lib/searchHome';
import * as TMDB from '@/lib/tmdb';
import type { Channel, Movie, PosterItem, Series, TMDBItem } from '@/lib/types';
import { normalize, posterFromMovie, posterFromSeries, tmdbBackdrop, tmdbYear } from '@/lib/utils';
import { useLibrary } from '@/state/AppState';

type Filter = 'all' | 'movies' | 'series' | 'live';
const RECENT_KEY = 'watchtivo.recentSearches';
const PAD = Theme.pad;

export default function SearchScreen({ inTab }: { inTab?: boolean }) {
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ambient = useAmbientURL();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const input = useRef<any>(null);
  const [query, setQuery] = useState('');
  /** Eerst wat je meteen ziet, de rest zodra de pagina openstaat: dan reageert het vergrootglas direct */
  const [full, setFull] = useState(false);
  useEffect(() => { const t = setTimeout(() => startTransition(() => setFull(true)), 320); return () => clearTimeout(t); }, []);
  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => {
    if (!inTab) setSearchOpen(true);
    AsyncStorage.getItem(RECENT_KEY).then((raw) => { try { if (raw) setRecents(JSON.parse(raw)); } catch {} });
    return () => { if (!inTab) setSearchOpen(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const storeRecents = (list: string[]) => { setRecents(list); AsyncStorage.setItem(RECENT_KEY, JSON.stringify(list)).catch(() => {}); };
  const remember = (q: string) => {
    const t = q.trim();
    if (t.length < 2) return;
    setRecents((prev) => {
      const next = [t, ...prev.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 12);
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };
  const askRemove = (q: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const remove = () => storeRecents(recents.filter((x) => x !== q));
    const clear = () => storeRecents([]);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ title: q, options: ['Verwijder zoekopdracht', 'Wis alle zoekopdrachten', 'Annuleren'], destructiveButtonIndex: [0, 1], cancelButtonIndex: 2, userInterfaceStyle: 'dark' },
        (i) => { if (i === 0) remove(); else if (i === 1) clear(); });
    } else {
      Alert.alert(q, undefined, [{ text: 'Verwijderen', style: 'destructive', onPress: remove }, { text: 'Alles wissen', style: 'destructive', onPress: clear }, { text: 'Annuleren', style: 'cancel' }]);
    }
  };
  const [debounced, setDebounced] = useState('');
  const [focused, setFocused] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [best, setBest] = useState<{ item: PosterItem; tmdb?: TMDBItem }>();

  const searching = focused || query.length > 0;
  // De tekst in het veld van dit moment: bij het sluiten komt de melding van het veld later dan het wissen
  const queryRef = useRef('');
  const changeQuery = (q: string) => { queryRef.current = q; setQuery(q); if (!q) setDebounced(''); };
  const libraryKey = library.contentKey;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(t);
  }, [query]);

  // Trending en tegels staan meestal al klaar; anders nu meteen beginnen
  const { trending, tiles } = useSearchHome();
  useEffect(() => { prepareSearch(library).catch(() => {}); }, [libraryKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zenders uit verborgen Live-mappen ook hier niet tonen
  const liveGroups = useLiveGroups(library.snapshot, library.playlists);
  const hiddenChannels = useMemo(() => new Set(liveGroups.flatMap((g) => g.folders.filter((f) => f.hidden).flatMap((f) => f.channels.map((c) => c.id)))), [liveGroups]);
  // Staat "Alleen uit mijn bronnen" uit, dan zoekt hij ook daarbuiten
  const [online, setOnline] = useState<{ q: string; items: TMDBItem[] }>({ q: '', items: [] });
  const { showOutside } = library;
  useEffect(() => {
    if (!showOutside || debounced.length < 2) return;
    let alive = true;
    TMDB.searchTitles(debounced).then((items) => { if (alive) setOnline({ q: debounced, items }); }).catch(() => {});
    return () => { alive = false; };
  }, [debounced, showOutside]);
  const results = useMemo(() => {
    const found = library.search(debounced);
    if (showOutside && online.q === debounced) {
      const more = <T extends Movie | Series>(list: T[], kind: 'movie' | 'series', match: (t: TMDBItem) => T | undefined) => {
        const ids = new Set(list.map((x) => x.id));
        return [...list, ...online.items.filter((x) => x.mediaType === kind && x.posterPath).flatMap((x) => { const t = match(x); if (!t || ids.has(t.id)) return []; ids.add(t.id); return [t]; })];
      };
      found.movies = more(found.movies, 'movie', library.matchMovie);
      found.series = more(found.series, 'series', library.matchSeries);
    }
    return { ...found, channels: found.channels.filter((c) => !hiddenChannels.has(c.id)) };
  }, [debounced, library, hiddenChannels, online, showOutside]);
  // Komt een zender vaker voor ("RTL 4", "Canal+ | RTL 4"), dan staat de map erbij om ze uit elkaar te houden
  const folderOf = useMemo(() => {
    const names = (c: Channel) => [`n:${normalize(c.name.split(/[|:]/).pop() ?? c.name)}`, ...(c.epgID ? [`e:${c.epgID.toLowerCase()}`] : [])];
    const count = new Map<string, number>();
    for (const c of results.channels) for (const n of names(c)) count.set(n, (count.get(n) ?? 0) + 1);
    const twice = new Set(results.channels.filter((c) => names(c).some((n) => (count.get(n) ?? 0) > 1)).map((c) => c.id));
    const out = new Map<string, string>();
    if (!twice.size) return out;
    for (const g of liveGroups) for (const f of g.folders) if (!f.hidden) for (const c of f.channels) if (twice.has(c.id)) out.set(c.id, out.has(c.id) ? `${out.get(c.id)} · ${f.name}` : f.name);
    return out;
  }, [results, liveGroups]);


  // Beste resultaat: exacte of begin-match, met afbeelding en beschrijving van TMDB
  useEffect(() => {
    let cancelled = false;
    setBest(undefined);
    if (!debounced) return;
    const q = normalize(debounced);
    const score = (title: string) => { const n = normalize(title); return n === q ? 0 : n.startsWith(q) ? 1 : 2; };
    const candidates: (Movie | Series)[] = [...results.movies, ...results.series];
    const top = candidates.sort((a, b) => score(a.title) - score(b.title))[0];
    if (!top) return;
    const isMovie = top.id.startsWith('movie-');
    const item = isMovie ? posterFromMovie(top as Movie) : posterFromSeries(top as Series);
    setBest({ item });
    TMDB.resolve(top.tmdbID, top.title, top.year, isMovie ? 'movie' : 'series').then((tmdb) => {
      if (!cancelled && tmdb) setBest({ item: { ...item, subject: { ...item.subject, tmdb } }, tmdb });
    });
    return () => { cancelled = true; };
  }, [results, debounced]);

  const images = useMemo(() => tileImages(tiles), [tiles]);

  const counts = { all: results.movies.length + results.series.length + results.channels.length, movies: results.movies.length, series: results.series.length, live: results.channels.length };
  const close = () => { Keyboard.dismiss(); router.back(); };
  const latest = useRef({ q: '', has: false });
  latest.current = { q: debounced, has: counts.all > 0 };
  useFocusEffect(useCallback(() => () => { if (latest.current.has) remember(latest.current.q); }, []));
  const cancelSearch = () => { changeQuery(''); setFilter('all'); setFocused(false); input.current?.blur(); };

  const room = isPad ? width : Math.min(width, 900);
  const columns = isPad ? Math.max(3, Math.floor((width - PAD * 2 + 12) / (Theme.posterWidth + 12))) : 3;
  const posterWidth = (room - PAD * 2 - 12 * (columns - 1)) / columns;
  const perRow = isPad ? Math.max(2, Math.round((width - PAD * 2) / 260)) : 2;
  const tileWidth = (room - PAD * 2 - 14 * (perRow - 1)) / perRow;

  return (
    <View style={{ flex: 1, backgroundColor: Theme.background }}>
      <BlurredBackdrop url={best?.tmdb ? tmdbBackdrop(best.tmdb) : ambient} heroHeight={700} />

      {/* Kop */}
      <View style={{ paddingTop: insets.top + (inTab ? TAB_TOP : 0) + (searching ? 8 : 4), paddingHorizontal: PAD, gap: 14 }}>
        {!searching ? (
          <View style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>Zoeken</Text>
            {inTab ? null : <Pressable onPress={close} style={{ position: 'absolute', right: 0 }}>
              <Glass style={{ paddingHorizontal: 18, height: 42, justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>Gereed</Text>
              </Glass>
            </Pressable>}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Glass style={{ flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
            <Ionicons name="search" size={20} color="rgba(255,255,255,0.75)" />
            <TextInput
              ref={input}
              value={query}
              onChangeText={changeQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(queryRef.current.length > 0)}
              placeholder="Zoeken"
              placeholderTextColor="rgba(255,255,255,0.45)"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => remember(query)}
              style={{ flex: 1, color: '#fff', fontSize: 17 }}
            />
            {query ? (
              <Pressable onPress={() => changeQuery('')} hitSlop={8} accessibilityLabel="Tekst wissen">
                <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.6)" />
              </Pressable>
            ) : null}
          </Glass>
          {searching ? (
            <Pressable onPress={cancelSearch} accessibilityLabel="Zoeken annuleren">
              <Glass style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={24} color="#fff" />
              </Glass>
            </Pressable>
          ) : null}
        </View>
        {!debounced && recents.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: 10, paddingHorizontal: PAD }}>
            {recents.map((r) => (
              <Pressable key={r} onPress={() => { changeQuery(r); setFocused(true); }} onLongPress={() => askRemove(r)} delayLongPress={400}
                accessibilityHint="Houd ingedrukt om te verwijderen">
                <Glass style={{ paddingHorizontal: 18, height: 42, justifyContent: 'center' }}>
                  <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 17 }}>{r}</Text>
                </Glass>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>

      {searching && debounced ? (
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + (inTab ? 100 : 40), gap: 16, paddingTop: 14 }}>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingHorizontal: PAD }}>
            {([['all', 'Alles'], ['movies', 'Films'], ['series', 'Series'], ['live', 'TV kanalen']] as [Filter, string][]).map(([key, label]) => {
              const selected = filter === key;
              const count = counts[key];
              return (
                <Pressable key={key} onPress={() => setFilter(key)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: 40, borderRadius: 20, backgroundColor: selected ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.1)', opacity: count || selected ? 1 : 0.5 }}>
                    <Text style={{ color: selected ? '#000' : '#fff', fontSize: 16, fontWeight: '600' }}>{label}</Text>
                    <Text style={{ color: selected ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.45)', fontSize: 15 }}>{count}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {counts.all === 0 ? (
            <Text style={{ color: Theme.secondaryText, textAlign: 'center', marginTop: 50, fontSize: 16 }}>Niets gevonden{showOutside ? '' : ' in je bronnen'} voor "{debounced}"</Text>
          ) : null}

          {best && (filter === 'all' || (filter === 'movies' && best.item.subject.movie) || (filter === 'series' && best.item.subject.series)) ? (
            <FadeIn style={{ gap: 10, paddingHorizontal: PAD }}>
              <Text style={styles.label}>BESTE RESULTAAT</Text>
              <Pressable onPress={() => openDetail(best.item)} style={{ height: 300, borderRadius: 22, overflow: 'hidden', backgroundColor: Theme.card, justifyContent: 'flex-end' }}>
                {best.tmdb?.backdropPath || best.item.posterURL ? (
                  <Image source={tmdbBackdrop(best.tmdb) ?? best.item.posterURL} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
                ) : null}
                <LinearGradient colors={['transparent', 'rgba(40,42,48,0.75)', 'rgba(40,42,48,0.95)']} locations={[0.35, 0.7, 1]} style={StyleSheet.absoluteFill} />
                <View style={{ padding: 16, gap: 4 }}>
                  <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14 }}>
                    {[best.item.subject.movie ? 'Film' : 'Serie', tmdbYear(best.tmdb) ?? best.item.subject.movie?.year ?? best.item.subject.series?.year].filter(Boolean).join(' · ')}
                  </Text>
                  <Text numberOfLines={1} style={{ color: '#fff', fontSize: 26, fontWeight: '700' }}>{best.tmdb?.title ?? best.item.title}</Text>
                  {best.tmdb?.overview ? <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.7)', fontSize: 15 }}>{best.tmdb.overview}</Text> : null}
                </View>
              </Pressable>
            </FadeIn>
          ) : null}

          {(filter === 'all' || filter === 'movies') && results.movies.length ? (
            <ResultGrid title="FILMS" items={results.movies.map((m) => posterFromMovie(m)).filter((p) => p.id !== best?.item.id)} width={posterWidth} limit={filter === 'all' ? 12 : 150} onMore={() => setFilter('movies')} />
          ) : null}
          {(filter === 'all' || filter === 'series') && results.series.length ? (
            <ResultGrid title="SERIES" items={results.series.map((s) => posterFromSeries(s)).filter((p) => p.id !== best?.item.id)} width={posterWidth} limit={filter === 'all' ? 12 : 150} onMore={() => setFilter('series')} />
          ) : null}
          {(filter === 'all' || filter === 'live') && results.channels.length ? (
            <View style={{ gap: 10, paddingHorizontal: PAD }}>
              <Text style={styles.label}>TV KANALEN</Text>
              {results.channels.slice(0, filter === 'all' ? 6 : 80).map((c) => <ChannelRow key={c.id} channel={c} folder={folderOf.get(c.id)} />)}
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + (inTab ? 100 : 40), paddingTop: 18, gap: 26 }}>
          {trending.length ? (
            <View style={{ gap: 12 }}>
              <SectionTitle icon="trending-up" title="Populair & trending" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={Math.min(width - 70, 330) + 14} decelerationRate="fast" contentContainerStyle={{ gap: 14, paddingHorizontal: PAD }}>
                {trending.map((t) => {
                  const first = t.items[0];
                  const cardWidth = Math.min(width - 70, 330);
                  return (
                    <Bouncy key={t.title} to={0.97} onPress={() => openList(t.title, t.items)} style={{ width: cardWidth, height: cardWidth * 0.52, borderRadius: 22, overflow: 'hidden', backgroundColor: Theme.card, justifyContent: 'flex-end' }}>
                      <Image source={tmdbBackdrop(first.subject.tmdb) ?? first.posterURL} style={StyleSheet.absoluteFill} contentFit="cover" />
                      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
                      <View style={{ padding: 16, gap: 6 }}>
                        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{t.title}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          {first.rank ? (
                            <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
                              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>#1</Text>
                            </View>
                          ) : null}
                          <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.9)', fontSize: 16, flexShrink: 1 }}>{first.subject.tmdb?.title ?? first.title}</Text>
                        </View>
                      </View>
                    </Bouncy>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {!library.movies.length && !library.series.length && !showOutside ? (
            <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 16, textAlign: 'center', paddingHorizontal: PAD, marginTop: 30 }}>
              Er staan geen films of series aan in je playlists.
            </Text>
          ) : (full ? SECTIONS : SECTIONS.slice(0, 1)).map((section) => {
            const defs = TILES.filter((t) => t.section === section.id && (tiles[t.id]?.items.length ?? 0) > 0);
            const pending = TILES.some((t) => t.section === section.id && !tiles[t.id]);
            if (!defs.length && !pending) return null;
            return (
              <FadeIn key={section.id} style={{ gap: 12 }}>
                <SectionTitle icon={section.icon} title={section.title} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: PAD }}>
                  {defs.map((def) => <Tile key={def.id} def={def} result={tiles[def.id]!} imageURL={images[def.id]} width={tileWidth} />)}
                </View>
                {pending && !defs.length ? <Loader /> : null}
              </FadeIn>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

function SectionTitle({ icon, title }: { icon: string; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: PAD }}>
      <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={22} color="#fff" />
      <Text style={{ color: '#fff', fontSize: 18, fontWeight: '600', letterSpacing: 0.5 }}>{title.toUpperCase()}</Text>
    </View>
  );
}

function Tile({ def, result, imageURL, width }: { def: TileDef; result: TileResult; imageURL?: string; width: number }) {
  const height = width * 0.56;
  const open = () => openList(def.title, result.items);
  const titleStyle = def.style === 'serif'
    ? { fontFamily: 'Georgia', fontSize: 22, fontWeight: '700' as const, color: '#F6EBD2', textAlign: 'center' as const }
    : def.style === 'script'
      ? { fontFamily: 'Georgia', fontStyle: 'italic' as const, fontSize: 40, fontWeight: '900' as const, color: '#F6EBD2', textAlign: 'center' as const }
      : def.style === 'heavy'
        ? { fontSize: 42, fontWeight: '900' as const, color: '#F6EBD2', letterSpacing: -1, textAlign: 'center' as const }
        : { fontSize: 21, fontWeight: '700' as const, color: '#fff' };
  const centered = def.style && def.style !== 'plain';
  return (
    <Bouncy onPress={open} style={{ width, height, borderRadius: 20, overflow: 'hidden', backgroundColor: Theme.card, justifyContent: centered ? 'center' : 'flex-end' }}>
      {imageURL ? <Image source={imageURL} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
      <LinearGradient
        colors={centered ? ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.35)'] : ['transparent', 'rgba(0,0,0,0.7)']}
        locations={centered ? [0, 1] : [0.3, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Text numberOfLines={2} adjustsFontSizeToFit style={[{ paddingHorizontal: 14, paddingBottom: centered ? 0 : 12, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8 }, titleStyle]}>
        {def.title}
      </Text>
    </Bouncy>
  );
}

function ResultGrid({ title, items, width, limit, onMore }: { title: string; items: PosterItem[]; width: number; limit: number; onMore(): void }) {
  const shown = items.slice(0, limit);
  return (
    <View style={{ gap: 10, paddingHorizontal: PAD }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={styles.label}>{title}</Text>
        {items.length > limit ? (
          <Pressable onPress={onMore} hitSlop={8}><Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600' }}>Alles tonen</Text></Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {shown.map((item) => <PosterCard key={item.id} item={item} width={width} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: 'rgba(255,255,255,0.55)', fontSize: 15, fontWeight: '600', letterSpacing: 0.5 },
});
