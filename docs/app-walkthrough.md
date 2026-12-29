# SavePoint app walkthrough

SavePoint is a responsive, local-first game tracker. It is a single-page app whose screens are hash routes, so a route can be opened or refreshed directly. The browser preview and Capacitor Android app share the `frontend/` UI.

## Responsive navigation

| Viewport | Navigation |
|---|---|
| Phone | Configurable bottom bar |
| Tablet | Sidebar rail or bottom bar, according to display settings |
| Desktop | Labeled sidebar, or bottom bar when the sidebar is disabled |

The bottom bar can be configured for visible destinations, ordering, alignment, labels, colors, background, and corner style. Home and Settings remain fixed destinations. Main-page headers remain pinned while content scrolls, and bottom navigation stays fixed at the screen edge; Android WebView edge stretch is disabled to keep the bars steady during overscroll. Android system back and browser history follow the in-app route stack; open sheets/dialogs close before navigating away.

## Main screens

- **Home (`#dashboard`):** search and filter the library, change sorting/grouping/layout, and open each game's action menu for details or library actions. Games can be grouped by status, category, release, or not grouped.
- **Discover (`#discover`):** search one provider or all enabled sources, browse source suggestions, open a game's details preview, or add it to the library. Saved entries show their library state.
- **Mix fetch (`#mix`):** experimental combined search across enabled sources. Results retain provider references; adding a result merges available provider metadata into one library record.
- **Details (`#details?id=…`):** review and edit tracking status, rating, playtime and goal, plus cached/provider details such as artwork, screenshots, tags, links and requirements. Overview holds the description, player ratings, tracking, tags and where to buy; Media holds screenshots, trailers and Same series / Editions & DLC (a swipeable poster row that opens each game in the app); Achievements are a flat list shown 10 at a time with a Show more button.
- **Game details trailers:** Steam and Mix games show their Trailers in the media section; tap a thumbnail to play it in the app. Trailers are only shown while online. Games saved before trailers existed get them automatically the first time they are opened online, so no manual resync is needed.
- **Add Game (`#add`):** create or edit a game manually, or search enabled metadata providers to autofill its fields. The header spans the full width and stays pinned at the top; the bottom bar is hidden here and Cancel / Save Game sit flush at the bottom of the screen.
- **Sharing:** the Share button on each Home group opens an Images | PDF popup (themed image pages with per-page and page-count controls, or one PDF list of every game). The Share button in a game's details top bar builds a PDF or image of that game from its saved metadata. Saving writes to Downloads; sharing uses the Android share sheet.
- **Statistics (`#statistics`):** collection overview with dedicated playtime, library, activity, and ratings views.
- **Explore (`#explore`):** entry point for metadata providers, Mix fetch, and Statistics.
- **Settings (`#settings`):** configure appearance, navigation, dashboard/tracking behavior, backups, metadata sources, and diagnostics.
- **Artwork order:** Games and Profile show the HowLongToBeat portrait first, then the SteamDB portrait, then HowLongToBeat screenshots, then SteamDB screenshots, then any other saved picture; if one fails to load the next is tried.
- **Offline artwork:** covers and screenshots are saved while online, to each game's folder when a data folder is selected and to the IndexedDB image store. When a picture cannot load from the web, the Games, Profile and Library lists (including a game-based profile photo) use the saved copy in the same preference order, and the details page shows saved gallery pictures. This needs the game to have been online once and Image storage not set to Online only. Video trailers stream and are not saved; Statistics and Add/Edit use their own older fallbacks.
- **Artwork pipeline:** list posters (Games, Library, Profile) are fetched through a small queue (6 at a time, 4 on Android, newest rows first, one request per picture), shrunk to a thumbnail, kept in memory for the session and saved to IndexedDB. Scrolling back reuses the cached copy instead of refetching.
- **Recently deleted (`#settings/trash`):** deleted games stay 30 days as cards with their image, days left, Restore and Delete forever.
- **Statuses (`#settings/status-manager`):** add your own status options, rename or remove them, and hide built-in ones (Backlog and Completed always stay). Custom statuses appear in pickers and filters and get a Profile shelf linking to `#library?status=<name>`.
- **Achievements (`#achievements`):** level card plus category rows; **View all** (`#achievements/g-<category>`) shows every badge in a three-column grid on phones and wider screens, with locked ones greyed out. Each badge has its own page (`#achievements/a-<id>`) with goal, rarity, XP, unlock date and a **Share badge image** button, and `#achievements/levels` lists levels with military-style insignia (only the next two levels show XP to go; later ones show a lock).

## Opening animation

Settings → Personalize → Opening animation is a live studio: the stage previews the selected style, swipeable cards choose between A Default (the original launch screen, fixed size and wording), B Power up, C Button pulse and D Neon draw, and the 2. Size & name tab sets a 50–130% logo size and whether "SavePoint" shows under the logo (B–D only). Test boot plays the draft full screen (browser full-screen mode on the web) and closes itself or on tap/Esc. Reset and Save are round buttons above the bottom bar; nothing changes until Save, and the choice applies at the next launch. B–D are muted MP4/WebM videos with a still poster shown while they load (the poster also stands in on devices without video support); reduced motion keeps the plain splash. The choice and layout live in their own localStorage entries (`savepoint_splash_style`, `savepoint_splash_layout`) so restores cannot reset them.

## Metadata and local data

Built-in sources are FreeToGame, Steam + SteamDB, HowLongToBeat, RAWG, and IGDB. RAWG requires an API key; IGDB requires Twitch Client ID and access token. Custom JSON sources can be configured in Metadata Sources. Browser HowLongToBeat searches use the local preview proxy; Android can use its provider consent/session integration. See [metadata sources](metadata.md) and [metadata analysis](metadata-analysis.md).

The app stores library items, activity history, and preferences locally. Android can mirror data and artwork to a user-selected folder and can use native encrypted item storage. The localStorage mirror and folder JSON exports are not encrypted. See [storage](storage.md).

## Backups and imports

Settings provides export and restore flows. JSON exports can include library items, history, and preferences (ratings and reviews can be left out with a toggle); names-only TXT and CSV exports list just titles so they can be re-imported and synced from sources later. Import accepts `.json`, `.txt` and `.csv`, restores history for added games and fills blank fields of games already in the library. Folder backups may include a database tree and artwork. Treat exports and folder backups as sensitive because they may contain API credentials and are plaintext. The exact persisted fields are documented in [the data schema](db-schema.md).


## Library tools (0.1.3)

- **Select games:** tap the select button on Home (or hold a card and release in place), tick games, then use Status, the heart, Delete, All or Done in the bar at the bottom.
- **Merge:** hold a card, drag it onto another and confirm to merge both into one Mix game; progress shows on the Sync page.
- **Undo:** removing, bulk actions, merges and imports show an Undo toast for a few seconds; an automatic backup runs before bulk changes.
- **Fix match / Change cover:** on a game's details page, link or unlink a source or search a source for the right entry, and pick a different cover.
- **Quick setup (`#setup`):** four steps (games you completed, want to play, are playing, dropped). Tiles are trending Steam + SteamDB games and the search box looks up HowLongToBeat; Finish adds the picks with the matching status and syncs them in the background. It opens on a fresh install and from the Profile menu. With no favourites yet, `#favorites` opens the same screen as a picker over your own library.
- **Sync page:** when idle, Start metadata sync queues saved games that need a refresh. While it runs, Pause/Resume controls the queue; current game lookups finish before a pause takes effect. If SavePoint restarts during a sync, unfinished work is restored paused and waits for Resume. Clear sync removes the displayed job and stops queued work, even while a job is active. Failed rows have an icon-only Retry action and an Ignore action; failed lookups get one automatic second pass first. The page also shows **Check these matches**: games whose matched title differs from yours, each with Fix match or Looks right. Pull-to-refresh on Home syncs what Settings → Metadata Sync says (default: games that need it); pull again within 20 seconds to re-check everything. The empty state matches ScreenMark’s layout.
- **Import List:** near-duplicates are listed under "Looks like duplicates" so you can skip or keep them.
- **Time to beat:** the details page shows HowLongToBeat main / extras / completionist hours; tap one to set your goal (an automatic goal follows Main story + extras until you choose your own).
- **Library history:** Settings → Library history lists adds, removals, merges, imports and bulk edits, and flags games that went missing without a recorded removal.
- **Covers in Screenshots:** covers from all matched sources are saved in the Screenshots gallery as well as offered in Change cover.
- **History and logs:** Logcat and Library history search through everything saved in `savepoint-db/`; clear them from their pages or Settings → Storage.

## Metadata Sync settings

Settings → **Metadata Sync** controls syncing: Run buttons (needs it / no data / failed / every game), what pull-to-refresh syncs, refresh interval, sources per game, which sources to look up, parallel games, pause between games, lookup timeout, retries, wait before retry, the automatic second pass and pausing in the background. Sources already linked to a game are always refreshed by ID.

## Library history and Logcat

Both pages have a search box with a filter button beside it; the button opens a Date range popup (From / To, quick ranges, Clear, Apply). The saved file is merged with this device's recent entries and re-read each time the page opens.

The Sync page's Back button returns to the page it was opened from: Home or a game when opened from the floating sync button, Settings → Metadata Sync when opened from there.

## Navigation (ScreenMark layout)

- **Games** (`#games`): Ongoing (Playing) and Backlog (backlog + upcoming) tabs, List / Posters / Cards / Large view, "+" to add playtime (Ongoing) or move a backlog game to Ongoing, Browse all games.
- **Explore** (`#discover`, alias `#explore`): search and per-source browsing with catalog shelves.
- **Profile** (`#profile`): cover, photo (`#profile-cover` to edit), three-dot menu (Sources, Settings, About), Add manually, Stats rail, and collection links in this order: **All games**, **Completed games**, **Favorites**, **On Hold**, **Dropped**. All games includes every status. The status links open lists limited to that status; Favorites (`#favorites`) stays separate. Empty Completed, On Hold and Dropped collections show an Add games card; populated collections show their games without that empty-state card.
- **All games and status collections** (`#library`): search and choose Posters, Large, or List view. Filters cover sorting, status (All games only), platform, and saved game tags/category values. There is no favorites-only filter because Favorites has its own collection page. On Hold, Dropped, and Completed links preserve their status when opened or restored from navigation.
- **Game details Back:** when one saved game's detail page opens another saved game's details, Back returns to the previous game first. Back from the first detail page returns to the collection that opened it.
- **Statistics** (`#statistics`): one overview board (time spent playing, total hours, games completed, top genres, studios / platforms, biggest play sessions, games by status, average rating).
- **Details** (`#details?id=…`): ScreenMark's title layout; progress console on the left of tablets and above the tabs on phones.

## Device benchmark and multi-select (0.2.2)

- **Device benchmark (`#settings/device-benchmark`):** Configure, Results and Cache mode tabs. Pick operation groups, pages and cache paths, run them on the device, and compare JavaScript + IndexedDB, Rust cache and Rust + JavaScript timings. The Results tab suggests a mode when all three paths ran with at least three passes. Settings → Device also holds the Detail cache mode picker.
- **Library multi-select:** hold a game in a library list to start selecting, tap games to add or remove them, then use the bottom bar to change status, toggle favorite, delete or finish. Selected posters are blurred with a centred tick.

## Prices, statistics and multi-select updates (0.2.4)

- **Steam prices:** with a Currency display other than USD, the details page asks Steam for that country's price (28 currencies; DKK, CZK and PKR still convert from USD). Saved games refresh and keep their price whenever their details open online. Settings → Sync → "Sync all prices now" and pulling down on Statistics → Detailed update every saved game with a Steam match. The Exchange rate setting was removed; built-in rates remain only as a fallback.
- **Statistics → Overall:** a Game time card shows total play time as months, days and hours.
- **Library multi-select:** no select button in the header (hold a game instead); selected posters have no frame; the status sheet has icons; the heart is filled only when every selected game is a favorite; Back turns selection off first.
- **Quick setup:** a game marked Completed in step 1 takes its Main story + extras hours (goal, progress and target) when the synced data arrives.
- **Storage (`#settings/storage-details`):** Storage health follows Storage breakdown; an Image cache note and icons for the Artwork storage options were added.
- **Profile cover and photo picker:** picking a game re-reads its saved artwork before listing pictures.

## Thumbnails, Discover and goal updates (0.2.5)

Profile ⋯ → Refresh thumbnails opens the Thumbnails page (Start, Pause, Resume, Stop) covering posters, linked sources, media, achievements, folder save and packs. Discover shelves follow a fixed order and are cached for a day. New games start with a Main story + extras goal. Edit profile and Add Game no longer overflow.

## Animation preview and updates (0.2.7)

- **Animations:** the preview replays the selected styles. Drag the speed slider (25–300%) or press Replay. **Tab switch** sets how the section slider changes tabs.
- **Check for updates:** Profile ⋯ → last item. The card shows the installed version and, when a newer release exists, its size and notes. **Download and install** opens Android's installer; Android may first ask you to allow installs from this app. In a browser the button is **Download APK**. The APK is saved in Downloads (Android 10 and newer; older versions use the app's cache) and removed once that version is installed.
- **Discover artwork:** Steam shelves use portrait posters, and free-to-play games that are also on Steam borrow theirs. A picture that only exists in landscape sits on a blurred copy of itself.
- **Offline details:** a game whose details were never saved shows a note instead of a loader.

## Lock, reminders, widget and franchises (0.2.6)

- **Settings → Lock & reminders** has two switches. Turning App lock on or off asks for the fingerprint or screen lock first. Release reminders asks for notification permission.
- **Widget:** add it from the home screen's widget list. It shows the status ring, up to four games being played and, when tall enough, titles added per month. It updates while the app is used; tapping it opens the app.
- **Franchises:** type a name in Franchise or series on Add / Edit, or fetch details again to take it from IGDB. Profile → Franchises lists each group in release order with a completed count.
- **Check for updates:** Profile ⋯ → last item.
