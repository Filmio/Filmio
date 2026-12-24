/** Fout met een tekst die de gebruiker mag lezen */
export class SyncError extends Error {}

/** Bepaalt wat er aan welke kant moet veranderen om je favorieten en de lijst van een dienst (MDBList, Trakt) gelijk te maken. */
export interface SyncInput {
  /** Favorieten waarvan we het TMDB-nummer weten: "movie:603" → eigen id */
  local: Map<string, string>;
  favorites: ReadonlySet<string>;
  remote: ReadonlySet<string>;
  /** Wat na de vorige keer aan beide kanten stond */
  before: Record<string, string>;
  /** Naar de dienst gestuurd, maar daar nog niet teruggezien */
  sent?: Record<string, string>;
  /** Hier weggehaald en ook daar verwijderd, maar daar nog niet zien verdwijnen */
  dropped?: ReadonlySet<string>;
  /** Titel in je playlist die hierbij hoort */
  find(key: string): string | undefined;
}
export interface SyncPlan { addLocal: string[]; removeLocal: string[]; addRemote: string[]; removeRemote: string[]; both: Record<string, string>; /** Pas zeker als de lijst van de dienst het laat zien */ sent: Record<string, string>; dropped: string[] }

export function planSync({ local, favorites, remote, before, sent = {}, dropped = new Set(), find }: SyncInput): SyncPlan {
  const plan: SyncPlan = { addLocal: [], removeLocal: [], addRemote: [], removeRemote: [], both: {}, sent: {}, dropped: [] };
  // Opeens een helemaal lege lijst is eerder een storing dan een opruimactie: dan niets bij jou weghalen
  const known = remote.size === 0 && Object.keys(before).length >= 5 ? {} : before;
  for (const [key, id] of Object.entries(known)) {
    const here = favorites.has(id) || local.has(key);
    const there = remote.has(key);
    if (here && there) plan.both[key] = local.get(key) ?? id;
    else if (here) plan.removeLocal.push(local.get(key) ?? id);
    else if (there) plan.removeRemote.push(key);
  }
  for (const [key, id] of Object.entries(sent)) {
    if (key in known || local.has(key) || favorites.has(id)) continue;
    // Weer weggehaald voordat we het daar terugzagen: toch verwijderen
    plan.removeRemote.push(key);
  }
  for (const key of dropped) {
    // Staat er na het verwijderen nog steeds: nog een keer, en vooral niet hier terugzetten
    if (remote.has(key) && !local.has(key) && !plan.removeRemote.includes(key)) plan.removeRemote.push(key);
  }
  for (const [key, id] of local) {
    if (key in known) continue;
    if (remote.has(key)) plan.both[key] = id;
    else { plan.addRemote.push(key); plan.sent[key] = id; }
  }
  for (const key of remote) {
    if (key in known || local.has(key) || plan.removeRemote.includes(key)) continue;
    const id = find(key);
    if (!id) continue;
    if (!favorites.has(id)) plan.addLocal.push(id);
    plan.both[key] = id;
  }
  plan.dropped = [...plan.removeRemote];
  return plan;
}

/** Hoe ver je bent. key: "movie:603" of "episode:1399:1:2" (serie, seizoen, aflevering) */
export interface Position { percent: number; at: number }
export interface ProgressPlan { push: string[]; pull: string[]; clear: string[] }

/**
 * Kijkvoortgang: de laatste keer kijken telt. Verdwijnt er iets bij de dienst, dan blijft het bij jou gewoon staan.
 * since: wanneer er voor het laatst is gesynchroniseerd (0 = nog nooit)
 */
export function planProgress(local: Map<string, Position>, remote: Map<string, Position>, before: ReadonlySet<string>, since: number): ProgressPlan {
  const plan: ProgressPlan = { push: [], pull: [], clear: [] };
  for (const [key, l] of local) {
    const r = remote.get(key);
    if (r && Math.abs(r.percent - l.percent) < 1) continue;
    if (r && r.at > l.at) plan.pull.push(key);
    else if (r || !before.has(key) || l.at > since) plan.push.push(key);
  }
  for (const [key, r] of remote) {
    if (local.has(key)) continue;
    // Stond hier wel, nu niet meer: bij jou uit Verder kijken gehaald of afgekeken. Daarna elders verder gekeken? Dan terug.
    if (before.has(key) && r.at <= since + 60_000) plan.clear.push(key);
    else plan.pull.push(key);
  }
  return plan;
}

/** Bekeken: alleen aanvullen, nooit iets weghalen. Wat je opnieuw kijkt, wordt niet vanzelf weer op bekeken gezet. */
export function planWatched(local: ReadonlySet<string>, remote: ReadonlySet<string>, before: ReadonlySet<string>) {
  return {
    push: [...local].filter((k) => !remote.has(k) && !before.has(k)),
    pull: [...remote].filter((k) => !local.has(k) && !before.has(k)),
  };
}
