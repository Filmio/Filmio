import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';

import { isPad } from './pad';

/** De app staat op een iPhone altijd rechtop; alleen de speler en de tv-gids mogen meedraaien. Een iPad draait altijd mee. */
let free = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
function apply() {
  // Even wachten: van de tv-gids naar de speler gaat de een dicht vlak voordat de ander opengaat
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    (free || isPad ? ScreenOrientation.unlockAsync() : ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP)).catch(() => {});
  }, 60);
}
export const keepUpright = apply;

/** Laat het scherm meedraaien zolang dit onderdeel in beeld is. */
export function useFreeRotation(active = true) {
  useEffect(() => {
    if (!active) return;
    free += 1;
    apply();
    return () => { free -= 1; apply(); };
  }, [active]);
}
