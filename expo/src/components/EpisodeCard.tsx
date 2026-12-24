import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { tapDownload, useDownload } from '@/components/DownloadButton';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import { ProgressBar } from '@/components/ui';
import type { PlaybackRequest } from '@/lib/types';
import { useUserData } from '@/state/AppState';
import { HoldMenu, useHoldMenu } from './HoldMenu';

const RED = '#FF6B5E';

/** Aflevering op de infopagina. Ingedrukt houden: als bekeken of onbekeken markeren, of downloaden. */
export function EpisodeCard({ label, plot, line, image, progress, done, seriesID, request, onPress }: {
  label: string; plot?: string; line?: string; image?: string; /** 0–1, als je al bezig bent */ progress?: number; done: boolean; seriesID?: string; request: PlaybackRequest; onPress(): void;
}) {
  const user = useUserData();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const frame = useRef<any>(null);
  const menu = useHoldMenu(frame);
  const saved = useDownload(request.itemID);
  const id = request.itemID;
  const icon = (name: keyof typeof Ionicons.glyphMap, color = '#fff') => <Ionicons name={name} size={20} color={color} />;
  const picture = (
    <View style={{ width: 274, height: 154, borderRadius: 18, overflow: 'hidden', backgroundColor: Theme.card }}>
      {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      {progress !== undefined ? <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}><ProgressBar value={progress} height={5} /></View> : null}
      {done ? (
        <View style={{ position: 'absolute', right: 8, top: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={16} color="#fff" />
        </View>
      ) : null}
    </View>
  );
  const then = (action: () => void) => () => { menu.close(); action(); };
  return (
    <Pressable onPress={onPress} onLongPress={menu.open} delayLongPress={350} accessibilityHint="Houd ingedrukt voor meer keuzes" style={{ width: 274, gap: 6 }}>
      <View ref={frame} collapsable={false} style={{ opacity: menu.anchor ? 0 : 1 }}>{picture}</View>
      <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '600', marginTop: 4 }}>{label}</Text>
      {plot ? <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 15, lineHeight: 19 }}>{plot}</Text> : null}
      {line ? <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 15 }}>{line}</Text> : null}
      {menu.anchor ? (
        <HoldMenu anchor={menu.anchor} over preview={picture} onClose={menu.close} levels={{ main: { options: [
          { id: 'seen', label: 'Als bekeken markeren', icon: icon('checkmark-circle-outline'), onPress: then(() => { user.markWatched(id); user.dismiss(id); }) },
          // Ook de serie zelf is dan niet meer helemaal gezien
          { id: 'unseen', label: 'Als onbekeken markeren', color: RED, icon: icon('eye-off-outline', RED), onPress: then(() => user.resetHistory(seriesID ? [id, seriesID] : [id])) },
          { id: 'download', label: !saved || saved.state === 'failed' ? 'Downloaden' : saved.state === 'done' ? 'Download verwijderen' : 'Download stoppen', icon: icon('arrow-down-circle-outline'),
            // Eerst het menu weg: iOS toont geen melding boven een venster dat nog sluit
            onPress: then(() => setTimeout(() => tapDownload(request), 300)) },
        ] } }} />
      ) : null}
    </Pressable>
  );
}
