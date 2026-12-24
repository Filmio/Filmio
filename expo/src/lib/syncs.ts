import { useSettings } from '@/state/AppState';
import { mdbService } from './mdbService';
import { createSync } from './sync';
import { useTrakt } from './trakt';
import { traktService } from './traktService';

/** De diensten waarmee Watchtivo gelijk loopt. */
export const mdbSync = createSync(mdbService, () => useSettings().mdblistKey);
export const traktSync = createSync(traktService, () => useTrakt(useSettings().activeProfileID).link);
