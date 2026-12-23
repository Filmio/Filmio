# Watchtivo – Expo-versie

Een React Native/Expo-versie van Watchtivo die je zonder Xcode op je iPhone of iPad kunt testen via de **Expo Go**-app.
Het native Swift-project in de hoofdmap blijft ongewijzigd.

- Expo SDK 58 (werkt met de huidige Expo Go uit de App Store)
- Alleen modules die in Expo Go zitten (expo-router, expo-video, expo-image, expo-blur, expo-secure-store, …)

## Testen zonder computer (alleen iPhone/iPad)

Bij elke push naar `main` publiceert GitHub Actions (`.github/workflows/eas-update.yml`) automatisch een update van Watchtivo
(kanaal `main`) naar Expo. Die update open je in Expo Go:

- Op expo.dev: project → **Updates** → nieuwste update → **Preview** / openen in Expo Go
- Of open in Safari: `exp://u.expo.dev/7fad1503-136c-4544-a179-4560b4286e2d?runtime-version=exposdk:58.0.0&channel-name=main`

Voorwaarde: stel op expo.dev bij het project onder **GitHub** de **Base directory** in op `expo`.

Alternatief: open de repository in **GitHub Codespaces** (de map `.devcontainer` zet alles klaar) en voer daar
`cd expo && npx expo login && npx expo start --tunnel` uit. Log in Expo Go in met hetzelfde account; de server verschijnt dan in Expo Go.

## Starten met een computer

Je hebt een computer (Mac of Windows) met [Node.js](https://nodejs.org) (LTS) nodig.

```bash
cd expo
npm install
npx expo start --tunnel
```

Scan de QR-code met de Camera-app van je iPad en kies **Openen in Expo Go**.

## Sleutels

Posters en scores hebben sleutels van TMDB en OMDb nodig. Die staan in GitHub (Settings → Secrets and variables → Actions) als
`TMDB_KEY` en `OMDB_KEY`. Start je de app zelf, zet ze dan in `expo/.env.local` als `EXPO_PUBLIC_TMDB_KEY` en `EXPO_PUBLIC_OMDB_KEY`;
dat bestand komt nooit in GitHub.

## Structuur

```
expo/src/
├── app/          Schermen (expo-router): tabbladen, detail, speler, zoeken, playlist toevoegen
├── components/   Herbruikbare onderdelen, de speler, Live en de instellingen
├── lib/          Playlists, tv-gids, TMDB/MDBList, opslag en hulpfuncties
└── state/        Bibliotheek, kijkvoortgang/favorieten, instellingen
```

## Beperkingen in Expo Go

- `.mkv`/`.avi`-streams worden niet ondersteund door de iOS-speler.
- Picture-in-Picture en afspelen op de achtergrond werken volledig pas in een eigen build (`eas build`), niet altijd in Expo Go.
