import type { PosterItem } from './types';

/** Zoveel staan er in een rij; de rest staat achter het pijltje */
const IN_ROW = 30;
/** Zoveel krijgt elke rij eerst */
const START = 8;
/** Is je playlist te klein om overal iets anders te tonen, dan liever een paar titels dubbel dan een bijna lege rij */
const LEAST = 5;

/** Dezelfde titel kan onder twee nummers in je playlist staan, dus ook op het nummer van TMDB letten */
const names = (p: PosterItem): string[] => [p.id, ...(p.subject.tmdb ? [`${p.subject.tmdb.mediaType}|${p.subject.tmdb.id}`] : [])];

/**
 * Verdeelt titels over de categorieën: elke film of serie staat op één plek, in de bovenste rij waar hij bij hoort.
 * above zijn de titels die hoger op de pagina al te zien zijn, zoals bij Trending en Recent toegevoegd.
 * Een rij die hetzelfde blijft als in before, houdt zijn lijst: dan hoeft hij niet opnieuw getekend te worden.
 */
export function spreadRows<R extends { id: string; items: PosterItem[] }>(rows: R[], above: PosterItem[][], before: R[]): R[] {
  const seen = new Set<string>();
  const isNew = (p: PosterItem) => { const n = names(p); if (n.some((x) => seen.has(x))) return false; n.forEach((x) => seen.add(x)); return true; };
  above.forEach((list) => list.forEach(isNew));
  const picked = rows.map((): PosterItem[] => []);
  // Eerst elke rij een begin geven, daarna pas aanvullen: anders neemt de bovenste rij alles en blijft er voor de rest niets over
  for (const most of [START, IN_ROW]) {
    rows.forEach((r, i) => { for (const p of r.items) { if (picked[i].length >= most) break; if (isNew(p)) picked[i].push(p); } });
  }
  return rows.map((r, i) => {
    const items = picked[i];
    for (const p of r.items) { if (items.length >= LEAST) break; if (!items.includes(p)) items.push(p); }
    const old = before.find((x) => x.id === r.id)?.items;
    return { ...r, items: old && old.length === items.length && old.every((p, n) => p === items[n]) ? old : items };
  });
}
