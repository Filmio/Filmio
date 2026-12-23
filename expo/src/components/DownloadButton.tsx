import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Alert, Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Bouncy, Pop, PopIn, reduceMotion } from '@/components/motion';
import { canDownload, type Download, removeDownload, startDownload, useDownloads } from '@/lib/downloads';
import type { PlaybackRequest } from '@/lib/types';

let list: Download[] = [];
/** Tikken op een downloadicoon: starten, of vragen om te stoppen of te verwijderen. */
export function tapDownload(request: PlaybackRequest) {
  const d = list.find((x) => x.id === request.itemID && x.state !== 'failed');
  if (d) {
    const done = d.state === 'done';
    Alert.alert(done ? 'Download verwijderen?' : 'Download stoppen?', [request.title, request.subtitle].filter(Boolean).join(' · '), [
      { text: 'Annuleren', style: 'cancel' }, { text: done ? 'Verwijderen' : 'Stoppen', style: 'destructive', onPress: () => removeDownload(d.id) },
    ]);
  } else if (!canDownload(request)) {
    Alert.alert('Downloaden lukt niet', 'Je aanbieder stuurt deze titel in losse stukjes. Die kun je wel kijken, maar niet bewaren.');
  } else {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    startDownload(request);
  }
}
export function useDownload(id?: string): Download | undefined {
  list = useDownloads();
  return id ? list.find((d) => d.id === id) : undefined;
}

/** Ring die zich vult en intussen rustig ronddraait: twee halve ringen die elk hun eigen helft in draaien. */
function ProgressRing({ value: progress, size }: { value: number; size: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion()) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  // Altijd een stukje ring laten zien, ook helemaal aan het begin
  const value = Math.max(0.08, progress);
  const ring = { position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 3 } as const;
  const half = (side: 'left' | 'right') => {
    const right = side === 'right';
    const turn = Math.min(1, Math.max(0, right ? value * 2 : value * 2 - 1)) * 180;
    return (
      <View style={{ position: 'absolute', left: right ? size / 2 : 0, width: size / 2, height: size, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: right ? -size / 2 : 0, width: size, height: size, transform: [{ rotate: `${turn}deg` }] }}>
          <View style={{ position: 'absolute', left: right ? 0 : size / 2, width: size / 2, height: size, overflow: 'hidden' }}>
            <View style={[ring, { left: right ? 0 : -size / 2, borderColor: '#fff' }]} />
          </View>
        </View>
      </View>
    );
  };
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: 'rgba(255,255,255,0.16)' }} />
      {half('right')}{half('left')}
    </Animated.View>
  );
}

/** Pijltje met een lijn eronder, met dezelfde lijndikte, ronding en grootte als het hartje ernaast. */
function Arrow({ size }: { size: number }) {
  const u = size / 52;
  const line = 1.7 * u;
  const bar = { position: 'absolute', backgroundColor: '#fff', height: line, borderRadius: line / 2 } as const;
  const reach = 5.6 * u; // hoe ver de punt opzij gaat
  const tip = 29.6 * u;
  const side = reach * Math.SQRT2 + line;
  const wing = (dir: 1 | -1) => ({ ...bar, width: side, left: size / 2 + (dir * reach) / 2 - side / 2, top: tip - reach / 2 - line / 2, transform: [{ rotate: dir === -1 ? '45deg' : '-45deg' }] });
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', backgroundColor: '#fff', left: (size - line) / 2, top: 17 * u, width: line, height: tip + line / 2 - 17 * u, borderRadius: line / 2 }} />
      <View style={wing(-1)} />
      <View style={wing(1)} />
      <View style={{ ...bar, left: 17.5 * u, top: 34 * u, width: 17 * u }} />
    </View>
  );
}

/** Rond knopje met de stand van de download: pijltje, wachtrij, ring met percentage of vinkje. */
export function DownloadBadge({ download, size }: { download?: Download; size: number }) {
  const state = download?.state;
  const icon = state === 'done' ? 'checkmark' : state === 'wait' ? 'time-outline' : state === 'failed' ? 'refresh' : undefined;
  const glyph = Math.round(size * 0.44);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
      {state === 'busy' ? (
        <PopIn origin="50% 50%" style={StyleSheet.absoluteFill}>
          <ProgressRing value={download!.progress} size={size} />
          {/* Vast vak over de hele knop, zodat het getal altijd in het midden staat */}
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            {/* Sommige aanbieders vertellen niet hoe groot het bestand is; dan het aantal MB */}
            <Text allowFontScaling={false} style={{ color: '#fff', fontSize: size * 0.27, lineHeight: size * 0.34, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'], includeFontPadding: false }}>{download!.progress || download!.bytes < 1e6 ? `${Math.round(download!.progress * 100)}%` : Math.round(download!.bytes / 1e6)}</Text>
            {!download!.progress && download!.bytes >= 1e6 ? <Text allowFontScaling={false} style={{ color: 'rgba(255,255,255,0.75)', fontSize: size * 0.18, lineHeight: size * 0.2, fontWeight: '600' }}>MB</Text> : null}
          </View>
        </PopIn>
      ) : (
        <Pop on={state === 'done'}>
          {icon ? <Ionicons name={icon} size={glyph} color="#fff" style={{ width: glyph, height: glyph, lineHeight: glyph, textAlign: 'center' }} /> : <Arrow size={size} />}
        </Pop>
      )}
    </View>
  );
}

/** Downloadknop naast het hartje. Bij een serie draait de ring mee met de aflevering die nu wordt gedownload. */
export function DownloadButton({ id, seriesID, onPress }: { id?: string; seriesID?: string; onPress(): void }) {
  const own = useDownload(id);
  const download = own ?? (seriesID ? list.find((d) => d.state === 'busy' && d.request.seriesID === seriesID) : undefined);
  const state = download?.state;
  return (
    <Bouncy onPress={onPress} to={0.88} accessibilityRole="button"
      accessibilityLabel={state === 'done' ? 'Gedownload' : state === 'busy' || state === 'wait' ? 'Wordt gedownload' : id ? 'Downloaden' : 'Afleveringen downloaden'}>
      <DownloadBadge download={download} size={52} />
    </Bouncy>
  );
}
