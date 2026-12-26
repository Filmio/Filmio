import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { ButtonGlass } from '@/components/ui';
import { useFreeRotation } from '@/lib/orientation';
import { getPrefs } from '@/lib/prefs';
import type { Trailer } from '@/lib/tmdb';
import { unstash } from '@/lib/utils';

/** YouTube speelt alleen af als het weet van welke pagina de vraag komt */
const ORIGIN = 'https://localhost';

/** De speler van YouTube over de hele pagina; meldt aan de app of het afspelen loopt, klaar is of niet mag */
function page(key: string): string {
  const { metaLang, subtitleLang, subtitles } = getPrefs();
  const text = subtitles === 'off' ? '' : subtitleLang;
  const params = new URLSearchParams({ enablejsapi: '1', autoplay: '1', playsinline: '1', rel: '0', hl: metaLang.slice(0, 2), origin: ORIGIN, ...(text ? { cc_load_policy: '1', cc_lang_pref: text } : {}) });
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{width:100%;height:100%;border:0}</style></head><body>
<iframe id="p" src="https://www.youtube.com/embed/${encodeURIComponent(key)}?${params.toString()}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
<script>const tell=(x)=>window.ReactNativeWebView.postMessage(x);function onYouTubeIframeAPIReady(){new YT.Player('p',{events:{onReady:(e)=>{tell('ready');e.target.playVideo()},onStateChange:(e)=>{if(e.data===0)tell('end')},onError:()=>tell('error')}})}</script>
<script src="https://www.youtube.com/iframe_api"></script></body></html>`;
}

/** Trailer in de app. Wil YouTube een trailer niet in een app afspelen, dan de volgende uit de lijst. */
export default function TrailerScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const [list] = useState(() => unstash<Trailer[]>(key) ?? []);
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const trailer = list[at];
  const html = useMemo(() => (trailer ? page(trailer.key) : ''), [trailer]);
  useFreeRotation();
  const next = () => { setReady(false); setAt((n) => n + 1); };
  const wide = width > height;
  return (
    <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar style="light" hidden={wide} />
      {trailer ? (
        <View style={wide ? { width: Math.min(width, height * 16 / 9), height } : { width, height: width * 9 / 16 }}>
          <WebView key={trailer.key} source={{ html, baseUrl: `${ORIGIN}/` }} originWhitelist={['*']} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsFullscreenVideo scrollEnabled={false} style={{ flex: 1, backgroundColor: '#000' }}
            onMessage={({ nativeEvent }) => { if (nativeEvent.data === 'ready') setReady(true); else if (nativeEvent.data === 'end') router.back(); else next(); }} onError={next}
            // Een tik op een link of het logo opent YouTube zelf, niet in dit venster
            onShouldStartLoadWithRequest={(r) => { if (r.navigationType !== 'click') return true; Linking.openURL(r.url).catch(() => {}); return false; }} />
          {ready ? null : <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><Loader size={42} /></View>}
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: 40 }}>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', textAlign: 'center' }}>Deze trailer speelt alleen op YouTube</Text>
          {list[0] ? (
            <Pressable onPress={() => { Linking.openURL(list[0].url).catch(() => {}); router.back(); }} accessibilityRole="button" style={{ height: 50, borderRadius: 25, paddingHorizontal: 26, justifyContent: 'center', backgroundColor: '#fff' }}>
              <Text style={{ color: '#111', fontSize: 17, fontWeight: '700' }}>Openen in YouTube</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Sluiten" style={{ position: 'absolute', left: insets.left + 18, top: insets.top + (wide ? 14 : 8) }}>
        <ButtonGlass style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={25} color="#fff" /></ButtonGlass>
      </Pressable>
    </View>
  );
}
