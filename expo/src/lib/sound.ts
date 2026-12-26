import type { PlayerTrack } from '@/components/player/types';
import { trackNames } from './prefs';
import { soundLabels } from './sources';

const CODECS: [RegExp, string][] = [
  [/^(eac3|e-?ac-?3|ec-?3|ddp|dd\+)/i, 'Dolby Digital Plus'], [/^(ac3|ac-3|dd)/i, 'Dolby Digital'], [/^(truehd|mlp)/i, 'Dolby TrueHD'], [/^(dts|dca)/i, 'DTS'],
  [/^aac/i, 'AAC'], [/^flac/i, 'FLAC'], [/^opus/i, 'Opus'], [/^mp3/i, 'MP3'], [/^(pcm|lpcm)/i, 'PCM'],
];
const LAYOUTS: Record<number, string> = { 1: 'Mono', 2: 'Stereo', 6: '5.1', 7: '6.1', 8: '7.1' };
const ATMOS = /\batmos\b/i;

/** Soort geluid van één spoor: "Dolby Atmos 5.1". Leeg als er niets over bekend is. */
function kindOf(t: PlayerTrack, file: string): string {
  const layout = LAYOUTS[Number(t.channels)] ?? t.label.match(/(?:^|[^\d])([57]\.1)(?!\d)/)?.[1] ?? '';
  const known = CODECS.find(([test]) => test.test(t.codec ?? ''))?.[1];
  if (known) {
    // Niet elke speler ziet Atmos zelf; dan telt wat er in de naam van het spoor of het bestand staat
    const carries = known === 'Dolby Digital Plus' || known === 'Dolby TrueHD';
    if (t.extra === 'atmos' || (carries && Number(t.channels) >= 6 && (ATMOS.test(t.label) || ATMOS.test(file)))) return `Dolby Atmos ${layout}`.trim();
    if (t.extra === 'dtsx') return `DTS:X ${layout}`.trim();
    if (known === 'DTS' && /dts[- ]?hd|\bma\b/i.test(t.label)) return `DTS-HD ${layout}`.trim();
    return `${known} ${layout}`.trim();
  }
  if (Number(t.channels) > 0) return layout;
  return soundLabels(undefined, t.label).join(' ');
}

/**
 * Geluidssporen voor het menu: de taal met het soort geluid erachter, "Engels (Dolby Atmos 5.1)".
 * file = naam van het bestand: is er maar één spoor waar de speler niets over weet, dan zegt die naam het.
 */
export function audioNames(tracks: PlayerTrack[], file: string): string[] {
  const plain = trackNames(tracks);
  const used = new Map<string, number>();
  return tracks.map((t, i) => {
    const kind = kindOf(t, file) || (tracks.length === 1 ? soundLabels(undefined, file).join(' ') : '');
    if (!kind) return plain[i];
    const base = plain[i].replace(/\s*\(.*$/, '').replace(/ \d+$/, '');
    const comment = /comment|commentaar/i.test(t.label) ? 'commentaar, ' : '';
    const label = `${base} (${comment}${kind})`;
    const n = (used.get(label) ?? 0) + 1;
    used.set(label, n);
    return n > 1 ? `${label} ${n}` : label;
  });
}
