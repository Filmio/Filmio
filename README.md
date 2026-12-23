# Watchtivo

Een IPTV-app voor iPhone en iPad. Verbind een **Xtream Codes**- of **M3U**-playlist en Watchtivo toont je films, series en live tv
in een donkere interface met Liquid Glass.

## Wat staat waar

- `expo/` – de app die gebruikt en doorontwikkeld wordt (Expo / React Native). Zie [expo/README.md](expo/README.md).
- `Watchtivo/` en `Watchtivo.xcodeproj` – de eerste versie in Swift. Blijft bewaard, er wordt niet aan verder gebouwd.
- `tools/` – maakt de avatars.
- `flarestore.json` – de bron voor FlareStore; wordt vanzelf bijgewerkt na een bouw.
- Branch `engines` – alles wat alleen in de eigen app zit: KSPlayer, AetherEngine en Chromecast.

## Functies

- Meerdere playlists en profielen, wachtwoorden in de sleutelhanger van iOS
- Films en series met beschrijvingen, scores, trending, genres en streamingdiensten
- Live tv als lijst, grid of tv-gids
- Verder kijken, favorieten, downloads, ondertitels en intro overslaan
- Kijkstatus gelijk houden met MDBList

Watchtivo levert zelf geen content. Gebruik alleen playlists waarvoor je een geldig abonnement hebt.
