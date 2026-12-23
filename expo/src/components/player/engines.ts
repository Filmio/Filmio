import { brokenEngine, nativeEngines } from './NativeSurface';
import { getPrefs } from '@/lib/prefs';
import type { EngineID } from './types';

/** Bestanden die de speler van Apple niet kan openen. */
const NOT_APPLE = ['mkv', 'avi', 'wmv', 'flv', 'webm', 'ts'];
export const fileType = (url: string) => (url.split(/[?#]/)[0].split('/').pop()?.match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? '').toLowerCase();

/**
 * Welke spelers we proberen, op volgorde. Lukt de eerste niet, dan neemt de volgende het over.
 * De keuze uit Instellingen → Speler (ook te wijzigen in het menu van de speler) gaat voor.
 * De speler van Apple doet alleen nog mee in Expo Go, waar de andere twee niet bestaan: zonder hem speelt daar niets.
 */
export function engineOrder(preferred?: EngineID, chosenNow = false): EngineID[] {
  if (!nativeEngines.length) return ['apple'];
  const order: EngineID[] = (['aether', 'ksplayer'] as const).filter((e) => nativeEngines.includes(e));
  // Sloot de app de vorige keer af door deze speler, dan nu de andere eerst (tenzij je hem zelf aantikt)
  if (!chosenNow && brokenEngine && order.length > 1) return [...order.filter((e) => e !== brokenEngine), brokenEngine];
  return preferred && order.includes(preferred) ? [preferred, ...order.filter((e) => e !== preferred)] : order;
}
/** Gekozen speler voor live tv of voor films en series; undefined = automatisch. */
export function preferredEngine(live: boolean): EngineID | undefined {
  const choice = live ? getPrefs().engineLive : getPrefs().engineVOD;
  if (choice !== 'auto') return choice;
  // Alleen AetherEngine houdt zelf bij wat er al langs is gekomen, zodat je kunt terugspoelen
  return live && getPrefs().liveRewind && nativeEngines.includes('aether') ? 'aether' : undefined;
}
export const engineAvailable = (e: EngineID) => nativeEngines.includes(e as never);
export const appleCanOpen = (url: string) => !NOT_APPLE.includes(fileType(url));
