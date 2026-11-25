# SavePoint

SavePoint is a local-first game library and playtime tracker for web and Android. Organize the games you own or want to play, record progress and ratings, discover titles from multiple catalogs, and review your collection through activity and statistics.

> SavePoint is built with HTML, CSS, and vanilla JavaScript. The Android app packages the same `frontend/` app using Capacitor.

The optional Android ARM64 Rust core provides a bounded cache for serialized detail records. IndexedDB remains the durable database and browser fallback. See [storage architecture](docs/storage.md) and [Rust core build instructions](rust-data-core/README.md).

## Android screenshots

Captured from the original Android app (`com.cuemark.savepoint`). Device status and gesture bars are cropped from the images.

| Home | Explore / Discover |
|---|---|
| ![SavePoint Home](example/home.png) | ![SavePoint Discover](example/discover.png) |

| Profile | All games library |
|---|---|
| ![SavePoint Profile](example/profile.png) | ![SavePoint All games](example/library.png) |

| Timeline | Statistics (Profile → Stats) |
|---|---|
| ![SavePoint Timeline](example/timeline.png) | ![SavePoint Statistics](example/statistics.png) |

| Quick setup |
|---|
| ![SavePoint Quick setup](example/quick-setup.png) |

## Features

| Area | What you can do |
|---|---|
| Library | Add games manually or from a metadata source; search, sort, and filter by status, platform, and tags. All Games includes every status; On Hold, Dropped, and Completed have status-specific collections. |
| Game tracking | Set Backlog, Upcoming, Playing, On Hold, Dropped, or Completed; log playtime, set a goal, and rate games. |
| Game details | View and cache provider descriptions, portrait covers, screenshots, tags, links, requirements, playtime estimates, and other available details. Steam trailers play inline in the details page. |
| Discover | Browse suggestions and search a single catalog or enabled sources together; add games directly to the library. |
| Mix fetch | Experimental combined search that merges matching metadata from enabled sources into one saved game. A per-game source index keeps every matched source, so syncs never shrink a Mix game. |
| Library tools | Multi-select on Home, undo toasts, drag-to-merge, Fix match, Change cover, import duplicate detection, per-game icon Retry/Ignore, match review, and a Sync page with Start, Pause/Resume, and Clear sync controls. Unfinished sync jobs reopen paused after an app restart. |
| Timeline and statistics | Review status changes by day on the Timeline, and explore a Statistics overview with Play time (split by status: time spent, time saved on dropped games, time left on playing and on-hold games, and money per status), Library breakdown, Activity and Ratings sub-pages (grouped ratings and quick rate). |
| Sharing | Share a Home group as themed images (choose games per page and how many pages) or as a PDF list; every share can be saved to Downloads or sent through Android's share sheet. |
| Profile collections | Open All Games, Completed, Favorites, On Hold, or Dropped games, in that order. Favorites has its own page; other collection filters do not include a favorites-only option. Empty status collections offer an Add games card. |
| Profile and insights | See player level and recent badges on Profile. |
| Statuses and recovery | Add, rename or hide status options in Settings (custom statuses get their own Profile shelf), and restore deleted games for 30 days. |
| Achievements | Category rows with View all grids, one page per bronze/silver/gold achievement, Medal Kings, Badge Collector and level insignia, and badge sharing as an image. |
| Quick setup | First-run wizard (completed, to play, playing, on hold, dropped) with Steam + SteamDB trending tiles and HowLongToBeat search; completed picks fill progress from available playtime metadata, and titles already in your library are greyed out and cannot be picked. |
| Opening animation | Settings → Personalize → Opening animation: pick the launch animation (A Default, B Power up, C Button pulse, D Neon draw) on a live stage, adjust logo size and whether the app name shows (not for A, the original launch screen), Test boot, then Save. Animations play as video with a still poster. |
| Settings | Customize appearance and navigation; configure metadata sources, storage, memory (poster cache size), backups, tracking, and diagnostics. |
| Performance | Load library batches and defer off-screen artwork until it approaches the viewport, keeping large image-heavy collections responsive. |
| Offline use | Keep library data locally and cache provider details/artwork where the selected platform and storage settings allow; if a list cover cannot load offline, the saved copy from the game's folder or IndexedDB is used. Video trailers stream when played and are not copied into the library folder. |

- Imports and exports show a floating percentage button that reopens the import page (or an export sheet), plus Android notification progress.

## Metadata sources

Built-in source availability and priority are managed in **Settings → Metadata Sources**.

| Source | Data | Setup |
|---|---|---|
| FreeToGame | Free-to-play catalog, descriptions, screenshots, platform and requirements where available. | No key required. |
| Steam + SteamDB | Steam search and game details, store links, price, artwork, screenshots, categories and requirements. | No key required. |
| HowLongToBeat | Main story, main plus extras, completionist estimates and community details; Discover also lists its Popular and Latest on Xbox Game Pass shelves. | Browser preview uses the local proxy; Android can use the provider consent/session integration. |
| RAWG | Game catalog, ratings, artwork, screenshots, genres, platforms, the full achievements list and related titles (series and DLC open in the app). | Add a personal API key under Settings → Metadata Sources → RAWG (shown with a show/hide eye). [RAWG API](https://rawg.io/apidocs) |
| IGDB | Game catalog, ratings, covers, screenshots, genres, platforms, modes, credits and website links. | Configure a Twitch Client ID and access token in source options. [Twitch authentication](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/) |
| Custom JSON | Search and optional detail fields from a user-configured JSON endpoint. | Configure field mappings in **Settings → Metadata Sources → Add JSON**. |

Provider data varies by game and source. RAWG and IGDB are disabled until configured. Keep API credentials private; they are stored with app preferences and may be included in exports.

### Artwork and video behavior

When Mix fetch has a HowLongToBeat match, its portrait cover is preferred for the game's portrait cover slot. Other source artwork remains available as a fallback, and landscape artwork is kept for wide hero backgrounds. Steam trailers show as tap-to-play thumbnails: mp4/webm play natively, and Steam's HLS streams play through the bundled `frontend/vendor/hls.min.js` (hls.js) with a loader that restores the real playlist URL under Capacitor's HTTP layer. Offline, or if a stream cannot play, an "Open the video" link saved with the game is shown. Change cover lists on-device copies of every saved picture, so it works offline.

## Screens and routes

| Screen | Route | Purpose |
|---|---|---|
| Home / Collection | `#dashboard` | Search and manage saved games. |
| Discover | `#discover` | Browse suggestions and search providers. |
| Explore | `#explore` | Open source catalogs, Mix fetch, Timeline, and Statistics. |
| Mix fetch | `#mix` | Search enabled providers together. |
| Timeline | `#timeline` | Review game status-change activity. |
| Statistics | `#statistics` | Collection overview and statistics subpages. |
| Settings | `#settings` | Configure app behavior, sources, and storage. |
| Add game | `#add` | Create or edit a library entry. |
| Game details | `#details?id=<entry-id>` | View and update a saved game or metadata preview. |

Navigation adapts to phone, tablet, and desktop widths. On phones it uses the configurable bottom bar; wider layouts can use a sidebar. Main-page headers stay pinned during scrolling and bottom navigation stays fixed. The route is part of the URL hash, so screens can be linked or refreshed.

## Data and storage

SavePoint keeps the working library in **IndexedDB** (`savepoint_library`, one record per game, written by a data worker) with a device artwork cache; a small startup mirror (preferences and history) stays under `splitapp_savepoint_v1` in `localStorage`; metadata responses can also use browser Cache Storage. IndexedDB is WebView origin storage, not a regular file under `Android/data`. Android also keeps Keystore-encrypted recovery records internally and atomically mirrors the full title list under `/sdcard/Android/data/<package>/files/CueMark/SavePoint/` in small background batches; if IndexedDB and the internal records are empty, the app can recover from this mirror. The mirror survives cache clearing, but Android removes it when app data is cleared or the app is uninstalled. Artwork stays in IndexedDB and, when configured, the selected Storage Access Framework folder. Startup makes a best-effort persistent-storage request; the tested Android WebView denied it. The password-protected `.sqx` contains the full library, source links, saved details, ratings, preferences, history, and cached artwork from IndexedDB and the selected folder. Save it through Android's Save As picker, share it directly through Android's share sheet, or send it from a file manager and import it on another device with the password. Android shows export progress and completion notifications when notifications are allowed. Keep an exported transfer for cross-device migration and uninstall recovery. Plain JSON/TAR and selected-folder files are not encrypted.

The core state has three parts:

| Part | Contents |
|---|---|
| `items` | Game identity, status, playtime, goals, rating, source identifiers, cached details and image references. |
| `history` | Activity records used by the Timeline and recent-activity views. |
| `preferences` | Appearance, navigation, tracking, metadata source settings, credentials, and backup options. |

Import accepts `.json` backups (history is restored for added games, blank fields of existing games are filled in) and `.txt`/`.csv` names lists; it does not restore preferences. Manual exports can leave out ratings; written reviews and notes are excluded. Browser exports read saved artwork through the same IndexedDB-backed pipeline as Android and stream JSON to the browser's Save File picker when available, with a download fallback. Save backups before moving or resetting app data. See [storage documentation](docs/storage.md) and [data schema](docs/db-schema.md).

## Run the browser preview

### Requirements

- Node.js 18 or newer
- npm
- Network access for live provider searches

From the repository's `SavePoint/` directory:

```sh
npm install
npm run serve
```

Open the loopback URL printed by the server. Use this server for browser metadata searches: opening `frontend/index.html` directly with `file://` can block cross-origin requests. `dev-server.js` serves the frontend and provides a restricted proxy for supported providers; it is a development tool, not a production metadata backend.

## Build Android

Requirements: JDK 17, Android SDK/platform tools, and the project-managed Gradle wrapper. After installing npm dependencies:

```sh
npm run cap:sync
cd android
./gradlew assembleDebug
```

The debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`. For a signed release, run `python3 compile_apk.py` (add `--version 0.2.2` to set the version, or `--debug` for a debug APK); it writes `dist/savepoint-<version>-release.apk` and signs it when `android/keystore.properties` exists. More details: [requirements and build instructions](docs/requirements.md).

The current 0.2.2 review APK is available at `dist/savepoint-0.2.2-release.apk` (also generated at `android/app/build/outputs/apk/release/app-release.apk` by the signed Gradle release build).

## Repository layout

```text
SavePoint/
├── android/                         # Capacitor Android project and native plugins
│   └── app/src/main/java/com/cuemark/savepoint/
├── docs/                            # Product and technical documentation
├── frontend/
│   ├── backend/                      # Storage and metadata service modules
│   │   └── features/                 # Providers, search, details, sources, Mix fetch
│   ├── components/                   # Shared UI components
│   ├── icons/                        # App and interface icon assets
│   ├── pages/                        # Dashboard, Discover, Details, Settings, etc.
│   ├── static/                       # Static supporting pages/assets
│   ├── styles/                       # Base, responsive, theme, and page styles
│   ├── app.js                        # Routing, app state, interactions, persistence
│   └── index.html                    # SPA shell and frontend entry point
├── plans/                            # Engineering notes
├── dev-server.js                     # Local preview server and metadata proxy
├── capacitor.config.json             # Capacitor app identity and web directory
├── package.json                      # Scripts and Capacitor dependencies
└── README.md
```

### Important frontend modules

| Path | Responsibility |
|---|---|
| `frontend/app.js` | Hash routing, shared state, user actions, settings, import/export. |
| `frontend/backend/app.js` | Browser and Android storage bridge. |
| `frontend/backend/features/metadata.js` | Built-in provider registry and preference normalization. |
| `frontend/backend/features/discover.js` | Provider searches, suggestions, request cache, and result mapping. |
| `frontend/backend/features/show-detail-controller.js` | Provider-specific details loaders. |
| `frontend/backend/features/mix.js` | Matching and merging data across enabled providers. |
| `frontend/pages/` | Screen rendering modules. |
| `dev-server.js` | Local static hosting and restricted provider proxy. |

## App identity

| Property | Value |
|---|---|
| Package | `savepoint` |
| Version | `0.2.2` |
| Capacitor / Android application ID | `com.cuemark.savepoint` |
| Capacitor web directory | `frontend/` |
| Browser state key | `splitapp_savepoint_v1` |

## Documentation

- [App walkthrough](docs/app-walkthrough.md)
- [Metadata sources and credentials](docs/metadata.md)
- [Metadata request and cache behavior](docs/metadata-analysis.md)
- [Storage and backups](docs/storage.md)
- [Data schema](docs/db-schema.md)
- [Database analysis](docs/database-analysis.md)
- [Requirements and builds](docs/requirements.md)
- [Changelog](CHANGELOG.md)
