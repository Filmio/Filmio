import FontAwesome from '@expo/vector-icons/FontAwesome';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text } from '@/components/Text';
import { setPrefs, usePrefs } from '@/lib/prefs';
import { isFinished, type PosterItem, type WatchProgress } from '@/lib/types';
import { stash, subjectAvailable } from '@/lib/utils';
import { useLibrary, useSettings, useUserData } from '@/state/AppState';
import { type HoldLevels, HoldMenu } from './HoldMenu';
import { fullParam, type MenuAnchor } from './ui';

const icon = (name: keyof typeof Ionicons.glyphMap) => <Ionicons name={name} size={21} color="#fff" />;

/**
 * Menu als je een poster ingedrukt houdt: de poster licht op, de rest van de pagina wordt donker.
 */
export function PosterMenu({ anchor, item, poster, resume, onClose }: {
  anchor: MenuAnchor; item: PosterItem;
  /** De poster zelf, die boven het donker uitkomt */
  poster: ReactNode;
  /** In Verder kijken: waar je was, met eigen keuzes voor de aflevering of film */
  resume?: WatchProgress;
  onClose(): void;
}) {
  const user = useUserData();
  const library = useLibrary();
  const settings = useSettings();
  const { posterScore } = usePrefs();

  const { series } = item.subject;
  // Ook als de serie (nog) niet in je bibliotheek staat
  const seriesID = series?.id ?? resume?.seriesID;
  const favorite = user.favorites.has(item.id);
  const watched = user.watched.has(item.id);
  const own = seriesID ? Object.values(user.progress).filter((p) => p.seriesID === seriesID) : user.progress[item.id] ? [user.progress[item.id]] : [];
  const latest = [...own].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const halfway = !!latest && !isFinished(latest) && latest.position > 20;
  const available = subjectAvailable(item.subject);

  /** Een titel van buiten je playlists onthouden, anders weet de app straks niet meer welke het was */
  const keep = () => { if (item.subject.movie?.outside || series?.outside) library.remember(item.subject); };
  const then = (action: () => void) => () => { onClose(); action(); };
  // Eerst het menu weg, dan pas de volgende pagina: iOS opent niets boven een venster dat nog sluit
  const openPage = (autoplay: boolean) => { const key = stash(item.subject); setTimeout(() => router.push({ pathname: '/detail', params: { key, ...(autoplay ? { autoplay: '1' } : {}), ...fullParam() } }), 260); };
  const wipe = () => {
    user.resetHistory([item.id], seriesID);
    // Losse vinkjes bij afleveringen horen er ook bij
    if (series) library.episodes(series).then((list) => user.resetHistory(list.map((e) => e.id))).catch(() => {});
  };

  /** Bij een serie krijgen ook alle afleveringen een vinkje, zodat het op de infopagina en in de speler klopt */
  const markSeries = () => {
    if (!seriesID) return;
    user.markWatched(seriesID);
    if (series) library.episodes(series).then((list) => user.markWatchedAll(list.map((e) => e.id))).catch(() => {});
  };
  const toggleWatched = () => {
    Haptics.selectionAsync().catch(() => {});
    if (!series) user.toggleWatched(item.id);
    else if (!watched) markSeries();
    else library.episodes(series).catch(() => []).then((list) => user.startAgain([series.id, ...list.map((e) => e.id)]));
  };

  const favoriteOption = { id: 'favorite', label: favorite ? 'Verwijder uit favorieten' : 'Voeg toe aan favorieten', icon: icon(favorite ? 'heart' : 'heart-outline'), onPress: then(() => { keep(); user.toggleFavorite(item.id); }) };
  const resetOption = { id: 'reset', label: 'Reset kijkhistorie', icon: icon('eye-off-outline'), disabled: !own.length && !watched, onPress: then(wipe) };
  // Gemarkeerd als bekeken: dan hoort het ook niet meer bij Verder kijken
  const seen = (p: WatchProgress, mark: () => void) => then(() => { Haptics.selectionAsync().catch(() => {}); mark(); user.dismiss(p.id, p.seriesID); });

  const levels: HoldLevels = {
    main: { options: resume ? [
      ...(item.subject.movie || series ? [{ id: 'info', label: series ? 'Ga naar serie' : 'Ga naar film', icon: icon('information-circle-outline'), onPress: then(() => openPage(false)) }] : []),
      favoriteOption,
      ...(resume.seriesID ? [
        { id: 'episode', label: 'Aflevering als\nbekeken markeren', tall: true, icon: icon('checkmark-circle-outline'), onPress: seen(resume, () => user.markWatched(resume.id)) },
        { id: 'series', label: 'Serie als bekeken\nmarkeren', tall: true, icon: icon('eye-outline'), onPress: seen(resume, markSeries) },
      ] : [{ id: 'movie', label: 'Als bekeken markeren', icon: icon('eye-outline'), onPress: seen(resume, () => user.markWatched(resume.id)) }]),
      resetOption,
      { id: 'dismiss', label: 'Verwijder uit\nVerder kijken', tall: true, icon: icon('remove-circle-outline'), onPress: then(() => user.dismiss(resume.id, resume.seriesID)) },
    ] : [
      available
        ? { id: 'play', label: halfway ? 'Verder kijken' : watched ? 'Opnieuw kijken' : 'Afspelen', icon: icon('play-outline'), onPress: then(() => openPage(true)) }
        : { id: 'info', label: 'Bekijk info', icon: icon('information-circle-outline'), onPress: then(() => openPage(false)) },
      favoriteOption,
      { id: 'watched', label: watched ? 'Als niet bekeken markeren' : 'Als bekeken markeren', icon: icon(watched ? 'eye' : 'eye-outline'), onPress: then(toggleWatched) },
      resetOption,
      { id: 'layout', label: 'Lay-out', icon: <MaterialCommunityIcons name="view-dashboard-outline" size={22} color="#fff" />, to: 'layout' },
    ] },
    layout: { title: 'Lay-out', icon: <MaterialCommunityIcons name="view-dashboard-outline" size={22} color="#fff" />, options: [
      { id: 'title', label: 'Titel tonen', icon: <Text style={{ color: '#fff', fontSize: 17, fontWeight: '500' }}>Aa</Text>, checked: settings.showPosterTitles, onPress: () => { Haptics.selectionAsync().catch(() => {}); settings.setShowPosterTitles(!settings.showPosterTitles); } },
      { id: 'score', label: 'Score', icon: icon('star-outline'), to: 'score' },
    ] },
    score: { title: 'Score', icon: icon('star-outline'), options: ([
      ['none', 'Geen', icon('ban-outline')], ['tmdb', 'TMDB', icon('film-outline')],
      ['imdb', 'IMDb', <FontAwesome key="i" name="imdb" size={21} color="#fff" />], ['rt', 'Rotten Tomatoes', icon('nutrition-outline')],
    ] as const).map(([id, label, node]) => ({ id, label, icon: node, checked: posterScore === id, onPress: () => { Haptics.selectionAsync().catch(() => {}); setPrefs({ posterScore: id }); } })) },
  };

  return <HoldMenu anchor={anchor} preview={poster} levels={levels} onClose={onClose} />;
}
