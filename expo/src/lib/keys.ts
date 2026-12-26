/**
 * Sleutels van TMDB (posters en beschrijvingen) en OMDb (scores). Ze staan nooit in de code, maar in GitHub: Settings →
 * Secrets and variables → Actions, onder de namen TMDB_KEY en OMDB_KEY. Bij het publiceren gaan ze mee in de app.
 */
export const TMDB_KEY = (process.env.EXPO_PUBLIC_TMDB_KEY ?? '').trim();
/** Nummer waarmee Watchtivo zich bij Trakt meldt (geen geheim); zonder dit nummer staat Trakt op "Binnenkort" */
export const TRAKT_ID = (process.env.EXPO_PUBLIC_TRAKT_ID ?? '').trim();
/** Nummer waarmee Watchtivo zich bij Simkl meldt (geen geheim); zonder dit nummer staat Simkl op "Binnenkort" */
export const SIMKL_ID = (process.env.EXPO_PUBLIC_SIMKL_ID ?? '').trim();
/** Sleutel van TheTVDB (GitHub: TVDB_KEY); zonder deze sleutel is TheTVDB niet te kiezen bij Afleveringsgegevens */
export const TVDB_KEY = (process.env.EXPO_PUBLIC_TVDB_KEY ?? '').trim();
/** Sleutel van OpenSubtitles (GitHub: OPENSUBTITLES_KEY); zonder deze sleutel staat OpenSubtitles niet bij de ondertitels */
export const OPENSUBTITLES_KEY = (process.env.EXPO_PUBLIC_OPENSUBTITLES_KEY ?? '').trim();
export const OMDB_KEY = (process.env.EXPO_PUBLIC_OMDB_KEY ?? '').trim();
