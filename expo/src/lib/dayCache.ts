import { Directory, File, Paths } from 'expo-file-system';
import { APP_NAME } from './store';

/**
 * Lijsten en gegevens van TMDB, één dag bewaard. Films, Series en Zoeken vragen er bij het openen honderden op;
 * zonder dit zou dat elke keer opnieuw via internet gaan. Elk antwoord is een eigen bestandje, zodat alleen wordt
 * gelezen wat nodig is. Lukt het opvragen niet, dan telt het antwoord van de vorige dag.
 */
const PREFIX = `${APP_NAME}-catalogue-dag-`;
const hash = (s: string) => {
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = ((a * 33) ^ c) >>> 0; b = ((b * 31) ^ c) >>> 0; }
  return a.toString(36) + b.toString(36);
};
const file = (day: string, key: string) => new File(Paths.cache, PREFIX + day, `${hash(key)}.json`);
const today = () => new Date().toISOString().slice(0, 10);

let ready = '';
let previous: string | undefined;
/** Map van vandaag klaarzetten; van de oudere blijft alleen de laatste staan. */
function prepare(): string {
  const day = today();
  if (ready === day) return day;
  ready = day;
  try {
    const old = Paths.cache.list().filter((x): x is Directory => x instanceof Directory && x.name.startsWith(PREFIX) && x.name !== PREFIX + day).sort((a, b) => a.name.localeCompare(b.name));
    previous = old.pop()?.name.slice(PREFIX.length);
    old.forEach((x) => x.delete());
  } catch {
    // opruimen kan de volgende keer ook
  }
  return day;
}

async function read<T>(day: string, key: string): Promise<T | undefined> {
  try {
    const f = file(day, key);
    if (!f.exists) return undefined;
    const saved = JSON.parse(await f.text()) as { key: string; value: T };
    return saved.key === key ? saved.value : undefined;
  } catch {
    return undefined;
  }
}
async function write(day: string, key: string, value: unknown) {
  try {
    const f = file(day, key);
    if (!f.exists) f.create({ intermediates: true });
    await f.write(JSON.stringify({ key, value }));
  } catch {
    // bewaren is optioneel
  }
}

const busy = new Map<string, Promise<unknown>>();
/** Het antwoord van vandaag, of anders opvragen en bewaren. Geeft de fout door als er niets is. */
export function daily<T>(key: string, load: () => Promise<T>, /** false = wel gebruiken maar niet bewaren */ whole: (value: T) => boolean = () => true): Promise<T> {
  let answer = busy.get(key) as Promise<T> | undefined;
  if (!answer) {
    answer = find(key, load, whole).finally(() => { busy.delete(key); });
    busy.set(key, answer);
  }
  return answer;
}

async function find<T>(key: string, load: () => Promise<T>, whole: (value: T) => boolean): Promise<T> {
  const day = prepare();
  const saved = await read<T>(day, key);
  if (saved !== undefined) return saved;
  try {
    const value = await load();
    if (whole(value)) write(day, key, value);
    return value;
  } catch (e) {
    const older = previous && (await read<T>(previous, key));
    if (older) return older;
    throw e;
  }
}
