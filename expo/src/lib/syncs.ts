import { useSettings } from '@/state/AppState';
import { mdbService } from './mdbService';
import { createSync } from './sync';
import { simklLink } from './simkl';
import { simklService } from './simklService';
import { traktLink } from './trakt';
import { traktService } from './traktService';

/** De diensten waarmee Watchtivo gelijk loopt. */
export const mdbSync = createSync(mdbService, () => useSettings().mdblistKey);
export const traktSync = createSync(traktService, () => traktLink.useLink(useSettings().activeProfileID).link);
export const simklSync = createSync(simklService, () => simklLink.useLink(useSettings().activeProfileID).link);
