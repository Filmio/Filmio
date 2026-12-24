import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { FadeIn } from '@/components/motion';
import { BigButton, LinkDone, LinkedService, Step } from '@/components/settings/LinkedService';
import { ServiceRow } from '@/components/settings/ServiceRow';
import { SettingsCard } from '@/components/settingsUI';
import { Loader } from '@/components/Loader';
import { Text } from '@/components/Text';
import { Theme } from '@/components/theme';
import type { DeviceCode, DeviceLink } from '@/lib/deviceLink';
import { simklLink } from '@/lib/simkl';
import { forgetShelf } from '@/lib/simklService';
import type { ServiceSync } from '@/lib/sync';
import { simklSync, traktSync } from '@/lib/syncs';
import { traktLink } from '@/lib/trakt';
import { useSettings } from '@/state/AppState';

interface Service { id: 'trakt' | 'simkl'; name: string; site: string; link: DeviceLink; sync: ServiceSync; /** Wat er na het ontkoppelen nog weg moet */ clean?(link: string): void }
const TRAKT: Service = { id: 'trakt', name: 'Trakt', site: 'trakt.tv', link: traktLink, sync: traktSync };
const SIMKL: Service = { id: 'simkl', name: 'Simkl', site: 'simkl.com', link: simklLink, sync: simklSync, clean: forgetShelf };
export const TraktPage = () => <CodePage service={TRAKT} />;
export const SimklPage = () => <CodePage service={SIMKL} />;

/** Koppelen met een code op de website van de dienst. Zodra je daar akkoord geeft, gaat deze pagina vanzelf verder. */
function CodePage({ service }: { service: Service }) {
  const { activeProfileID } = useSettings();
  const { link, name, ready } = service.link.useLink(activeProfileID);
  const [done, setDone] = useState(false);
  const unlink = () => {
    service.link.forget(activeProfileID).then((old) => { if (old) service.clean?.(old); }).catch(() => {});
    service.sync.forgetSync(activeProfileID);
  };
  if (done) return <LinkDone service={service.id} name={name} />;
  if (link) return <LinkedService service={service.id} sync={service.sync} name={name} onUnlink={unlink} />;
  if (!ready) return null;
  return <Connect service={service} profile={activeProfileID} onLinked={() => setDone(true)} />;
}

function Connect({ service, profile, onLinked }: { service: Service; profile: string; onLinked(): void }) {
  const [code, setCode] = useState<DeviceCode>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const linked = useRef(onLinked);
  linked.current = onLinked;

  useEffect(() => {
    let alive = true;
    setCode(undefined);
    setError(undefined);
    service.link.getCode().then((c) => { if (alive) { if (c) setCode(c); else setError(`Geen verbinding met ${service.name}`); } });
    return () => { alive = false; };
  }, [attempt, service]);

  // Vragen of de code al is goedgekeurd, in het tempo dat de dienst opgeeft
  useEffect(() => {
    if (!code) return;
    let alive = true;
    let every = code.every;
    let last = 0;
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    const plan = () => { clearTimeout(timer); if (alive) timer = setTimeout(ask, Math.max(0, last + every - Date.now())); };
    const ask = async () => {
      if (busy || !alive) return;
      busy = true;
      last = Date.now();
      const answer = await service.link.poll(profile, code, async () => { await service.sync.startSync(profile); linked.current(); });
      busy = false;
      if (answer === 'linked') return;
      if (!alive) return;
      if (answer === 'denied') { setError('Je hebt Watchtivo niet toegelaten'); return; }
      if (answer === 'expired') { setAttempt((n) => n + 1); return; }
      if (answer === 'slow') every += 2000;
      plan();
    };
    last = Date.now();
    plan();
    // Terug van de website: niet op de klok wachten
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && !busy) plan(); });
    return () => { alive = false; clearTimeout(timer); sub.remove(); };
  }, [code, profile, service]);

  return (
    <FadeIn distance={10} style={{ gap: 18 }}>
      <SettingsCard><ServiceRow service={service.id} status="Niet gekoppeld" last /></SettingsCard>
      <SettingsCard>
        <View style={{ padding: 18, gap: 18 }}>
          <Step n={1} title="Onthoud deze code" />
          <View style={{ height: 76, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.28)' }}>
            {code ? <Text selectable accessibilityLabel={`Code ${code.code.split('').join(' ')}`} style={{ color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: 5 }}>{code.code}</Text>
              : error ? <Text style={{ color: '#FF6B5E', fontSize: 16 }}>{error}</Text> : <Loader />}
          </View>
          <Step n={2} title={`Vul hem in op ${service.site}`} />
          {error ? <BigButton label="Nieuwe code" light onPress={() => setAttempt((n) => n + 1)} />
            : <BigButton label={`Open ${service.site}`} icon="open-outline" light disabled={!code} onPress={() => { if (code) Linking.openURL(code.url).catch(() => {}); }} />}
          {code && !error ? <Text style={{ color: Theme.secondaryText, fontSize: 14.5, textAlign: 'center' }}>Kom daarna terug, dan gaat het vanzelf verder.</Text> : null}
        </View>
      </SettingsCard>
    </FadeIn>
  );
}
