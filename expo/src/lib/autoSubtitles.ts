import type { TrackState } from '@/components/player/types';
import { findTrack, LANGUAGES, type Prefs } from './prefs';

/** Is het geluid dat nu speelt in deze taal? undefined = dat staat er niet bij. */
export function heardIn(t: TrackState, code: string): boolean | undefined {
  const track = t.audio.find((x) => x.id === t.audioID) ?? (t.audio.length === 1 ? t.audio[0] : undefined);
  if (!track || !LANGUAGES.some((l) => findTrack([track], l.code))) return undefined;
  return !!findTrack([track], code);
}

/**
 * Welke ondertitel er vanzelf aan hoort. Automatisch: in jouw taal, behalve als het geluid al in die taal is.
 * Is niet bekend welke taal het geluid heeft, dan gewoon aan. wanted = er hoort een gewone ondertitel te staan, ook als het bestand hem niet heeft.
 */
export function autoSubtitle(t: TrackState, prefs: Pick<Prefs, 'subtitles' | 'subtitleLang' | 'forced'>, live: boolean) {
  const wanted = !live && prefs.subtitles === 'vod' && heardIn(t, prefs.subtitleLang) !== true;
  const pick = (wanted ? findTrack(t.subtitles, prefs.subtitleLang) : undefined) ?? (prefs.forced ? findTrack(t.subtitles, prefs.subtitleLang || 'nl', true) : undefined);
  return { wanted, id: pick?.id };
}
