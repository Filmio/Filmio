/**
 * Zwaar werk (een lijst met tienduizenden titels verwerken) in kleine stukjes. Tussen twee stukjes kan de app op een tik reageren;
 * in één ruk zou een tik pas doorkomen als alles klaar is.
 */
const BUDGET = 9;

/** Voert het werk uit tot het klaar is. Geeft undefined als het intussen niet meer nodig is. */
export async function inSlices<T>(work: Generator<void, T>, needed: () => boolean = () => true, budget = BUDGET): Promise<T | undefined> {
  let since = Date.now();
  while (true) {
    const step = work.next();
    if (step.done) return step.value;
    if (Date.now() - since < budget) continue;
    await new Promise((r) => setTimeout(r, 0));
    if (!needed()) return undefined;
    since = Date.now();
  }
}

/** Als list.map, zonder de lege uitkomsten. */
export function* mapped<A, B>(list: readonly A[], make: (x: A) => B | undefined): Generator<void, B[]> {
  const out: B[] = [];
  for (let i = 0; i < list.length; i++) {
    const x = make(list[i]);
    if (x !== undefined) out.push(x);
    if (i % 40 === 39) yield;
  }
  return out;
}
