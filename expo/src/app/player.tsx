import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Player } from '@/components/player/Player';
import type { PlaybackRequest } from '@/lib/types';
import { unstash } from '@/lib/utils';

export default function PlayerScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const request = unstash<PlaybackRequest>(key);
  if (!request) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}>
        <Text style={{ color: '#fff' }}>Geen stream gevonden.</Text>
        <Pressable onPress={() => router.back()}><Text style={{ color: '#fff', marginTop: 12, fontWeight: '600' }}>Terug</Text></Pressable>
      </View>
    );
  }
  return <Player key={key} request={request} />;
}
