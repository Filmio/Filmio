import type { Playlist } from './types';

/**
 * Eerste keer openen: de ingevulde playlist wacht hier tot het profiel is ingesteld; daarna pas wordt alles geladen.
 * Alleen in het geheugen, zodat het wachtwoord nergens anders terechtkomt dan in de sleutelhanger.
 */
let waiting: { playlist: Playlist; password: string } | undefined;
export const keepForSetup = (playlist: Playlist, password: string) => { waiting = { playlist, password }; };
export const waitingPlaylist = () => waiting;
export const setupDone = () => { waiting = undefined; };
