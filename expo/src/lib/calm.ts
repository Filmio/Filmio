/**
 * Rust tijdens een grote beweging, zoals het logo dat omhoog schuift bij het openen of de foto die naar de profielknop vliegt.
 * Zwaar werk op de achtergrond (rijen opbouwen, de tv-gids inlezen) wacht even tot de beweging klaar is; anders hapert hij.
 */
let held = 0;
const waiting = new Set<() => void>();
/** Langer dan dit wacht er nooit iets */
const LONGEST = 4000;

/** Begin van een beweging. Roep het resultaat aan zodra hij klaar is. */
export function holdStill(): () => void {
  held++;
  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (--held) return;
    const list = [...waiting];
    waiting.clear();
    list.forEach((go) => go());
  };
  const timer = setTimeout(release, LONGEST);
  return release;
}
/** Meteen als er niets beweegt, anders zodra de beweging klaar is. */
export const whenStill = () => (held ? new Promise<void>((go) => { waiting.add(go); }) : Promise.resolve());
