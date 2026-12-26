/** Alles wat je bij Instellingen kunt vinden, om in te zoeken. page = menu op de hoofdpagina, sub = pagina daarbinnen, words = andere woorden waar iemand op zoekt. */
export interface SettingHit { label: string; page: string; sub?: string; words?: string }
const SETTINGS_INDEX: SettingHit[] = [
  { label: 'Playlists', page: 'verbindingen', words: 'bronnen xtream m3u jellyfin account mediaserver toevoegen' },
  { label: 'Playlists updaten', page: 'verbindingen', words: 'vernieuwen verversen refresh inhoud' },
  { label: 'EPG updaten', page: 'verbindingen', words: 'tv-gids programmagids vernieuwen refresh' },
  { label: 'Integrations', page: 'kijkstatus', words: 'tracking synchroniseren koppelen kijkgeschiedenis' },
  { label: 'Trakt', page: 'kijkstatus', sub: 'trakt', words: 'koppelen synchroniseren' },
  { label: 'Simkl', page: 'kijkstatus', sub: 'simkl', words: 'koppelen synchroniseren' },
  { label: 'MDBList', page: 'kijkstatus', sub: 'mdblist', words: 'koppelen synchroniseren' },
  { label: 'Titel onder poster', page: 'uiterlijk', words: 'naam weergave' },
  { label: 'Rating', page: 'uiterlijk', words: 'score cijfer beoordeling imdb tmdb rotten tomatoes' },
  { label: 'Tabs en volgorde', page: 'uiterlijk', sub: 'tabbalk', words: 'tab bar tabbalk menu indeling' },
  { label: 'Startscherm', page: 'uiterlijk', words: 'opstartpagina openen met' },
  { label: 'Theme', page: 'uiterlijk', sub: 'thema', words: 'kleurthema frosted glass uiterlijk' },
  { label: 'App-taal', page: 'uiterlijk', words: 'nederlands language' },
  { label: 'Time format', page: 'uiterlijk', words: 'tijdnotatie klok 24 uur 12 uur' },
  { label: 'Rijen en volgorde', page: 'inhoud', sub: 'overzicht', words: 'overzicht bewerken home films series' },
  { label: 'Labels verwijderen', page: 'inhoud', sub: 'labels', words: 'verbergen hd 4k prefix namen opschonen' },
  { label: 'Metadata-taal', page: 'inhoud', words: 'taal titels beschrijvingen' },
  { label: 'Metadata films en series', page: 'inhoud', words: 'bron tmdb provider' },
  { label: 'Metadata afleveringen', page: 'inhoud', words: 'bron tmdb tvdb' },
  { label: 'Titels sorteren', page: 'inhoud', words: 'sortering volgorde recent jaar' },
  { label: 'Favorieten sorteren', page: 'inhoud', words: 'sortering volgorde' },
  { label: 'Anime verbergen', page: 'inhoud', words: 'filter' },
  { label: '18+ verbergen', page: 'inhoud', words: 'adult volwassenen filter xxx' },
  { label: 'Groepen beheren', page: 'inhoud', words: 'mappen categorieën inhoud bewerken hernoemen verbergen' },
  { label: 'Openen met lijst, grid of tv-gids', page: 'livetv', words: 'startweergave live channel view' },
  { label: 'Zendernamen verbergen', page: 'livetv', words: 'kanaalnamen kanalen' },
  { label: 'Logo-achtergrond', page: 'livetv', words: 'originele logo zenderlogo' },
  { label: 'Timeshift', page: 'livetv', words: 'live pauzeren terugspoelen buffer' },
  { label: 'Seek-interval live-tv', page: 'livetv', words: 'spoelstap terugspoelen' },
  { label: 'Zenders sorteren', page: 'livetv', words: 'sortering volgorde kanalen groepen categorieën favorieten' },
  { label: 'Player films en series', page: 'speler', words: 'speler ksplayer aetherengine engine vod' },
  { label: 'Player live-tv', page: 'speler', words: 'speler ksplayer aetherengine engine' },
  { label: 'Preferred audio', page: 'speler', words: 'audiotaal geluid taal' },
  { label: 'Video decoding', page: 'speler', sub: 'beeld', words: 'hardware decoding deinterlacing async beeld geavanceerd' },
  { label: 'Source selection', page: 'speler', words: 'bronkeuze versie automatisch handmatig' },
  { label: 'Prioriteit', page: 'speler', sub: 'sorteren', words: 'versies sorteren beste beeld geluid kwaliteit' },
  { label: 'Reuse last source', page: 'speler', words: 'laatste bron hervatten onthouden' },
  { label: 'Terugspoelen en vooruitspoelen', page: 'speler', words: 'seek seconden controls' },
  { label: 'Player-knoppen', page: 'speler', sub: 'knoppen', words: 'knoppenvolgorde controls' },
  { label: 'Autoplay', page: 'speler', words: 'volgende aflevering automatisch' },
  { label: 'Up next-kaart', page: 'speler', words: 'volgende aflevering knop einde' },
  { label: 'Skip intro-knop', page: 'speler', words: 'intro overslaan' },
  { label: 'Intro automatisch overslaan', page: 'speler', words: 'skip' },
  { label: 'Recap automatisch overslaan', page: 'speler', words: 'skip samenvatting terugblik' },
  { label: 'Subtitles', page: 'ondertitels', words: 'ondertitels ondertiteling automatisch uit' },
  { label: 'Preferred language', page: 'ondertitels', words: 'ondertiteltaal ondertitels taal' },
  { label: 'Forced subtitles', page: 'ondertitels', words: 'geforceerde ondertiteling' },
  { label: 'Subtitle-stijl', page: 'ondertitels', words: 'font lettertype grootte kleur achtergrond outline rand positie ondertitels' },
  { label: 'Downloads', page: 'downloads', words: 'offline opslag geheugen' },
  { label: 'Herinneringen', page: 'meldingen', words: 'notifications meldingen programma reminder' },
  { label: 'Nieuwe afleveringen', page: 'meldingen', words: 'notifications meldingen' },
  { label: 'Versie en updates', page: 'over', words: 'about over nieuw changelog' },
  { label: 'Watchtivo delen', page: 'over', words: 'about share' },
  { label: 'Probleem melden', page: 'over', words: 'about bug fout' },
  { label: 'Bronnen en licenties', page: 'over', sub: 'bronnen', words: 'about tmdb' },
];

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Elk woord dat je typt moet erin voorkomen; wat al in de naam staat komt bovenaan. */
export function findSettings(query: string): SettingHit[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = (h: SettingHit) => { const name = plain(h.label); return name.startsWith(words[0]) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2; };
  return SETTINGS_INDEX.filter((h) => { const all = plain(`${h.label} ${h.words ?? ''}`); return words.every((w) => all.includes(w)); }).sort((a, b) => rank(a) - rank(b));
}
