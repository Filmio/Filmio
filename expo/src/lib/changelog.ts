/**
 * Versiegeschiedenis van Watchtivo (Instellingen → Over → Versie).
 *
 * BIJ ELKE WIJZIGING DIE NAAR GITHUB GAAT: zet hier bovenaan een nieuwe versie en geef
 * app.json hetzelfde versienummer.
 * - Schrijf in het ENGELS, voor gebruikers en zonder technische taal.
 * - Wees duidelijk en volledig: wat is er anders, waar vind je het en wat heb je eraan?
 *   Bij een oplossing: wat ging er mis en wat gebeurt er nu?
 * - x.Y.0 voor iets nieuws, x.y.Z voor kleine verbeteringen en oplossingen.
 * - Alleen vermelden wat echt in de app zit.
 */

export interface ReleaseItem { title: string; text: string }

export interface Release {
  version: string;
  /** JJJJ-MM-DD */
  date: string;
  title: string;
  /** Een of twee zinnen: waar gaat deze versie over? */
  intro: string;
  added?: ReleaseItem[];
  improved?: ReleaseItem[];
  fixed?: ReleaseItem[];
}

export const RELEASES: Release[] = [
  {
    version: '1.118.0',
    date: '2026-12-26',
    title: 'New settings with previews and search',
    intro: 'Instellingen has a new design with the words you know from other IPTV apps. Everything you had chosen stays the same.',
    added: [
      { title: 'Search in settings', text: 'Type what you are looking for at the top of Instellingen and tap it to go straight there. The old names work too: search for tabbalk and you find Tabs en volgorde.' },
      { title: 'See what you choose', text: 'Under Layout you see posters from your own library and your own tab bar, and they change as you choose. Under Live-tv & EPG you pick the list, the grid or the TV guide from small pictures.' },
      { title: 'What is on now', text: 'The first page now shows the number of playlists, the service you linked, whether subtitles are on and how much space your downloads take.' },
    ],
    improved: [
      { title: 'New names', text: 'Bronnen is now Playlists, Tracking is Integrations, Weergave is Layout, Inhoud is Content & Discovery, Videospeler is Playback, Ondertiteling is Subtitles and Meldingen is Notifications.' },
      { title: 'Updating in one place', text: 'Updating your playlists and the TV guide is now under Playlists, below the playlists themselves.' },
      { title: 'Calmer look', text: 'Small headings, smaller groups and white switches, on the iPhone and on the iPad.' },
    ],
  },
  {
    version: '1.117.0',
    date: '2026-12-26',
    title: 'Subtitles that listen to the sound',
    intro: 'With subtitles on Automatisch, Watchtivo now looks at the language of the sound first.',
    improved: [
      { title: 'Only subtitles when you need them', text: 'Automatisch (Instellingen, Ondertiteling) turns subtitles on in the language you chose, unless the sound is already in that language. A Dutch film then starts without Dutch subtitles, and an English film starts with them. When a film or series does not say which language the sound is in, the subtitles come on as before.' },
      { title: 'Follows the sound you choose', text: 'Switch to another language of the sound while you watch, and the subtitles go on or off with it. If you choose a subtitle yourself, or turn it off, Watchtivo leaves your choice alone until the next film or episode.' },
    ],
  },
  {
    version: '1.116.1',
    date: '2026-12-26',
    title: 'Subtitles: Automatisch or Uit',
    intro: 'The choice for subtitles in Instellingen now has clearer names.',
    improved: [
      { title: 'Clearer choice for subtitles', text: 'Under Ondertiteling you now choose between Automatisch and Uit. Automatisch used to be called Films & series and works the same: films and series start with subtitles in the language you chose, when the file has them. Your choice stays as it was.' },
    ],
  },
  {
    version: '1.116.0',
    date: '2026-12-26',
    title: 'Clearer settings and a livelier play button',
    intro: 'Settings that belong together are now on the same page, and the play button shows when Watchtivo is choosing a version for you. Everything you had chosen stays the same.',
    added: [
      { title: 'A page for Live tv', text: 'Everything about channels is now in Instellingen under Live tv: the view you start with, channel names and logos, the player, pausing and rewinding, and the order of channels, favourites and categories. Before, this was spread over three pages.' },
      { title: 'Play button that moves along', text: 'When Bronkeuze is set to Automatisch (Instellingen, Videospeler), three dots now bounce in the play button while Watchtivo looks for the best version. They stay until the film or episode starts, so you can see that your tap worked.' },
    ],
    improved: [
      { title: 'Subtitles in one place', text: 'Turning subtitles on or off, their language and forced subtitles are now under Ondertiteling, next to the font and colours. They used to be under Videospeler.' },
      { title: 'Where titles come from', text: 'The language and source of titles, descriptions and episodes, and hiding labels such as HD and 4K, are now under Inhoud. They used to be under Weergave.' },
      { title: 'Controls together', text: 'Under Videospeler, the steps for skipping back and forward, the order of the buttons and the advanced picture settings now form one group called Besturing.' },
      { title: 'Smaller channel picture on the iPad', text: 'In the list and the TV guide of Live, the picture at the top right is now smaller. You see more channels at once.' },
      { title: 'Herinneringen is now Meldingen', text: 'The page also covers new episodes, so it now has a name that fits.' },
    ],
  },
  {
    version: '1.115.0',
    date: '2026-12-26',
    title: 'A new Live for the iPad',
    intro: 'The list, the TV guide and the grid each have a new layout on the iPad, with the channel you choose playing on the same page.',
    added: [
      { title: 'Channel at the top of the list and the TV guide', text: 'At the top left you see the logo, what is on, how long it still takes and a short description. At the top right the channel plays. Tap a channel once to watch it there, and tap it again, or press Kijken, for the full screen.' },
      { title: 'Look ahead in the TV guide', text: 'Tap a programme that starts later and its details appear at the top, with a bell to be reminded of it. For what is on now, the bell shows the next programmes to choose from.' },
      { title: 'Grid with pictures', text: 'Every channel is now a large tile with a picture of the programme that is on, the logo, the time and how far it is. Tap a tile and the channel plays inside it. When there is no picture, you see the logo.' },
    ],
    improved: [
      { title: 'Channels as cards', text: 'In the list the channels are now cards in two columns, so you see more of them at once, also when you hold the iPad upright.' },
      { title: 'Folders in the TV guide', text: 'The three stripes for your folders are now also there in the TV guide. You no longer have to go back to the list to choose another folder.' },
      { title: 'Channel names in the TV guide', text: 'The name of the channel is now next to its logo.' },
    ],
  },
  {
    version: '1.114.3',
    date: '2026-12-26',
    title: 'Ticks right away and a smooth next episode card',
    intro: 'Finished series now get their tick by themselves, and the card for the next episode slides in as a whole.',
    fixed: [
      { title: 'Tick on series you have finished', text: 'A series you had seen completely sometimes only got the tick on its poster after you opened its page. Watchtivo now checks this by itself: when you finish the last episode, when you mark episodes one by one, and when your watched episodes come from Trakt, Simkl or MDBList. The first time this can take a few minutes if you have seen many series.' },
      { title: 'Next episode card', text: 'At the end of an episode only half of the card was visible while it moved into view, and the rest appeared suddenly. It turned while moving, and the part that turned away ended up behind the video. The card now slides in completely.' },
      { title: 'Next episode button', text: 'The button Volgende aflevering dropped over the other buttons when it left the screen. It now leaves at its own height.' },
    ],
  },
  {
    version: '1.114.2',
    date: '2026-12-26',
    title: 'Share the app, not a picture',
    intro: 'Sharing Watchtivo now sends a link to the app.',
    fixed: [
      { title: 'Sharing Watchtivo', text: 'Watchtivo delen, in Instellingen under Over, handed over a picture instead of the app, so people could save the image but not open anything. It now shares a link that opens the Watchtivo page.' },
    ],
  },
  {
    version: '1.114.1',
    date: '2026-12-26',
    title: 'New menu at the top of the iPad',
    intro: 'The menu on the iPad now has its own design, with an icon and a name for every page.',
    improved: [
      { title: 'Icons and names in one floating menu', text: 'Films, Series, Live and Instellingen are now in a glass menu at the top of the screen. The page you are on lights up. If you add more pages to the menu, only the page you are on keeps its name, so everything still fits.' },
      { title: 'Out of the way of your folders', text: 'When you hold the iPad upright and open your folders, the menu fades away until you close them.' },
    ],
  },
  {
    version: '1.114.0',
    date: '2026-12-26',
    title: 'All films and series with Jellyfin',
    intro: 'Add a Jellyfin server and you see all films and series right away. On the iPad, Live tv now works the same way as Films and Series.',
    improved: [
      { title: 'Everything visible with a Jellyfin server', text: 'As soon as you add a Jellyfin server, Films, Series and Search show all films and series, also when you use a playlist next to it. Before, this only happened by itself if the server was your only source. When you play a title, Watchtivo looks it up in your sources.' },
      { title: 'One setting less', text: 'The switch Alleen uit mijn bronnen under Instellingen → Inhoud is gone. If you only use playlists, you see the films and series in your playlists, just like before.' },
      { title: 'iPad: your folders behind the three lines', text: 'On the iPad, Live tv now has the three lines at the top left, in the same place as on Films and Series. Tap them and your folders slide in, just like on the iPhone. The name of the open folder is above the channels, and there is more room for the list and the picture next to it.' },
    ],
    fixed: [
      { title: 'iPad: message over the play button', text: 'While your content was being refreshed, the message about it could cover the button Hervatten when you chose a source. It no longer shows on that page.' },
    ],
  },
  {
    version: '1.113.1',
    date: '2026-12-26',
    title: 'Playlist instead of IPTV',
    intro: 'A clearer name for your playlists in Instellingen.',
    improved: [
      { title: 'New heading: Playlist', text: 'Under Instellingen → Bronnen, the heading above your playlists is now Playlist instead of IPTV. You see the same heading when you add an account.' },
    ],
  },
  {
    version: '1.113.0',
    date: '2026-12-26',
    title: 'Watchtivo for iPad',
    intro: 'On an iPad, Watchtivo now uses the whole screen instead of showing a stretched iPhone app. Everything works and moves the way you know it from your iPhone. On the iPhone nothing changes.',
    added: [
      { title: 'Live TV with everything side by side', text: 'With the iPad on its side, your folders are on the left, the channels in the middle and the chosen channel on the right. Tap a channel to watch it small, with the current programme and what is on next. Tap again, or tap the picture, for the whole screen. The bell next to a programme sets a reminder.' },
      { title: 'Settings next to each other', text: 'With the iPad on its side, all settings stay on the left and the part you choose opens on the right, so you no longer go back and forth.' },
      { title: 'Turn your iPad any way you like', text: 'Every page turns along with your iPad, upright and on its side. Next to another app, Watchtivo switches to the iPhone layout when there is little room.' },
    ],
    improved: [
      { title: 'Films, Series and information pages', text: 'The large picture fills the width, with the title, scores and description on the left. In the large picture on Films and Series you will find the buttons Afspelen and Meer info. Posters are bigger, and there are more of them next to each other in folders, lists and Search.' },
      { title: 'Choosing a source', text: 'With the iPad on its side you see the picture with the best source on the left and the other sources on the right.' },
      { title: 'Player', text: 'The button to turn the screen is gone on the iPad, because the picture already uses the whole screen.' },
    ],
  },
  {
    version: '1.112.3',
    date: '2026-12-26',
    title: 'Trailers open in YouTube again',
    intro: 'Tap a trailer on the page of a film or series and it opens in YouTube, just like before.',
    improved: [
      { title: 'Trailers open in YouTube', text: 'Since version 1.112.0 trailers played in a separate screen inside Watchtivo. That screen is gone: a trailer now opens in the YouTube app, or on the YouTube website if you do not have the app. Watchtivo still puts trailers in your own language first, and shows English ones if there are none.' },
    ],
  },
  {
    version: '1.112.2',
    date: '2026-12-26',
    title: 'Search without genres',
    intro: 'The Search page is shorter and calmer.',
    improved: [
      { title: 'Genres removed from Search', text: 'The tiles with genres, such as Actie and Komedie, are gone from the Search page. Award winners and classics, film collections and studios are still there. You can still have rows per genre on Films and Series: choose them with Bewerken at the bottom of the page, under Categorieën.' },
    ],
  },
  {
    version: '1.112.1',
    date: '2026-12-26',
    title: 'Pictures above the time bar',
    intro: 'Dragging over the time bar of a film or series often showed only the time. The pictures are back.',
    fixed: [
      { title: 'No more pictures while you drag', text: 'Watchtivo only collects these pictures when your subscription has a connection to spare. It checked that once, right after the start. A film or channel you had just closed was often still being counted, so Watchtivo thought everything was in use and showed no pictures for the rest of the film. It now looks again a few times.' },
      { title: 'A picture that came too late', text: 'If the player was busy for a moment, Watchtivo gave up and showed only the time until you moved your finger. It now keeps trying while your finger rests on the time bar.' },
    ],
    improved: [
      { title: 'More pictures, also with one connection', text: 'With the player AetherEngine, Watchtivo now also uses the pictures that the player gathers from the whole film while you watch. Before, you only saw pictures of parts that were already loaded. This starts with the next version you install through FlareStore.' },
    ],
  },
  {
    version: '1.112.0',
    date: '2026-12-26',
    title: 'Trailers in the app',
    intro: 'Trailers now play inside Watchtivo, in your own language when there is one.',
    added: [
      { title: 'Watch trailers in the app', text: 'Tap a trailer on the page of a film or series and it plays right there, so you no longer leave Watchtivo. Turn your iPhone or iPad to watch full screen; when the trailer ends you are back on the page. If the maker does not allow a trailer to play inside an app, Watchtivo tries the next one, and otherwise offers to open YouTube.' },
      { title: 'Trailers in your language', text: 'Trailers follow the audio and subtitle language from Settings, Player. If there is a trailer in your language you see that one first, and otherwise the English one. The language is shown below each trailer, and subtitles are turned on when they exist in your language.' },
    ],
    fixed: [
      { title: 'iPhone texts in your own language', text: 'Texts that come from the iPhone itself, such as Copy and Paste and the message during picture in picture, appeared in English. In the Watchtivo app from FlareStore they now follow the language of your iPhone, starting with the next version you install there. In Expo Go these texts stay in English.' },
    ],
  },
  {
    version: '1.111.0',
    date: '2026-12-26',
    title: 'Reviews from Trakt',
    intro: 'The page of a film or series now shows better reviews.',
    improved: [
      { title: 'Better reviews', text: 'Reviews on the page of a film or series now come from Trakt, with the ones other viewers liked most first. Reviews with spoilers, links or a low score are left out. You do not need a Trakt account for this. If Trakt has no reviews for a title, you see the ones you had before.' },
    ],
  },
  {
    version: '1.110.1',
    date: '2026-12-26',
    title: 'New entrance for the next episode',
    intro: 'The card with the next episode swings into view.',
    improved: [
      { title: 'Next episode card swings open', text: 'At the end of an episode the card with the next one now turns into view like a door, and the title and buttons follow a moment later. If you have Reduce Motion turned on in your iPhone settings, it simply slides in.' },
    ],
  },
  {
    version: '1.110.0',
    date: '2026-12-26',
    title: 'Catch-up in every folder',
    intro: 'Watch back programmes on channels that did not offer it before, see titles you actually know in the genres, and a more reliable Continue Watching.',
    added: [
      { title: 'Catch-up borrowed from another folder', text: 'Your provider often keeps past programmes for a channel in one folder, but not for the same channel in another folder. Watchtivo now finds that same channel and uses its catch-up, so you can watch back from whichever folder you open. It works across all your playlists, and only when both the name and the country of the channel match.' },
    ],
    improved: [
      { title: 'Well-known titles in the genres', text: 'Action, Adventure, Comedy and all other genres now show films and series people know, with what is popular this week first. This goes for the rows on Movies and Series and for the genres on the search page. With "Only from my sources" turned off you see a lot more of them, and unknown titles from your playlist are no longer added at the end.' },
      { title: 'Smoother next episode card', text: 'The card with the next episode now glides in from the corner, its picture is ready in advance, and the white button fills up evenly instead of in small jumps.' },
      { title: 'Skip button a little higher', text: 'The button to skip an intro or recap now sits further from the bottom edge, so it is easier to reach and no longer close to the time bar.' },
      { title: 'OpenSubtitles in your own language', text: 'You now only see subtitles in the language you chose in Settings, Player. English is no longer mixed in. Other languages are still there under "Other language".' },
      { title: 'Shorter source in stream info', text: 'Stream info now simply says "Jellyfin" as the source.' },
    ],
    fixed: [
      { title: 'Series missing from Continue Watching', text: 'A series could disappear from Continue Watching while its page still offered to resume. A linked service sometimes briefly forgets where you were, and Watchtivo took that as you removing the title. It now checks a second time first. Series that went missing in the last four days are put back once.' },
      { title: 'Resume on an episode you had finished', text: 'If you marked an episode as watched before the end, the page kept offering to resume it. It now moves on to the next episode.' },
      { title: 'Series from your server kept in Continue Watching', text: 'If your server took a series off its list, it also vanished from Continue Watching. Watchtivo now remembers the series you are watching.' },
    ],
  },
  {
    version: '1.109.0',
    date: '2026-12-26',
    title: 'Your own image for a streaming service, also from a link',
    intro: 'Choosing an image for a streaming service has become simpler, and you can now use any image from the internet.',
    added: [
      { title: 'Add an image with a link', text: 'On Films or Series, open Bewerken and go to Diensten. Press and hold a service, tap Bewerken and choose Afbeelding via link. Paste the link and the image appears on the tile. The app keeps its own copy, so it stays even if the link stops working. A link to a normal web page often works too: the app then uses the main image of that page.' },
      { title: 'Remove your own image', text: 'Did you choose your own image? Then the same menu now has Afbeelding verwijderen. After that the tile shows images from the service itself again.' },
    ],
    improved: [
      { title: 'A different image every day, by itself', text: 'Elke dag een ander beeld is no longer a choice in the menu. Every service without an image of your own simply shows a different image every day.' },
    ],
  },
  {
    version: '1.108.2',
    date: '2026-12-26',
    title: 'A clearer name in Settings',
    intro: 'The settings page about your films, series and channels has a name that says what is in it.',
    improved: [
      { title: 'Synchroniseren is now called Inhoud', text: 'In Settings, the page Synchroniseren is now called Inhoud. It is in the same place and everything on it stays the same: refreshing your content and tv guide, editing folders and the overview, sorting, and the switch Alleen uit mijn bronnen.' },
    ],
  },
  {
    version: '1.108.1',
    date: '2026-12-26',
    title: 'Everything a streaming service released',
    intro: 'With Alleen uit mijn bronnen switched off, the page of a streaming service now shows its complete list of own films and series.',
    improved: [
      { title: 'The complete list', text: 'Turn off Alleen uit mijn bronnen under Settings, Inhoud, and open a streaming service. You now get every film and series the service released itself that the app can find, also titles that are not in your sources. Before, the app stopped after a few hundred films, and films that the service does not offer in the Netherlands at the moment were missing.' },
      { title: 'Films appear sooner', text: 'Films the service made under its own name now show up right away when you open the page. Others are added while you look around, and are remembered for next time.' },
    ],
  },
  {
    version: '1.108.0',
    date: '2026-12-26',
    title: 'Streaming services with only their own titles',
    intro: 'Open Netflix, Disney+ or another streaming service and you now see only the films and series that service released itself.',
    improved: [
      { title: 'Only titles from the service itself', text: 'On Films and Series, tap a tile under Streamingdiensten. Popular, new, top rated and every genre on that page now contain only films and series the service released itself. Before, the page also showed titles from other studios that happened to be available there, so the same film could turn up at several services.' },
      { title: 'Search within a service', text: 'The search button at the top of a service page now looks through its own titles only as well.' },
      { title: 'Services without own titles are hidden', text: 'If a service has no film or series of its own in what you can watch, its tile no longer appears. Because the app checks films one by one, the first time you open a service its films may appear a few at a time; after that they are remembered.' },
    ],
  },
  {
    version: '1.107.1',
    date: '2026-12-26',
    title: 'Everything shown with only a media server',
    intro: 'Use Watchtivo with just a Jellyfin server? Then you now see all films and series straight away.',
    improved: [
      { title: 'On by itself with only a Jellyfin server', text: 'If a Jellyfin server is your only source, Films, Series and Search now also show titles that are not on your server, without you having to change anything. Add a playlist and the app shows only your own titles again. Once you set the switch yourself, your choice always stays.' },
      { title: 'A clearer name', text: 'The switch under Settings, Synchroniseren is now called Alleen uit mijn bronnen instead of Alleen uit mijn playlist, because it also counts your media server.' },
    ],
  },
  {
    version: '1.107.0',
    date: '2026-12-26',
    title: 'Categories with titles you know',
    intro: 'The categories on Films and Series and the pages of streaming services now start with what people are watching right now.',
    improved: [
      { title: 'Popular titles in every category', text: 'Action, Comedy, Drama and all other categories on Films and Series now begin with what is trending this week, followed by the most popular titles. Before, they began with whatever was last added to your playlist, and those were often films nobody knows. Only when a category has very few well-known titles do other titles from your playlist fill it up.' },
      { title: 'New films on a streaming service', text: 'Open a streaming service on Films or Series. The row that used to be called Nieuw toegevoegd is now Nieuwe films or Nieuwe series, and shows titles that were really released recently, newest first. Before, it also showed old films that your provider had only just added.' },
      { title: 'Better rows on a streaming service', text: 'The rest of that page is better too: what is popular now, the best rated titles, series made by the service itself, and a row for each genre with the most popular titles first.' },
      { title: 'Inside or outside your playlist', text: 'With Alleen uit mijn playlist on (Settings, Synchroniseren), all these rows only show titles you can find in your playlist. Turn it off and they show everything.' },
      { title: 'Genres in Search', text: 'Open a genre in Search and the best-known titles now come first there as well.' },
    ],
    fixed: [
      { title: 'A series missing from Verder kijken', text: 'A series could say Hervat on its own page and still be missing from Verder kijken. This could happen when your progress is kept in sync with MDBList, Trakt or Simkl: a service counts an episode as finished a little earlier than Watchtivo and stops listing it, and the app took that to mean you had removed it. Now the app only removes a title when the service really knew where you were. Is a series still missing? Play it for half a minute and it is back.' },
      { title: 'Hervat after only a few seconds', text: 'If you opened an episode for less than 20 seconds, the page said Hervat. It now simply says Afspelen, the same as for films.' },
    ],
  },
  {
    version: '1.106.3',
    date: '2026-12-26',
    title: 'New Trakt icon',
    intro: 'Trakt is easier to recognise in the settings.',
    improved: [
      { title: 'Trakt icon', text: 'Under Settings, Tracking, Trakt now shows its round logo with the check mark. It is white in the same outlined square as MDBList and Simkl, and a little larger, so it is easier to read.' },
    ],
  },
  {
    version: '1.106.2', date: '2026-12-26', title: "Fewer choices for subtitles",
    intro: "The page where you choose how subtitles look is shorter, because the things you never need to change are gone.",
    improved: [
      { title: "A shorter subtitles page", text: "In Settings, Ondertiteling, you now choose the font, size, text colour, background, outline and the distance to the edge. Position, outline colour, bold and italic are gone. Subtitles are always at the bottom of the picture, and an outline or shadow is always black. If you had chosen something else for one of these, it now follows these rules." },
    ],
  },
  {
    version: '1.105.2', date: '2026-12-26', title: "Other sources, sorted by where they come from",
    intro: "In the player you now see at a glance which source comes from a playlist and which from your Jellyfin server.",
    improved: [
      { title: "Andere bronnen with headings", text: "Tap the three dots in the player and open Andere bronnen. There is now a heading for each playlist and each Jellyfin server, with its name. Below it you see the title of the film or series, followed by the picture quality and the size of the file. The source you are watching has a check mark. If nothing is known about the quality, you see the name your provider gave it." },
    ],
  },
  {
    version: '1.105.1', date: '2026-12-26', title: "Clearer menus in the player",
    intro: "The menus for subtitles and sound are easier to read, and you can see where a film comes from.",
    improved: [
      { title: "OpenSubtitles and Gelijkzetten at the top", text: "Tap the subtitles button in the player. OpenSubtitles is at the top, followed by Gelijkzetten if you are using a subtitle from there. Below that you find Uit and the subtitles that are in the file itself. A subtitle you chose from OpenSubtitles no longer appears as a separate line at the bottom: you see a check mark behind OpenSubtitles, and inside it which one is on." },
      { title: "See what kind of sound a track has", text: "Tap the sound button in the player. Behind each language you now read what it is, for example Engels (Dolby Atmos 5.1) or Nederlands (Dolby Digital 5.1), instead of an unclear code. In the app from FlareStore (version 1.106.0 or later) this works for every track; elsewhere you see it when the name of the file mentions it." },
      { title: "Where does this film come from?", text: "Stream info, under the three dots in the player, now starts with Bron. There you see whether you are watching from a playlist, your Jellyfin server or a download, and what it is called." },
    ],
  },
  {
    version: '1.105.0', date: '2026-12-26', title: "Smooth transitions, and Verder kijken in sync",
    intro: "Skipping an intro and starting the next episode now look calm instead of abrupt. And what you remove from Verder kijken also disappears from Trakt, MDBList and Simkl, and the other way around.",
    added: [
      { title: "A calm start of the next episode", text: "When the next episode starts, the picture and sound slowly fade out, you see the number and title of the new episode, and then it begins. You no longer see a black flash or a frozen picture while it loads." },
      { title: "Skipping an intro fades too", text: "Tap Intro overslaan, or let it happen automatically, and the picture goes dark for a moment and comes back after the intro. The sound fades along." },
      { title: "Films and series outside the app", text: "Go to the Home Screen of your iPhone while something is playing, and it continues in the small window of the iPhone. You can then use other apps or a website. This already worked for live tv and now also for films and series. For the app from FlareStore you need version 1.106.0 or later. Subtitles are not shown in that window." },
      { title: "See where you are while you drag", text: "Drag over the time bar of a film or series and a small picture of that moment appears above your finger, with the time in it. In the app from FlareStore (version 1.106.0 or later) the player collects these pictures itself while you watch. Is there no picture yet for a moment? Then you see only the time. Many subscriptions allow just one connection at a time; Watchtivo then never opens a second one, so your film is not interrupted." },
      { title: "Skip recaps automatically", text: "In Settings, Video player, under Afleveringen, there is a new switch: Samenvatting automatisch overslaan. It is about the recap of earlier episodes at the start. Until now one switch was used for both the intro and the recap; if you had that on, both are still on." },
    ],
    improved: [
      { title: "New look for tapping twice", text: "Tap twice on the left or right of a tilted picture to skip. You now see the same round button as in the player: the arrow turns with every tap, and below it you see how many seconds you have skipped." },
      { title: "The same glass everywhere in the player", text: "Intro overslaan, Volgende aflevering, the card at the end of an episode, the messages and the name of a chapter now use the same clear glass as the other player buttons." },
      { title: "A cross to close live tv", text: "At the top left of a live channel there is now a cross, just like with films and series. It closes the player and takes you back. The small window inside the app is gone, because it had to open the channel again. Watching in a small window still works outside the app." },
      { title: "Sorting versions looks like Bewerken", text: "Settings, Video player, Sorteren now has the same tiles as Bewerken: your choice gets a white ring and a check mark, the rest is dimmed. The list under Zelf kiezen uses the same check marks." },
      { title: "Glass that follows your iPhone", text: "Your iPhone has a setting that makes Liquid Glass clearer or more solid. Watchtivo gave its glass a fixed colour of its own, so little changed there. That colour is gone, and the cards in Settings and the tiles in Bewerken are now real glass as well. On an iPhone without Liquid Glass everything stays as it was." },
      { title: "Bewerken opens on Algemeen", text: "Tap Bewerken at the bottom of Films or Series and you always start on the Algemeen tab. Before, that was Categorieën." },
    ],
    fixed: [
      { title: "Removing something from Verder kijken now syncs both ways", text: "Removed a title from Verder kijken in the app, or reset its history? It stayed on Trakt, MDBList and Simkl, because the app did not pass that on. And if you removed something there, it stayed in the app. Now it disappears on the other side as well. From the app this happens within a few seconds; changes made elsewhere are picked up when you return to Watchtivo and every few minutes while it is open. If you watch the title again later, it simply comes back." },
    ],
  },
  {
    version: '1.104.0', date: '2026-12-26', title: "Different titles in every row, and OpenSubtitles",
    intro: "Films and Series show much more of what you have, because every row is different. Finding subtitles and choosing a source are simpler too.",
    improved: [
      { title: "Every title once on the page", text: "A film that is both action and thriller used to show up in both rows, and new titles were also in Recent toegevoegd. On Films and Series a title is now only in one category: the highest one it belongs to. The next rows show other titles instead. Tap the arrow next to a category to see everything in it, including titles you already saw higher up. Only if you have very few titles in a category, some may still appear twice." },
      { title: "Choose source opens at once", text: "When you tap Afspelen and still have to choose a source, that page now always opens right away, also for titles that are only on your media server. The sources appear as soon as they are found. If there turns out to be only one, it starts by itself." },
      { title: "One loading icon everywhere", text: "Next to Andere bronnen you now see the same loading icon as in the rest of the app. The play button on the page of a film or series no longer has a spinning ring in it. Tap it while the page is still loading and your film starts as soon as it can." },
      { title: "OpenSubtitles in the player", text: "The subtitles menu in the player now has OpenSubtitles at the top, instead of Online zoeken at the bottom. Open it and you see what is available: just the name of the language, with next to it how many times that subtitle has been downloaded. Tap one and it is on. You see your own subtitle language and English; other languages are under Andere taal. The one that best fits your file is at the top." },
      { title: "Everything a streaming service has", text: "If you turned off Alleen uit mijn playlist, the page of a streaming service now shows everything that service offers, not only the best known titles. The first time this takes a moment to load." },
    ],
    fixed: [
      { title: "Alleen uit mijn playlist works right away", text: "In Settings, Synchroniseren, this switch decides whether you only see films and series from your playlist, or everything. After changing it, the big slide, Trending and the categories on Films and Series stayed the same until your content was loaded again. Now those pages and the streaming services change immediately." },
    ],
  },
  {
    version: '1.103.0', date: '2026-12-26', title: "Resume with the source you chose",
    intro: "You choose a source once. After that, a film or episode simply continues with that source.",
    improved: [
      { title: "One setting for resuming", text: "In Settings, Videospeler, there were two switches that did almost the same: Laatste bron hervatten and Direct verder kijken. Only Laatste bron hervatten is left. When it is on, both Verder kijken and the Hervat button on the page of a film or series continue right away with the source you chose before. When it is off, you choose a source every time." },
      { title: "Subtitles: on or off for films and series", text: "In Settings, Videospeler, the choice Ondertitels is now simply Uit or Films & series. The options for live TV and Altijd are gone. If you had chosen Altijd, it is now Films & series. While watching a channel you can still turn on subtitles yourself in the player." },
      { title: "Clearer settings", text: "In Settings, Videospeler, the switch that skips intros by itself is called Intro automatisch overslaan again. In Settings, Weergave, the choices for Score are now in the order IMDb, TMDB and Rotten Tomatoes, and the explanation below it is gone." },
    ],
    fixed: [
      { title: "No more choosing the same source again", text: "With Bronkeuze set to Handmatig, the Hervat button could still ask you to choose a source, because a media server sometimes gives the same source a new number. The app now remembers the source itself, so Hervat starts right away." },
      { title: "The same source is found again", text: "If a media server no longer knows the old link, the player looks for the same source in the new list and continues where you were. Before, it took whatever the server listed first. Only if your source is really gone, you get another one." },
      { title: "A first time stays a first time", text: "If a film or episode is in Verder kijken because you watched it somewhere else, for example through Trakt, you have not chosen a source here yet. Then you still get to choose one the first time." },
    ],
  },
  {
    version: '1.102.0', date: '2026-12-26', title: "A new image for every streaming service, every day",
    intro: "The row with streaming services on Films and Series is calmer, and the images now really belong to the service.",
    improved: [
      { title: "One image a day", text: "The tiles under Streamingdiensten used to change image every few seconds. Each service now keeps the same image all day, and gets a different one the next day. It takes at least ten days before the same title comes back, unless a service only has a few." },
      { title: "Images from the service itself", text: "The image now comes from a series the service made itself, preferably without any text in it. If a service does not make its own series, you see a well-known title from what it offers. Two services never show the same title on the same day." },
      { title: "Your own photo still goes first", text: "Did you choose your own photo for a service? That stays. You can change it in Bewerken, Diensten: hold a service to choose a photo, or choose Elke dag een ander beeld to go back." },
    ],
  },
  {
    version: '1.101.1', date: '2026-12-26', title: "Episode below the title",
    intro: "Small changes in the player and on the Tracking page.",
    improved: [
      { title: "Season and episode below the title", text: "While you watch a series, the season, episode number and episode name are now below the name of the series instead of above it. When you hold your iPhone upright, that line gets the full width, so long episode names stay readable." },
      { title: "Matching icons on the Tracking page", text: "MDBList, Trakt and Simkl now have an icon in the same thin line style as the rest of Settings, instead of a solid white circle." },
    ],
  },
  {
    version: '1.101.0', date: '2026-12-26', title: "Storage and downloads together",
    intro: "Your downloads and the space they use are now on one page, and the app keeps its own cache tidy.",
    improved: [
      { title: "One page for downloads and storage", text: "Open Settings, Downloads. At the top you see how much space Watchtivo uses, how much is still free on your iPhone, and how it is divided over downloads, cache and your library. Your downloads are right below. The separate page Opslagbeheer is gone from Settings." },
      { title: "The cache cleans itself", text: "The button to clear the cache is gone, because you no longer need it. Every 30 days the app removes saved images and film details by itself, and images never take up more than about 1 GB. They are fetched again when you need them. Without an internet connection the app waits, so you never end up without posters. Your downloads, sources, profiles, favourites and viewing progress are never touched." },
      { title: "Watch progress no longer goes through Jellyfin", text: "The option to sync watch progress is gone from Jellyfin accounts, and Watchtivo no longer exchanges what you watch with that server. Your progress stays in the app, and Trakt, Simkl and MDBList keep it in sync if you linked one of them in Settings, Tracking." },
    ],
  },
  {
    version: '1.100.0', date: '2026-12-26', title: "One style for all settings",
    intro: "Every settings page now looks and works the same, from the main page to the smallest page inside it.",
    improved: [
      { title: "The same look on every page", text: "Settings used to mix several styles: some headings were small and grey, others large, and only some rows had an icon. Now every group has a large heading above its card, and every setting has its own icon in front." },
      { title: "Shorter names that fit on one line", text: "Long names and choices no longer break off. For example, Videospeler films & series is now Speler films (it still covers series too), and Versies sorteren is now Sorteren under the heading Versies. All settings are still on the same page as before." },
      { title: "Clear buttons", text: "The most important button on a page, such as Opslaan, Verbinden or Account toevoegen, is always white. Anything that deletes or clears is always red, and is separate from the save button so you do not tap it by accident." },
      { title: "Edit content is easier to follow", text: "In Settings, Synchroniseren, Inhoud bewerken, hidden folders now stay in their place in a lighter shade, instead of moving to a list at the bottom. Tap the eye to show or hide a folder, tap the name to rename it. Alles tonen and Alles verbergen now work per playlist." },
      { title: "Your sources at a glance", text: "On the Bronnen page the type of account is below its name, with a coloured dot that shows whether it works. If something is wrong, such as an expired account, it says so there." },
    ],
    fixed: [
      { title: "Back button when choosing rows", text: "The pages where you choose which rows you see on Films and Series had a check mark on the right to close them, while all other pages have a back button on the left. They now have the back button too. Your choices are saved right away, as before." },
    ],
  },
  {
    version: '1.99.0', date: '2026-12-26', title: "See what takes up space",
    intro: "The storage page is new: one bar shows what Watchtivo uses on your iPhone, and what you get back by clearing the cache.",
    added: [
      { title: "New storage page", text: "Open Settings, Opslagbeheer. At the top you see how much Watchtivo uses in total and how much is still free on your iPhone. The bar below shows how that is divided over downloads, images, your library, film details and temporary files. Tap Downloads to go straight to your downloads." },
      { title: "Know what clearing gives back", text: "Next to Cache wissen you now see how much space it frees up. Only images and film details are cleared, and the app fetches those again by itself. Your sources, profiles, favourites, viewing progress and downloads stay." },
    ],
    improved: [
      { title: "No more Premium in Settings", text: "The Premium row at the bottom of Settings only led to a page saying it was coming later, so it is gone for now. Everything you could use before still works." },
    ],
  },
  {
    version: '1.98.0', date: '2026-12-25', title: "Faster everywhere",
    intro: "The app reacts sooner when you tap something, sources open right away, and the page of a film or series shows the best trailers.",
    improved: [
      { title: "Taps respond right away", text: "With a large playlist the app could be busy for a moment while loading or refreshing, and a tap in that moment only came through later. That work is now done in small pieces, so your tap always goes first." },
      { title: "Quicker start", text: "The app opens faster with content from last time. If a playlist turns out to be unchanged after refreshing, nothing is rebuilt anymore." },
      { title: "Choose source opens immediately", text: "When you tap Play, the sources that are already known appear at once. If your media server is still looking for more, you see a small spinner next to Other sources and new ones are added by themselves. Before, you had to wait until every server had answered." },
      { title: "Films and series start sooner in the Watchtivo app", text: "The Watchtivo app from FlareStore now starts playing as soon as the first bit has arrived and builds up its reserve while you watch. If the picture does stall, it saves up a little more each time. This applies when the network buffer in the player is set to automatic." },
      { title: "Trailers instead of videos", text: "On the page of a film or series, Videos is now called Trailers. You see two at most, official ones first, and an official trailer says so underneath. Clips and behind the scenes videos are no longer shown." },
      { title: "Search opens faster", text: "The search page now shows the top part first and fills in the rest a moment later." },
    ],
  },
  {
    version: '1.97.0', date: '2026-12-25', title: "See at a glance what you have watched",
    intro: "Films and series you have finished now carry the same check mark on their poster as watched episodes, and the player shows the plain title again.",
    improved: [
      { title: "Check mark in the top right corner", text: "The mark on a poster used to be tiny and sat at the bottom. It is now the same check mark as on an episode, in the top right corner." },
      { title: "No more heart on posters", text: "Films and series you added to your favourites no longer show a heart on their poster. You find them in your favourites, and the heart on the page of a title still tells you whether it is one of them." },
      { title: "Scores in the bottom left corner", text: "If you show scores on posters, they are now at the bottom left instead of the top right. That leaves the top right corner free for the check mark. You turn scores on in Settings, Display." },
      { title: "A series gets its check mark by itself", text: "Once every episode is watched, the series is marked too. This also works when you marked the last episodes by hand, or when they come from Trakt, Simkl, MDBList or your media server. Mark one episode as not watched and the mark on the series disappears again." },
      { title: "The title in plain letters in the player", text: "Films and series show their name at the bottom of the player again, instead of a logo. With a series, the season and episode are above it. The pause screen still shows the logo." },
    ],
  },
  {
    version: '1.96.3', date: '2026-12-25', title: "Tracking and About are back",
    intro: "Two names in Settings are short and familiar again.",
    improved: [
      { title: "Watch progress is called Tracking again", text: "Below it you now read what it is for: your watch history and progress. This is still the place to connect Trakt, Simkl or MDBList." },
      { title: "App information is called About again", text: "You find it at the bottom of Settings, with the version, updates and what is new." },
    ],
  },
  {
    version: '1.96.2', date: '2026-12-25', title: "Sources, short and simple",
    intro: "The place where you add and manage your playlists and media servers has a shorter name.",
    improved: [
      { title: "Connected sources is now Sources", text: "You find it at the top of Settings. Everything in it works the same, and your playlists and media servers are still there." },
      { title: "Versions in the video player settings", text: "In Settings, Video player, the part where you choose which version of a film or episode starts was also called Sources. It is now called Versions, so you do not mix up the two." },
      { title: "Downloaded is called Downloads again", text: "The page with films and episodes you saved on your iPhone has its old, familiar name back." },
    ],
  },
  {
    version: '1.96.1', date: '2026-12-25', title: "A readable folder panel and clearer names in Settings",
    intro: "The folder panel is easy to read above any film, and every part of Settings now has a name that tells you what you find there. All your choices stay as they were.",
    improved: [
      { title: "New names for your library", text: "Connections is now Connected sources, Content is Synchronise, Downloads is Downloaded and Storage is Manage storage." },
      { title: "New names for watching", text: "Player is now Video player and Tracking is Watch progress, the place to connect Trakt, Simkl or MDBList. Subtitles is still there, right in between." },
      { title: "New names for your app", text: "Appearance is now Display, Notifications is Reminders, and About is App information. Each page carries the same name at the top, so you always know where you are." },
    ],
    fixed: [
      { title: "The folder panel was hard to read", text: "Above a light film picture the white names almost disappeared, and the panel had a hard edge next to the page. It is now dark glass that slides over the page, with rounded corners, while the page behind it stays in place and dims a little. The buttons in the top right corner move aside as long as the panel is open." },
    ],
  },
  {
    version: '1.96.0', date: '2026-12-25', title: 'Find folders faster and sort versions your way',
    intro: 'The folder panel has a search field and large tiles, and you now decide exactly which version of a film or episode comes first.',
    added: [
      { title: "Search your folders", text: "Search your folders: open the folders in Films, Series or Live and type part of a name in the field at the top. Only matching folders stay in the list, handy when a playlist has hundreds of them." },
      { title: "A page for sorting versions", text: "Sorting versions has its own page: Settings, Player, Sort versions. Choose Best picture, Best sound, Quick start (smallest file first), Balanced (1080p, up to 8 GB) or My language." },
      { title: "Or decide everything yourself", text: "Prefer to decide yourself? Choose Custom on that page. Tick what matters to you (audio language, picture, HDR, sound, subtitles, file size) and drag the most important one to the top. With nothing ticked, versions stay in the order your playlist or media server gives them." },
    ],
    improved: [
      { title: "A new folder panel", text: "New folder panel in Films, Series and Live: the fixed parts, such as All films, Continue watching, Trending and Favourites, are now tiles at the top. Below them you see each playlist by name, with the number of titles or channels next to every folder and a clear highlight on the open one." },
      { title: "Your earlier choice is kept", text: "Your earlier sorting choice is kept: Quality is now called Best picture, and Server order and File size are found under Custom." },
      { title: "Profiles is out of Settings", text: "Profiles is no longer listed in Settings. Tap your profile picture in the top right corner and choose Manage profiles; everything is still there. If you have profiles turned off, a tap on that picture opens the page straight away, so you can turn them on." },
    ],
    fixed: [
      { title: "The logo moves up only once", text: "When opening the app the logo could slide up, jump back to the middle and slide up again. This happened if the app opens on a different page than Start. It now moves up once, straight to the profiles." },
    ],
  },
  {
    version: '1.95.1', date: '2026-12-25', title: "Fewer choices for refreshing",
    intro: "Your playlist no longer gets out of date without you noticing.",
    improved: [
      { title: "Every 24 and 36 hours are gone", text: "When you open an account under Settings, Connections, you choose how often your playlist and TV guide are refreshed. Every 24 hours and every 36 hours are no longer in that list. If you had chosen one of them, it is now every 12 hours." },
    ],
  },
  {
    version: '1.95.0', date: '2026-12-25', title: "More in the player, and always the latest links",
    intro: "The player shows what comes next and where the chapters are, it is ready to find subtitles online, and choosing a source always gives you fresh links.",
    added: [
      { title: "A card for the next episode", text: "At the end of an episode a card slides in with the picture and title of the next one. The white button fills up until the next episode starts. Tap Afspelen to start right away, or Aftiteling to put the card away and watch the credits. If the controls are on screen you see the small button instead." },
      { title: "Chapters on the timeline", text: "If a film or episode has chapters, you see small marks in the timeline. Drag along the bar and the name of the chapter appears above it, with a small tap at every new chapter. If an episode has no chapters, the recap, intro and credits are marked when they are known." },
      { title: "Find subtitles online", text: "The subtitle menu in the player gets the option Online zoeken: subtitles from OpenSubtitles in your own language first, with the ones that fit your file best at the top. If a subtitle runs ahead or behind, you can shift it with Gelijkzetten. Watchtivo remembers your choice for that film or episode. The option appears as soon as OpenSubtitles has been connected to the app." },
    ],
    improved: [
      { title: "Always the latest links", text: "If you choose your source yourself, Watchtivo now has your Jellyfin server search again every time you tap play. Some servers remember their list of links for hours, so new links did not show up. Searching again can take a little longer. If you continue watching with the source you used before, it still starts right away." },
      { title: "All versions while watching", text: "Other sources behind the three dots in the player now also shows all versions of your Jellyfin server, with picture quality and size, and looks for new links as well." },
      { title: "TVDB", text: "TheTVDB is now simply called TVDB everywhere in the app." },
      { title: "Tracking", text: "Kijkstatus in Settings is now called Tracking. You still find MDBList, Trakt and Simkl there." },
    ],
  },
  {
    version: '1.94.2', date: '2026-12-25', title: "A calmer opening",
    intro: "The logo now moves up before anything else happens.",
    improved: [
      { title: "The logo moves up sooner", text: "The opening no longer waits until the whole app is ready. The logo slides up right away and Wie kijkt er? appears sooner; your films and series are prepared behind it afterwards." },
    ],
    fixed: [
      { title: "The logo did not move smoothly", text: "While the logo slid up, your iPhone also had to draw the complete page behind it, and the posters in the background stopped at that very moment. Now only the logo and the profiles move. The posters stand still at first and start moving gently once everything is ready." },
    ],
  },
  {
    version: '1.94.1', date: '2026-12-25', title: "Small fixes",
    intro: "We went through the whole app again, also with a failing connection, and fixed what we found.",
    fixed: [
      { title: "Posters that stayed away", text: "If your connection dropped for a moment while a poster was being looked up, that title kept its fallback picture until you restarted the app. Watchtivo now tries again as soon as you see the title again." },
      { title: "Green dot for a server with problems", text: "Under Settings, Connections, a Jellyfin server could show a green dot while it was answering with errors. The dot is now red when the server does not really work." },
      { title: "Signing in to Jellyfin again", text: "If the saved sign-in of your server had become unreadable, the server stayed out of reach. Watchtivo now simply signs in again by itself." },
    ],
  },
  {
    version: '1.94.0', date: '2026-12-25', title: "Faster and lighter",
    intro: "Watchtivo now fetches far less from the internet every time you open it.",
    improved: [
      { title: "Rows and tiles are there sooner", text: "The rows on Films and Series, the streaming services and the tiles in Search used to be fetched again every time you opened the app. They are now kept for one day. The second time you open Watchtivo on a day they come straight from your phone, which is faster and uses less data and battery." },
      { title: "Never the same question twice", text: "The poster, the title, the genre and the streaming service of a film were each looked up separately, even though it was the same film. Watchtivo now looks it up once and uses the answer everywhere." },
      { title: "Quieter in the background", text: "Checking which titles belong to a streaming service now happens more calmly, so the page you are looking at comes first. If you close the app halfway, it continues where it was instead of starting over." },
      { title: "Works better with a poor connection", text: "If the rows cannot be refreshed, Watchtivo shows most of what it found the day before instead of leaving them empty." },
    ],
    fixed: [
      { title: "Titles missing from a streaming service", text: "If your connection dropped while Watchtivo was checking a streaming service, some titles were marked as not found and stayed away for up to a week. They are now simply looked up again the next time." },
      { title: "Mixed languages after changing the language", text: "After you changed the language of titles and descriptions, some rows kept showing the old language until you restarted the app. They now follow your choice right away." },
      { title: "Unknown titles looked up again and again", text: "Titles that the film database does not know were searched for every time you opened the app. Watchtivo now waits a week before trying them again." },
    ],
  },
  {
    version: '1.93.1', date: '2026-12-25', title: "Connections keeps its name",
    intro: "A small change to a name in Settings.",
    improved: [
      { title: "Accounts is called Connections again", text: "The page with your playlists and media servers was briefly called Accounts. In Settings and at the top of the page it now says Connections again. Nothing else on the page has changed." },
    ],
  },
  {
    version: '1.93.0', date: '2026-12-25', title: "A new page for your accounts",
    intro: "Your accounts are now neatly grouped, and you see at a glance whether they work.",
    improved: [
      { title: "IPTV and media servers apart", text: "Under Settings, Connections your Xtream and M3U playlists are now listed under IPTV, and your Jellyfin server under Media server. Tap an account to change it, just like before." },
      { title: "A dot that tells you enough", text: "Green means the account works, red means it cannot be reached. A grey dot means the account is switched off or still being checked. If your subscription has expired or is blocked, it says so next to the dot. All other details are still on the page of the account, under Account details." },
      { title: "Add an account", text: "Adding an account now has its own button below the list." },
    ],
  },
  {
    version: '1.92.2', date: '2026-12-25', title: "The same icons for your accounts",
    intro: "Every kind of account now has the same icon everywhere.",
    improved: [
      { title: "Recognise your accounts", text: "In your list of accounts under Settings, Connections, an M3U playlist had the same icon as an Xtream account. Xtream, M3U and Jellyfin now each have the icon you also see under Add account. The same goes for the list of playlists you can choose from when you make a new profile." },
    ],
  },
  {
    version: '1.92.1', date: '2026-12-25', title: "A calmer Jellyfin icon",
    intro: "The icon of Jellyfin now matches the rest of the app.",
    improved: [
      { title: "New icon for Jellyfin", text: "The coloured logo stood out between the plain white icons. Jellyfin now has a white icon of a stack with a play sign, in the same style as Xtream and M3U. You see it under Add account and in your list of accounts under Settings, Connections." },
    ],
  },
  {
    version: '1.92.0', date: '2026-12-25', title: "Smoother opening",
    intro: "The app starts more calmly and a few loose ends are solved.",
    improved: [
      { title: "The logo glides up", text: "The movement of the logo when you open the app still stuttered, because the wall of posters behind it was redrawn all the time and the app was sometimes building its pages at that very moment. The posters now stand still for that short moment and everything heavy waits until the logo has arrived. The same goes for the moment you choose a profile." },
      { title: "Jellyfin has its own icon", text: "Under Settings, Connections and under Add account you now recognise your Jellyfin server by its own icon." },
    ],
    fixed: [
      { title: "Finished films in Continue watching", text: "A film that you finished on another device through your Jellyfin server could stay in Continue watching. It now disappears by itself." },
      { title: "Play button", text: "If something went wrong while looking for sources, the ring in the play button could keep spinning. It now always stops, and you can simply try again." },
    ],
  },
  {
    version: '1.91.8', date: '2026-12-25', title: "The play button stays in place",
    intro: "Looking for sources is now shown inside the button.",
    improved: [
      { title: "A small ring instead of the arrow", text: "Tap Play on the page of a film or series and only the arrow changes into a small spinning ring while Watchtivo looks for sources. The button itself no longer shrinks and keeps its text, so nothing moves on the page." },
    ],
  },
  {
    version: '1.91.7', date: '2026-12-25', title: "The play button turns into a circle",
    intro: "A new animation while Watchtivo looks for sources.",
    improved: [
      { title: "From button to circle", text: "Tap Play on the page of a film or series and the button shrinks into a white circle that spins while Watchtivo looks for sources in your playlists and on your Jellyfin server. As soon as they are found it grows back, and Choose source or the player opens. If the sources are there right away, the button stays as it is." },
    ],
  },
  {
    version: '1.91.6', date: '2026-12-25', title: "A calmer play button",
    intro: "Looking for sources no longer changes the text on the button.",
    improved: [
      { title: "The button fills up", text: "When you tap Play on the page of a film or series, the button keeps its text and slowly fills with white while Watchtivo looks for sources in your playlists and on your Jellyfin server. As soon as they are found it is full, and Choose source or the player opens. If the sources are there right away, you will not see it at all." },
    ],
  },
  {
    version: '1.91.5', date: '2026-12-25', title: "Simpler Jellyfin settings",
    intro: "The page of a Jellyfin account only shows what you need.",
    improved: [
      { title: "Fewer switches", text: "Films and series and Favourites are gone from the settings of a Jellyfin account. A server always shows its films and series; switch off the account if you do not want to see them. Favourites are no longer exchanged with the server. The hearts you already have in Watchtivo stay where they are." },
    ],
  },
  {
    version: '1.91.4', date: '2026-12-25', title: "Sound and subtitles of Jellyfin versions",
    intro: "The information button in Choose source now tells you just as much about your server as about your playlists.",
    improved: [
      { title: "Languages behind the information button", text: "Tap the i next to a version from your Jellyfin server to see which spoken languages and which subtitles are in it. If you chose a preferred language in the settings, a tick or a cross shows whether it is there. When the server does not know for certain, Watchtivo also looks at the file itself." },
    ],
  },
  {
    version: '1.91.3', date: '2026-12-25', title: "Playlist and Jellyfin side by side",
    intro: "Using a playlist together with a Jellyfin server could make some pages look wrong. That is solved, and subtitles in large 4K files now work in the Watchtivo app.",
    fixed: [
      { title: "Missing logos", text: "Titles that came in from your server appeared in Continue watching without their logo, and could replace the card you already had. Your own card now stays as it was, and missing logos and pictures are looked up. Logos could also go missing when the app asked for a lot of information at once; it now waits a moment and tries again." },
      { title: "Titles shown twice", text: "A film or series that is both in your playlist and on your server could appear twice, or the server version took the place of the one in your playlist, so favourites and progress seemed to be gone. It is now one title, your playlist comes first, and Choose source still shows both." },
      { title: "Recently added", text: "Some servers report the release date as the date a title was added. Those titles pushed the new films and series of your playlist out of Recently added. Only real dates count now." },
      { title: "Subtitles in large 4K files", text: "In many large 4K files the subtitles are stored as pictures instead of text, and those did not appear. Both players in the Watchtivo app now show them. This does not work in Expo Go." },
    ],
  },
  {
    version: '1.91.2', date: '2026-12-25', title: "See which playlist a source comes from",
    intro: "Choose source now tells you where each version comes from.",
    improved: [
      { title: "Playlist name in Choose source", text: "When you pick a source yourself, every version shows the name you gave to that playlist or Jellyfin server. For the version at the top it is next to the year or episode, for the others it is below the picture and sound details. If you have several accounts, you can see at a glance which one you are about to use." },
    ],
  },
  {
    version: '1.91.1', date: '2026-12-25', title: "Clearer text for titles you cannot play",
    intro: "A small change to the page of a film or series.",
    improved: [
      { title: "Not available", text: "If you open a film or series that is not in your playlists and not on your Jellyfin server either, the button now simply says “Niet beschikbaar” (not available)." },
    ],
  },
  {
    version: '1.91.0', date: '2026-12-25', title: "Connect your Jellyfin server",
    intro: "Watch films and series from your own Jellyfin server next to your playlists, and choose whether you also want to see titles that are in none of your playlists.",
    added: [
      { title: "Jellyfin account", text: "Go to Settings, Connections, Add account and choose Jellyfin. Fill in the address of your server, your user name and your password. The films and series of your server then appear between everything else. Tap the account to change the details, switch it off or remove it." },
      { title: "Versions from your server in Choose source", text: "If a film or episode is on your server, up to five versions of it are listed in Choose source, together with the ones from your playlists. This also works for titles you open from a playlist." },
      { title: "Favourites and progress with your server", text: "For each Jellyfin account you choose whether favourites come over from the server, whether your favourites are placed on the server, and whether the point where you stopped watching is kept the same in both places." },
      { title: "Titles outside your playlists", text: "Settings, Content, Films and series has a new switch: only show titles from my playlist. It is on, as before. Switch it off and the slideshow, all rows, streaming services and search show every film and series, including new ones. When you open such a title, Watchtivo looks for it on your Jellyfin server. If it is not there, the button says so." },
      { title: "Hide the name on a streaming service", text: "Hold a service under Edit, Services, choose Edit and tap Show title to switch the name off or on. Handy when your own photo already contains a logo." },
    ],
    improved: [
      { title: "Smoother opening", text: "When the app opened, the logo sometimes stuttered on its way up, because the app was still loading at that same moment. The logo now waits until everything is ready and moves up in one flowing motion, together with the profiles." },
    ],
  },
  {
    version: '1.90.2', date: '2026-12-25', title: "Streaming services show the right titles",
    intro: "Films and series under a streaming service are now checked against what that service really offers.",
    fixed: [
      { title: "Wrong films and series under a service", text: "The app used to trust the folder names in your playlist: everything in a folder called Netflix was shown under Netflix, even when it cannot be watched there. Every title is now compared with the full range of that service in the Netherlands, or in its own country for services from abroad. Titles that do not belong there are left out. The folders of your playlist stay as they are. The first check runs in the background and can take a few minutes; after that it is repeated once a week." },
      { title: "Two titles with the same name", text: "When two films or series share a name, the app could pick the wrong one. If your playlist says exactly which title it is, the app now uses that." },
    ],
  },
  {
    version: '1.90.1', date: '2026-12-25', title: "Pick a card with Verras me",
    intro: "Verras me shows its choice in a calmer way.",
    improved: [
      { title: "Three cards instead of a wheel", text: "After the questions in Verras me, posters no longer rush past. Three closed cards are shuffled, one comes forward and turns over to show your film or series. The page then takes on the colours of that title. With the round arrow you shuffle again. The questions stay the same." },
    ],
  },
  {
    version: '1.90.0', date: '2026-12-25', title: "A page of its own for each streaming service",
    intro: "Tap a service and you get a full page with rows, instead of one long list.",
    added: [
      { title: "Rows for each service", text: "Tap a tile in Streamingdiensten and you now see what is popular on that service, what was added last, the best rated titles, and a row for each genre such as Actie, Komedie and Drama. The button at the bottom opens every title in one list. Tap the name of a row to see all of it. You only see titles from your own playlist, and a genre appears when there are at least four." },
      { title: "Search within a service", text: "Tap the magnifying glass at the top right of the page to search only in that service." },
    ],
  },
  {
    version: '1.89.2', date: '2026-12-25', title: "Choose services in one place",
    intro: "You now only need Bewerken → Diensten to put streaming services on your page.",
    improved: [
      { title: "Streamingdiensten removed from Algemeen", text: "There were two switches for the same row. Now you only choose services in Bewerken → Diensten: select one and it appears in the row, deselect them all and the row is gone. The row is always below Verder kijken. You can still drag the services into the order you like." },
    ],
  },
  {
    version: '1.89.1', date: '2026-12-25', title: "White heart on Live",
    intro: "Favourite channels now have the same heart as films and series.",
    improved: [
      { title: "White heart", text: "On Live, the heart next to a favourite channel is now filled and white instead of red, just like on the posters of films and series." },
    ],
  },
  {
    version: '1.89.0', date: '2026-12-25', title: "Only the streaming services you really have",
    intro: "Watchtivo now looks in your playlist to see which streaming services are in it, and shows them together in one row.",
    added: [
      { title: "Services recognised from your playlist", text: "Next to Netflix, Prime Video, Disney+, Apple TV+, HBO Max, SkyShowtime and Paramount+ the app now knows Videoland, Viaplay, NPO Start, NLZIET, Discovery+, Crunchyroll, CANAL+, Streamz, VRT MAX, Hulu, Peacock and more than twenty others. It recognises a service by the folders in your playlist and by the titles that belong to it. A service that is not in your playlist is not shown, and a new one appears by itself." },
    ],
    improved: [
      { title: "One row instead of many", text: "Streaming services no longer have a row of posters each. They are together in the row Streamingdiensten; tap a tile to see everything from that service. In Bewerken → Diensten you choose which services are in that row. Did you have rows of services on your page? Then the new row has taken their place." },
      { title: "Nu op tv removed", text: "The row Nu op tv is gone from Films and Series. You still see what is on now on Live." },
      { title: "JustWatch named as a source", text: "The information about which service has which title comes from JustWatch. You now find it in Settings → Over → Bronnen en licenties." },
    ],
  },
  {
    version: '1.88.0', date: '2026-12-25', title: "Eight new rows, and a quick start for your page",
    intro: "There is much more to put on Films and Series, and the first time you tap Bewerken you can start with a ready-made layout.",
    added: [
      { title: "Nieuwe afleveringen", text: "On Series: new episodes of series you follow, meaning your favourites and what you have been watching. You only see an episode if it is in your playlist, came out in the last weeks and you have not watched it yet." },
      { title: "Omdat je keek", text: "Titles that are like the last film or series you watched, with its poster next to the heading. What you have already seen is left out." },
      { title: "Nu op tv", text: "What is on right now on your favourite channels, with a picture and how far the programme is. No favourite channels? Then you see the channels you watched last." },
      { title: "Verras me", text: "Do not know what to watch? Choose how much time you have and what kind of evening it is, and a wheel with posters picks something from your own playlist. Play it right away or spin again." },
      { title: "Hoogst gewaardeerd, Korte films and Filmreeksen", text: "The titles with the best scores, films of at most an hour and a half, and series of films such as Harry Potter with all parts together. Korte films and Filmreeksen are only on Films." },
      { title: "Downloads", text: "Everything you have downloaded, straight on your page. It also plays without internet." },
      { title: "Choose a layout to start with", text: "The first time you tap Bewerken on Films or Series, you can choose a ready-made layout: Rustig, Per genre, Per dienst or Gezin. It applies to Films and Series at once and replaces the layout you had. With Zelf samenstellen everything stays as it is. You see this once for each profile." },
    ],
    improved: [
      { title: "Skipping by tapping twice", text: "When you tap twice on the left or right side of the player, you now see a small glass label with the seconds and three arrows, instead of the round button. Keep tapping and the seconds add up." },
      { title: "Where to find the new rows", text: "All new rows are off until you turn them on: go to the bottom of Films or Series, tap Bewerken and choose Algemeen. There you can also drag them into the order you like." },
    ],
  },
  {
    version: '1.87.1', date: '2026-12-25', title: "Programme information back in the player",
    intro: "While watching live TV you see again which programme is on, also when the app has been open for a long time.",
    fixed: [
      { title: "No programme information with live TV", text: "The player could say \"Geen programma-informatie\" while there was a TV guide. The app kept the guide for only 18 hours and refreshed it when you started the app. If the app stayed open in the background, the guide ran out. It now refreshes when you return to the app and the guide is older than 10 hours, and it keeps the programmes of the next 25 hours. If you chose to refresh the guide only by hand, that stays the same." },
      { title: "The player looks further", text: "Is there still nothing in the guide for the channel you are watching? The player now asks your provider for the programmes of that channel. This takes a second or two." },
      { title: "A failed update no longer empties the guide", text: "If your provider sent an empty guide, for example because the server was busy, it replaced the good one. Watchtivo now keeps the guide it already had." },
    ],
  },
  {
    version: '1.87.0', date: '2026-12-25', title: "Streaming services on your page",
    intro: "Browse by streaming service with tiles that change picture by themselves, and go back to the top with one tap.",
    added: [
      { title: "Streamingdiensten", text: "A new row for Films and Series with a tile for each service: Netflix, Prime Video, Disney+, Apple TV+, HBO Max, SkyShowtime and Paramount+. Each tile shows a picture from a title of that service, with the name at the bottom left, and changes to another title every now and then. Tap a tile to see everything from that service in your playlist: only films on Films, only series on Series. A service without titles in your playlist is not shown. Turn the row on at the bottom of the page: Bewerken → Algemeen → Streamingdiensten. You can do this separately for Films and Series." },
      { title: "Your own photo for a service", text: "Go to Bewerken → Diensten and hold a service without moving it. Tap Bewerken and choose Eigen foto kiezen to pick a photo from your iPhone. With Wisselende beelden the changing pictures come back. Holding and dragging still moves a service, and the row follows that order." },
      { title: "Back to the top with one tap", text: "Have you scrolled down on Films, Series, Live or Instellingen? Tap the same button in the bar at the bottom again and the page scrolls back to the top." },
    ],
  },
  {
    version: '1.86.1', date: '2026-12-25', title: "A calmer reminder bell",
    intro: "The bell on episodes you set a reminder for looks simpler.",
    improved: [
      { title: "Only the bell", text: "When you set a reminder for an episode that is not out yet, you now see just a white bell in the corner of that episode on the page of the series. The white circle behind it is gone, so it stands out less against the picture." },
    ],
  },
  {
    version: '1.86.0', date: '2026-12-25', title: "Logos for films in the player",
    intro: "The player now shows the logo of a film, just like with series.",
    added: [
      { title: "Logo of the film", text: "When you watch a film, the bottom of the player now shows the logo of that film instead of its name in plain letters. With series you already saw the logo, with the episode below it. If there is no logo for a film, you still see its name." },
    ],
  },
  {
    version: '1.85.2', date: '2026-12-25', title: "A simpler Over page",
    intro: "Bronnen en licenties took the place of Privacy.",
    improved: [
      { title: "Bronnen en licenties as a tile", text: "In Settings → Over, Bronnen en licenties is now one of the four tiles. The separate row at the bottom is gone, so everything fits together. The page Privacy has been removed." },
    ],
  },
  {
    version: '1.85.1', date: '2026-12-25', title: "A proper privacy statement",
    intro: "The privacy page is now a clear and complete statement.",
    improved: [
      { title: "Privacy statement rewritten", text: "Settings → Over → Privacy now reads as a real privacy statement. It has four parts: the starting point, what is stored on your device, which outside services receive something and why, and what is exchanged when you connect an account. New are the notes about your IP address, about what stays with a service after you disconnect it, and the date of the last change." },
    ],
  },
  {
    version: '1.85.0', date: '2026-12-25', title: "Your whole page right away, and folders in search",
    intro: "After you choose a profile the whole page is there at once, and in search you can tell channels with the same name apart.",
    added: [
      { title: "Folder of a channel in search", text: "Is the same channel in your playlist more than once? In search you now see below each one which folder it is in, for example Nederland or Nederland 4K. That line replaces the programme that comes next. A channel you find only once still shows what comes next." },
    ],
    improved: [
      { title: "The whole page at once when choosing a profile", text: "Choosing a profile first only showed the large picture at the top, and the rest of the page came later. Watchtivo now prepares your start page behind \"Wie kijkt er?\". If you choose the profile you used last, that screen fades away and the complete page is already there, including the tab bar. If you choose another profile, you immediately see its page as you left it, with the title, the buttons and the first rows, while Watchtivo opens it." },
      { title: "Privacy is written again", text: "The text in Settings → Over → Privacy was not correct everywhere. It now says in short, plain sentences what stays on your iPhone, which service gets what, and what is only sent when you connect a service yourself. For example, it now tells you that your login is part of the links to your films and channels, and that your TV gets the link when you use Chromecast or AirPlay." },
      { title: "Shorter Bronnen en licenties", text: "The line below the list in Settings → Over → Bronnen en licenties is gone." },
    ],
    fixed: [
      { title: "Logo and name when sharing Watchtivo", text: "If you tapped Watchtivo delen in Settings → Over, only a line of text was shared. Now a picture with the logo and the name goes with it, and you also see it at the top of the share window." },
    ],
  },
  {
    version: '1.84.3', date: '2026-12-25', title: "A smaller eye",
    intro: "The eye in Inhoud bewerken is a bit smaller.",
    improved: [
      { title: "Smaller eye in front of folders", text: "In Settings → Inhoud → Inhoud bewerken, the eye in front of every folder is now a bit smaller, so the names of your folders stand out more. The spot you can tap is just as large as before." },
    ],
  },
  {
    version: '1.84.2', date: '2026-12-24', title: "An eye to show or hide folders",
    intro: "In Inhoud bewerken, an eye now shows whether a folder is visible.",
    improved: [
      { title: "Eye instead of red and green icons", text: "Go to Settings → Inhoud → Inhoud bewerken. In front of every folder of Live tv, Films and Series there is now an eye. An open eye means the folder is visible, and an eye with a line through it means it is hidden. Tap the eye to change it. Before, there was a red minus and a green plus, which looked as if you were deleting or adding a folder." },
    ],
  },
  {
    version: '1.84.1', date: '2026-12-24', title: "The turning ring is back",
    intro: "The previous loading icon is back, choosing a profile no longer shows a black screen, and the times for skipping an intro now come from IntroDB only.",
    fixed: [
      { title: "No black screen when choosing a profile", text: "After you chose a profile, the screen turned black while your picture flew to the top right, and only then the app appeared. Now you see the picture your start page opens with right away, during the flight. The rest of the page appears around it as soon as it is ready. The first time you open a new profile you see a soft background instead." },
    ],
    improved: [
      { title: "Same example for subtitles", text: "When you create a profile and choose the style of your subtitles, the example now has the same background as in Settings → Ondertitels, instead of a picture from a film." },
      { title: "Previous loading icon", text: "The rings that spread out from the middle are gone. You see the thin turning ring again, everywhere the app is loading: in the player, on pages and in Settings. With live TV it turns around the pause button." },
      { title: "Only IntroDB", text: "Watchtivo used two services with nearly the same name to know where an intro, a recap and the credits are: TheIntroDB and IntroDB. That was confusing, so TheIntroDB is gone. Watchtivo first looks in the video file itself and then asks IntroDB. Viewers add these times themselves, so the button Intro overslaan can appear with fewer episodes than before. Your choices in Settings → Speler stay the same." },
    ],
  },
  {
    version: '1.84.0', date: '2026-12-24', title: "Connect Simkl",
    intro: "Watchtivo now works together with Simkl, just like with Trakt and MDBList. The player also shows the logo of the series you watch.",
    added: [
      { title: "Connect your Simkl account", text: "Go to Settings → Kijkstatus → Simkl. You see a code there: tap Open simkl.com, approve it and come back. The page then continues by itself. Watchtivo never sees your password. Every profile connects its own account, and you can disconnect at any time." },
      { title: "Favorites, progress and watched", text: "Your favorites, where you left off and what you have watched stay the same in Watchtivo and Simkl. While you watch, Simkl sees it live. With three switches you choose what takes part. Anime works too, including the seasons that Simkl counts differently." },
      { title: "Favorites are in Plan to Watch", text: "On Simkl you find your favorites in the list Plan to Watch. Once you have watched a title, Simkl moves it to another list by itself. In Watchtivo it simply stays a favorite. If you remove a favorite that you have already watched, your watch history on Simkl is kept." },
    ],
    improved: [
      { title: "Logo of the series in the player", text: "When you watch a series, the bottom of the player now shows the logo of the series, with the season, the episode and the title below it. Before, that line was above the name. If there is no logo, you see the name of the series." },
      { title: "Works with several services at once", text: "Have you connected both Trakt and Simkl? Then both of them know what you are watching at the same time." },
    ],
  },
  {
    version: '1.83.0', date: '2026-12-24', title: "Move the episodes button too",
    intro: "You now decide where the button for episodes goes in the player.",
    added: [
      { title: "Episodes button in Knoppenvolgorde", text: "Go to Settings → Speler → Knoppenvolgorde. The button Afleveringen is now there as well, so you can drag it to any spot between the other buttons. Before, it was always first and could not be moved. In the player you only see it with a series that has more than one episode. The order you already had stays the same." },
    ],
  },
  {
    version: '1.82.0', date: '2026-12-24', title: "Categories in their standard order",
    intro: "A new profile now starts with the live TV categories in the order of your playlist, and Settings is a bit tidier.",
    added: [
      { title: "Standaard volgorde for categories", text: "Go to Settings → Inhoud. Under Live tv sortering, Categorieën now has the choice Standaard volgorde: your live TV categories then appear exactly as in your playlist. Every new profile starts with this. Before, a new profile was set to Handmatig, even though nothing had been moved yet." },
      { title: "Your own order is kept", text: "If you drag a category to another spot, Categorieën switches to Handmatig by itself. You can go back to Standaard volgorde at any time. Your own order is remembered, so it returns when you choose Handmatig again. Nothing changes in the profiles you already have." },
    ],
    improved: [
      { title: "Groepen removed from Settings", text: "Groepen was in Settings under Personalisatie, but only said that it was coming later. It is gone for now, so you only see things you can really use." },
      { title: "MDBList described correctly", text: "In Settings → Over → Bronnen en licenties, MDBList now says Scores en kijkgeschiedenis. Before, it said scores and lists, while MDBList can also keep what you have watched, just like Trakt." },
    ],
  },
  {
    version: '1.81.1', date: '2026-12-24', title: "Larger subtitles, and your picture lands in one go",
    intro: "Subtitles are easier to read, and the picture of a new profile flies straight to its place.",
    improved: [
      { title: "Larger subtitles", text: "Normal subtitles were rather small. Normal is now 30 px instead of 22 px. When you create a profile you choose between Klein (24 px), Normaal (30 px) and Groot (36 px), and the example shows the real size. Were your subtitles still at the old normal size? Then they become larger automatically. If you picked another size yourself, it stays the way it was. You can change it at any time in Settings → Ondertitels." },
    ],
    fixed: [
      { title: "Picture moved twice after creating a profile", text: "When you finished creating a profile, your picture first flew to the profile button at the top right and then moved up a little more. The start page was still hidden at that moment and briefly reported the wrong place for the button. Your picture now lands once and stays there, and the app only appears when the button is in the right place." },
    ],
  },
  {
    version: '1.81.0', date: '2026-12-24', title: "Double tap to skip",
    intro: "Hold your iPhone sideways and double tap the picture to skip, without searching for the buttons.",
    added: [
      { title: "Double tap left or right", text: "Turn your iPhone sideways while watching. Double tap the right side of the picture to skip forward, or the left side to go back. It skips just as far as the round buttons in the middle, so the number of seconds you chose in Settings → Speler applies here too. It works for films, series and live TV that can be rewound." },
      { title: "Keep tapping to go further", text: "Do you want to skip more? Keep tapping on the same side and every tap adds another step. On that side you see how many seconds you have skipped in total. The controls stay hidden, so you keep seeing the picture." },
    ],
    improved: [
      { title: "Single tap still shows the controls", text: "One tap still shows or hides the controls. When your iPhone is sideways, a tap on the left or right side takes a fraction of a second longer, because Watchtivo first waits to see if you tap again. In the middle it responds right away." },
    ],
  },
  {
    version: '1.80.0', date: '2026-12-24', title: "Choose where episode information comes from",
    intro: "TheTVDB is now a separate choice for episodes, and Metadata-bron is simple again.",
    added: [
      { title: "Afleveringsgegevens", text: "Go to Settings → Uiterlijk. Right below Metadata-bron you now find Afleveringsgegevens, where you choose TMDB or TheTVDB. This decides where the titles, descriptions, pictures and dates of episodes come from, on the page of a series, in the player and when downloading. If TheTVDB does not have something, you see what TMDB has." },
    ],
    improved: [
      { title: "Metadata-bron: TMDB or Provider", text: "Metadata-bron now only has TMDB and Provider. Provider was called Playlist before and uses the posters of your own provider. Had you already chosen TheTVDB there? Then it is now set for episodes automatically, and the posters come from TMDB again." },
    ],
  },
  {
    version: '1.79.0', date: '2026-12-24', title: "TheTVDB as a source for posters and descriptions",
    intro: "You can now choose where posters, pictures and descriptions come from: TMDB, TheTVDB or your playlist.",
    added: [
      { title: "Choose TheTVDB", text: "Go to Settings → Uiterlijk → Metadata-bron and pick TheTVDB. Posters, backdrops, logos, titles, descriptions and episode pictures then come from TheTVDB, in the language you chose at Metadata-taal. This is especially useful for series, or if you prefer the posters of TheTVDB. You can switch back to TMDB at any time." },
      { title: "Nothing goes missing", text: "If TheTVDB does not have something, you keep seeing the version from TMDB. Trending titles, cast, trailers and scores always come from the same places as before. On the information page you can see at the bottom that TheTVDB was used, with a link to its website." },
    ],
  },
  {
    version: '1.78.2', date: '2026-12-24', title: "Checked from start to finish",
    intro: "No new features this time. The whole app was checked, and everything that could go wrong or be faster was dealt with.",
    improved: [
      { title: "Less work after switching profiles", text: "If you switch to another profile while your playlist is being updated, Watchtivo now stops that update right away. Before, it continued in the background and slowed down the new profile." },
      { title: "Calmer pages for actors and backdrops", text: "On the page of an actor, and when choosing a backdrop, the pictures are no longer rebuilt each time something on the page changes. They stay in place and scrolling is smoother." },
    ],
    fixed: [
      { title: "Profiles stay fully separate", text: "If you switched profiles at the exact moment Trakt or MDBList was being updated, a favourite or watched mark could end up in the wrong profile. Changes that belong to the previous profile are now stopped." },
      { title: "Deleted profiles leave nothing behind", text: "When you deleted a profile, the saved content and the password of its playlists stayed on your iPhone and took up space. They are now removed together with the profile." },
      { title: "Deleted playlist could return its content", text: "If you removed a playlist while it was still being updated, its content was saved again afterwards. That no longer happens." },
    ],
  },
  {
    version: '1.78.1', date: '2026-12-24', title: "Switch profiles directly, and subtitles in your own language",
    intro: "Switching profiles at the top right no longer shows the logo, and the language of your iPhone is now really at the top of the subtitle languages.",
    improved: [
      { title: "Switch profiles without the logo", text: "Tap your picture at the top right and choose another profile: the app now flows straight into that profile. Before, the Watchtivo logo appeared in between, as if the app was starting again." },
    ],
    fixed: [
      { title: "Start page no longer slides in from the side", text: "After choosing a profile under Wie kijkt er?, the start page moved in from the side while your picture was already at the top right. Now the page stays in place and gently appears around your picture." },
      { title: "Right language at the top", text: "On the screen Standaard ondertiteling, English could be at the top even if your iPhone is set to another language. Watchtivo now uses the language from the settings of your iPhone. It is at the top and already checked, with Geen ondertiteling right below it. All other languages follow in alphabetical order." },
    ],
  },
  {
    version: '1.78.0', date: '2026-12-24', title: "Choose a playlist while you create a profile",
    intro: "Adding a profile now goes step by step, and choosing a playlist is one of the steps.",
    added: [
      { title: "Use a playlist from another profile", text: "Go to Settings → Profielen → Profiel toevoegen, or tap Toevoegen under Wie kijkt er?. After choosing a name and picture you see the playlists your other profiles use. Tap one or more and the new profile gets its own copy, so you do not have to type the details again. Favourites and what you have watched stay separate for each profile." },
      { title: "Or add a new playlist right away", text: "On the same screen, tap Nieuwe playlist toevoegen and fill in your Xtream or M3U details. The app checks them immediately and tells you if something is wrong. No other playlists yet? Then you go straight to this form. You can also skip this step and add a playlist later." },
    ],
    improved: [
      { title: "The same steps for every profile", text: "A new profile now follows the same steps as the first time you open the app: name and picture, playlist, audio language, subtitles and subtitle style. The profile is only created after the playlist step, so you can go back without leaving an empty profile behind." },
    ],
    fixed: [
      { title: "Progress bar was one step too long", text: "The bar at the top of the first two steps showed six steps, while there are five. It now shows the right number on every screen." },
    ],
  },
  {
    version: '1.77.1', date: '2026-12-24', title: "A smoother flight to the profile button",
    intro: "Your picture now moves smoothly to the top right when you choose a profile.",
    fixed: [
      { title: "No more stutter when choosing a profile", text: "Your picture moved unevenly to the profile button, because the app was already loading your films and series during the flight. Now the picture flies first, and only when it has landed does the app load and appear around it. The way into the app starts right after your tap, so choosing a profile also feels quicker." },
    ],
  },
  {
    version: '1.77.0', date: '2026-12-24', title: "Straight into the app",
    intro: "Choosing a profile no longer takes you past a separate welcome screen.",
    improved: [
      { title: "Your picture shows the way", text: "Tap your profile under Wie kijkt er? and your picture flies straight to the profile button at the top right, while the app appears underneath. The welcome screen in between is gone, so you can start watching sooner. If your start page has no profile button, such as Live, your picture simply fades out." },
      { title: "A calmer welcome for new profiles", text: "Only after setting up a new profile do you still see a short welcome: your picture with one line of text, such as Goedenavond, Mike. The greeting matches the time of day. After that, your picture also flies to the profile button." },
    ],
  },
  {
    version: '1.76.0', date: '2026-12-24', title: "A warmer welcome",
    intro: "The screen that greets you after choosing a profile has a new look.",
    added: [
      { title: "A welcome in the colours of your profile", text: "Choose a profile, or finish setting up a new one, and the whole screen takes on the colours of your profile picture. Soft rings move out from your picture while Watchtivo says hello and gets your films, series and channels ready. If your profile has no picture, the screen uses the colour of your profile." },
    ],
  },
  {
    version: '1.75.1', date: '2026-12-24', title: "Start watching sooner",
    intro: "Setting up a new profile is one question shorter.",
    improved: [
      { title: "Linking accounts moved out of the start", text: "The question about linking Trakt or MDBList is no longer part of setting up a profile. After choosing your subtitles you go straight into the app. You can still link both at any time in Settings → Kijkstatus." },
    ],
  },
  {
    version: '1.75.0', date: '2026-12-24', title: "Pick your languages with one tap",
    intro: "The questions about audio and subtitles for a new profile are clearer and quicker, and there are more languages to choose from.",
    added: [
      { title: "19 more languages", text: "You can now also choose Basque, Bulgarian, Catalan, Croatian, Czech, Estonian, Hebrew, Hungarian, Icelandic, Indonesian, Latvian, Lithuanian, Persian, Serbian, Slovak, Slovenian, Thai, Ukrainian and Vietnamese for audio and subtitles. You find them when you add a profile and in the playback settings." },
    ],
    improved: [
      { title: "One tap and you continue", text: "The screens are now called Standaard audiotaal (the language you hear) and Standaard ondertiteling (the language you read), each with a short explanation. The most common choice is at the top, with all other languages in alphabetical order below it. Tap a language and the next question appears by itself, or tap Overslaan to keep the language that is checked." },
      { title: "When to show subtitles", text: "The choice between films and series, live TV or always has moved to the screen where you choose the size and style of your subtitles." },
      { title: "Languages in alphabetical order", text: "The language lists in Settings are now in alphabetical order too, so you find yours faster." },
    ],
  },
  {
    version: '1.74.1', date: '2026-12-24', title: "Clearer questions about audio and subtitles",
    intro: "The questions you get with a new profile now say exactly what you are choosing.",
    improved: [
      { title: "Audio and subtitles named clearly", text: "When you open the app for the first time or add a profile, the titles are now Kies je audiotaal (the language you hear), Kies je ondertiteltaal (the language you read) and Kies je ondertitelstijl (the size and look of the subtitles). Before, the first question only asked in which language you wanted to watch, so it was not clear that it was about the audio." },
    ],
  },
  {
    version: '1.74.0', date: '2026-12-24', title: "A better start",
    intro: "Opening Watchtivo for the first time now takes you through a few short questions, so everything is set the way you like it before you start watching.",
    added: [
      { title: "One question per screen", text: "After the welcome screen you add your playlist, choose who is watching, and then pick your language and subtitles. The bar at the top shows how far you are, you can always go back, and the questions about your preferences can be skipped. In the meantime your films, series and channels are already loading." },
      { title: "Your language and subtitles from the start", text: "Choose the language you want to watch in, or keep the original language. Then choose your subtitle language and whether you want subtitles with films and series, with live TV, or always. The language of your iPhone is at the top of the list. You can change all of this later in Settings." },
      { title: "See how your subtitles will look", text: "Choose the size and style of your subtitles and see the result right away on a picture from a film." },
      { title: "Link Trakt or MDBList right away", text: "The last question lets you link Trakt or MDBList, so you can continue where you left off on another device. Not now? Tap Later doen; you can find it in Settings → Kijkstatus." },
    ],
    improved: [
      { title: "Every new profile gets its own preferences", text: "When you add a profile, you now get the same questions about language and subtitles. The choices only count for that profile. After that you go straight into the app, without having to choose who is watching again." },
    ],
  },
  {
    version: '1.73.0', date: '2026-12-24', title: "Trakt",
    intro: "You can now link your Trakt account, so what you watch and what you love is the same in both places.",
    added: [
      { title: "Link Trakt", text: "Go to Settings → Kijkstatus → Trakt. The app shows a code; enter it on the Trakt website and the app continues by itself. You log in at Trakt, so Watchtivo never sees your password. Every profile links its own account, and you can use Trakt and MDBList at the same time." },
      { title: "Trakt follows along while you watch", text: "Start a film or episode and Trakt shows that you are watching it. Pause or stop, and Trakt remembers where you were, so you can continue on another device. Finish it, and it is marked as watched on the poster in Watchtivo and on Trakt." },
      { title: "Favourites in both places", text: "Give a title a heart in Watchtivo and it is added to your favourites on Trakt. Add or remove a favourite on Trakt and Watchtivo follows, within five minutes or as soon as you open the app. On the Trakt page you choose what takes part: favourites, progress and watched. Titles that are not in your playlists are listed there too." },
    ],
  },
  {
    version: '1.72.0', date: '2026-12-24', title: "Live TV in the picture in picture window of your iPhone",
    intro: "The small window for live TV now also stays on screen outside the app, and it moves smoothly.",
    improved: [
      { title: "Small window, also outside the app", text: "Tap the button at the top left of the live player and the channel moves to the picture in picture window of your iPhone. You can drag it around smoothly, make it larger or smaller, and it stays on screen when you go to your Home Screen or another app. Use the button in the window to go back to the full player, or the cross to stop. Before, the window only existed inside the app and moved unevenly while dragging." },
      { title: "Same glass for sound and brightness", text: "The bar you see while swiping for sound or brightness is now made of the same clear glass as the buttons in the player." },
    ],
    fixed: [
      { title: "Pause button no longer disappears", text: "If you went to the previous or next channel in the live player, the play and pause button in the middle was gone until the new channel started. Now it stays where it is. If a channel takes longer to load, the loading rings appear around the button." },
    ],
  },
  {
    version: '1.71.0', date: '2026-12-24', title: "Live TV in a small window, and swipe for sound",
    intro: "Keep watching a channel in a small window while you use the app, and change the sound and brightness in the player with one finger.",
    added: [
      { title: "Small window for live TV", text: "The cross at the top left of the live player is now a button for a small window. Tap it and the channel keeps playing in a corner of the screen, while you look around in the rest of the app. Drag the window to another corner, tap it to go back to the full screen, or tap the cross in the window to stop. Start a film or another channel and the small window closes by itself. Films and series keep the cross." },
      { title: "Swipe up and down in the player", text: "With your phone sideways, swipe up or down on the left side of the screen for the sound, and on the right side for the brightness. A small glass bar at the top shows how far you are, and disappears when you let go. It works with films, series and live TV, but not while the player is locked or while you are casting to your TV. The buttons of the player hide while you swipe, and a normal tap brings them back." },
      { title: "What it changes", text: "The sound swipe goes from silent up to the volume your iPhone is set to. For louder than that, use the buttons on your iPhone. The brightness goes back to how it was when you close the player." },
    ],
  },
  {
    version: '1.70.0', date: '2026-12-24', title: "A pause screen for films and series",
    intro: "Leave a film or episode on pause for a while and you see what you were watching.",
    added: [
      { title: "Pause screen", text: "Pause a film or episode and leave the player alone for ten seconds. The picture slowly turns darker, and you see the logo, the description and how much time is left. For a series you see the season, the episode and what that episode is about. Tap the screen to bring the buttons back, or press play and the pause screen is gone at once. It does not appear with live TV or while you are casting to your TV." },
    ],
  },
  {
    version: '1.69.1', date: '2026-12-24', title: "Drag tabs into the bar, and calmer live TV",
    intro: "You can now drag a tab back into the tab bar, Live always opens the way you chose in Settings, and the loading icon stays away when a channel starts quickly.",
    improved: [
      { title: "Loading icon only when it takes longer", text: "Channels usually start so quickly that the loading icon only flashed on screen for a moment. In the live player it now stays away and appears only if a channel needs more than two and a half seconds, both when you open or switch a channel and when the picture stalls along the way. Films and series still show the icon straight away." },
    ],
    fixed: [
      { title: "Drag a tab into the tab bar", text: "In Settings → Appearance → Tab bar you could drag Search and other tabs out of the bar, but not back in: that only worked with a tap. Now you can drag them in as well. The other tabs make room, and a dashed box shows where the tab will land. Tapping still puts it at the end." },
      { title: "Live opens in your own view again", text: "If you switched to the list, grid or TV guide with the button at the top right of Live, the app also changed your start view in Settings. That choice is now only for the moment: go to another tab and come back, and Live opens in the view you chose under Settings → Appearance. If you have used that button before, check once whether the start view there is still the one you want." },
    ],
  },
  {
    version: '1.69.0', date: '2026-12-24', title: "Put your rows in your own order",
    intro: "You now decide in which order the rows appear on the Films and Series pages.",
    added: [
      { title: "Move tiles", text: "Open Edit at the bottom of Films or Series, or go to Settings → Content. Hold a tile until it lifts, then slide it to the spot you want. The other tiles make room, and a dashed box shows where it will land. This works for General, Categories and Services, so you can place Trending below Recent films, for example. Continue watching always stays at the top. A short tap still shows or hides a row, and every profile has its own order for Films and for Series." },
    ],
  },
  {
    version: '1.68.0', date: '2026-12-24', title: "A neat card when there is no poster",
    intro: "Films and series without a poster now get their own card, and the information window on Choose source sits right above the button.",
    added: [
      { title: "Popcorn card for missing posters", text: "If there is no poster for a film or series, not online and not in your playlist, you now see a glass card with popcorn, the title and the year. This also works when your playlist points to a picture that no longer exists. Before, you saw an empty box or only small grey text." },
    ],
    fixed: [
      { title: "Posters that never came back", text: "If the connection dropped while the app was looking for a poster, it remembered that there was none and never tried again. It now tries again the next time you open the app, and also uses the other source if a picture cannot be loaded." },
      { title: "Position of the information window", text: "Tap the i button next to a source on Choose source and the window now sits just above that button, for the first source and for the other sources. Before, it could end up in the wrong spot, because the app did not take into account that this page starts a little lower on the screen." },
    ],
  },
  {
    version: '1.67.0', date: '2026-12-24', title: "MDBList stays up to date by itself",
    intro: "Titles you add to your watchlist on mdblist.com now show up in your Favourites without you having to do anything. Choose source also loads more calmly.",
    added: [
      { title: "Checks every five minutes", text: "While the app is open, it looks at MDBList every five minutes, and also right after you come back to the app. Added or removed something on the website? Your Favourites follow. Before, this only happened when you started the app or changed something in it. When the app is closed it waits until you open it again." },
      { title: "See which titles are missing", text: "Settings → MDBList now shows how many titles on your watchlist are not in your playlists. Tap it to see which ones. Those cannot appear in Favourites, because there is nothing to play." },
    ],
    improved: [
      { title: "Calmer loading on Choose source", text: "The loading animation now stays until everything about that source is in: picture quality, sound and size. Then it all appears at once. The details of the first source, above the Play button, load the same way. Before, pieces of text came in one after the other and the line kept changing." },
      { title: "Fewer videos on the information page", text: "You now see at most three trailers, two teasers and two extras, such as a clip or a look behind the scenes. Official videos come first. Before, there could be up to ten in a row, often nearly the same." },
      { title: "Smoother information window", text: "The window behind the i button on Choose source now opens in the same light way as the menus in Settings. Before, it could stutter while growing out of the button." },
    ],
    fixed: [
      { title: "Titles that were not recognised", text: "MDBList uses English titles, while playlists often use Dutch ones. A film such as The Lion King was then not found as De Leeuwenkoning and never reached your Favourites. The app now looks up the title in your own language too." },
      { title: "Added again on the website", text: "If you removed a favourite in the app and soon after added it again on the website, the app could remove it there once more. It now checks that the first change has arrived, so your later choice counts." },
    ],
  },
  {
    version: '1.66.0', date: '2026-12-24', title: "See that other sources are loading",
    intro: "Choose source now shows that the details of the other sources are on their way.",
    added: [
      { title: "Loading animation for other sources", text: "While the app is still collecting picture quality, sound and size, the other sources on Choose source show soft placeholders that slowly fade in and out. The details then appear in the same spot, so nothing jumps. You can already tap a source to play it without waiting. Before, those lines were empty and it was not clear that something was still coming." },
    ],
  },
  {
    version: '1.65.2', date: '2026-12-24', title: "Source information opens faster",
    intro: "The small information window on Choose source now appears right after your tap.",
    improved: [
      { title: "Faster information window", text: "Tap the i button on Choose source and the window comes up straight away and grows smoothly. Before, it was only prepared after your tap, so it appeared with a short delay." },
    ],
  },
  {
    version: '1.65.1', date: '2026-12-24', title: "Quicker metadata language",
    intro: "Small changes in Settings and in the menu under Continue watching.",
    improved: [
      { title: "Reset watch history has moved", text: "Hold a film or series in Continue watching. Reset watch history is now directly below Mark as watched, so the two choices about what you have seen are together." },
      { title: "Metadata language opens as a menu", text: "Tap Metadata language in the appearance settings and the languages open in a small menu right there, just like App language. You no longer go to a separate page first." },
      { title: "Button order looks familiar again", text: "Settings → Player → Button order has its earlier look back. Only the bar with the buttons has kept the clearer glass of the player." },
    ],
  },
  {
    version: '1.65.0', date: '2026-12-24', title: "New loading icon and a better Choose source page",
    intro: "The app has its own loading icon, Choose source shows the logo of the film or series, and marking a series as watched now covers every episode.",
    added: [
      { title: "New loading icon", text: "Rings that spread out from the middle replace the old turning circle. You see it everywhere the app is loading: in the player, on pages and in Settings." },
      { title: "Logo on Choose source", text: "If a film or series has a logo, you see it instead of the plain title. The picture behind it is then one without a title on it, so the name is not shown twice." },
    ],
    improved: [
      { title: "Smoother Choose source page", text: "The page and the small information window open more smoothly. Details of the sources are now collected after the page is open, instead of during the animation." },
      { title: "Clearer picture quality", text: "The other sources now say 1080p and 720p instead of 1080 and 720." },
    ],
    fixed: [
      { title: "7.1 sound was not shown", text: "If a film has several sound tracks, the app only looked at the first one, so 7.1 could be shown as 5.1. It now looks at all tracks and shows the best one." },
      { title: "Mark series as watched", text: "Hold a series in Continue watching, or on any poster, and mark it as watched. All episodes now get a check mark too, on the information page and in the player. Before, only the series itself was marked, so the episodes still looked unwatched. The three dots on the information page work the same way, and marking a series as not watched removes the check marks again." },
      { title: "Reset watch history", text: "In the menu under Continue watching, Reset watch history could be greyed out if the series was no longer in your library. It now always works there." },
    ],
  },
  {
    version: '1.64.0', date: '2026-12-24', title: "A new Choose source page",
    intro: "Choosing which version to play is calmer to look at, and tells you whether your languages are in it.",
    added: [
      { title: "See if your languages are included", text: "Tap the i button next to a source to open a small window. It shows whether the sound and subtitle language from Settings → Player are in that version, with a green check mark. If one is missing, you see which languages are there instead. Regular Dutch and Flemish are told apart when the video says which one it is. The languages are read from the video itself, so they can take a moment to appear, and nothing is shown when they are not known." },
    ],
    improved: [
      { title: "New look with a large picture", text: "Choose source now opens with a large picture: a scene from the episode for a series, and the poster for a film. Picture quality, colour, sound and size are in one clear row above the Play button." },
      { title: "Play another source with one tap", text: "The other sources are listed below with their own play button. Before, you had to open a source first." },
    ],
  },
  {
    version: '1.63.0', date: '2026-12-24', title: "New episode list in the player",
    intro: "Choosing another episode while you watch now works with pictures, in a strip along the bottom of the screen.",
    added: [
      { title: "Episodes with pictures", text: "Tap the episodes button in the player to open a strip with a picture, title and length for every episode. The one you are watching has a white border, a bar shows how far you got in others, and a check mark means you have seen it. Swipe to the side for more, and tap an episode to play it right away." },
      { title: "Switch seasons", text: "If a series has more than one season, tap the season button above the strip to choose another one." },
    ],
  },
  {
    version: '1.62.0', date: '2026-12-24', title: "Skip intros more often, clearer glass and HDR labels",
    intro: "The player got clearer glass buttons, finds more intros to skip and behaves better with subtitles. HDR is now shown where it was missing.",
    added: [
      { title: "More intros to skip", text: "The Skip intro button now looks in three places: the chapters inside the video itself and two public databases kept up to date by viewers. Not every episode is known there, so the button can still be missing for very new or lesser-known series. You can turn it on or off in Settings → Player." },
      { title: "Pick an episode and it plays the right version", text: "Tap an episode in the player's episode list and it starts right away, in the version that comes first according to your own setting: Settings → Player → sorting of sources. Before, it always used the first version it found." },
    ],
    improved: [
      { title: "Clearer glass buttons in the player", text: "The buttons in the player are now clear glass, so you see more of the picture through them." },
      { title: "A real preview when you move the buttons", text: "Settings → Player → Button order now shows the same glass buttons on top of a picture, exactly as they look in the player." },
      { title: "Subtitles move smoothly", text: "When you tap the screen, subtitles now slide up to make room for the buttons and slide back down when the buttons disappear. Before, they jumped." },
      { title: "Stuck films and episodes", text: "If a film or episode does not start or stops responding, the app now tries the other player by itself after a while, or tells you what is wrong. Before, it could keep loading forever." },
    ],
    fixed: [
      { title: "Loading ring stayed on screen", text: "The loading ring could keep spinning while the film or episode was already playing. This also kept the Skip intro button hidden. The ring now disappears as soon as the picture is moving." },
      { title: "HDR was not shown", text: "In Choose source, HDR10, HLG and Dolby Vision were often missing, or the label said SDR. Many providers leave this information empty, and the app read that as SDR. It now looks at the video itself, and shows nothing when it really is not known." },
      { title: "Flemish instead of Dutch subtitles", text: "With Dutch as your subtitle language, the app could pick Flemish when both were available. It now picks regular Dutch, and only uses Flemish if there is nothing else. The same goes for Brazilian Portuguese, Latin American Spanish and Canadian French." },
      { title: "Progress with another version", text: "If you started an episode in another version from the info page, your progress and the check mark could be missing in the list. They now always belong to the episode, whichever version you choose." },
    ],
  },
  {
    version: '1.61.0', date: '2026-12-24', title: "Smoother menus and a search that is ready",
    intro: "New menus on the info page, a search page that is ready when you open it, and a TV guide that always starts at the current time.",
    added: [
      { title: "Menu for episodes", text: "Hold an episode on the page of a series. You can mark it as watched, mark it as unwatched, or download it. Before, holding an episode only switched the check mark." },
      { title: "Hiding a folder is animated", text: "Hide a folder in the side bar of Films, Series or Live and it slides away, while the folders below move up. Before, it was gone at once." },
    ],
    improved: [
      { title: "Search is ready right away", text: "Trending, genres and the other tiles with their pictures are now prepared shortly after you open the app, so you no longer see them load one by one when you open search." },
      { title: "TV guide always starts at now", text: "Each time you open Live, or return to the app, the TV guide is back at the red line with the current time. Return from the player and the guide stays where you left it." },
      { title: "Three dots on the info page", text: "The button at the top right now grows into the menu and shrinks back when you close it. \"Bron wijzigen\" has been removed from it: you choose a source when you start playing. The share button still opens the normal share window." },
      { title: "Better reviews", text: "On the info page you only see reviews with a score of at least 7 out of 10 and enough text to be useful. Reviews with links, spoilers or a lot of capitals are left out, and each writer appears once." },
      { title: "Titles and scores on posters", text: "Titles are now centred below the posters. If you show scores, IMDb or TMDB is written in front of the number, just like RT for Rotten Tomatoes." },
    ],
  },
  {
    version: '1.60.0', date: '2026-12-23', title: "New hold menus and profile menu",
    intro: "The menus you get when you hold something are now clear glass and always open below it, and Continue watching has its own choices.",
    added: [
      { title: "More choices in Continue watching", text: "Hold a film or series under \"Verder kijken\". You can now go to its page, mark the episode or the whole series as watched, or choose \"Verwijder uit Verder kijken\". Removing it keeps the place where you stopped: it returns as soon as you continue watching." },
      { title: "Profile button turns into the menu", text: "Tap your profile at the top right and the button itself grows into the list of profiles. Search and your picture disappear while it is open, and return when you close it." },
    ],
    improved: [
      { title: "Clear glass", text: "The menus for posters, Continue watching and channels now let the page shine through, while the page behind them is darker so the text stays readable." },
      { title: "Always below what you hold", text: "The menu now always opens below the poster or channel. If there is not enough room, the poster moves up with it. The title of a poster is lifted along with it too." },
    ],
  },
  {
    version: '1.59.0', date: '2026-12-23', title: "Better live TV in the Watchtivo app",
    intro: "Both players in the Watchtivo app itself, the one you install through FlareStore, handle live TV better. In Expo Go nothing changes.",
    improved: [
      { title: "Channels start faster", text: "A channel starts as soon as there is a second of picture, instead of waiting for a large reserve. That reserve then grows while you watch, so short dips in your connection are less noticeable." },
      { title: "Switching channels", text: "The previous channel is closed completely before the next one opens. That prevents errors with providers that allow only one connection at a time." },
      { title: "The right audio language at once", text: "The players choose your preferred audio language when opening, so the picture no longer has to reload for it." },
      { title: "Network buffer in AetherEngine", text: "The choice \"Netwerkbuffer\" in the player now also works with AetherEngine." },
    ],
    fixed: [
      { title: "Channels that froze", text: "If the connection to a channel dropped, the picture could stay frozen without a message. The players now notice this and reconnect by themselves." },
    ],
  },
  {
    version: '1.58.2', date: '2026-12-23', title: "One source plays right away",
    intro: "No more window to choose a source when there is nothing to choose.",
    fixed: [
      { title: "\"Kies bron\" with only one source", text: "With the source choice set to \"Handmatig\", a film or episode with one source now always plays right away. Providers often put the same file in several folders, and the app counted those as different sources, so the window still appeared. Copies of the same file now count as one. The window only opens if there is a real choice." },
    ],
  },
  {
    version: '1.58.1', date: '2026-12-23', title: "More line symbols no longer listed",
    intro: "A small follow-up for the list of hidden labels.",
    improved: [
      { title: "Symbols made of lines", text: "In Settings, Appearance, \"Zenderlabels en categorieën verbergen\" the symbol with three lines, and all other symbols that only consist of lines, no longer appear as buttons under \"Verborgen\". They still stay out of the names." },
    ],
  },
  {
    version: '1.58.0', date: '2026-12-23', title: "Continue live TV where you paused",
    intro: "Pause a channel and carry on from the same moment, instead of jumping back to the live broadcast.",
    added: [
      { title: "Continue from your pause", text: "If you pause live TV and press play later, you continue where you left off. The bar shows how far you are behind. Want to be live again? Skip forward until you have caught up. This works on channels that your provider lets you watch back, the ones with a clock in the TV guide." },
      { title: "Skip back further", text: "Once you are watching behind live, you can also skip back to before the moment you paused." },
    ],
    improved: [
      { title: "Clearer settings", text: "In Settings, Player, under \"Live tv\" the options are now called \"Pauzeren en terugspoelen\" and \"Hoelang maximaal\". There you choose how far you may fall behind, from 10 to 120 minutes. If you pause for longer, you continue at that maximum." },
    ],
    fixed: [
      { title: "Jumping to live after a pause", text: "A channel only stays available for a short time, so after a longer pause the player had nothing left to show and jumped to live. It now fetches the missed part from your provider. If the provider does not keep the channel, you see a short message and continue live." },
      { title: "Channel started by itself during a pause", text: "If the connection dropped while you had paused, the channel could start playing again on its own. It now stays paused until you press play." },
    ],
  },
  {
    version: '1.57.2', date: '2026-12-23', title: "Dashes no longer listed",
    intro: "The list of hidden labels is easier to read.",
    improved: [
      { title: "No dashes and lines under Verborgen", text: "In Settings, Appearance, \"Zenderlabels en categorieën verbergen\" dashes and vertical lines that you hid no longer appear as buttons under \"Verborgen\". They still stay out of the names. Want them back in the names? Tap \"Alles weer tonen\"; this also brings back your other hidden labels." },
    ],
  },
  {
    version: '1.57.1', date: '2026-12-23', title: "Simpler Kijkstatus",
    intro: "The Kijkstatus page has one button less.",
    improved: [
      { title: "Update button only on the MDBList page", text: "\"Nu bijwerken\" is no longer on Settings, \"Kijkstatus\", because it was there twice. Tap MDBList to update from there. On Kijkstatus you still see whether the link works and when it was last updated." },
    ],
  },
  {
    version: '1.57.0', date: '2026-12-23', title: "TV guide while watching back",
    intro: "When you watch back a programme from an earlier moment, the player now shows the TV guide of that day.",
    added: [
      { title: "Programme information while watching back", text: "The player now shows the same as with live TV: the channel with its logo, the day, the programme with its description, and the programme that came after it. The bar shows the times of that day, so you see for example that you are at 08:27 of yesterday. You can still drag the bar to skip." },
      { title: "TV guide of that day in the player", text: "Tap the three dots while watching back and choose \"TV-gids\". The guide opens on the day you are watching, with \"Kijk je nu\" next to your programme. From there you start another programme, or go to the live channel." },
    ],
    improved: [
      { title: "Old name is back", text: "\"Namen opschonen\" in Settings, Appearance is called \"Zenderlabels en categorieën verbergen\" again." },
    ],
  },
  {
    version: '1.56.1', date: '2026-12-23', title: "Calmer resolution label",
    intro: "A small visual change in the window where you choose a source.",
    improved: [
      { title: "Resolution label without a white background", text: "In \"Kies bron\" the resolution, such as 1080p or 4K, is now a see-through label with a thin border, the same as the labels for HDR, sound and file size next to it." },
    ],
  },
  {
    version: '1.56.0', date: '2026-12-23', title: "See how long live TV is paused",
    intro: "If you pause a channel, the bar at the bottom now shows how far you are behind the live broadcast.",
    added: [
      { title: "Pause counter on live TV", text: "Pause a channel and a pause icon appears under the bar, with the time that has passed, such as -0:34, and the clock time of the picture on your screen. The white part of the bar stays where you paused, and a lighter grey part shows how far the live broadcast has moved on." },
      { title: "Still visible after you continue", text: "If you are more than a few seconds behind once you press play, the counter stays, with a dot instead of the pause icon. Use the button to skip forward to catch up. As soon as you are live again, you see the red dot with the current time as before." },
    ],
    improved: [
      { title: "The right programme while you are behind", text: "If the next programme starts while you are paused, the title and the bar stay on the programme you are actually watching." },
    ],
  },
  {
    version: '1.55.0', date: '2026-12-23', title: "Kijkstatus redesigned",
    intro: "The page for linking your watch history now looks like the rest of the app, and one setting has a clearer name.",
    added: [
      { title: "Update straight from Kijkstatus", text: "If MDBList is linked, Settings, \"Kijkstatus\" now has the button \"Nu bijwerken\". It fetches your favorites, progress and watched titles right away, so you no longer need to open the MDBList page first. You also see when it was last updated." },
    ],
    improved: [
      { title: "Kijkstatus in the style of the app", text: "The large coloured cards are gone. What you have linked is at the top, and below it are the services that are still to come: Trakt and Simkl. If nothing is linked yet, all services are together in one card. The MDBList page has the same calm look." },
      { title: "New name: Namen opschonen", text: "In Settings, Appearance, \"Zenderlabels en categorieën verbergen\" is now called \"Namen opschonen\", because it works for the names of both channels and folders. It works the same and your choices are kept." },
    ],
  },
  {
    version: '1.54.2', date: '2026-12-23', title: "Only useful suggestions",
    intro: "The page where you hide pieces of text from names no longer suggests loose symbols and icons.",
    improved: [
      { title: "Loose symbols and icons removed from the list", text: "In Settings, Appearance, \"Zenderlabels en categorieën verbergen\" you no longer see separate dashes, lines, stars, smileys and other icons among the suggestions, for both channels and folders. That leaves the labels that matter, such as HD, 4K and \"NL |\". Want to hide a symbol anyway? Tap \"Eigen tekst toevoegen\" and type it. Symbols you already hid stay hidden." },
    ],
  },
  {
    version: '1.54.1', date: '2026-12-23', title: "Labels found completely",
    intro: "The page where you hide pieces of text from channel names now finds more, such as HD, and is easier to read.",
    improved: [
      { title: "Symbols shown as they are", text: "In Settings, Appearance, \"Zenderlabels en categorieën verbergen\" a dash is now simply shown as a dash and a line as a line, a bit larger, without a description next to it. The same goes for all other symbols." },
      { title: "Quality labels come first", text: "HD, FHD, 4K and similar labels are now at the front of the list, followed by the rest with the most common first." },
      { title: "Stream info setting removed", text: "The switch \"Streaminfo bij zendernaam\" in Settings, Appearance is gone. It put a small HD or 4K label behind the channel name in the list. If you had it on, that label no longer appears." },
    ],
    fixed: [
      { title: "HD and other labels were missing", text: "Not everything from your channel names appeared under \"Gevonden in je zenders\". The list stopped after 40 results, and HD was skipped when it was written in decorative letters, stuck to a number such as NPO1HD, or had a symbol right next to it. These are now found, and also removed from the name when you tap them. The list now goes up to 200 results." },
    ],
  },
  {
    version: '1.54.0', date: '2026-12-23', title: "Download a broadcast",
    intro: "You can now save a programme from the TV guide on your iPhone, with the same download button as films and series.",
    added: [
      { title: "Download button in the watch-back window", text: "Tap a programme with a clock in the TV guide on Live and you see a download button next to \"Terugkijken\". It works and moves the same as on the page of a film or series: a ring shows how far it is and a check mark appears when it is ready. You find your saved broadcasts in Settings under Downloads. While downloading, some providers do not allow you to watch something else at the same time." },
    ],
    improved: [
      { title: "Calendar button removed", text: "The calendar button in that window has made way for the download button. You still open the full guide of a channel by holding its logo in the TV guide, or by holding the channel in the list." },
      { title: "Clear about what plays where", text: "Most providers supply broadcasts as a file that Expo Go cannot open, only the Watchtivo app itself. The app tells you this before you start downloading. Watching back without downloading keeps working as before." },
    ],
  },
  {
    version: '1.53.2', date: '2026-12-23', title: "Larger TV guide",
    intro: "Everything in the big TV guide on Live is a size larger, so it is easier to read and to tap.",
    improved: [
      { title: "Bigger text, logos and blocks", text: "The titles, times and channel logos in the TV guide are larger, the rows are higher and half an hour takes up more width. You see a few channels less at once, but titles are cut off less often." },
    ],
  },
  {
    version: '1.53.1', date: '2026-12-23', title: "TV guide loads quickly again",
    intro: "Fixes for the TV guide: it loads fast again, responds to your taps and no longer shows programmes on top of each other.",
    improved: [
      { title: "Short programmes are readable", text: "A block in the TV guide that is too small for the full time now shows only the start time, instead of a cut-off text." },
      { title: "You see that your tap worked", text: "When you tap a channel in the TV guide, the row dims briefly and you feel a short tick." },
    ],
    fixed: [
      { title: "TV guide took very long to load", text: "Since version 1.51.0 the app searched the entire TV guide again for every programme if your provider does not send pictures along. With a large guide that could take minutes, and the app hardly responded to taps in the meantime. It now only looks within the programme itself, and pauses often enough so you can keep using the app while the guide loads." },
      { title: "Texts on top of each other", text: "Some providers send two guides for the same channel with slightly different times. Both were shown in the same place. The app now makes one tidy guide out of them, in the big TV guide and in the guide of a single channel." },
    ],
  },
  {
    version: '1.53.0', date: '2026-12-23', title: "A new look for the TV guide",
    intro: "The big TV guide on Live is more compact and shows with a red line exactly where you are in time.",
    added: [
      { title: "Red line for now", text: "In the TV guide a red line runs through all channels at the current time, with the time in a red label above it. Everything left of the line has been on, everything right of it is still to come. The line moves along by itself." },
    ],
    improved: [
      { title: "More channels on your screen", text: "The rows in the TV guide are lower, so you see several more channels at once without scrolling. What is on now stands out with a lighter block and bold letters; programmes that are over are dimmed. The coloured blocks have been replaced by calm, see-through ones, so the background shines through." },
      { title: "The day in words", text: "At the top left of the TV guide you now read Yesterday, Today or Tomorrow (in Dutch) instead of only a date." },
    ],
  },
  {
    version: '1.52.0', date: '2026-12-23', title: "A faster TV guide with reminders",
    intro: "Hold a programme in the TV guide to set a reminder, even one for every day. The guide scrolls more smoothly and the menus are see-through.",
    added: [
      { title: "Menu in the TV guide", text: "Hold a programme in the big TV guide on Live and the same menu opens as in the list. You can add the channel to your favorites, pick another source or change its name. If the programme can still be watched back, you can start it from here as well. Hold the logo on the left for the full guide of that channel." },
      { title: "Reminder for one broadcast or for every day", text: "In that menu you choose \"Herinnering voor deze uitzending\" for a programme that is still to come, or \"Elke dag herinneren\" to get a notification every day five minutes before that time. That is useful for the news or a daily series. You find and remove your reminders in Settings under Notifications." },
    ],
    improved: [
      { title: "Smoother TV guide", text: "The big TV guide opens faster and has much less to do while you scroll sideways." },
      { title: "See-through menu", text: "The menu when you hold a channel is now made of the same clear glass as the other menus, and the page behind it is dimmed far less." },
      { title: "Clear range of days", text: "The guide of a single channel now always shows seven days back and two days ahead. With an Xtream account it also opens faster, because the app only asks for that one channel." },
    ],
    fixed: [
      { title: "Channel logo instead of a picture", text: "When you tapped a programme to watch it back, you often saw only the channel logo, and it took a long time to load. The app first searched the entire TV guide and gave up if the title was not exactly the same. It now looks for a picture right away and also understands titles with extra text, such as \"LIVE:\" or an episode number. If nothing is found, you still see the logo." },
    ],
  },
  {
    version: '1.51.2', date: '2026-12-23', title: "Channel name first",
    intro: "In the list on Live the name of the channel is now at the top.",
    improved: [
      { title: "Channel on top, programme below", text: "Each row in the list on Live now starts with the name of the channel in large letters. Below it you see the programme that is on now, next to its time. It used to be the other way around. If you have hidden channel names in Settings, the programme stays at the top." },
    ],
  },
  {
    version: '1.51.1', date: '2026-12-23', title: "Smoother picture in the watch-back window",
    intro: "A small correction to the window for watching back a programme.",
    fixed: [
      { title: "Thin line under the picture", text: "In the window that opens when you tap a programme with a clock in the TV guide, a thin line could be seen where the picture ends. The picture now fades out evenly." },
    ],
  },
  {
    version: '1.51.0', date: '2026-12-23', title: "Watch back from the TV guide",
    intro: "The big TV guide on Live now shows which programmes you can still watch, and lets you start them right there.",
    added: [
      { title: "Clock next to programmes you can watch back", text: "Scroll the TV guide to the left. Programmes that your provider has kept show a small clock next to the time. Tap one and a window slides up with a picture, the description and the button \"Terugkijken\". If no picture is known for the programme, you see the logo of the channel. You close the window by swiping it down, or by tapping the cross or next to it." },
      { title: "Further back in the guide", text: "If a folder has channels you can watch back, the TV guide now goes back 24 hours instead of two. For earlier days, tap the calendar in the window: that opens the full guide of the channel. Refresh your playlist and TV guide once to see the earlier programmes." },
    ],
    improved: [
      { title: "Seven days back for every channel", text: "Hold a channel, choose \"TV-gids\" and the bar with days now always goes back seven days. With an Xtream account the app asks your provider for the programmes of those days, because the normal TV guide often starts today. If your provider no longer has a day, the app says so." },
      { title: "Clearer what is over", text: "Programmes that have ended and cannot be watched back are now dimmed a little more." },
    ],
  },
  {
    version: '1.50.1', date: '2026-12-23', title: "Glass menu for channels",
    intro: "The menu that opens when you hold a channel is now narrower and made of clear glass.",
    improved: [
      { title: "A lighter channel menu", text: "The menu when you hold a channel on Live was dark and wide. It is now slim, with more space between the choices, thin icons and see-through glass, so the page behind it stays visible. The choices themselves are the same." },
    ],
  },
  {
    version: '1.50.0', date: '2026-12-23', title: "Hold a channel, and watch it back",
    intro: "Hold a channel on Live and a menu opens with its TV guide, other sources, your favorites and the option to change its name. If your provider keeps broadcasts, you can now watch them back.",
    added: [
      { title: "Menu when you hold a channel", text: "On Live, hold a channel in the list, the grid or the search results. The channel lights up and a menu appears. You can add it to your favorites or remove it, open its TV guide, pick another source of the same channel (for example in a different quality) or change its name. Holding a channel used to switch the favorite on or off right away; that is now the first choice in the menu." },
      { title: "TV guide of one channel, without opening it", text: "Choose \"TV-gids\" in the menu to see everything that channel broadcasts, day by day. Tap the arrow next to a programme to read what it is about. For a programme that is still to come you can set a reminder, and you then get a notification before it starts." },
      { title: "Watch back (catch-up)", text: "Many providers keep broadcasts for a few days. For such a channel you see a small clock next to programmes that have already been on. Open the TV guide of the channel, tap the programme and choose \"Terugkijken\". You can pause and skip through it like a film. It works with Xtream accounts and with M3U playlists that support catch-up, for as many days as your provider keeps them. Refresh your playlist once: only then does the app know which channels support it." },
      { title: "Your own name for a channel", text: "Choose \"Bewerken\" in the menu and type the name you want. You see it everywhere: in the list, the grid, the TV guide, search and the player. Leave the field empty to get the name from your playlist back." },
    ],
    improved: [
      { title: "Look back several days in the guide", text: "The TV guide of a channel now goes back up to seven days instead of one, as far as your provider supplies those days. You also find this in the player under \"Meer opties\". For today you find what has already been on under \"Eerder vandaag\"." },
    ],
  },
  {
    version: '1.49.1', date: '2026-12-23', title: "A calmer folder panel",
    intro: "The chosen folder no longer has a block around it, and the title on Live no longer takes you away from the grid or the TV guide.",
    improved: [
      { title: "No block around the chosen folder", text: "In the panel on Live, Films and Series the glass block around the chosen folder is gone. You recognise the folder you have open by its bold white letters." },
      { title: "The title in the grid and TV guide does nothing", text: "Tapping the folder name at the top of the grid or the TV guide on Live used to take you to another view. Now nothing happens. In the grid you choose a folder with the three lines at the top left, and in the TV guide you first go back with the arrow. The folder you choose applies to the list, the grid and the TV guide." },
    ],
  },
  {
    version: '1.49.0', date: '2026-12-23', title: "Live TV recovers by itself",
    intro: "Channels open with less waiting, and a channel that drops out comes back without you doing anything.",
    added: [
      { title: "Automatic reconnect", text: "If a channel drops out or freezes, Watchtivo now reconnects by itself. It tries up to four times, with a little more time between each attempt. Only if that does not help do you see a message with a button to try again. This only applies to live TV." },
    ],
    improved: [
      { title: "Faster channel opening", text: "Opening a channel used to make the app sort all your folders and channels again before the picture could start. It now uses the list that is already there. You notice this most with a large playlist." },
      { title: "Smoother zapping", text: "If you skip through several channels quickly, only the one you stop at is loaded. Before, every channel in between was opened too, which slowed things down and could make your provider refuse the connection." },
      { title: "Lighter on your iPhone", text: "While you watch live TV the screen is updated less often in the background, which leaves more power for the picture itself." },
    ],
    fixed: [
      { title: "Endless loading circle", text: "If a channel stopped responding without an error, the loading circle could keep spinning forever. The app now notices this and tries again." },
      { title: "Channel refused right after switching", text: "Some providers allow one connection at a time and refused the new channel because the previous one was not closed yet. The app now waits a moment and tries again before showing an error." },
    ],
  },
  {
    version: '1.48.2', date: '2026-12-23', title: "Folders open smoothly",
    intro: "Opening a folder on Films or Series is now one calm movement, and the panel with folders is narrower and closes by itself when you leave the page.",
    improved: [
      { title: "A new animation when you open a folder", text: "Choose a folder in the panel on Films or Series and the page now blends in over it, after which the posters glide up row by row. The same goes for All films, All series, Continue watching, Trending and Favorites in that panel. Going back blends out just as calmly, and swiping back from the left edge still works." },
      { title: "A narrower panel", text: "The panel with folders on Films, Series and Live takes up less of the screen, so you see more of the page next to it." },
      { title: "The panel closes by itself", text: "If you leave the panel open and go to another page or another tab, it is closed again when you come back. This works on Films, Series and Live." },
    ],
    fixed: [
      { title: "Opening a folder no longer stutters", text: "The panel used to slide shut to the left while the new page came in from the right, and at that same moment all titles were being looked up. That made the movement stutter, most of all with large folders. The page now opens first and the titles follow right after." },
    ],
  },
  {
    version: '1.48.1', date: '2026-12-23', title: "Glass instead of white",
    intro: "The chosen folder in the panel on Live, Films and Series now has a calm glass look.",
    improved: [
      { title: "A softer look for the chosen folder", text: "The folder you have open used to be marked with a bright white block. It is now a see-through glass block with a thin edge and white letters, so the background shines through and it matches the other buttons in the app. The button with the three lines looks the same while the panel is open." },
    ],
  },
  {
    version: '1.48.0', date: '2026-12-23', title: "All channels in one place",
    intro: "Live now has an overview with every channel you have, just like All films and All series.",
    added: [
      { title: "All channels on Live", text: "Open the panel on Live with the three lines at the top left and choose \"Alle zenders\" at the top. You then see the channels from all your folders together, as a list, as a grid or in the TV guide. Channels in folders you have hidden are left out, and a channel that is in several folders appears once. If you sort channels by name or number, that order applies to the whole overview. Going to the previous or next channel while watching follows the same order." },
    ],
  },
  {
    version: '1.47.2', date: '2026-12-23', title: "Live has the same panel as Films",
    intro: "The panel with folders on Live now looks and moves exactly like the one on Films and Series.",
    improved: [
      { title: "One panel for Films, Series and Live", text: "Tap the three lines at the top left of Live and the same wide panel slides in, with your live TV folders in it. The channels move aside in one piece and are no longer squeezed next to the folders. Your choice pops up in white, after which the panel closes by itself. You can also close it by tapping next to it." },
      { title: "Live opens with your channels", text: "Live now starts with the channels of the folder you used last, across the full width of the screen. The folders appear when you ask for them." },
    ],
  },
  {
    version: '1.47.1', date: '2026-12-23', title: "The same folder panel everywhere",
    intro: "Films and Series now have the same folder panel as Live. On Live the folders close by themselves and all text is larger.",
    improved: [
      { title: "New folder panel on Films and Series", text: "Tap the three lines at the top left of Films or Series and you see the same panel as on Live. Every folder shows how many films or series it holds, your choice pops up in white and the background of the page continues behind it. The panel is just as wide as before. Holding a folder to rename, move or hide it still works." },
      { title: "Folders close by themselves", text: "Tap a folder on Live and the panel on the left slides away, so the channels immediately get the full width of the screen. Tap the three lines to open the folders again." },
      { title: "Choose a folder in Grid too", text: "In Grid the three lines now open the folders right there. After you choose one, you stay in Grid. Tapping the name of the folder at the top still takes you to the list." },
      { title: "Back from TV-gids", text: "The TV-gids has a back button instead of the three lines. It takes you back to the list or Grid, wherever you came from, with the folders open so you can choose another one." },
      { title: "Larger text", text: "The names of folders, channels and programmes are larger in the list, in Grid and in the TV-gids, so they are easier to read." },
    ],
  },
  {
    version: '1.47.0', date: '2026-12-23', title: "Live in a new look",
    intro: "Folders and channels are now next to each other on one page, so you no longer have to go back and forth.",
    added: [
      { title: "Folders and channels side by side", text: "Open Live and you see your folders on the left and the channels of the open folder on the right. The open folder pops up in white. Tap another folder and its channels appear right away. Favorieten, Recent bekeken and Toegevoegd are at the top of the folders. Live opens with the folder you used last. Hold a folder to rename, move or hide it, just like before." },
      { title: "More room with the three lines", text: "Tap the three lines at the top left to slide the folders away. The channels then use the full width of the screen. Tap again to bring the folders back." },
    ],
    improved: [
      { title: "A new channel list", text: "This list replaces the old one. The programme that is on now is shown large, with the channel, the time and how far it has progressed below it. Search results use the same list." },
      { title: "Back to your folders from Grid and TV-gids", text: "In Grid and TV-gids, tap the name of the folder at the top or the three lines. You return to the list with your folders open. Searching and choosing between Lijst, Grid and TV-gids are now together at the top right." },
    ],
    fixed: [
      { title: "Background moves along again", text: "Since version 1.45.0 the blurred background on Live and Instellingen stood still, because the large pictures on Films and Series stopped as soon as you left those pages. They now continue while you are on Live or Instellingen, so the background changes along again." },
    ],
  },
  {
    version: '1.46.1', date: '2026-12-23', title: "Safer behind the scenes",
    intro: "The access codes for posters and scores are no longer stored in the public files of the app.",
    improved: [
      { title: "Access codes stored safely", text: "Watchtivo uses access codes to fetch posters, descriptions and scores for films and series. These are now kept in a protected place and are only added when a new version is made. You do not have to do anything: posters, descriptions and scores work just as before." },
    ],
  },
  {
    version: '1.46.0', date: '2026-12-23', title: "Smooth folder panel",
    intro: "The panel behind the three lines on Films and Series opens smoothly and shows all your folders right away.",
    improved: [
      { title: "All folders right away", text: "Tap the three lines at the top left of Films or Series and you see every folder of your playlist directly below Favorieten. The heading Categorieën, which you first had to open or close, is gone. If you use more than one playlist, the name of each playlist is shown above its own folders." },
      { title: "Tidied up inside", text: "Parts of the app that were no longer used have been removed. Your playlists, profiles, favourites, watch progress and settings are kept, so you do not have to set anything up again." },
    ],
    fixed: [
      { title: "Panel stuttered while opening", text: "The soft edge of the panel was calculated again for every step while it moved, and the list of folders was rebuilt at the same moment. The iPhone could not keep up with that. The edge is now a soft shadow that costs almost nothing, and the list stays as it is, so the panel slides in one smooth movement." },
    ],
  },
  {
    version: '1.45.0', date: '2026-12-23', title: "Smooth transitions and a faster app",
    intro: "Every tab now comes in smoothly, the app has a lot less work to do, and the original typeface is back.",
    added: [
      { title: "Animation when you open a tab", text: "If you tap Films, Series, Live or Instellingen at the bottom, the title and buttons are there right away while the content fades in and glides up softly. On Films and Series the large picture at the top fades in first, followed by the rows of posters one after another. The blurred background flows from the previous page into the new one. If you have turned on Reduce Motion on your iPhone, nothing moves and everything only fades in." },
    ],
    improved: [
      { title: "Opens and scrolls faster", text: "The app now only loads the posters that are on screen or close to it, instead of hundreds at once. Tabs you have not opened yet only prepare their top part. Films and Series therefore open with less waiting, and scrolling stays smooth, also with a large playlist." },
      { title: "Smoother during refreshing and watching", text: "While your playlist was being refreshed, every page was rebuilt with each percent that was added. Now only the message at the bottom changes, so you can keep browsing without stutters. The posters are also no longer redrawn while you are watching a film or series." },
      { title: "Uses less battery", text: "The large pictures at the top of Films and Series only move on when you can really see that page. A counter that kept running in the background has been stopped, and blurred backgrounds take much less work." },
      { title: "The original typeface is back", text: "All text uses the standard typeface of your iPhone again, just like when the app was first made." },
    ],
  },
  {
    version: '1.44.2', date: '2026-12-23', title: "Earlier descriptions are back",
    intro: "The short lines under the items in Settings are the same again as before version 1.44.1.",
    improved: [
      { title: "Descriptions in Settings restored", text: "The new descriptions on the Settings page have been replaced by the earlier ones, such as Thema, tabbalk en posters under Uiterlijk. Only these texts have changed. All settings work the same and your choices are kept." },
    ],
  },
  {
    version: '1.44.1', date: '2026-12-23', title: "Clearer descriptions in Settings",
    intro: "The short line under every item in Settings now tells you exactly what you find there.",
    improved: [
      { title: "New descriptions in Settings", text: "Every item on the Settings page has a new short description that names what is behind it, such as Thema's, tabbalk en taal under Uiterlijk. That way you find the right page faster, without opening several first. The settings themselves have not changed." },
    ],
  },
  {
    version: '1.44.0', date: '2026-12-22', title: "A new Kijkstatus page and typeface",
    intro: "The services that keep track of what you watch now each have their own coloured card, with a matching page behind it. The whole app also has a new, clearer typeface.",
    improved: [
      { title: "A clearer typeface", text: "Every page, menu, button and the player now use the typeface Radio Canada Big instead of the round Quicksand. The letters are straighter and titles stand out more, which makes long names and descriptions easier to read. Subtitles keep the typeface you chose yourself." },
      { title: "Coloured cards for every service", text: "Settings, Kijkstatus now shows MDBList, Trakt and Simkl as large cards in their own colour. On the card you see right away whether MDBList is connected, being updated or has a problem. Tap a card to open the page of that service. Trakt and Simkl are not available yet and show that they are coming soon." },
      { title: "Matching page to manage MDBList", text: "The page behind the MDBList card has the same coloured style. At the top you see your account and when it was last updated, with a large button to update it now. Below that you choose what is kept up to date: favourites, viewing progress and watched titles. At the bottom you can disconnect. The page where you connect MDBList has the same new look." },
      { title: "Watchtivo Premium page simplified", text: "Tapping Watchtivo Premium in Settings now shows the same coming soon message as Groepen, without the separate crown icon." },
    ],
  },
  {
    version: '1.43.1', date: '2026-12-22', title: "Watchtivo Premium comes later",
    intro: "The page with subscriptions is hidden until Premium is really available.",
    improved: [
      { title: "Premium shows Coming soon", text: "If you tap Watchtivo Premium in Settings, you now only see that it is coming soon. The plans and prices have been removed for now, because you could not buy anything yet. Nothing changes in what you can do with the app." },
    ],
  },
  {
    version: '1.43.0', date: '2026-12-22', title: "A new typeface",
    intro: "All text in the app now has a rounder, friendlier look.",
    improved: [
      { title: "Quicksand in the whole app", text: "Every page, menu, button and the player now use the rounded typeface Quicksand, so everything looks like one whole. Running times and percentages have digits of equal width, so they do not jump around. Subtitles keep the typeface you chose in the player settings, and the small pop-up messages from iOS itself keep the typeface of your iPhone." },
    ],
  },
  {
    version: '1.42.2', date: '2026-12-22', title: "New profiles start simple",
    intro: "A new profile now begins with only the basic rows, so you decide what else is on your pages.",
    improved: [
      { title: "No categories or services in a new profile", text: "When you create a profile, Films and Series only show Continue watching, Trending, Recent and Favourites. Before, several categories and streaming services were already switched on. Add the ones you like with the Edit button at the bottom of Films or Series. Profiles you already have stay exactly as they are." },
    ],
  },
  {
    version: '1.42.1', date: '2026-12-22', title: "A nicer skip button and tidy player menus",
    intro: "The buttons and menus in the player now fit together better.",
    improved: [
      { title: "Skip intro in the style of the player", text: "The Skip intro button is now made of glass, like the other buttons in the player. A light bar inside it runs empty along with the intro, so you see how long it still takes. It stops when you pause, and the button slides away when the intro is over. Skip recap and Next episode look the same." },
      { title: "Clearer names for subtitles and audio", text: "The lists in the player no longer show technical additions. For example, English (ENG (srt)) is now simply English. Useful additions, such as SDH or Brasil, are still there." },
    ],
    fixed: [
      { title: "Subtitle list ran off the screen", text: "With many languages and your iPhone on its side, the list was taller than the screen, so the top and bottom were cut off. It now always stays within the screen and you can scroll through it. If you already chose a language, the list opens there." },
    ],
  },
  {
    version: '1.42.0', date: '2026-12-22', title: "A menu when you hold a poster",
    intro: "Hold a film or series for a moment and you can do the most common things without opening it.",
    added: [
      { title: "Hold a poster for more choices", text: "Hold any poster of a film or series. The poster lights up and a menu opens where you can play it, add it to or remove it from your favourites, mark it as watched, or reset its watch history. Before, holding a poster changed your favourites right away." },
      { title: "Change the look of posters from the same menu", text: "Choose Layout in the menu to show or hide titles, and to choose which score is on the posters: none, TMDB, IMDb or Rotten Tomatoes. You see the result right away on the poster you are holding." },
      { title: "Also for Continue watching", text: "Hold a title in Continue watching for the same menu. Reset watch history removes it from the row. Before, holding it removed the title immediately, which was easy to do by accident." },
    ],
    improved: [
      { title: "Softer edge next to the folders", text: "When you open the folders on Films or Series with the three lines, the panel now fades softly into the page next to it, instead of ending in a hard line." },
    ],
  },
  {
    version: '1.41.5', date: '2026-12-22', title: "Tickets for every plan",
    intro: "All plans on the Watchtivo Premium page now have their own ticket.",
    improved: [
      { title: "Silver, bronze and gold", text: "In Settings, Watchtivo Premium, the round coins have been replaced by tickets. Solo has one silver ticket, Family a fan of bronze tickets, and both turn gold when you choose Lifetime. That makes it easier to see which plan you are looking at." },
    ],
  },
  {
    version: '1.41.4', date: '2026-12-22', title: "Golden tickets for Lifetime",
    intro: "Lifetime now has its own look on the Watchtivo Premium page.",
    improved: [
      { title: "A golden ticket when you choose Lifetime", text: "In Settings, Watchtivo Premium, tap Lifetime and the coins change into golden tickets: one ticket for Solo and a fan of tickets for Family. That makes it clear that you pay once and keep Premium." },
      { title: "New price for Family per year", text: "The page now shows € 49,95 per year for Family, which is about € 4,16 per month." },
    ],
  },
  {
    version: '1.41.3', date: '2026-12-22', title: "Family moved to Premium",
    intro: "Settings has one row less, because Family belongs to Watchtivo Premium.",
    improved: [
      { title: "Family is gone from the settings menu", text: "The separate Family row only opened a page saying that it would come later. Managing your family will be part of the Family plan, so you will find it in Settings, Watchtivo Premium, once you have that plan." },
    ],
  },
  {
    version: '1.41.2', date: '2026-12-22', title: "Premium fits on one screen",
    intro: "You no longer have to scroll on the Watchtivo Premium page.",
    added: [
      { title: "Tickets for Solo and Family", text: "On the same page, Solo now has a silver coin with one cinema ticket and Family a gold coin with a stack of tickets, so you can tell them apart at a glance." },
    ],
    improved: [
      { title: "Everything in view at once", text: "In Settings, Watchtivo Premium, the logo, benefits, prices and button now fit on one screen, also on a smaller iPhone. Before, the prices and the button were partly below the edge. If you use very large text on your iPhone, you can still scroll." },
    ],
  },
  {
    version: '1.41.1', date: '2026-12-22', title: "Lifetime added to Premium",
    intro: "The Watchtivo Premium page now also shows what it costs to pay once instead of every month or year.",
    added: [
      { title: "Lifetime for Solo and Family", text: "In Settings, Watchtivo Premium, there is a third choice next to per month and per year: Lifetime. You then pay one time and keep Premium. You cannot buy it yet; that will be possible through Apple once the app is in the App Store." },
    ],
  },
  {
    version: '1.41.0', date: '2026-12-22', title: "A first look at Watchtivo Premium",
    intro: "Settings now has a page that shows what Watchtivo Premium will offer and what it will cost.",
    added: [
      { title: "Watchtivo Premium page", text: "Open Settings, Watchtivo Premium to see the benefits and to compare Solo, for yourself, with Family, for up to 6 people. Switch between a price per month and per year. Benefits marked Later, such as Multiscreen, still have to be made. You cannot buy it yet: paying will go through Apple once the app is in the App Store. Until then nothing changes and everything in the app keeps working as it does now." },
    ],
  },
  {
    version: '1.40.5', date: '2026-12-22', title: "Calmer About pages",
    intro: "The small texts at the bottom of two pages in Settings have been removed.",
    improved: [
      { title: "Less text on About and on Sources and licences", text: "The small description at the bottom of Settings, About, and the one below the list in Sources and licences are gone. You now only see the buttons and the list of services." },
    ],
  },
  {
    version: '1.40.4', date: '2026-12-22', title: "A shorter settings menu",
    intro: "One row that did nothing yet has been removed from Settings.",
    improved: [
      { title: "Support is gone from Settings", text: "The Support row only opened a page saying that it would come later. You can already report a problem in Settings, About, so the empty page is no longer needed." },
    ],
  },
  {
    version: '1.40.3', date: '2026-12-22', title: "Back to the simple logo",
    intro: "Watchtivo shows its name again without the bucket of popcorn.",
    improved: [
      { title: "The logo is text only again", text: "When you open the app and in Settings, About, you see the calm Watchtivo lettering from before. The version with popcorn is gone. Nothing else on these pages has changed." },
    ],
  },
  {
    version: '1.40.2', date: '2026-12-22', title: "A cleaner popcorn logo",
    intro: "The logo has been redrawn: calmer and whiter, with rounder letters.",
    improved: [
      { title: "New version of the logo", text: "When you open the app and in Settings, About, you now see a cleaner logo with round white letters and a bigger bucket of popcorn. The loose popcorn and yellow sparks around it are gone." },
    ],
  },
  {
    version: '1.40.1', date: '2026-12-22', title: "A simpler sources page",
    intro: "The sources page now only shows where your film and series information comes from.",
    improved: [
      { title: "Built with is gone", text: "In Settings, About, Sources and licences, the technical list of building blocks has been removed. The services that provide the information, scores and intros are still there." },
    ],
  },
  {
    version: '1.40.0', date: '2026-12-22', title: "The popcorn logo",
    intro: "Watchtivo now opens with a new, more festive logo with a bucket of popcorn.",
    improved: [
      { title: "New logo when you open the app", text: "You see the popcorn logo in the middle of the moving poster wall. It then slides up and your profiles appear below it, just like before." },
      { title: "New logo on the About page", text: "The same popcorn logo is now at the top of Settings, About." },
    ],
  },
  {
    version: '1.39.1', date: '2026-12-22', title: "Posters appear every time you open the app",
    intro: "The moving wall behind the logo is now filled each time, instead of only sometimes.",
    fixed: [
      { title: "Posters were sometimes missing while opening", text: "The app fetched the posters again at every start and tried only once. If your internet connection was not ready at that moment, you only saw empty coloured tiles. The posters from last time are now kept on your phone, so they are there right away, even without internet. The app also keeps trying to fetch new ones." },
    ],
  },
  {
    version: '1.39.0', date: '2026-12-22', title: "A complete About page",
    intro: "Settings, About now shows the logo, what is new, and a few handy buttons.",
    added: [
      { title: "What is new, at a glance", text: "The About page starts with the most important changes in your version. Tap the card to see all versions, like before." },
      { title: "Check for updates", text: "One tap tells you whether you have the newest version. If there is a newer one, you also read how to get it." },
      { title: "Share and report a problem", text: "Share Watchtivo with someone, or report a problem. Your version is filled in for you. Reports are placed on GitHub, where everyone can read them, so never include passwords." },
      { title: "Privacy and sources", text: "Read in plain words what stays on your phone and which services the app contacts, and see where the film and series information comes from." },
    ],
  },
  {
    version: '1.38.0', date: '2026-12-22', title: "Opening the app in one smooth movement",
    intro: "The logo now welcomes you every time you open the app, and your profiles follow from there.",
    added: [
      { title: "Logo on the poster wall while the app opens", text: "Instead of an empty dark screen with a small spinner, you now see the Watchtivo logo in the middle of the moving poster wall, with a thin loading bar when it takes a little longer. You see this too when the app opens without asking who is watching." },
    ],
    improved: [
      { title: "The logo slides up to your profiles", text: "When the app asks who is watching, the logo moves from the middle to the top and your profiles appear below it. It is now one page that flows on, instead of separate screens after each other." },
    ],
  },
  {
    version: '1.37.0', date: '2026-12-22', title: "A new opening page",
    intro: "Opening the app now feels more like Watchtivo, with the logo and moving posters above your profiles.",
    added: [
      { title: "New look for Who is watching", text: "When the app asks who is watching, you now see the Watchtivo logo on a slowly moving wall with posters of popular films and series, the same style as the welcome screen. Your profiles are right below it and work as before: tap to start, hold for more options. If you have turned this question off, the app still opens directly without this page." },
    ],
  },
  {
    version: '1.36.5', date: '2026-12-22', title: "Your start page works again",
    intro: "The app now really opens on the page you chose, and clearing the cache looks calmer.",
    improved: [
      { title: "Clear cache shows the result in the same row", text: "In Settings, Storage, the row itself now tells you what is happening: it changes to a message that the cache is being cleared, and then that it has been cleared, in the same colour and style. The separate green tick next to it is gone." },
    ],
    fixed: [
      { title: "Start page was ignored", text: "If you chose another start page in Settings, Appearance, such as Live, the app still opened on the first tab in the bar. Your choice was skipped while the app was opening. The app now opens directly on the page you chose, using the choice of the profile you select." },
    ],
  },
  {
    version: '1.36.4', date: '2026-12-22', title: "Hide signs, and one folder for the same name",
    intro: "You can now also remove loose signs from names, and folders with the same name are joined.",
    added: [
      { title: "Folders with the same name become one", text: "Does your playlist contain the same folder twice, for example Netflix and Netflix, then you now see one folder with everything in it. This works for live TV, films and series, and only within the same playlist. It also happens when two names become the same because you hide a text, such as Netflix HD and Netflix 4K. Renaming or hiding applies to the whole folder." },
    ],
    improved: [
      { title: "Signs", text: "Under Zenderlabels en categorieën verbergen you now also find dashes, lines, hashtags and similar signs if your playlist uses them. Hide the hashtag and #### SPORT #### becomes Sport. A dash inside a word, such as in Spider-Man, always stays." },
      { title: "OD and other short codes", text: "OD is now among the suggestions. Under Mappen, other short codes at the beginning or end of several categories appear as well." },
    ],
  },
  {
    version: '1.36.3', date: '2026-12-22', title: "Faster, and no more capital letters",
    intro: "The page Zenderlabels en categorieën verbergen responds straight away, and channel names are written in normal letters.",
    improved: [
      { title: "Channels in normal letters", text: "As soon as you hide a text under Zenders, channel names are no longer written in capitals: DISCOVERY CHANNEL HD becomes Discovery Channel. Abbreviations such as NPO, RTL and ESPN stay as they are. Categories already worked this way once you hide a text under Mappen." },
      { title: "The page opens and responds quickly", text: "Before, the app searched your whole playlist before the page opened, and prepared all films and series again after every tap. Now the page opens at once, the suggestions follow a moment later, and every tap is visible immediately." },
    ],
  },
  {
    version: '1.36.2', date: '2026-12-22', title: "You decide what disappears from names",
    intro: "Names of channels and categories only change when you choose something yourself.",
    improved: [
      { title: "One place for clean names", text: "The three switches for cleaning titles and categories are gone from Settings, Uiterlijk. Everything now goes through Zenderlabels en categorieën verbergen." },
      { title: "Nothing changes by itself any more", text: "As long as you hide nothing, you see the names exactly as your playlist gives them. Tap a text under Zenders and it disappears from the names of your channels. Hide something under Mappen and your categories are also written in normal letters, without icons and without a country in front. With Alles weer tonen you go back to the names of your playlist." },
      { title: "Your own choices are kept", text: "Had you changed the list yourself, then it stays as it is. The list that Watchtivo used to fill in for you is empty now; you find those texts among the suggestions." },
      { title: "Films and series", text: "Films and series always show their official title." },
    ],
  },
  {
    version: '1.36.1', date: '2026-12-22', title: "SDR and more can be hidden",
    intro: "Watchtivo now recognises more extra texts in the names of channels and categories.",
    improved: [
      { title: "SDR is hidden as standard", text: "SDR now belongs to the texts that disappear by themselves, just like HDR and 4K. If you already made your own list under Zenderlabels en categorieën verbergen, that list stays the same and you find SDR among the suggestions." },
      { title: "More suggestions", text: "Texts about picture and sound, such as DV, 10BIT, WEB-DL, BLURAY, DTS and 5.1, now also appear as suggestions when they occur in your playlist." },
    ],
    fixed: [
      { title: "Texts that are stuck together", text: "With names such as FILMS 4K/SDR or FILMS UHD+SDR, a text was not found, or a loose sign was left behind. Each part is now recognised separately and the name ends neatly." },
    ],
  },
  {
    version: '1.36.0', date: '2026-12-22', title: "Suggestions for clean names",
    intro: "The page for hiding texts in names now looks at your own playlist and has separate choices for channels and categories.",
    added: [
      { title: "Suggestions from your playlist", text: "Go to Settings, Uiterlijk, Zenderlabels en categorieën verbergen. Watchtivo shows the extra texts it found in your playlist, such as RAW, BACKUP or a country in front, with how often each one occurs. Tap a text to hide it, and tap it again under Verborgen to bring it back. At the top you see straight away what the names become." },
    ],
    improved: [
      { title: "Channels and categories apart", text: "The page has two tabs: Zenders and Mappen. What you hide for channels no longer changes your categories, and the other way around. The choices under Mappen are for the categories of live TV, films and series. Texts you had already hidden are kept in both." },
    ],
  },
  {
    version: '1.35.1', date: '2026-12-22', title: "Clean channel names in the player",
    intro: "The player now uses the same clean channel names as the rest of the app.",
    fixed: [
      { title: "Names under Andere bronnen", text: "When you chose another source for a channel in the player, you still saw the long names from your playlist, such as NPO 1 FHD. You now see the same name as in the channel list, with the quality in small letters behind it, so you can still tell the sources apart. If the quality is not known, you see the category." },
    ],
  },
  {
    version: '1.35.0', date: '2026-12-22', title: "Clean names",
    intro: "Channels, categories, films and series can now be shown with clean names, and a number of annoying problems have been solved.",
    added: [
      { title: "Clean names for categories", text: "Go to Settings, Uiterlijk, Opgeschoonde titels. Categories of live TV and of films and series are shown in normal letters, without a country in front, icons, or extras such as 4K. Turn the switch off to see the names exactly as your playlist gives them. If two categories would end up with the same name, the country is added, for example Actie (NL)." },
      { title: "Hide labels in channel names", text: "Under Zenderlabels en categorieën verbergen you decide which texts disappear from the names of channels and categories, such as HD, FHD or 4K. Add your own text with Label toevoegen, or remove a label with the bin to see it again." },
      { title: "Choose the titles of films and series", text: "With VOD-titels opschonen on, you see the official title. Turn it off to see the name from your playlist." },
      { title: "Tick after clearing the cache", text: "After Cache wissen in Settings, Opslag, a green tick with Voltooid shows that it is done." },
    ],
    improved: [
      { title: "Every new profile starts fresh", text: "A new profile now always begins with the standard settings, with Verder kijken, Trending, Recente and Favorieten switched on. The choices for sources, buffer and picture, and the link with MDBList, now belong to one profile. Before, they were shared. A profile you had just created in Settings was also not opened, so you were still looking at the settings of the old one. Now the app switches to the new profile straight away. Profiles you already had keep their settings." },
      { title: "The app stays upright", text: "Only the players and the TV guide turn along when you tilt your phone. All other pages stay upright, so the screen no longer flips when you lie down." },
      { title: "A player you choose while watching is for one time", text: "Choose another player in the menu while watching, and it is used until you close the player. Next time the app uses the player from Settings again. Because the old choice was saved for good, the player in Settings has been set back to Automatisch once." },
      { title: "Faster welcome", text: "The greeting after choosing your profile takes more than a second less." },
      { title: "Synchronising with MDBList is visible", text: "Tap the round arrow on the MDBList page and the animation now stays for a few seconds. Before, it was often gone at once, so you could not tell whether anything had happened." },
    ],
    fixed: [
      { title: "App closed with KSPlayer", text: "The app could close as soon as KSPlayer started, and kept doing so because that choice was saved. KSPlayer was given a check of the picture that it cannot do on a real iPhone. That check has been removed. If a player ever closes the app again, the next start uses the other player by itself. This applies to the separate Watchtivo app, from this version on." },
      { title: "Chromecast menu covered its own button", text: "The list of TVs opened on top of the Chromecast button. It now opens below it." },
      { title: "Keyboard covered the key field of MDBList", text: "While typing or pasting your key, the field and the button Koppelen now stay above the keyboard. Other settings pages with a text field move along as well." },
    ],
  },
  {
    version: '1.34.1', date: '2026-12-22', title: "New texts for notifications",
    intro: "Notifications from Watchtivo now have the name of the app at the top and a friendlier text.",
    improved: [
      { title: "New episode", text: "On the day an episode comes out, the notification says: Popcorn klaar? Er is een nieuwe, followed by the series, season and episode. This goes for reminders you set yourself and for Nieuwe afleveringen in Settings, Meldingen." },
      { title: "Programme on TV", text: "Five minutes before a programme starts, you read: Zet je klaar!, with the name of the programme and the channel. Reminders you had already set keep their old text; set them again to get the new one." },
    ],
  },
  {
    version: '1.34.0', date: '2026-12-22', title: "See which episodes are coming",
    intro: "The page of a series now also shows the episodes that still have to come out, and you can get a reminder for them.",
    added: [
      { title: "Upcoming episodes", text: "Open a series and scroll past the last episode of the season. Episodes that are not out yet appear there with the logo of the series, the title and the date, for example Binnenkort beschikbaar, 25 dec 2026. You see this for series of which the dates are known." },
      { title: "Reminder for an episode", text: "Hold your finger on an upcoming episode and choose Herinnering instellen. On the day the episode comes out you get a notification at 6 in the evening. A bell on the picture shows that it is set. Hold it again to remove it, or go to Settings, Meldingen, where all your reminders are listed." },
    ],
  },
  {
    version: '1.33.2', date: '2026-12-22', title: "Shorter name for a choice",
    intro: "A small change in the text of Settings.",
    improved: [
      { title: "Metadata-bron: TMDB or Playlist", text: "Under Settings, Uiterlijk, Metadata-bron, the choice Posters uit playlist is now simply called Playlist. It still does the same: you see the posters that your playlist provides." },
    ],
  },
  {
    version: '1.33.1', date: '2026-12-22', title: "Trakt and Simkl in full colour",
    intro: "A small change to the page where you link other services.",
    improved: [
      { title: "Same look for every service", text: "Under Settings, Kijkstatus, the logos and names of Trakt and Simkl now have the same bright colour as MDBList. Before, they were faded. They are not available yet, and that is still written next to them." },
    ],
  },
  {
    version: '1.33.0', date: '2026-12-22', title: "Set up your profile first, and live TV that keeps playing",
    intro: "Opening Watchtivo for the first time now goes step by step, and live TV keeps playing when you leave the app.",
    added: [
      { title: "Choose your name and avatar when you start", text: "After you fill in your first playlist and tap Volgende, you choose a name and an avatar, or a photo of your own. Before, the app gave you a profile called Mijn profiel and you had to change it yourself afterwards in Settings." },
    ],
    improved: [
      { title: "Loading starts after your profile", text: "Watchtivo first checks quickly whether the details of your playlist are right, so you can correct a mistake straight away. Your films, series and channels are only fetched after you tap Beginnen met kijken. The app opens at once and a message shows how far the loading is." },
      { title: "Picture in picture is only for live TV", text: "When you watch a channel and go to the Home Screen of your phone, the channel keeps playing in a small window, outside the app. It always works this way, so the switch in Settings is gone. This works in the separate Watchtivo app from this version on, not in Expo Go." },
      { title: "No more small player inside the app", text: "The button to make the picture smaller is gone from films, series and live TV. The cross at the top left now closes the player everywhere, and films and series remember where you were." },
      { title: "Sharper app icon", text: "The W with the bucket of popcorn has been replaced by a larger and sharper version. You see it after installing the newest version of the separate Watchtivo app." },
    ],
  },
  {
    version: '1.32.1', date: '2026-12-22', title: "A new app icon",
    intro: "Watchtivo gets its own icon and opening screen, in the style of the new logo.",
    improved: [
      { title: "New icon on your Home Screen", text: "The green play button makes way for a white W in front of a striped bucket of popcorn, so you spot Watchtivo faster between your other apps. You see it in the separate Watchtivo app, after installing its newest version. In Expo Go you keep seeing the icon of Expo Go itself." },
      { title: "Logo while the app opens", text: "In the separate Watchtivo app, you now see the Watchtivo logo on a dark background while the app starts, instead of the old green play button." },
    ],
  },
  {
    version: '1.32.0', date: '2026-12-22', title: "Watchtivo has its own logo",
    intro: "The welcome screen now shows the new Watchtivo logo.",
    added: [
      { title: "Logo on the welcome screen", text: "Open the app without a playlist and you see the handwritten Watchtivo logo above the button to add a playlist. It takes the place of the name in plain letters. If you already have a playlist, you skip this screen and nothing changes for you." },
    ],
  },
  {
    version: '1.30.2', date: '2026-12-22', title: "Three scores",
    intro: "The slide and the information pages are a little calmer.",
    improved: [
      { title: "At most three scores", text: "The large slide on Films and Series, and the information page of a film or series, now show three scores instead of four: IMDb, TMDB and Rotten Tomatoes. If one is missing, the audience score, Metacritic, Letterboxd or Trakt takes its place." },
    ],
  },
  {
    version: '1.30.1', date: '2026-12-22', title: "Apple player removed as a choice",
    intro: "Apple's player cannot open many common file types, so you can no longer choose it.",
    improved: [
      { title: "Two players to choose from", text: "In Settings, Player, and in the player's own menu, only AetherEngine and KSPlayer are left. They work in Watchtivo's own app, which will no longer use Apple's player at all. If you had chosen Apple, your choice is now Automatic." },
      { title: "While you test in Expo Go", text: "The two other players cannot run in Expo Go. There, Watchtivo still uses Apple's player in the background, because otherwise nothing would play. If a file cannot be opened, the message now explains this." },
    ],
  },
  {
    version: '1.30.0', date: '2026-12-22', title: "The app is now called Watchtivo",
    intro: "The app has a new name. Everything else stays the same.",
    improved: [
      { title: "New name everywhere", text: "You see Watchtivo on the welcome screen, in Settings, in messages and in this list of versions. Your playlists, profiles, favourites, watch progress, downloads and settings are kept, so you do not have to set anything up again." },
    ],
  },
  {
    version: '1.29.0', date: '2026-12-22', title: "Small player for films and series",
    intro: "You can now keep watching a film or episode in a small window while you look around in the app.",
    added: [
      { title: "Keep watching in the corner", text: "Tap the new button next to the cross in the player to make a film or episode small, as you already could with live tv. Drag the window to move it, tap it to make it large again, or tap the cross to stop. Watchtivo remembers where you were. The window stays inside the app: it does not continue when you leave Watchtivo." },
    ],
    improved: [
      { title: "Scores on one line", text: "The slide and the information page now show at most four scores, next to each other. IMDb, TMDB, Rotten Tomatoes and the audience score come first. If one is missing, Metacritic, Letterboxd or Trakt takes its place." },
    ],
    fixed: [
      { title: "Removed favourites stayed on MDBList", text: "Watchtivo could be given an old copy of your MDBList watchlist right after adding something. It then did not know the title was there, so removing the heart did not remove it from MDBList. Watchtivo now always asks for the latest list, remembers what it sent, and tries again until the title is really gone." },
    ],
  },
  {
    version: '1.28.0', date: '2026-12-22', title: "Continue watching anywhere with MDBList",
    intro: "Watchtivo now also keeps your watch progress and what you have watched in sync with MDBList.",
    added: [
      { title: "Watch progress", text: "A short while after you stop watching, Watchtivo sends to MDBList how far you are. If you watched further in another app that is linked to MDBList, you continue from there in Watchtivo. The last time you watched counts. Remove a title from Continue watching and it also disappears there." },
      { title: "Watched", text: "What you finish in Watchtivo is marked as watched on MDBList, and films and episodes that are watched there get the check mark here. Nothing is ever unmarked. With many series this happens in steps, so it can take a few times before everything is there." },
    ],
    improved: [
      { title: "New MDBList page", text: "Settings, Watch status, MDBList has a new design. At the top you see your account, when it was last updated, and a button to update right away. Below it, Favourites, Watch progress and Watched each have their own switch. If you already synced your favourites, the two new ones are on as well." },
    ],
  },
  {
    version: '1.27.1', date: '2026-12-22', title: "Tidier MDBList page",
    intro: "The MDBList page only shows what you need.",
    improved: [
      { title: "Daily usage removed", text: "The line with how much of your daily limit was used is gone from Settings, Watch status, MDBList. If the limit is ever reached, you still see a message there." },
    ],
  },
  {
    version: '1.27.0', date: '2026-12-22', title: "Your favourites, in sync with MDBList",
    intro: "Films and series you mark with a heart are now kept the same in Watchtivo and in your watchlist on MDBList.",
    added: [
      { title: "Favourites in both directions", text: "Go to Settings, Watch status, MDBList. When you link MDBList, your favourite films and series are added to your watchlist there, and what is already on that watchlist gets a heart in Watchtivo. Remove something in one place and it disappears in the other. Watchtivo does this when you open the app and shortly after you tap a heart, and you can start it yourself. Films and series that are not in your playlist are counted but not shown. With more than one profile, each profile has its own switch." },
    ],
    improved: [
      { title: "All scores on the slide", text: "The large slide on Films and Series now shows the same scores as the information page, including Metacritic, and Letterboxd and Trakt if you have linked MDBList." },
      { title: "Download button matches the heart", text: "The arrow on the download button now has the same thin, rounded lines and size as the heart next to it." },
      { title: "One option less", text: "Sorting categories is gone from the sorting options for films and series in Settings, Content. The categories follow the order you set in Edit content." },
    ],
  },
  {
    version: '1.26.0', date: '2026-12-22', title: "Choose sources your way, more scores",
    intro: "You decide whether Play starts right away or shows all sources first, and leaving the player should no longer leave you on a screen you cannot get out of.",
    added: [
      { title: "Automatic or manual", text: "Go to Settings, Player and tap Bronkeuze (source choice). With Automatisch, Play starts right away with the first source. With Handmatig you see the sources page first. Below it you choose the order: as on the server, by quality or by file size. Both ways follow that order, and the first source is shown large at the top. With Automatisch, starting can take a moment longer because Watchtivo checks quality or size first." },
      { title: "Dolby Atmos and 7.1", text: "On the sources page, Dolby Atmos and 7.1 or 5.1 sound now have their own icon, so you see them right away. Watchtivo recognises Atmos when the file or your playlist mentions it." },
      { title: "More scores", text: "The information page of a film or series now also shows the Metacritic score. If you have linked MDBList, you also see Letterboxd and Trakt. A title only shows the scores that exist for it." },
      { title: "Fold categories", text: "In the menu on the left of Films and Series, tap Categorieën or the name of a playlist to fold its list in or out. Watchtivo remembers your choice." },
    ],
    improved: [
      { title: "New download button", text: "The download button on the information page has a new icon: a thin arrow with a line below it. While downloading you still see the ring with the percentage, and a check mark when it is ready." },
      { title: "Stop a download with one tap", text: "On the Downloads page, the cross next to a download now stops it right away, without asking first." },
      { title: "Fewer options", text: "Showing all versions directly and sorting by name are gone from Settings, Player. The sources page now always shows every source." },
    ],
    fixed: [
      { title: "Stuck after leaving the player", text: "After closing a channel, film or series, an empty screen could stay on top of the app. The player now opens as a normal page, and turns upright first before it closes." },
      { title: "Versions shown as separate films", text: "Versions with sound details in their name, such as TrueHD 7.1 or DD5.1, could appear as separate films. They are now together as sources of the same film." },
      { title: "Missing scores", text: "If one of the score services did not answer, Watchtivo remembered the incomplete result for days. It now tries again, and asks a second service only when a score is missing." },
    ],
  },
  {
    version: '1.25.0', date: '2026-12-22', title: "Four new settings pages",
    intro: "Edit content, Downloads, Notifications and MDBList have a completely new design.",
    added: [
      { title: "Linking MDBList step by step", text: "Go to Settings, Watch status, MDBList. Open the website with one tap, copy your key and paste it into Watchtivo. Watchtivo checks the key first, so you know right away whether it works. After that the page shows which account is linked and how much of your daily limit is used, and you can unlink it there too. MDBList adds extra scores, such as the audience score." },
      { title: "See what is planned", text: "Settings, Notifications now shows every reminder and every expected episode, with the day and time. Tap the cross next to a reminder to remove it. Expected episodes appear a little while after you open the app." },
    ],
    improved: [
      { title: "Edit content", text: "Visible and hidden folders are now in two separate lists. Tap the red minus to hide a folder and the green plus to show it again. Drag the handle on the right to change the order, and tap a name to rename the folder. Leave the name empty to get the name from your playlist back. Search is behind the magnifying glass at the top." },
      { title: "Downloads", text: "The film or episode that is being downloaded is shown large at the top, with the percentage and the size. Below it you find what is waiting, what did not work and what is ready to watch. Episodes of the same series are together: tap the series to see them. Tap Edit to remove downloads." },
    ],
  },
  {
    version: '1.24.2', date: '2026-12-22', title: "Calmer settings pages",
    intro: "Three explanatory texts are gone from Settings, so the pages are shorter and easier to read.",
    improved: [
      { title: "Less text", text: "The notes at the bottom of Subtitles, below the sorting options for films and series in Content, and below Forced subtitles in Player have been removed. The settings themselves work the same as before." },
    ],
  },
  {
    version: '1.24.1', date: '2026-12-22', title: "Your sorting, everywhere",
    intro: "The order you choose in Settings, Content is now used in every row, folder and list, for live tv, films and series.",
    improved: [
      { title: "New titles in every genre", text: "Watchtivo looks up the genre of the newest titles in your playlist, so they also show up in rows such as Action and Drama. This happens quietly after you open Films or Series, so the first time it can take a moment before a row is complete." },
      { title: "New versions count as new", text: "When your playlist adds another version of a film you already had, for example in 4K, the film moves back to the front of Recently added." },
    ],
    fixed: [
      { title: "Genres and streaming services ignored your sorting", text: "Rows such as Action and Netflix always showed the most popular titles first, whatever you had chosen. They now follow Settings, Content: recently added, name, year, rating or playlist order. The full list behind a row and the genres and studios in Search do the same. Trending and Continue watching keep their own order." },
      { title: "Previous and next channel in the wrong order", text: "The player always used the order of the playlist. Previous and next now follow the list you started from, in the order you see there, including your favourites." },
      { title: "Favourite films and series", text: "The Favourites folder on the page with all films or series did not follow the order chosen for favourites. Now it does." },
    ],
  },
  {
    version: '1.24.0', date: '2026-12-22', title: "More details in Choose source",
    intro: "See which languages and subtitles a version has before you start it.",
    added: [
      { title: "Details per source", text: "Tap another source in Choose source and it folds open. For the best source, tap the i next to Play. You see the spoken languages, subtitles, picture format, frames per second, bit rate and duration. Watchtivo reads this from the file itself, so it can take a moment, and what is not in the file is left out. Subtitles that are part of the picture itself cannot be recognised." },
    ],
    improved: [
      { title: "Starting another source", text: "Tapping another source no longer starts it right away. It opens the details first, with its own play button below, so you do not start the wrong version by accident." },
    ],
  },
  {
    version: '1.23.1', date: '2026-12-22', title: "Films, series and channels in the right place",
    intro: "Folders are sorted into films, series and live tv more reliably, and channels no longer go missing from their folders.",
    improved: [
      { title: "One option less", text: "Episode information is gone from Settings, Appearance. Watchtivo always uses the best information available." },
    ],
    fixed: [
      { title: "Series between films, and the other way round", text: "With playlists in M3U format, a series without a season and episode number in its name ended up under Films, together with its folder. A film with such a number ended up under Series. Watchtivo now looks at the address and at the rest of the folder, so each folder appears on the right page." },
      { title: "Missing channels", text: "A channel that your provider puts in more than one folder was only shown in the first one, which could make folders disappear. It now appears in all of them. Folders whose name consists only of symbols are no longer merged." },
      { title: "Incomplete refresh", text: "If a busy server did not send back a complete list, that part of your playlist could be empty afterwards. Watchtivo now tries again, and keeps what you already had if it still does not work." },
    ],
  },
  {
    version: '1.23.0', date: '2026-12-22', title: "IMDb and Rotten Tomatoes on posters",
    intro: "Choose which score you want to see on the posters.",
    added: [
      { title: "More scores", text: "In Settings, Appearance, Poster view, Score you can now also choose IMDb or Rotten Tomatoes, next to TMDB. The score appears at the top right of a poster once that poster is on your screen, and Watchtivo remembers it, so it is there right away next time. Not every title has a score, and only a limited number of new scores can be fetched per day." },
    ],
  },
  {
    version: '1.22.1', date: '2026-12-22', title: "Cleaner theme page",
    intro: "A small tidy-up in Settings.",
    improved: [
      { title: "Theme name only", text: "In Settings, Appearance, Colour theme you now only see the name of the theme, without a description below it." },
    ],
  },
  {
    version: '1.22.0', date: '2026-12-22', title: "Choose source, now with real quality",
    intro: "The Choose source page shows only what matters: the title and clear icons for picture, sound and size.",
    added: [
      { title: "Quality from the file itself", text: "If your provider does not say what the quality is, Watchtivo now reads it from the start of the file. The resolution, HDR, sound and size can appear a moment later, one source at a time. If it cannot be read, that icon is left out." },
    ],
    improved: [
      { title: "Only the title and icons", text: "Folder names, language codes and the playlist name are gone from Choose source. Every version shows the title of the film or episode with the same style of icons, and the other sources have their resolution in front." },
    ],
    fixed: [
      { title: "Widescreen films rated too low", text: "Films in extra wide format were sometimes shown as 720p or 1080p, while they were really Full HD or 4K. Watchtivo now also looks at the width of the picture." },
    ],
  },
  {
    version: '1.21.1', date: '2026-12-22', title: "Loading icon in the right place",
    intro: "A small correction on the Content page in Settings.",
    fixed: [
      { title: "Loading icon when refreshing", text: "If you tapped Refresh content or Refresh EPG in Settings, Content, the loading icon appeared next to both. You now only see it next to the one that is really being refreshed." },
    ],
  },
  {
    version: '1.21.0', date: '2026-12-22', title: "A new page for choosing a source",
    intro: "If a film or episode is available more than once in your playlists, picking the right version is now quicker.",
    improved: [
      { title: "Best source on top", text: "Choose source now shows the version with the highest quality in a large card, with the picture of the film, the quality, sound, language and size. One tap on Play and it starts." },
      { title: "Other sources below", text: "All other versions are listed underneath, with the quality in front of each one so you can compare them at a glance. They follow the order you set in Settings, Player. What your provider does not tell us is simply left out." },
    ],
  },
  {
    version: '1.20.4', date: '2026-12-22', title: "Safer Connections page",
    intro: "One button less, so you cannot remove all your playlists by accident.",
    improved: [
      { title: "Remove everything is gone", text: "The button that removed all accounts at once has disappeared from Settings, Connections. To remove a playlist, open it and choose the remove button at the bottom." },
    ],
  },
  {
    version: '1.20.3', date: '2026-12-22', title: "Fewer choices, every channel visible",
    intro: "Two tv guide options have been removed from Settings, and clearing the cache now stands out.",
    improved: [
      { title: "Channels without a tv guide", text: "All channels are now always shown, in their normal place, also when there is no programme information for them. The option for this in Settings, Content is gone, and so is shifting the tv guide by hours." },
      { title: "Clear cache in red", text: "In Settings, Storage, the Clear cache button is now red, so you can see that it deletes something." },
    ],
  },
  {
    version: '1.20.2', date: '2026-12-22', title: "Tidier rows in Settings",
    intro: "A tiny correction to how rows in Settings line up.",
    improved: [
      { title: "Text closer to the edge", text: "Texts on the right, such as Not linked in Watch status, now sit closer to the edge, together with the arrow. This applies to all rows in Settings." },
      { title: "Less text under Downloads", text: "The explanation on the empty Downloads page in Settings is gone." },
    ],
  },
  {
    version: '1.20.1', date: '2026-12-22', title: "Watched checkmarks that make sense",
    intro: "The watched checkmark is now simply part of Watchtivo, and it follows what you do.",
    improved: [
      { title: "Checkmark always on", text: "Everything you finish gets a checkmark on its poster. The switch for this in Settings, Appearance is gone, because it no longer needs one." },
      { title: "Watch again", text: "Start something again that you already finished and its checkmark disappears, until you have watched it to the end once more." },
      { title: "Checkmark for a whole series", text: "Once you have watched every episode of a series, the series itself gets a checkmark too. Watch again then starts at the first episode; before, it opened the last one." },
      { title: "Trakt icon", text: "The logo now sits in the middle of its white circle." },
    ],
  },
  {
    version: '1.20.0', date: '2026-12-22', title: "A warm welcome and a livelier download button",
    intro: "Watchtivo greets you when you choose your profile, and the download button moves while it works.",
    added: [
      { title: "Welcome back", text: "Choose your profile on Who's watching? and Watchtivo greets you by name while everything is getting ready. A brand new profile sees Welcome instead." },
    ],
    improved: [
      { title: "Moving download button", text: "Tap the download icon and it turns into a ring that spins and fills up, with the percentage in the middle. If your provider does not say how big the file is, you see the number of MB instead." },
      { title: "Progress for series", text: "On the page of a series the download button now also shows the progress of the episode that is being downloaded. Tap it to see all episodes." },
    ],
  },
  {
    version: '1.19.1', date: '2026-12-22', title: "Neater posters, icons and downloads",
    intro: "A round of small corrections to posters, the download button and Settings.",
    improved: [
      { title: "Percentage in the download button", text: "While something is downloading, the button now shows how many percent is done, inside the ring that fills up." },
      { title: "White service icons", text: "Trakt, MDBList and Simkl in Settings, Watch status now have matching round white icons." },
      { title: "White star for scores", text: "If you show scores on posters, the star is now white instead of yellow." },
      { title: "Less text in Settings", text: "Explanations you did not need are gone from Edit overview, from the episode options under Player and from the channel logo option." },
    ],
    fixed: [
      { title: "Heart on trending posters", text: "The heart of a favourite stood above the trending number and pushed it down. It now sits below the number, for films and series." },
      { title: "Icon in the download button", text: "The icon in the download button was not exactly in the middle. It is now." },
    ],
  },
  {
    version: '1.19.0', date: '2026-12-22', title: "Downloads and tidier settings",
    intro: "Films and episodes now have their own download button, every playlist decides for itself when it refreshes, and Settings has been cleaned up.",
    added: [
      { title: "Download button", text: "On the page of a film or series there is now a download icon next to the heart. For a film it starts right away, and the ring around the icon shows how far it is. For a series Watchtivo first asks which episode you want. Tap the icon again to stop or remove a download. You find everything back in Settings, Downloads." },
      { title: "Downloads wait for each other", text: "Choose several episodes and they are downloaded one after the other, because most providers allow only one connection at a time." },
      { title: "Refresh the tv guide per playlist", text: "In Settings, Connections, open an account to choose separately how often the playlist and how often the tv guide (EPG) refresh by themselves." },
    ],
    improved: [
      { title: "Refreshing content and tv guide are separate", text: "In Settings, Content, Refresh content now only updates your films, series and channels, so it finishes sooner. The tv guide has its own button below it." },
      { title: "Player buttons", text: "The buttons for subtitles, sound, episodes, more options and full screen have new icons, for live tv as well as films and series." },
      { title: "Shorter menu in the player", text: "Restart stream, Download and Speed are gone from the three dots menu, so you find what you need faster." },
      { title: "Rewinding live tv", text: "You can go back to the moment you opened the channel, up to the maximum you set in Settings, Player. The button is dimmed when there is nothing to go back to. How far you can really go back in Expo Go depends on your provider." },
      { title: "Tidier settings", text: "Options you did not need have been removed from Content, Storage, Player, Subtitles, Watch status, Appearance and Notifications. Trakt, MDBList and Simkl now show their own icons." },
    ],
  },
  {
    version: '1.18.1', date: '2026-12-22', title: "Calmer screen for new profiles",
    intro: "A small update to the screen you see when a new profile has no playlist yet, and a clearer answer from the Chromecast button.",
    improved: [
      { title: "Screen for a new profile", text: "The profile picture and name at the top right have been removed, so all attention goes to adding a playlist. Do this later still takes you back to Who's watching?" },
      { title: "Chromecast button in the player", text: "The controls for watching on a tv are ready, but Expo Go does not allow Chromecast. The button now tells you that it only works in Watchtivo's own app." },
    ],
  },
  {
    version: '1.18.0', date: '2026-12-22', title: "All settings and skip intro",
    intro: "Settings has grown from a few choices to a complete set, series can skip their intro, and Watchtivo welcomes you with a wall of film posters.",
    added: [
      { title: "Skip intro", text: "During the intro of an episode a Skip intro button appears. In Settings, Player you can also let Watchtivo skip it by itself. The times come from TheIntroDB, a public list kept by viewers, so not every episode is covered." },
      { title: "Next episode", text: "Near the end of an episode a Next episode button appears, and the next one starts by itself when the episode is over. You decide in Settings, Player whether and when this happens." },
      { title: "Player settings", text: "Choose your player, the language for sound and subtitles, how many seconds you skip forward and back, how far back you can go in live tv, and the order of the buttons in the player by dragging them." },
      { title: "Your own subtitle style", text: "Settings, Subtitles lets you choose the font, size, colour, background, outline and position, with a live example at the top. This applies to online subtitles for now; subtitles inside a stream follow the settings of your iPhone." },
      { title: "Online subtitles", text: "Enter your own free key from OpenSubtitles in Settings, Subtitles. While watching a film or episode, tap the subtitle button and choose Search online." },
      { title: "Downloads", text: "Keep a film or episode on your iPhone. Choose Download in the menu with the three dots on the page of a film, or in the player. You will find everything in Settings, Downloads. Keep Watchtivo open while it downloads." },
      { title: "Arrange the tab bar", text: "In Settings, Appearance you can drag the tabs into your own order, remove them, or add Home and Search. You also choose which page the app opens on." },
      { title: "Appearance", text: "Pick a colour theme, the language of titles and descriptions, 12 or 24 hour time, scores on posters, and how live tv looks." },
      { title: "Content and sorting", text: "Shift the tv guide by a number of hours, choose how channels, titles and folders are sorted, hide channels without a guide, hide anime or adult folders, and collect all 24/7 channels in one folder." },
      { title: "Storage", text: "See how much space Watchtivo uses and clear temporary files with one tap." },
      { title: "Notifications for new episodes", text: "Turn on Expected episodes in Settings, Notifications to get a message on the day a new episode of a series you follow comes out." },
      { title: "Favourite channels", text: "Press and hold a channel to add it to your favourites. They get their own row at the top of Live." },
      { title: "New welcome screen", text: "The first time you open Watchtivo you see a slanted wall of film and series posters that slowly moves down. A new profile without a playlist gets its own version, and Do this later takes you back to Who's watching?" },
    ],
    improved: [
      { title: "Background when choosing a profile", text: "The animation now keeps the soft picture background of the other pages instead of turning dark." },
    ],
    fixed: [
      { title: "Same background on every page", text: "Live and Settings kept showing one old background because it was only updated by the Home tab, which is not in the tab bar. The background now follows the slideshow of the page you visited last." },
    ],
  },
  {
    version: '1.17.1', date: '2026-12-22', title: "Smoother profile animation",
    intro: "Choosing a profile now runs smoothly from start to finish.",
    fixed: [
      { title: "Stutter when choosing a profile", text: "The animation could stutter because the app was loading your films, series and channels at the same moment. The animation now finishes first, Watchtivo then loads quietly behind it, and only moves on once everything is ready." },
    ],
  },
  {
    version: '1.17.0', date: '2026-12-22', title: "Movie characters and smoother motion",
    intro: "The profile pictures are now all about movies, and the app moves more smoothly everywhere.",
    added: [
      { title: "Movie characters for your profile", text: "The older people have been replaced by 16 characters you know from the big screen, such as a dragon, a vampire, a pirate, a witch, a knight, a werewolf and an alien. The two older superheroes have made way for new heroes too. You choose a character when you create or edit a profile." },
      { title: "Animation when you choose a profile", text: "Tap a profile on Who's watching? and the picture glides to the middle of the screen, lights up and takes you into the app." },
    ],
    improved: [
      { title: "Movement throughout the app", text: "Posters, tiles and buttons gently give way when you touch them, rows and settings slide into view, menus open from the button you tapped and the heart jumps when you add a favourite. If Reduce Motion is on in the iPhone settings, everything stays calm." },
      { title: "Icons in the profile menu", text: "Press and hold a profile on Who's watching? to see Edit, Log in automatically and Delete, now each with its own icon." },
      { title: "Search always starts with something to see", text: "The genres, studios and trending titles stay visible when you tap the search field, until you start typing." },
    ],
    fixed: [
      { title: "Empty screen after closing a search", text: "If you had searched for something and tapped the cross next to the search field, the screen stayed empty. You now go straight back to the start of the search page with the genres and studios." },
    ],
  },
  {
    version: '1.16.0', date: '2026-12-22', title: "New 3D avatars",
    intro: "All profile pictures have been replaced by a new set of 28 characters in the style of an animated film, each designed especially for Watchtivo.",
    added: [
      { title: "Young and old", text: "Choose from 16 people of all ages, from children to grandparents, with their own hairstyles, glasses and clothes. You will find them when you create or edit a profile." },
      { title: "Superheroes", text: "There are 12 heroes to choose from, including a masked grandpa, a hero with hair of fire, an astronaut and a friendly robot." },
    ],
    improved: [
      { title: "Existing profiles are updated too", text: "If your profile already used an avatar, it now shows a character from the new set. Edit the profile to choose another one. Your own photos stay as they are." },
      { title: "One place for your own photo", text: "The extra photo button between the avatars has been removed. Tap the camera at the top of the page to use a photo of your own." },
    ],
  },
  {
    version: '1.15.0', date: '2026-12-22', title: "TV guide per channel, with reminders",
    intro: "While watching live TV you can now look up everything your channel broadcasts, day by day, and get a reminder before a programme starts.",
    added: [
      { title: "The full guide of your channel", text: "Open the three dots during live TV and choose “TV-gids”. You see what is on now and everything that follows. Use the buttons at the top to look at another day. How many days you can see depends on the TV guide of your provider." },
      { title: "Read what a programme is about", text: "Tap a programme to open its description. For the programme that is on now, “Nu kijken” takes you back to the live picture." },
      { title: "Reminders", text: "Tap “Herinnering” to get a notification five minutes before a programme starts. Tap it again to cancel. Has the programme already started? Then you are reminded the next time it is on. Watchtivo asks for permission to send notifications the first time." },
    ],
    improved: [
      { title: "Smoother folder menu", text: "The panel behind the three lines on Films and Series now slides open without stuttering." },
      { title: "Shorter folder menu", text: "“Overzicht” has been removed from the panel. Close the panel to return to the overview." },
      { title: "No hearts in your favourites", text: "Posters in your list of favourites no longer show a heart, because everything there is already a favourite." },
      { title: "Simpler profile pictures", text: "When you create or edit a profile, you choose an avatar or a photo of your own. The coloured circles are gone. A new profile starts with an avatar that nobody else is using." },
    ],
  },
  {
    version: '1.14.0', date: '2026-12-22', title: "All your playlist folders",
    intro: "Every folder in your playlist is now within reach on Films and Series, and one new page lets you decide which folders you see, what they are called and in which order they appear.",
    added: [
      { title: "Folder menu on Films and Series", text: "Tap the three lines at the top left to open a panel with “Overzicht”, all films or series, “Verder Kijken”, “Trending” and “Favorieten”. Below that you will find every folder from your playlist. Tap a folder to see its titles and sort them by date added, name or rating." },
      { title: "Edit your content in one place", text: "Go to “Instellingen”, “Inhoud” and then “Inhoud bewerken”. There are three tabs: “Live tv”, “Films” and “Series”. Tap a folder to show or hide it, or use “Alles tonen” and “Alles verbergen” to change them all at once." },
      { title: "Rename and rearrange", text: "On the same page, tap the pencil to give a folder another name and drag the lines to move it. A red arrow appears next to a renamed folder; tap it to bring back the name from your playlist." },
      { title: "Find a folder quickly", text: "Use the search field on “Inhoud bewerken” if your playlist has many folders. “Alles tonen” and “Alles verbergen” then apply only to the folders you found." },
      { title: "Edit from the folder menu", text: "Press and hold a folder in the new menu to rename, move, hide or restore it, just like on the Live page." },
    ],
    improved: [
      { title: "Hidden really means hidden", text: "Films and series that are only in hidden folders no longer appear anywhere in the app, including search, trending and the rows on Films and Series. Show the folder again to bring them back." },
    ],
  },
  {
    version: '1.13.0', date: '2026-12-22', title: "A new video player",
    intro: "Watchtivo now has its own player, with one for films and series and one for live TV. The app also opens faster, because it shows what you saw last time while new content is being downloaded.",
    added: [
      { title: "A new look for films and series", text: "Large buttons to play, pause and skip 10 seconds, with the title and a timeline below. Drag along the timeline to jump to another moment. The controls disappear after a few seconds; tap the picture to bring them back." },
      { title: "A player made for live TV", text: "See the channel, the current programme with a short description, how far along it is and what is on next. Go to the previous or next channel in the folder, or skip back 15 seconds if your provider supports it." },
      { title: "Keep watching in a small window", text: "Tap the button at the top left while watching live TV to shrink the picture. The channel keeps playing while you use the rest of the app. Drag the window to move it, tap it to make it large again, or close it with the cross." },
      { title: "TV guide while you watch", text: "Open the three dots during live TV and choose “TV-gids”. Tap another channel to switch to it straight away." },
      { title: "Choose an episode from the player", text: "While watching a series, tap the episodes button to pick another episode or season. You do not have to leave the player first." },
      { title: "More options", text: "Behind the three dots you can restart the stream, look up stream details, switch to another version of the same title or channel, set a sleep timer, choose how much is loaded ahead and change the picture size. For films and series you can also change the playback speed." },
      { title: "Lock the controls", text: "Tap the padlock to prevent accidental taps. Tap the picture and then “Ontgrendelen” to use the controls again." },
      { title: "Full screen", text: "Turn your phone, or tap the arrows at the bottom right, to watch in landscape." },
    ],
    improved: [
      { title: "Faster start", text: "Films, series and the TV guide from your last visit appear as soon as the app opens. New content is downloaded in the background and replaces the old content when it is ready." },
      { title: "Red heart for favourites", text: "On the page of a film or series, the heart turns red once you have added it to your favourites." },
      { title: "Smaller menus", text: "All pop-up menus in the app are more compact, so they cover less of the screen." },
    ],
    fixed: [
      { title: "Empty pages at startup", text: "Films and Series could stay empty until the playlist had been downloaded again, because your phone may clear temporary storage. Your content is now kept in a safer place, so it is still there the next time you open the app." },
    ],
  },
  {
    version: '1.12.5', date: '2026-12-22', title: "A smaller view menu",
    intro: "The menu for choosing how channels are shown took up more of the screen than it needed to.",
    improved: [
      { title: "More room for your channels", text: "The menu at the top right of a Live folder, with “Lijst”, “Grid” and “TV-gids”, is now narrower and lower. It covers less of the channels behind it and works the same as before." },
    ],
  },
  {
    version: '1.12.4', date: '2026-12-22', title: "Back to all folders with one tap",
    intro: "Tapping the folder name at the top of a Live folder used to open a menu with other folders. It now takes you straight back to the overview.",
    improved: [
      { title: "Tap the name to go back", text: "Open a folder on the Live page and tap its name at the top to return to the list with all your folders. This works in “Lijst”, “Grid” and “TV-gids”, and also in “Recent Bekeken” and “Recent Toegevoegd”. The back button at the top left still does the same." },
    ],
  },
  {
    version: '1.12.3', date: '2026-12-22', title: "Moving folders in place",
    intro: "Rearranging the folders on the Live page now happens right in the list you already know, instead of in a layout that looked different.",
    improved: [
      { title: "Drag folders in the same list", text: "Press and hold a folder and choose “Verplaatsen”. Everything stays where it is and three small lines appear behind each folder. Drag a folder by those lines to move it, then tap “Gereed” at the top right." },
      { title: "Your place in the list is kept", text: "With a long list of folders, you no longer jump back to the top when you start or finish moving." },
      { title: "“Map herstellen” stands out", text: "This option, which brings back the original folder name from your playlist, is now shown in red together with its icon." },
    ],
  },
  {
    version: '1.12.2', date: '2026-12-22', title: "Cleaner channel logos",
    intro: "Channel logos on the Live page were placed on a light box, which made them look like an icon inside another icon. You now see only the logo itself.",
    improved: [
      { title: "Just the logo", text: "The light box behind channel logos has been removed in “Lijst”, “Grid” and “TV-gids”, and in the channel search on the Live page." },
      { title: "Larger logos", text: "Without the box there is more room, so logos are shown a little larger and are easier to recognise. A channel without a logo shows its name instead." },
    ],
  },
  {
    version: '1.12.1', date: '2026-12-22', title: "A calmer version page",
    intro: "The version history was too busy to read comfortably. It now has a simpler layout that puts the text first.",
    improved: [
      { title: "One clear list", text: "The large coloured icons on the left are gone. You now see the version number and its date, with all versions together in one list." },
      { title: "Easier to read", text: "Open a version to see its title and a short summary first, followed by everything that is new, improved or fixed." },
    ],
  },
  {
    version: '1.12.0', date: '2026-12-22', title: "A brand-new Live page",
    intro: "Live TV has been rebuilt from the ground up. Browse the folders of your playlist, choose how you want to see your channels and arrange everything the way you like.",
    added: [
      { title: "Folders from your playlist", text: "The Live page now shows the name of your playlist with all its folders below it. Tap a folder to see its channels. With more than one playlist, each playlist has its own heading." },
      { title: "Recently watched and recently added", text: "“Recent Bekeken” keeps the last 50 channels you opened, so you can quickly go back to them. “Recent Toegevoegd” shows the newest channels in your playlist. Both are always at the top of the page." },
      { title: "Three ways to view your channels", text: "Use the button at the top right of a folder to switch between “Lijst”, “Grid” and “TV-gids”. List and grid show what is on now and how far along it is. Watchtivo remembers your choice for every folder." },
      { title: "A full TV guide", text: "Scroll sideways to see what was on earlier and what is coming up, and up or down to move through the channels. Everything that has already been broadcast is shown in the colour of the channel logo. Tap a row to start watching that channel." },
      { title: "Edit your folders", text: "Press and hold a folder to open “Bewerken”. You can rename it, drag it to another place, hide it, or use “Map herstellen” to bring back the original name from your playlist. Every profile has its own folder setup." },
      { title: "Bring back hidden folders", text: "Press and hold any folder and choose “Verplaatsen”. Hidden folders are listed at the bottom, with a “Tonen” button next to each one." },
      { title: "Search for channels only", text: "The search button on the Live page looks through your channels and leaves films and series out. Channels in hidden folders are not shown, and this also applies to the main search page." },
      { title: "Switch folders quickly", text: "In the list or grid view, tap the folder name at the top to jump straight to another folder." },
    ],
    improved: [
      { title: "A longer TV guide", text: "The guide now covers the next 18 hours instead of 12, and also keeps the past two hours." },
      { title: "Clearing your history", text: "Clearing your watch history in “Instellingen” now also clears “Recent Bekeken”." },
    ],
  },
  {
    version: '1.11.0', date: '2026-12-22', title: "Version history, redesigned",
    intro: "Release notes now live on a single page. Tap a version to expand it and read exactly what changed, without leaving the list.",
    added: [
      { title: "Expandable versions", text: "Every version has its own card that opens and closes with a tap. The latest version is already open when you arrive, and only one version is open at a time to keep the page easy to scan." },
    ],
    improved: [
      { title: "Clearer release notes", text: "All notes have been rewritten in English. Each change now explains what is different, where to find it and why it matters." },
      { title: "Simpler About page", text: "The link to the source code and the text below it have been removed." },
    ],
  },
  {
    version: '1.10.1', date: '2026-12-22', title: "More detailed release notes",
    intro: "A small update that gives every version a proper description.",
    improved: [
      { title: "An introduction for every version", text: "Each version starts with a short summary, followed by a heading and an explanation for every change." },
    ],
  },
  {
    version: '1.10.0', date: '2026-12-22', title: "Clear error messages",
    intro: "When a refresh failed, Watchtivo only said that it had failed. It now tells you what went wrong and offers the right next step.",
    added: [
      { title: "Know what went wrong", text: "Watchtivo recognises a missing internet connection, incorrect login details, an expired subscription, an empty playlist, a link that does not work and an outage at your provider. Each has its own message." },
      { title: "Try again", text: "Tap “Opnieuw” to refresh only the playlist that failed. Playlists that were already refreshed are left alone, and your existing content stays available." },
      { title: "Go straight to the account", text: "If your login details are wrong or your subscription has expired, “Bekijk” opens the settings of that account." },
      { title: "Swipe to dismiss", text: "Swipe a message sideways or down to close it. Messages without a button disappear after five seconds." },
      { title: "TV guide warnings", text: "You are now told when a playlist was refreshed but its TV guide could not be downloaded." },
    ],
    improved: [
      { title: "Less waiting during an outage", text: "If a provider does not respond, Watchtivo no longer tries to download the TV guide for that playlist as well." },
    ],
  },
  {
    version: '1.9.1', date: '2026-12-22', title: "Status bar position",
    intro: "A small visual adjustment to the bar that shows refresh progress.",
    improved: [
      { title: "Closer to the menu", text: "The bar sits slightly lower, so it covers less of the page behind it." },
    ],
  },
  {
    version: '1.9.0', date: '2026-12-22', title: "Version history",
    intro: "See how Watchtivo has changed over time, from inside the app.",
    added: [
      { title: "Release notes in the app", text: "Open Instellingen → Over → Versie to see every version, with the newest at the top. Changes are grouped into new features, improvements and fixes." },
    ],
    improved: [
      { title: "More compact status bar", text: "The refresh bar is now only as wide as its text and is centred on the screen, instead of filling the full width." },
    ],
  },
  {
    version: '1.8.1', date: '2026-12-22', title: "Animated status bar",
    intro: "The refresh bar now moves in and out of view instead of appearing abruptly.",
    improved: [
      { title: "Slides into view", text: "When you open the app the page appears first. The bar then rises from behind the menu." },
      { title: "Slides away when finished", text: "Once the refresh is complete, the bar moves down and fades out." },
    ],
  },
  {
    version: '1.8.0', date: '2026-12-22', title: "A simpler menu",
    intro: "The menu has fewer tabs, and the app waits until you have picked a profile before it starts downloading.",
    improved: [
      { title: "Home tab removed", text: "Watchtivo now opens on Films. Films and Series each have their own slideshow, their own rows and their own “Bewerken” button for choosing those rows." },
      { title: "Choose a profile first", text: "Nothing is downloaded while “Wie kijkt er?” is on screen. After you choose, only the playlists of that profile are refreshed." },
      { title: "Complete slides only", text: "The slideshow skips titles that have no artwork or no description." },
      { title: "One place for saved titles", text: "The separate save button and the “Mijn lijst” row are gone. Favourites now do that job, which also leaves room for a wider play button." },
    ],
    fixed: [
      { title: "Language tags in titles", text: "With some playlists, tags such as NL and MULTI stayed in front of the title because an unusual separator was used. These separators are now recognised." },
      { title: "Wrong video format", text: "The source list sometimes showed PNG as the video format. That was the embedded cover image, which is now ignored." },
    ],
  },
  {
    version: '1.7.0', date: '2026-12-22', title: "Choose your source",
    intro: "Playlists often contain several versions of the same film or episode. You can now compare them and decide which one to play.",
    added: [
      { title: "Source list", text: "Press play to see all available versions from your playlists. If there is only one, it starts immediately." },
      { title: "Technical details at a glance", text: "When the provider supplies it, each source shows its resolution, HDR, audio format such as Dolby Atmos, languages, video format and estimated file size." },
      { title: "Streaming service label", text: "If Watchtivo recognises a service in your playlist, such as Netflix or Disney+, its name is shown above the title." },
      { title: "Automatic selection", text: "Under Instellingen → Bronnen you can choose a source yourself every time, or let Watchtivo play the best quality or the first source. You can also change the sort order." },
      { title: "Remembers your choice", text: "When you resume a film or series, Watchtivo uses the source you picked last time. You can switch this off." },
    ],
    improved: [
      { title: "Cleaner titles", text: "Labels such as MULTI, 4K, HDR and Bioscoop are removed from titles. This also helps Watchtivo find the right artwork and information." },
      { title: "Profiles first", text: "“Wie kijkt er?” is now the first thing you see. The main page no longer flashes by beforehand." },
    ],
    fixed: [
      { title: "Missing background", text: "“Wie kijkt er?” had a plain dark background at launch. Watchtivo now remembers the last artwork and uses it there." },
    ],
  },
  {
    version: '1.6.0', date: '2026-12-22', title: "Cast pages and watched titles",
    intro: "Information pages do more, and every actor has a page of their own.",
    added: [
      { title: "Cast pages", text: "Tap a cast member to see a photo, date and place of birth, a biography and all films and series in your playlists that they appear in." },
      { title: "Mark as watched", text: "Use the three dots on an information page to mark a title as watched or unwatched. Watched titles get a tick on their poster." },
      { title: "Watch again", text: "For a title you have watched, the play button changes to “Opnieuw kijken” and starts from the beginning." },
      { title: "Choose your own background", text: "Under “Metadata aanpassen” you can pick different artwork for a film or series. It is used on the information page and in the slideshow." },
    ],
    improved: [
      { title: "Accurate titles below posters", text: "Titles below posters now come from TMDB instead of your playlist. If TMDB does not know a title, the name from your playlist is shown." },
      { title: "Tidier posters", text: "The watched tick is smaller, and the favourite heart is placed above the trending number." },
    ],
  },
  {
    version: '1.5.0', date: '2026-12-21', title: "Profiles",
    intro: "Sharing Watchtivo with others? Everyone can now have a space of their own.",
    added: [
      { title: "Separate for everyone", text: "Each profile has its own playlists, page layout, favourites, watched titles and watch progress." },
      { title: "Who is watching?", text: "Pick a profile when the app opens. Touch and hold a profile to edit it, delete it or sign in with it automatically from then on." },
      { title: "24 avatars", text: "Choose from two sets of illustrated characters, including an astronaut, a pirate and a robot. You can also use your own photo or a plain colour." },
      { title: "Reuse a playlist", text: "When you create a profile you can copy a playlist from another profile, including its login details and settings." },
      { title: "Quick switching", text: "Tap your picture in the top right corner to switch profiles." },
    ],
    improved: [
      { title: "More refresh options", text: "You can now also refresh manually, every 36 hours, or follow one general setting for all playlists." },
    ],
    fixed: [
      { title: "Status bar flash", text: "The refresh bar appeared for a moment at launch even when there was nothing to refresh." },
      { title: "Misaligned switches", text: "Switches in the settings were not lined up with their labels." },
    ],
  },
  {
    version: '1.4.1', date: '2026-12-21', title: "IMDb and Rotten Tomatoes scores",
    intro: "Get a better idea of whether something is worth watching.",
    added: [
      { title: "More ratings", text: "IMDb and Rotten Tomatoes scores appear next to the TMDB score, both in the slideshow and on information pages, when they are available." },
    ],
    improved: [
      { title: "Status bar in settings", text: "On screens without a menu, the refresh bar now sits at the very bottom." },
    ],
    fixed: [
      { title: "Search showed unavailable titles", text: "Trending titles and genres were still shown in search after films and series had been switched off." },
    ],
  },
  {
    version: '1.4.0', date: '2026-12-21', title: "Accounts and TV guide",
    intro: "All your playlists are managed in one place, each with its own settings.",
    added: [
      { title: "Account overview", text: "Under Instellingen → Verbindingen you can add Xtream and M3U playlists and see whether they are online." },
      { title: "Account details", text: "For Xtream accounts you can see the status, expiry date, number of connections and how many channels, films and series are included." },
      { title: "Choose what to show", text: "Switch live TV, films and series or the entire account on or off for each playlist." },
      { title: "Your own TV guide sources", text: "Add extra XMLTV sources, or switch off the guide that comes with your playlist. Extra sources fill in channels that are missing." },
      { title: "Refresh schedule per playlist", text: "Refresh a playlist at every launch, or every 4, 6, 8, 12 or 24 hours." },
    ],
    improved: [
      { title: "Playlists combined", text: "If you have more than one playlist, their content is shown together." },
      { title: "A menu that adapts", text: "Tabs without any content are hidden." },
      { title: "Fresh content after switching on", text: "When you switch something back on, the playlist and TV guide are downloaded again right away." },
    ],
    fixed: [
      { title: "Duplicate trending numbers", text: "Films and series were numbered separately, so every number appeared twice. The numbering now runs on." },
      { title: "Hidden titles still visible", text: "Titles that had been switched off kept appearing in rows and under “Verder kijken”." },
      { title: "Unnecessary message at launch", text: "The refresh bar appeared even when no playlist was due for a refresh." },
    ],
  },
  {
    version: '1.3.0', date: '2026-12-21', title: "Customise your pages",
    intro: "Decide for yourself which rows appear on your pages.",
    added: [
      { title: "Edit your rows", text: "Tap “Bewerken” at the bottom of a page to switch general rows, genres and streaming services on or off." },
      { title: "Rows per streaming service", text: "Add rows for services such as Netflix, Disney+ or HBO Max. They only contain titles that are in your own playlist." },
      { title: "Recent searches", text: "Your last 12 searches are kept so you can repeat them with one tap. Touch and hold a search to remove it." },
    ],
    improved: [
      { title: "Settings explained", text: "Every item in the settings has a short description." },
      { title: "Full-screen results", text: "Pages opened from search now fill the entire screen." },
      { title: "One trending row", text: "Trending films and trending series have been merged." },
    ],
    fixed: [
      { title: "Black edges on tiles", text: "Some tiles on the edit page had black borders." },
      { title: "Missing Paramount+ artwork", text: "The Paramount+ tile did not show an image." },
    ],
  },
  {
    version: '1.2.0', date: '2026-12-21', title: "Automatic refresh",
    intro: "Watchtivo keeps your playlist up to date and shows you how far along it is.",
    added: [
      { title: "Refresh at launch", text: "Your playlist is updated first, followed by the TV guide. You can keep using the content from last time while this happens." },
      { title: "Live progress", text: "A bar at the bottom shows what is being downloaded, with a percentage." },
    ],
    improved: [
      { title: "Faster search", text: "Search opens immediately and slides up from the bottom of the screen." },
    ],
    fixed: [
      { title: "TV guide got stuck", text: "Downloading a large TV guide could hang and never finish." },
    ],
  },
  {
    version: '1.1.0', date: '2026-12-21', title: "A new look",
    intro: "A complete redesign with large artwork and translucent glass.",
    added: [
      { title: "Slideshow", text: "Trending titles from your playlist, shown with their logo, scores and a description." },
      { title: "Detailed information pages", text: "Browse episodes per season, videos, cast, collections, similar titles and reviews." },
      { title: "A new way to search", text: "Explore genres, film series, studios and award winners, or search by name." },
    ],
    improved: [
      { title: "Glass design", text: "The menu, buttons and settings are translucent, with blurred artwork behind them." },
      { title: "No more duplicates", text: "A title that appears in several qualities is only shown once." },
      { title: "Better posters", text: "Posters come from TMDB. If none is available, the one from your playlist is used." },
    ],
    fixed: [
      { title: "Artwork cut off", text: "Pulling the page down hid the top of the artwork. It now stretches along with your finger." },
    ],
  },
  {
    version: '1.0.0', date: '2026-12-21', title: "The first version",
    intro: "Where Watchtivo began: your own playlist in one app.",
    added: [
      { title: "Films, series and live TV", text: "Watch everything from your own Xtream or M3U playlist." },
      { title: "Continue watching", text: "Watchtivo remembers where you stopped." },
      { title: "Favourites", text: "Save films, series and channels with a heart." },
    ],
  },
];

export const CURRENT_VERSION = RELEASES[0].version;

export const releaseDate = (r: Release) =>
  new Date(`${r.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
