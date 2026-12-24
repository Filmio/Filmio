import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { playChannel } from '@/lib/player';
import type { Channel } from '@/lib/types';
import { nowAndNext } from '@/lib/epg';
import { useLibrary, useUserData } from '@/state/AppState';
import { Theme } from './theme';

export function ChannelRow({ channel, folder }: { channel: Channel; /** Map waar hij in staat, als dezelfde zender vaker voorkomt; komt in plaats van wat er straks is */ folder?: string }) {
  const { favorites, toggleFavorite } = useUserData();
  const isFavorite = favorites.has(channel.id);
  const { epg } = useLibrary();
  const { now, next } = nowAndNext(channel.epgID ? epg[channel.epgID] : undefined);
  const time = (ms: number) => new Date(ms).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  return (
    <Pressable
      onPress={() => playChannel(channel)}
      onLongPress={() => toggleFavorite(channel.id)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.04)', opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ width: 70, height: 46, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center', justifyContent: 'center', padding: 6 }}>
        {channel.logoURL ? (
          <Image source={channel.logoURL} style={{ width: '100%', height: '100%' }} contentFit="contain" recyclingKey={channel.id} />
        ) : (
          <Ionicons name="tv-outline" size={20} color={Theme.secondaryText} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{channel.name}</Text>
        {now ? (
          <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Nu: {now.title}</Text>
        ) : channel.number ? <Text style={{ color: Theme.secondaryText, fontSize: 13 }}>Kanaal {channel.number}</Text> : null}
        {folder ? (
          <View accessible accessibilityLabel={`Map ${folder}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="folder-outline" size={13} color="rgba(255,255,255,0.7)" />
            <Text numberOfLines={1} style={{ flex: 1, color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>{folder}</Text>
          </View>
        ) : next ? <Text numberOfLines={1} style={{ color: Theme.secondaryText, fontSize: 12 }}>{time(next.start)} {next.title}</Text> : null}
      </View>
      {isFavorite ? <Ionicons name="heart" size={15} color="#fff" /> : null}
      <Ionicons name="play" size={15} color={Theme.secondaryText} />
    </Pressable>
  );
}
