# Afspraken voor het ontwikkelen

- De app die gebruikt wordt staat in `expo/`. De eerste versie in Swift is weg; die staat nog in de geschiedenis (commit `0cc4a3d` en eerder).
- De app had eerder een andere naam. Bewaarde gegevens heten nu `watchtivo.…`; `expo/src/lib/store.ts` leest ook nog wat onder
  de oude naam staat. Gebruik in de app altijd die `store` (nooit AsyncStorage rechtstreeks) en haal dat vangnet niet weg:
  anders zijn gebruikers hun playlists, favorieten en instellingen kwijt. De slug `lumio` in `app.json` hoort bij het Expo-project en moet blijven.
- Geen sleutels, wachtwoorden of tokens in de code: die staan in GitHub Secrets (`EXPO_TOKEN`, `TMDB_KEY`, `OMDB_KEY`, `TRAKT_ID`, `SIMKL_ID`, `TVDB_KEY`).
- Geen ongebruikte code bewaren; `npm run typecheck` in `expo/` meldt die. Het uitgewerkte Premium-ontwerp (pagina, abonnement, tickets)
  is apart bewaard als zip bij de eigenaar.
- Jellyfin (`expo/src/lib/jellyfin.ts`): ook servers die zich als Jellyfin voordoen moeten werken, dus alleen gewone adressen gebruiken en het vorige adres als vangnet houden.
  Titels van buiten de playlists hebben `outside: true`; synchroniseren met Trakt, Simkl en MDBList kijkt alleen naar `ownMovie`/`ownSeries`.
- Elke push naar `main` die `expo/` raakt, publiceert automatisch een update voor Expo Go.
- **Bij elke wijziging aan de app:** voeg bovenaan `expo/src/lib/changelog.ts` een nieuwe versie toe
  (added / improved / fixed). Schrijf in het Engels, duidelijk en volledig: wat is er anders, waar vind je het, wat heb je eraan;
  bij een oplossing ook wat er misging. Zie de regels bovenaan dat bestand.
  Gebruik geen technische taal, en zet hetzelfde nummer in `expo/app.json`.
- **De eigen app voor FlareStore alleen bouwen als de gebruiker erom vraagt.** Een gewone wijziging gaat alleen naar `main` (Expo).
  Bouwen: `main` samenvoegen in de branch `engines`, daar het versienummer in `flarestore.txt` zetten en pushen; alleen een wijziging
  van dat bestand start de bouw. Daarna zet GitHub zelf de release klaar en werkt hij `flarestore.json` op `main` bij (de repository in FlareStore).
  Eerst worden de spelers gecontroleerd; pas daarna wordt de app gebouwd. Is er geen Mac vrij, dan start `opnieuw.yml` (op `main`) de bouw vanzelf opnieuw.
