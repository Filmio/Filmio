import Ionicons from '@expo/vector-icons/Ionicons';
import { type SFSymbol, SymbolView } from 'expo-symbols';
import { type ReactNode, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { type HoldLevels, HoldMenu } from '@/components/HoldMenu';
import { ChannelGuide } from '@/components/player/ChannelGuide';
import type { MenuAnchor } from '@/components/ui';
import { renameChannel } from '@/lib/live';
import { play, playChannel } from '@/lib/player';
import type { Channel } from '@/lib/types';
import { useLibrary, useUserData } from '@/state/AppState';
import { channelSources } from './sources';

/** De dunne pictogrammen van iOS zelf; buiten iOS een vergelijkbare */
const icon = (name: SFSymbol, other: keyof typeof Ionicons.glyphMap) => <SymbolView name={name} size={20} weight="regular" tintColor="#fff" resizeMode="scaleAspectFit" fallback={<Ionicons name={other} size={19} color="#fff" />} />;
/** iOS opent niets boven een venster dat nog sluit */
const CLOSING = 400;

/** Nieuwe naam vragen; leeg laten of de oude naam invullen geeft de naam uit de playlist terug. */
function askName(channel: Channel) {
  const original = channel.raw ?? channel.name;
  Alert.prompt('Naam wijzigen', `In de playlist: ${original}`, [
    { text: 'Annuleren', style: 'cancel' },
    { text: 'Bewaar', onPress: (name?: string) => { const n = (name ?? '').trim(); if (n !== channel.name) renameChannel(channel.key ?? channel.id, !n || n === original ? undefined : n); } },
  ], 'plain-text', channel.name, undefined, { userInterfaceStyle: 'dark' });
}

/** Menu als je een zender ingedrukt houdt, met de tv-gids van die zender. */
export function ChannelMenu({ anchor, channel, now, preview, shrink, onClose }: {
  anchor: MenuAnchor; channel: Channel; now: number; /** De zender zelf, boven het donker */ preview: ReactNode; shrink?: number; onClose(): void;
}) {
  const library = useLibrary();
  const { favorites, toggleFavorite } = useUserData();
  const favorite = favorites.has(channel.id);
  const [guide, setGuide] = useState(false);
  // Pas zoeken als het menu er staat: bij een grote playlist zou het openen anders haperen
  const [sources, setSources] = useState<ReturnType<typeof channelSources>>();
  useEffect(() => {
    const t = setTimeout(() => setSources(channelSources(channel, library)), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel.id]);
  const after = (action: () => void) => { onClose(); setTimeout(action, CLOSING); };

  const levels: HoldLevels = {
    main: { options: [
      { id: 'favorite', label: favorite ? 'Verwijderen\nuit favorieten' : 'Toevoegen\naan favorieten', tall: true, icon: icon(favorite ? 'heart.fill' : 'heart', favorite ? 'heart' : 'heart-outline'), onPress: () => { onClose(); toggleFavorite(channel.id); } },
      { id: 'guide', label: 'TV-gids', icon: icon('calendar', 'calendar-outline'), onPress: () => setGuide(true) },
      { id: 'sources', label: 'Andere bronnen', icon: icon('antenna.radiowaves.left.and.right', 'radio-outline'), disabled: !!sources && sources.length < 2, to: 'sources' },
      { id: 'edit', label: 'Bewerken', icon: icon('slider.horizontal.3', 'options-outline'), onPress: () => after(() => askName(channel)) },
    ] },
    sources: { title: 'Andere bronnen', icon: icon('antenna.radiowaves.left.and.right', 'radio-outline'), options: (sources ?? []).map((s) => ({
      id: s.id, label: s.label, note: s.note, icon: icon('tv', 'tv-outline'), checked: s.id === channel.id, onPress: () => after(() => playChannel(s.channel)),
    })) },
  };
  return (
    <HoldMenu anchor={anchor} preview={preview} look="glass" shrink={shrink} levels={levels} onClose={onClose}
      cover={guide ? <ChannelGuide channel={channel} name={channel.name} now={now} onClose={onClose} onWatch={() => setTimeout(() => playChannel(channel), CLOSING + 250)} onReplay={(r) => setTimeout(() => play(r), CLOSING + 250)} /> : undefined} />
  );
}
