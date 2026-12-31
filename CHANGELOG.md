# Changelog

All notable changes are recorded here. The project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-31

### Changed

- Bloom glows on bars and icons only, no longer on text.

### Removed

- The Franchises section on Profile.

### Fixed

- Spacing below Description on the Add form, and the rating stars are centred.
- Removed the extra space above and below the search bar on the Favorites and Library pages.
- The underline of the open tab no longer blinks when a page is redrawn.
- Version metadata is 1.0.0 (Android versionCode 10000).

## [0.2.7] — 2026-12-29

### Added

- **Animation preview.** The Animations page has a live preview with a speed slider (25–300%) and a Replay button, a new **Tab switch** option (Underline grows, Fade, Pop, Glow flash or None) and two more screen transitions, Lift up and Reveal.

### Changed

- **Check for updates** was redesigned: one status card with the installed version, a download progress bar, full-width buttons, clearer offline and error messages and a link to all releases.
- Bloom now also glows on the top bars and the section sliders, with a stronger glow.
- An automatic time-to-beat goal stays on **Main story + extras** when more data arrives. A goal you chose yourself is left alone, and finished games stay in their section.
- The separate “Custom speed” row moved into the preview's speed slider.
- System requirements no longer underline the Minimum and Recommended headings.

### Fixed

- Opening a game offline no longer stays on the loading screen. Saved details are shown, or a note says what is needed to load them.
- Saving a game from a Discover preview while offline keeps the data already loaded.
- Quick setup search says at once that you are offline.
- Additions, edits and deletions made while the library is still loading are no longer lost.
- Automatic backups capture the data as it was before the change that triggered them.
- Backups include the saved details of games you have not opened, and your custom statuses.
- An interrupted metadata sync resumes when a new game is added, and a game deleted during a sync is dropped from it.
- An empty Discover result no longer replaces saved shelves.
- Upcoming games sort and count down by release date, and a HowLongToBeat “Release” field sets that date.
- Switching Steam chart tabs while loading no longer mixes their data.
- Discover waits for slower sources, so HowLongToBeat shelves are no longer dropped and Steam shelves get portrait posters. If a source fails, it is tried again after ten minutes instead of a day.
- Popular free-to-play uses Steam's portrait poster for games that are also on Steam.
- Discover pictures that only exist in landscape (free-to-play games, Steam hardware and soundtracks) fill the poster frame with a blurred copy instead of leaving bare bands.
- A custom animation speed you chose is no longer capped on low-memory devices.
- The rating stars are wider and easier to tap.
- The folder database and each game's folder keep the saved details of games you have not opened, so they survive a reinstall. A game whose details were already lost is downloaded again by the next sync.
- A game with no saved details now keeps what the available sources return when another source (such as RAWG without a key) does not answer; that source is fetched by a later sync.
- The downloaded update APK is saved in the phone's Downloads folder (Android 10 and newer), and is deleted the next time the app starts once that version is installed.
- Version metadata is 0.2.7 (Android versionCode 218).

## [0.2.6] — 2026-12-29

### Added

- Settings → Lock & reminders: **App lock** asks for your fingerprint or screen lock when the app opens and after 30 seconds away. While it is on, screenshots are blank and the widget hides your list.
- **Release reminders**: a notification at about 9 am on the day a saved title comes out, when the source gave a full date.
- **Home-screen widget** with a ring of your statuses, the games you are playing and their progress towards the goal, and, at larger sizes, a chart of titles added in the last six months.
- **Franchises**: a Franchise or series field on Add / Edit, a Franchises section on Profile with completed counts, and names from IGDB when details are fetched again.
- Profile ⋯ → **Check for updates** reads the latest GitHub release and can download the APK and open Android's installer.
- Settings → Appearance → **Bloom** (off by default).
- Recently deleted: Select all, bulk restore and bulk delete.
- Loading placeholders for pages that are waiting for data, and motion for tab switches and search results.
- Discover, search and Details use Steam's portrait cover where one exists.
- Tests that run the storage code against a fake folder and database, and `scripts/device-sweep.js` checks for blank pictures and unwanted picture downloads, with an `--offline` option.

### Changed

- One press effect for buttons, and each page transition runs once in the right direction.
- Android phone backup is turned off (`allowBackup`), so system backup and device transfer no longer carry app data.
- API keys and cookies are no longer written to the folder database or plain backups. On a new device, use a password-protected transfer or enter them again.
- Password-protected transfers use a new format that older builds cannot open. Old files still open.
- A stricter Content-Security-Policy.
- Clear tracked data and Factory reset save a safety backup first.
- The Rust data core was rebuilt.
- The app ships its own fonts, adding about 1.8 MB.

### Fixed

- An uploaded cover could be lost after a restart.
- Folder sync could stop partway, skipping its remaining steps, when two background workers reached for the last game.
- Compressed `.json.gz` backups in the folder were not found or restored.
- Editing a game could replace its poster with a temporary link.
- Bulk and menu removal skipped Recently deleted.
- Applying a Steam filter wiped the other tabs' filters; Library status could not be switched after picking one.
- The Steam filter panel had no title or close button, and its light-theme header was unreadable.
- The Backlog tab is much quicker to open, and the Games grid and Achievements stall less.
- Add page side margins now match the other pages.
- Version metadata is 0.2.6 (Android versionCode 217).

## [0.2.5] — 2026-12-04

### Added

- Profile ⋯ → Refresh thumbnails opens a Thumbnails page that starts idle with a Start button; Pause, Resume and Stop control a run. It refreshes posters, then every game's linked sources (RAWG, Steam + SteamDB, HowLongToBeat, FreeToGame), saves screenshots, backdrops and RAWG achievement icons, writes each game's pictures to its folder as one art pack plus a poster file, and builds the packs. Each step has its own progress bar and an Activity log.
- Discover shelves and the Steam charts, sales and upcoming lists are kept on the device for a day and refreshed on pull-to-refresh.
- A new game with no goal starts on Main story + extras hours and remembers that time-to-beat choice; a game that already has a goal keeps it.

### Changed

- Discover shelves appear in a fixed order: Popular on HowLongToBeat, Latest on Xbox Game Pass, On sale, New on Steam, Top sellers on Steam, Popular free-to-play, Coming soon.
- Artwork file names come from a hash of the picture's source URL, not its list position. Existing `.image-N` files are kept and keep working.
- Every art pack append / migrate goes through one writer queue.
- Profile: more space between sections and shelves, a larger Add manually button, and poster titles that no longer touch the progress bar.
- Metadata Sync → Refresh status and the Thumbnails page use the same full-width top bar as Achievements.

### Fixed

- The Discover cache never saved: the database had no meta-value functions, so every visit fetched live. They were added, so the one-day cache works.
- Changing a game's cover in Details updates its thumbnail on every page, and the Details page no longer goes blank offline. "Use automatic cover" restores the default cover everywhere.
- Edit profile: a long game name no longer makes the page wider than the screen.
- Add Game: the Playtime and Goal steppers no longer overlap or run past the card.

## [0.2.4] — 2026-12-03

### Added

- Real Steam prices: for any currency other than USD, the details page asks Steam for that country's price and shows it instead of a converted USD price. Currencies Steam does not sell in (DKK, CZK, PKR) keep using the built-in conversion. Prices are cached for 12 hours.
- Saved games refresh their price whenever their details open while online and keep it on the game (price, value and currency), so Statistics and the details page use the real figure. This also works for Mix games that have a SteamDB match.
- Settings → Sync has "Sync all prices now" under Run now. Pulling down on Statistics → Detailed runs the same update for every saved game. Several games are priced per request.
- Statistics → Overall has a Game time card showing total play time as months, days and hours.
- Library multi-select: selected posters no longer get an accent frame; the status sheet shows an icon for every status; the heart in the bottom bar is filled when every selected game is a favorite and an outline when any is not; the device Back button and gesture switch multi-select off first.
- Quick setup step 1: a game marked Completed waits for its Main story + extras hours and applies them (goal, progress and target) when the synced HowLongToBeat data arrives, even when the game already had a goal.
- Settings → Storage: Storage health follows Storage breakdown, a corrected Image cache note was added, and the Artwork storage options use a stacked layout with an icon for each choice in the picker.
- Settings → Device uses real icons for "Detail cache mode" and "Device benchmark".

### Changed

- Swipe-to-change-tab on a detail page only starts from the tab bar or the content below it.
- The detail page delete button uses a bin icon.
- The library header no longer has a select button; hold a game to start selecting.
- Back on Settings → Statuses returns to where you came from (Tracking only when you came from Tracking).
- Device benchmark transport select: calmer focus ring and more space below it.
- Settings → Tracking no longer has an Exchange rate field; real Steam prices replace it for supported currencies.

### Fixed

- Choosing a game in the profile cover / profile photo picker no longer reports "No saved image copy" when the game has saved artwork or packs.

## [0.2.3] — 2026-12-02

### Added

- Per-title SPK1 artwork pack codec and focused tests, with Android append, keyed-read and lazy legacy-migration APIs. Production folder sync batches game art, cache misses refill through a raw-byte ArrayBuffer WebMessage channel (with Capacitor fallback), and migration uses the same stable keys as the loader. Cache replacements lose the persisted marker until the updated bytes are verified in the pack. Legacy image files remain as fallback pending native-device verification. The current JDK 17 / Gradle 8.2.1 debug build succeeds; ADB smoke validation remains pending.
- Lazy migration returns only native-verified pack keys/signatures; persisted cache rows are rebuilt from those exact pack bytes, never from a stale IndexedDB blob or a separately reread legacy file. Ordinary pack refills also validate the returned signature before marking a cache row persisted.
- Lazy migration also repairs missing or signature-mismatched keys when a partial `art.pack` already exists, instead of leaving those legacy files as a permanent fallback.
- Native legacy migration now bounds each image read to 16 MiB, appends in batches capped at 4 MiB of image bytes, and verifies each signature and published index entry before returning it as migrated.
- Repeated pack appends skip an unchanged latest record; every written key is checked against the requested signature and checksum before success. Replacements trigger verified dead-record compaction above the size and ratio thresholds, with the previous pack retained until the rewritten index is read back and validated. Folder sync still writes legacy image files for prior-version compatibility.
- Pack seek reads use explicit range bounds compatible with the Android API 22 minimum; invalid or oversized record ranges fail before allocation or seek.
- The SavePoint device spike now uses production SPK1 records, native `packAppend` / `packRead`, record byte/checksum parity, and a seek probe against its temporary production pack. Its read report separates Capacitor calls from binary WebMessage frame counts; the earlier simplified-fixture timings are preliminary and need a clean rerun.
- Artwork trimming now removes only rows marked persisted after verification against the selected folder pack. Count-cap settings were removed; without a verified folder copy, cached artwork is retained for offline use. Without a selected folder, app-level trimming keeps the only saved artwork copy; browser/WebView origin-storage eviction remains possible.
- Folder-backed list hydration now keeps bounded session object URLs instead of per-row base64 data URLs; the background cache warmer can read those Blob URLs into IndexedDB.
- Storage health, Discover caching and OFF-4 are implemented; the earlier series fixture showed a preliminary single-file I/O win, but production SPK1 timing remains unverified; per-title pack source integration is present. Poster atlas work, remaining pack comparisons, device validation and the B-1 process-kill check remain open. Step 11 production pre-warming stays gated on device read-frequency evidence. Step 12's sampled size diagnostics are implemented; section storage awaits real-device data. RMX3242 checks verified Assassin's Creed II gallery restoration after cache clearing and zero missing details after restart. Discover had no cached suggestions on that device; an online seed and the broader offline matrix remain pending.

- SavePoint bounds retained hydrated details by the existing library-memory setting, immediately reapplies that bound when the setting changes, and preserves the open Details page and row-level facts; reopens use the Rust hot cache or durable IndexedDB.
- Gallery image URLs are projected onto the library row so profile art choices and locally cached gallery images remain discoverable after full detail objects are released.
- Small single-record Rust reads can use the token-authenticated synchronous Android bridge; dedicated single-record frames avoid batch wrappers, and multi-chunk requests are bounded.
- Rust detail-cache refill is deferred until after the current page paints. Missing-details sync scope uses saved metadata markers so a fresh restart does not queue already-saved games.
- Rebuildable thumbnail and Discover artwork cache writes request relaxed IndexedDB durability when supported; library rows, preferences, history and saved detail records keep default durability.
- Device benchmark reports p50/p95/max, compares against the preceding run on the same device profile with a 10% change flag, records the actual Rust read transport and available battery state, and labels the synthetic cold read-through flow.
- Optional benchmark diagnostics report sampled full-detail size distribution (including p50/p90/p95/max and count/share above the 64 KiB synchronous-read limit) to inform later section-storage decisions; the sample is not a library census. Device and product gates are tracked in [`../pending.md`](../pending.md).
- Storage settings report whether WebView persistent storage was granted and show the browser's origin-storage usage and quota estimate.
- Background artwork warming reads saved details one title at a time, consolidates folder mirroring, and pauses while a Details page is open. Deferred gallery object URLs remain live until activated; Assassin's Creed II passed the cache-cleared offline screenshot check on RMX3242.
- Local-only folder artwork repair preserves existing image files when their IndexedDB blobs or complete references are missing. The detail loader rebuilds incomplete title references from those files. Full sync removes old files only after a complete, non-empty artwork set has been written successfully.
- Discover suggestion shelves are stored separately by source and category in versioned IndexedDB records, refresh after 24 hours, and remain visible offline with their last-updated date. Upgrade migration preserves older date-stamped localStorage shelves as stale data and removes the legacy key only after IndexedDB storage succeeds.
- Discover shelf artwork is cached in a separate 256-image / 48 MiB IndexedDB pool, with native HTTP fallback on Android when WebView CORS blocks image reads.
- Optional Device benchmark instrumentation records the latest 100 detail reads in memory with source, byte count, elapsed time and revision presence; Results shows Rust cache counters and bypass reasons.
- Library memory detail release now retains a URL-only projection of gallery image sources, allowing profile art choices to recover saved local gallery images after the full detail object is released.
- Android and package version metadata updated to 0.2.3 (Android versionCode 214).

### Added (2026-12-02)

- Settings → Storage → Artwork packs: a "Build artwork packs" button (progress and Stop) builds `art.pack` for existing game folders from their picture files, the same migration opening a game runs lazily. It is additive (no picture file is deleted, complete packs are skipped), pauses while the app is hidden, while you scroll or tap and during a metadata sync, and runs once automatically about a minute after start-up when the app is idle (remembered once finished; it runs again if the Artwork files setting changes). On the test device it took SavePoint from 135 to 167 of 167 games with a pack (123 built, 44 already complete, 0 failed, 5,991 picture files unchanged).
- Settings → Storage → Artwork folder: "Check artwork folder" is a read-only scan (folder listings only, nothing written or deleted) that reports titles with a pack, with picture files only, with only a poster thumbnail and with no artwork files, the space used by packs, picture files and thumbnails, a per-category breakdown and the five largest titles. On the test device it listed all titles in about 20 s.
- `scripts/device-sweep.js` now sweeps every route by default (including a Details page for the first title) and was run end to end on the test device.
- Tests: CRC-32 parity with the standard check value used by `java.util.zip.CRC32`, and a "changed signature must miss" test for pack reads and migration.
- `npm run lint` (ESLint, undefined-name check only) runs automatically before `npm test`, so a missing variable fails the build instead of showing up later as a runtime error in the app log. `scripts/device-sweep.js` (`npm run sweep:device`) opens each route on an attached device over DevTools and reports JS errors and new app-log errors.
- Background thumbnail fill now covers every library title, not only those whose record already has a folder thumbnail path, and saved poster URLs are loaded into memory at start-up. A looked-up poster is saved to the thumbnail cache once, so later draws are cache hits.

### Changed (2026-12-02)

- Returning to a list from a title now draws the windowed grid once for the remembered scroll position instead of drawing the top and redrawing it, and repaints already-held posters after the move. Measured on device: the render that blocked the page on a deep return fell from about 900 ms to about 640 ms in SavePoint (and 820–940 ms to 620–750 ms in ScreenMark); a 20-round open/back loop averaged 585 ms (worst 717 ms) in SavePoint, down from 717 ms (worst 947 ms), with flat memory.
- The folder write delay adapts to the last write: the next write waits at least 1.5x as long as the last one took (up to 30 s), so a burst of edits cannot keep a long write running back to back. A small library keeps the 5 s default; ScreenMark's 10 MB database, which takes about 19 s to stream, now waits about 30 s between writes.
- Poster priming never loads more pictures than the Library memory setting keeps, so the minimum setting does not trim what was just loaded; synchronous decoding is limited to the pictures actually on screen.

- Settings → Storage → Artwork storage: **Artwork files** (Images and packs / Images only / Packs only) and **Stored image size** (500, 800, 1000 or 1280 px for backdrops, screenshots and gallery pictures; posters stay 500 px). Images only never writes packs; Packs only stops writing new gallery image files (the poster thumbnail stays a file) and counts packed pictures as present; switching never deletes anything, and size applies to artwork saved from now on.
- Folder Sync Delay defaults to 5 seconds (new 5 s option; the old 30 s default moves to 5 s once), so ordinary edits reach the selected folder sooner. Measured on device: a favourite toggle was in the folder about 5 s later.
- Preference-only saves write the selected folder immediately instead of waiting out Folder Sync Delay, so a preference changed just before the app is killed is still there on relaunch (the folder is the source of truth on start).
- Library, Games and Favorites grids reuse their tiles by title id instead of rebuilding every poster on each scroll step; posters already in memory paint synchronously, the first visible posters load eagerly, and the saved thumbnail is consulted before the folder or the network.
- Background artwork work (folder warm-up, mirroring) yields to on-screen reads and pauses while you scroll or tap; the warm-up after leaving Details starts 2.5 s later; a game with a few uncached pictures tries the folder once per session instead of on every open.
- Opening a title no longer waits on the folder for work that can run in the background. The games folder index is kept for ten minutes and refreshed when a game is not found, instead of being thrown away on every save, which removes about 1.2 s of folder listing from opening a title after an edit.

### Fixed (2026-12-02)

- The JavaScript pack codec used by the tests and the device spike now escapes `/` in record headers like Android's `org.json`, so JavaScript and native packs are byte-identical; this was the cause of the production pack spike's "file size or record count differs" failure. The native writer is unchanged. The spike then passed on device (parity, seek probe and cleanup verified).
- Coming back from a title with the list scrolled deep left the list blank until the next scroll or tap: the restored scroll position was never followed by a redraw of the windowed grid.
- Folder sync could delete saved artwork files when it saw an incomplete picture list (5,976 files fell to 2,168 on one device). Pruning now needs a complete candidate list and a full-artwork setting.
- Settings sub-pages did not open (`icons` was undeclared), and profile and list images did not load (`isImageObjectUrlAvailable` was called unqualified).
- The pack index created as `art.index` is stored by Android as `art.index.json`; lookups for the old name missed it, which failed migration verification and left duplicate `art.index (N).json` files. Both names are now matched.
- Folder sync pruned `art.pack` as an "unlisted artwork" file whenever a game was refreshed; pruning no longer touches `art.pack`.
- Folder reads for background work no longer starve the on-screen Details and list reads on the single storage thread.

### Removed (2026-12-02)

- Unused Android code: the home-screen widget (plugin, provider, layout and manifest receiver), the inbound text share filter and `getInitialShare`/`shareText`/`shareFile`, the unused encrypted-store methods (`getMirrorLocation`, `getState`, `setState`, `clearLegacyState`, `importPackedState`) and the `CacheManager` plugin (`clearWebViewCache`), none of which any JavaScript called.
- About 120 KB of CSS rules whose classes no markup uses, and unused code: dead locals and templates in Settings, Statistics and Details, the `trimThumbs` no-op and its callers, the splash `off` flag, `folderArtPackMarker`, and exports with no reader. Android template example tests were deleted.

## [0.2.2] — 2026-12-01

### Added

- Device benchmark page with Configure, Results and Cache mode tabs: choose operation groups, pages and cache paths, run them on the device, and compare JavaScript + IndexedDB, Rust cache and Rust + JavaScript timings with a suggested mode.
- Direct binary WebMessage route for bulk Rust detail-cache reads and writes, with batch put/get/remove calls in the native core, a Capacitor JSON fallback, and an optional gzip comparison.
- Device settings group with the Detail cache mode picker and a link to the benchmark; each option has its own icon.
- Library multi-select now supports tap-and-hold on a game; selected posters are blurred with a large centred tick, and the action bar sits at the bottom in place of the Filters pill.
- Opening animation style page keeps Reset and Save at the end of the page instead of floating over the style cards.
- New tests for item lookup and save performance, scoped saves, benchmark writes and metadata-sync recovery; a device benchmark seed script.

### Changed

- Achievement targets were lowered across 33 badge families (for example completed games 150 → 75, library size 400 → 200, total hours 5000 → 1500) so they are reachable for typical libraries; descriptions that named the old numbers were reworded.
- Pull to refresh is now an icon-only indicator with no text or progress line.
- Settings index lists Device after Storage.
- Details page progress bar uses a solid accent fill instead of a gradient.
- Library selection bar: the Select all button was removed and the remaining actions have larger tap targets; the delete action uses a bin icon.
- Details page Trailers show only the videos with a play overlay, without the card box, heading or caption.
- Toasts sit above the floating Filters pill or filter bar so they no longer overlap.
- Removed the Timeline page, its route, menu links and code from the app; the Statistics activity panel no longer links to it.
- Settings, Statistics and Achievements top bars are full-width and sticky like the other settings pages.

### Fixed

- Benchmark and selection controls no longer clip padding because of a global last-child padding reset.
- Pull-to-refresh and benchmark header no longer stay inset from the screen edges.

## [0.2.1] — 2026-11-21

### Fixed

- Keep deferred library and profile artwork on saved local copies while offline; failed local lookups now show the placeholder instead of assigning a remote URL.
- Extend selected-folder artwork repair to copy existing IndexedDB artwork into title folders, relink existing artwork-only folders, and rebuild indexes without fetching images online.
- Include locally selected profile avatar and cover images in portable backups and restore them from backup files.
- Ensure artwork found only in IndexedDB or the selected game folder is embedded in `.sqx` transfers for offline restore.
- Restrict the Change cover picker to art already saved in IndexedDB or the selected database folder. It no longer displays remote-only images or tells users to open a game online to populate the picker.
- Plan per-title restore patches through bounded Rust batches; existing game values are kept and only empty fields are filled from the transfer.
- Preserve MIME suffixes on mirrored local artwork and refresh `.nomedia` during selected-folder sync.
- Sanitize device-local paths and stale blob URLs through the bounded Rust transfer bridge during backup export and restore while preserving portable attachments.
- Keep the canonical remote cover candidate available when a local object URL is attached to a game, so missing images can still be backfilled to local storage when connected.
- Detail artwork lookup reuses cached TVmaze image-size variants when the saved title URL points to another size of the same asset.
- Android now checks saved-folder artwork after an IndexedDB cache miss and before a remote URL, including when the device reports online without usable internet.
- Favorite setup now opens consistently from the empty state; favorite controls remain available from Favorites and title cards.
- Added multi-select actions in the library to delete titles or move several games to another category in one pass.
- Moving a completed or in-progress game to Backlog clears its progress and last-progress timestamp.
- Expanded profile editing with explicit random-from-selected, random-from-this-title, newest, and schedule choices; profile photo and cover selections persist across restarts.
- Detail sections now support horizontal touch swipes, including overview, media, ratings, cast, and achievements.
- Achievement badge artwork has an offline local fallback; artwork URLs use revocable object URLs without leaving stale broken images behind.
- Discover shelves are cached for a day and restored immediately; returning from a detail page preserves the search query and result list.
- Artwork cache entries are aged when saved, trimmed oldest-added-first, repaired during migration, and gallery images stay in a separate persistent store.
- Achievement sharing uses an Android image transport with a browser/download fallback; back links no longer show underlines.
- Change Cover lists local library artwork before online results and keeps local folder copies available offline.
- Achievement badge grids use three columns on phones and wider screens.
- IndexedDB artwork reads are read-only; bounded caches trim oldest-added entries first without writing usage metadata on hits.
- Rust detail-cache hits no longer change eviction order; the disposable native cache uses FIFO while IndexedDB remains authoritative, including in browser builds.

### Changed

- Version metadata is 0.2.1 (Android versionCode 201).
- Added the optional ARM64 Rust detail cache as a bounded, revision-checked FIFO read-through layer. IndexedDB remains durable and is used when the native cache is absent or misses.
- Configure the native cache budget from the existing library memory setting and preserve a browser/unsupported-ABI fallback.
- The library's multi-select toolbar is fixed at the top and keeps Status, Favorite, Recycle, Select all, and Done actions in a compact row.
- Profile edit choices use compact phone-friendly two-column controls with room above the bottom navigation.

## [0.2.0] — 2026-11-18


### Added

- Profile: each row in Reorder profile sections has an eye button to hide or show that section on the profile (stored locally; hidden sections stay in the reorder list).
- Discover: HowLongToBeat adds "Popular on HowLongToBeat" and "Latest on Xbox Game Pass" shelves next to the Steam and other suggestion lists.
- Statistics: swipe left or right to switch between Overall and Detailed.
- Game details: Where to buy and Tags share one flat pill style; "Show more" pages the achievements 10 at a time.

### Changed

- Game details: player ratings moved into Overview; Ratings and Team & series tabs removed along with the Development team section; Same series and Editions & DLC now sit in Media as a swipeable poster row and open the game inside the app (saved games open your copy, others open as a preview).
- RAWG API key is entered only on the source's options page, with a show/hide eye; the Metadata Sources list no longer shows key fields.
- Achievements are a flat list instead of a collapsible box.
- Version metadata is 0.2.0 (Android versionCode 200).

### Fixed

- Quick Setup search queries HowLongToBeat only (it no longer also searches Steam), waits 450 ms after typing, cancels the previous request and reuses results for repeated queries.
- Statistics swipe now works on phones (touch swipes cancelled by scrolling are judged by the last finger position; the page allows only vertical touch panning).
- RAWG no longer times out as easily: requests are spaced 0.15 s apart and the unused development-team request is gone.
- RAWG achievements loaded only 8 of many; up to 120 now load, and games saved with the short list refresh once.
- Achievements page is lighter on phones: no per-badge shadow or grey filters in lists, no loading shimmer, isolated scrolling rows.
- Background sync no longer drops slower sources: it waits up to 45 s (was 14 s) for sources that look a game up by title, and a source counts as checked only once its details arrived, so a slow RAWG or Steam lookup is retried instead of skipped. Games added through Quick Setup now pick up every source on their own.

## [0.1.10] — 2026-11-17

### Added

- Floating transfer button (like the sync button) while an import or export runs: it shows the percentage and reopens the import page, or an export progress sheet, so a mistaken Back never loses track of a running transfer.
- Android notification progress for imports (reading → saving → complete/failed) on the export notification channel; once a file has been read and is waiting on the review page the notification becomes a normal "tap to review" notice.
- Trailers play inside the app: tap-to-play thumbnails, bundled hls.js for Steam's HLS streams (Steam no longer returns mp4/webm), and an "Open the video" fallback link when a stream cannot play or the device is offline.
- Opening animation studio (Settings → Personalize → Opening animation; the choice is stored in its own entry so restores cannot reset it): a live stage previews the selected style, with swipeable style cards (A Default, B Power up, C Button pulse, D Neon draw), a 50–130% logo-size slider with quick buttons, a "Show app name below logo" toggle, a Test boot button that plays the choice full screen (browser full-screen mode on the web), and round Reset and Save buttons above the bottom bar. Nothing changes until Save. A is the app's original launch screen (controller, "SavePoint", "Loading your collection" and dots) at its fixed size, so it has no size or name controls and ignores any saved layout. The choice is applied at the next app start; animated options hold the opening screen for about 3.8 seconds, and reduced motion keeps the plain splash.
- Change cover shows on-device copies of every saved picture, so the picker works offline and says so when a game has none saved.

### Fixed

- Games page: swiping left or right anywhere on the page switches between Ongoing and Upcoming again on phones (the swipe handler was missing); a mouse drag works on desktop.
- Trailers for games saved before trailers existed: opening a Steam or Mix game with no Trailers section refreshes it once while online so the playback links are added (no need to resync from the Sync page). Trailers are hidden while offline (or in offline metadata mode) and reappear when the connection returns.
- Add Game page: the header now spans the full width and stays pinned while scrolling, and Cancel / Save Game sit flush at the bottom instead of floating above an empty gap (the bottom bar is hidden on this page).
- Import progress bar stayed empty: progress now advances through saving and image caching, and "Reading backup" has a determinate bar driven by the bytes read from the file.
- Library posters use the same per-status progress colours as the profile shelves (including Upcoming) instead of a fixed gold.
- Closing the app during an export no longer leaves a permanent notification: progress is cancelled on destroy, stale ones are swept on launch and the notification expires by itself if the process is killed.
- Steam trailers were dropped entirely because only HLS/DASH URLs are returned; hls.js playback now restores the real playlist URL that Capacitor's HTTP layer strips.
- Game details top bar is fully transparent on phones; the glossy "top bar" rule from ui-polish no longer applies to it.
- Fast scrolling no longer reaches empty space: virtual grids rebuild a screenful before the drawn edge with a larger buffer, and the Home "load more" starts about 1500px ahead.
- A render that would produce identical page HTML is skipped so thumbnails are not recreated.
- Exports read a game's images concurrently and imports decode and save several games at once.
- Achievements page is lighter and no longer laggy: the badge calculation is cached until the library changes, badge placeholders no longer run endless shimmer animations (main-thread time while opening and scrolling dropped from about 3.3 s to 1.0 s on a phone), and off-screen sections and tiles are skipped by layout and painting.

### Changed

- Opening animations play as muted MP4/WebM video with a still poster image while loading (hardware decoded, so they stay smooth while the app starts on phones); the GIF is no longer bundled, the poster is the fallback when a device cannot play video, and the animation files shrank from about 12 MB to about 0.4 MB (the debug APK from about 18 MB to about 6 MB).
- Achievements: removed Platform hopper and the Genre loyalist family (Favourite flavour, Genre devotee, Genre master). The share action on a badge is an icon in the top bar.
- Sync page offers Clear updated, Clear failed and Clear all.
- Grouping All games by status (eye button) orders sections Upcoming, Playing, On Hold, Completed, Dropped, Backlog; custom statuses follow On Hold and are no longer left out.
- Import review shows only the file, counts and duplicates; the game preview list and restore notes were removed.
- Bump Android and app version metadata for this release.

## [0.1.9] — 2026-11-15

### Fixed

- User-cancelled Android storage-folder selection is logged as a warning rather than an application error, including matching entries from older log history.
- Encrypted mirror sync retains deletion markers until replacement records are published, preventing deleted data from reappearing after an interrupted write.
- Large chunked exports stream from their temporary file into Downloads instead of loading the complete file into memory.
- Daily encrypted background backups now honor the selected retention count and remove older `.sqdb` files.

### Changed

- Encrypted transfer import and export use an in-app password dialog supported by Android WebView instead of the unsupported browser `prompt()` API.
- Request Android notification permission before opening the destination picker so library export progress appears as soon as writing begins. Show a clear message if notifications are disabled.
- Removed the What’s new and Help & FAQ pages and their App Info links. Version changes no longer navigate to What’s new.
- Sync page matches ScreenMark’s empty state and offers Pause/Resume, Clear sync while work is active, and icon-only failed-row retries. Unfinished sync progress is restored paused after an app restart; active game lookups finish before the queue stops.
- Bump Android and app version metadata for this release.

## [0.1.8] — 2026-11-15

### Added

- Added password-protected `.sqx` transfer exports from Settings → Backups. Android writes compressed, independently authenticated AES-GCM chunks using a PBKDF2-derived password key; imports request the password and decrypt/decompress as streams.
- Transfer files embed saved artwork available from the selected folder or IndexedDB and restore it without relying on the sending device's folder URI. Imports restore backup preferences and activity history along with library entries.
- Startup makes a best-effort request for persistent IndexedDB storage. Chromium may deny it; Android’s encrypted title mirror provides separate library and metadata recovery.
- Android backfills the full IndexedDB title list into Keystore-encrypted per-title records under app-specific `Android/data/<package>/files/CueMark/SavePoint/` in bounded background batches; an empty IndexedDB/internal item store can recover from those files.

### Changed

- Status rename and removal now use accessible Save and Remove icons. Android library backups and encrypted transfers post progress and completion notifications when notifications are allowed.
- Android asks for notification permission before opening the backup destination picker so a granted permission can show export progress from the start of writing.
- `.sqx` transfers include the full library, source links, saved details, settings, history, and cached artwork from IndexedDB and the selected folder; transfers can be shared directly or sent from a file manager for import on another device.
- SavePoint exports retain ratings according to the single Include Ratings preference and omit written reviews/notes. Browser JSON exports include saved IndexedDB artwork and stream to the browser Save File picker when supported, with a download fallback; TXT/CSV exports work in browsers too.
- Clarified that IndexedDB is WebView origin storage, not a visible file under `Android/data`. The separate encrypted app-files mirror survives cache clearing; export a transfer file to move or recover data after uninstall or clear-data.
- Android can send an encrypted transfer directly to the system share sheet, including nearby sharing and installed file-sharing apps.
- Large transfer exports now read saved artwork in bounded parallel batches (two reads on low-memory devices, four otherwise) while streaming output. Status manager Hide/Show and Add controls are compact icon buttons with accessible labels.

### Fixed

- Cross-device transfer imports keep source artwork URLs intact and restore embedded images directly into the destination's established IndexedDB caches. Imported image bytes are not retained as large base64 strings on library items.
- Transfer artwork cache keys use the same path and signature scheme as normal image loading, including when image storage is set to online.
- Android's import picker accepts password-protected `.sqx` files and other backup MIME types.
- Share chooser intents now carry explicit `ClipData` URI grants, fixing Android's FileProvider denial when a sharing target opens the encrypted file. Expired temporary share files are pruned from the app cache when a new transfer starts.

## [0.1.7] — 2026-11-15

### Added

- Profile now shows player level and the three most recent badges, with a direct Achievements link.
- Added a Statuses page in Settings: add your own status options, rename or remove them, and hide built-in ones you do not use. Each custom status gets its own Profile shelf that opens the library filtered to it.
- Added Help & FAQ and version-change What's New pages, and a 30-day Recently deleted page.
- Added status-colored progress bars in the library.
- Rebuilt Achievements into categories (Library, Playtime, Finishing, Backlog & Queue, Favourites & Ratings, Discovery), each with a swipeable row and a **View all** grid that greys out locked badges. Every bronze, silver and gold rank is now its own achievement with its own page showing goal, rarity, XP and unlock date.
- Added 32 achievements: Medal Kings (bronze, silver and gold sets), Badge Collector (1 to 200 unlocked), top-rank badge families, and level milestones. Levels and ranks use military-style insignia; the Levels page shows the next two levels and locks the rest.
- Badge images load with placeholders, and any badge can be shared as a rendered PNG card.

### Changed

- Quick Setup completed picks fill playtime progress when metadata is available, including when it arrives later.
- Profile image pickers list only titles with artwork matching the selected profile-photo or background slot.
- Quick Setup disables titles already in your library on every step so they cannot be picked again.
- Games page poster view now shows just the poster, a thin progress bar and the + button, matching the library poster grid (no platform tag, title or hours text).
- Games page has a fourth **Large** view (two big poster tiles per row, like the Library Large view); the view button now cycles List, Posters, Cards, Large.
- Recently deleted shows each game as a card with its image (with a loading placeholder), days left, and clear Restore and Delete forever buttons.
- Bulk metadata lookups now adapt concurrency to Android device and network limits.

### Fixed

- Library: custom statuses now work in `#library?status=<name>` links and survive a reload.
- Statuses page: renamed custom statuses no longer lose their name when the page redraws; the layout matches the other Settings pages.
- Profile: the Achievements summary lines up with the other shelves.
- Games and Profile artwork now follows one order: HowLongToBeat portrait, SteamDB portrait, HowLongToBeat screenshots, SteamDB screenshots, then any other saved picture. A failed image falls back to the next one, and a broken-image icon is never shown.
- Offline artwork: when a cover or screenshot cannot load from the web, the Games, Profile and Library lists now fall back to the saved copy (the game's folder thumbnail when a data folder is selected, otherwise the IndexedDB copy) instead of showing a broken image. Steam's portrait art is now saved too, and a game-based profile photo is a real image so it can fall back as well. Video trailers still stream and are not saved; Timeline, Statistics and Add/Edit keep their existing fallbacks.
- Artwork loading pipeline: Games, Library and Profile posters load through a queue (up to 6 at a time, 4 on Android, newest rows first) and are cached in memory and in IndexedDB as small thumbnails, so scrolling no longer refetches pictures that already loaded or leaves older ones blank, and they are also available offline.

## [0.1.6] — 2026-11-14

- **Quick setup search**: query HowLongToBeat and SteamDB concurrently, show the first source's matches as soon as they arrive, and merge later results while preserving the HowLongToBeat title order. Empty searches continue to show loading placeholders until matches are ready.

### Added

- Added multi-rank achievement medals, player levels, local SVG artwork, and unlock popups.
- Rebuilt Achievements as Reddit-style sections with bronze, silver and gold rank badges, a shared in-page header, and a redesigned player-level header.
- Redrew all badge artwork as a consistent hexagon emblem set.
- Added 12 new achievements (Hype train, Long haul, Goal crusher, Completionist, Loved and finished, Play logger, Game vault, Hour hoarder, Retro revival, Fresh release, Era hopper, Genre loyalist). Game ratings stay local.
- Removed the Platform hopper achievement.
- Added 5 more achievements (Clean slate, Critic's chair, Favourite vault, Endgame, Quest log).
- Added 5 more achievements (Cover wall, Genre cartographer, Never-ending, Juggler, Grand planner); the top player level is now above 40.
- Added a Levels page (Achievements → Levels) listing every level, its name and the XP it needs, and a progress ring around the level hexagon.
- Opening Achievements always starts at the top of the page.
- Tidied the profile options menu (Reorder profile sections now matches the other rows) and the Reorder profile page, and refined the rank 3 badge artwork.
- Fixed Android export completion counts to report the exact exported games with correct singular/plural wording.

### Fixed

- Closing the My games filter dialog no longer rerenders the full library when its filter state is unchanged.

## [0.1.5] — 2026-11-14

### Fixed

- Quick Setup prevents selecting a title again in later status steps, badges titles already in the library, and searches with a shorter delay.
- All games adds status grouping in its header; the Games dashboard and Profile posters no longer show the grouping eye.
- Explore keeps the search query when switching between Normal and Mix Fetch.
- The unfiltered All games view keeps its centered Filters pill when navigating away and back; the active filter bar appears only for active criteria.
- Profile includes Playing and Backlog collections in the requested order.
- Added offline achievements and linked badge detail pages from Profile.
- Quick Setup completion targets Main story + extras by default.
- Completed Quick Setup games keep that target visible as pending when playtime facts are unavailable.

Notable SavePoint changes are recorded here. The project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/) (`0.x` while the app is evolving).

## [0.1.4] — 2026-11-09

### Changed

- New look and navigation modelled on ScreenMark: the bottom bar (and tablet sidebar) has three tabs — **Games**, **Explore** and **Profile** — and the page styles come from ScreenMark's page system (`styles/demo-pages.css`, tokens follow your accent colour).
- **Games** is the home tab with **Ongoing** (Playing) and **Upcoming** tabs in list or poster view, a round "+" to log playtime on each card, and "Browse all games".
- **Explore** is the former Discover page with ScreenMark's shelves, catalog cards and loading placeholders that match the layout of results (one shelf per source, or a single grid for one source). `#explore` links open it.
- **Profile** has a cover and photo, a three-dot menu (Timeline, Stats, Mix fetch, Sources, Settings, About), Add manually, a Stats rail, a Games shelf (opens the full list, formerly the Collection page, now titled My games with a back button) and a Favorites shelf.
- Profile collections appear in this order: **All games**, **Completed games**, **Favorites**, **On Hold**, and **Dropped**. Status collections contain only games with that status; All games includes every status. Empty status collections remain available as links.
- Empty Completed, On Hold and Dropped collections show an **Add games** card; the card appears only while that collection has no matching games.
- **Edit profile** (pencil on the photo): choose your own photo or a cover from your games, with random / newest picks, per-filter pools and change intervals, or pick one specific game and picture (cover, screenshot or background).
- **Favorites** page: a poster grid with hearts; with none yet it lists every game so you can tap hearts to pick.
- **Explore** has no top bar (its own search sits at the top) and its status line ("14 results found… 1 source failed") is a calm one-line message instead of a boxed banner. **Games** tabs no longer show counts.
- **Statistics** is ScreenMark's overview board for games: time spent playing, total hours, games completed, top genres, top studios or platforms, biggest play sessions, games by status and average rating. The Library breakdown and Activity pages were removed.
- **Details** uses ScreenMark's title page: header buttons over a hero band with the cover, source tag, rating / status badges and genres; a progress console (hours played, goal, quick −1h / +1h / +5h) with compact Fix match / Change cover buttons; and tabs for Overview, Details, Media, Ratings, Achievements and Team & series.
- **My games** (the full list) and the other pages share ScreenMark's top bar, surfaces and fonts, and the new pages fade and rise in with a short stagger (off with Reduce motion).
- Main-page headers stay pinned while content scrolls and the bottom navigation remains fixed at the screen edge. Android WebView edge stretch is disabled so overscroll does not pull either bar out of position.
- Default theme follows the system (dark uses AMOLED black, like ScreenMark).
- Bottom bar order is **Games**, **Explore**, **Profile**.
- **Games** has a view button (list, posters, cards). **Ongoing** shows only games you are playing; **Upcoming** shows upcoming and backlog games. Hold and Drop no longer appear there.
- **Statistics** has an **Overall / Detailed** toggle; Detailed is the earlier play-time page with the per-category breakdown.
- **Explore** has a **Normal / Mix fetch** toggle at the top. Mix fetch combines sources and saves the merged details to your library; Normal adds games manually.
- **My games** (`#library`, formerly `#dashboard`) is rebuilt like ScreenMark's collection page: search, a view button (posters, large, list) that remembers your choice, Filters (sort, status, platform, tags), and Share. All games and status collections omit a favorites-only filter because Favorites has its own page. Add and multi-select moved out (Add is on Profile). Large libraries are windowed so thousands of games scroll smoothly. `#dashboard` links open it.
- Tag filters use each game's saved tags and category values. The Favorites page remains the only collection filtered by favorite state.
- Details: Tracking & rating (status, rating, tags) and the Add manually page were redesigned and re-spaced.
- Metadata sources and Source options pages were tidied, and **Source options** has a **Test** button that runs a sample search with the saved key and domain.
- Games: long backlogs show 60 games at a time with a "Show more" button.
- Backups of 2 MB or more are restored from a stream, one game at a time, with a fallback to the whole-file path.
- Source health: a source that fails three times in a row is paused (2 minutes, growing to 15); the Test button bypasses the pause.
- Grid posters stored in the app database are shrunk to a 420 px WebP (new covers only).
- Poster URL cache now matches ScreenMark: O(1) lookups, bounded (about 900, posters on screen kept) and released when the app closes; My games search caches lower-cased titles.
- Android backups from the app are gzip-compressed (`.json.gz`, streamed so large libraries stay out of memory) and carry each game's source and ID.
- Details: Languages is gone; Tracking, Tags and Links sit flat (no boxes); Statistics Detailed drops the game-by-game list.
- Games: the second tab is **Backlog** (backlog and upcoming games); a + on a backlog game moves it to Ongoing. Profile menu drops Stats and Mix fetch (Explore has Mix fetch). Timeline and Metadata Sources lose their intro text; Custom sources empty card redone; Tracking and My rating are separate sections and Tags look like Links; Detailed stats use calmer colours and larger type; Android root text is larger.
- Tests: `npm test` runs `tests/` (page renderers, filters, windowing, navigation, statistics toggle, profile collections, and syntax checks).
- The floating sync progress control announces its updated status to assistive technology as titles finish syncing.
- Discover source pages return to All sources correctly. Starting another search or leaving Discover cancels queued/browser requests and ignores late native responses; repeated renders reuse active suggestions work instead of queuing duplicate catalog calls.
- **Quick setup** (`#setup`): a four-step first-run wizard (games completed, games to play, games playing, games dropped). Trending tiles come from Steam + SteamDB and the search box queries HowLongToBeat; picks are added with the matching status and queued for background sync. It opens on a fresh install (after choosing the storage folder on Android), from the Profile menu, and as a favourites picker on an empty **Favorites** page (tiles and search come from your own library; it returns until at least one favourite is chosen).
- **Explore** tabs (Normal / Mix fetch) span the full width like the Games tabs; the search row is 50 px with an icon-only search button and a grid / list toggle that always shows an icon. **Mix fetch** uses the same search row and results as Normal (poster grid with a corner add badge, or list rows); its intro card was removed. Tapping a game's name or year in Explore opens its details, not just the poster.
- **Games**: pull down to refresh and sync games that need it; the Backlog tab shows an **Upcoming** heading above the **Backlog** group.
- **My games** status pages (`#library?status=…`) show the floating Filters pill (a status from the link is not treated as an applied filter); Reset is a styled button; list pages use a fade-only transition so fixed controls stay in place.
- **Statistics** opens on Overall; the games-count badge is gone from the top bar and Detailed's status cards show a time bar plus game-count and value pills.
- **Details**: the Share button is removed; Tracking, My rating and Tags sit flat (no boxes) and Tracking drops its heading; Screenshots is a borderless, sideways-scrolling row; the hero image is no longer blurred on phones; the Buy on Steam row is stacked with a compact button.
- **Settings**: new **Memory** page (poster images kept in memory: Automatic 900, Low 400, Minimum 150, Large 1,500); Fonts, Icon style, Category colors, Bottom bar layout, Bottom bar corners and the Dashboard settings page were removed (bottom bar corners are always sharp); Tracking moved into the Personalize section; Bottom bar transparency appears only for the Transparent background and Bottom bar background / transparency now work on phones; the default source order is HowLongToBeat, Steam + SteamDB, IGDB, RAWG, FreeToGame; source options pages drop their helper text; decorative header icons were removed from Settings pages and Metadata Sources.
- Back on Timeline, Metadata Sources and App Info returns to Profile; App Info is no longer listed on the Settings page.
- Light themes use the chosen accent colour as-is, and settings toggles use the same markup as ScreenMark.

### Fixed

- Backups (`version: 2`) record each game's source and source id (`backupRef` plus a top-level `index`); CSV exports add Source, SourceID and ID columns and the CSV importer reads them back.
- Browser JSON exports are gzip-compressed (`.json.gz`) and the importer opens `.json`, `.json.gz`, `.csv` and `.txt`; TXT/CSV files with a UTF-8 BOM are read correctly.
- Restore matches a game already in the library by source + source id before falling back to title and year, so renamed or re-spelled games are not duplicated.
- Cancelling a Discover search no longer adds a provider failure or pauses a healthy source; v2 thumbnail rows receive timestamps during the IndexedDB upgrade so cache trimming can remove them; Statistics refreshes when its displayed preferences or history change.
- Regression tests now cover streamed backup parsing across chunk boundaries, cancelled-source health, thumbnail-index migration and Statistics cache invalidation.
- Browser backups use the same per-game packaging as the Android export (no temporary `blob:` image links, source reference included). Restore detects gzip from the file's first bytes rather than its name and reports empty or damaged compressed files clearly.

## [0.1.3] — 2026-11-06

### Added

- Home multi-select: a select button (or hold a card and release in place) lets you tick several games, then change status, favorite or delete them in one go.
- Undo toasts for removing games, bulk actions, merges and imports, plus an automatic backup before bulk changes (follows "Backup before destructive actions").
- Drag one Home card onto another (long-press first) to merge two games into one Mix game that fetches from both sources; progress shows on the Sync page.
- Fix match on a game's details: see each source's linked ID, unlink a source, or search any source and pick the right entry.
- Change cover on a game's details: choose from Steam portrait art, source images and screenshots; the choice survives syncs.
- Sync page: Retry and Ignore buttons for each failed game.
- Import List shows near-duplicates (edition names, missing years) under "Looks like duplicates" so you can skip or keep them; imports can be undone.
- Per-game source index (which source matched under which ID): later syncs fetch by ID, a Mix game never shrinks back to one source, and a source switched off keeps its saved data.
- Games added from Discover, Mix fetch or by hand now run through the Sync page with progress.

- Game details: a **Time to beat** card (main story, main + extras, completionist from HowLongToBeat). Tap one to use it as your goal; games with no goal get their main-story hours automatically and keep following later updates until you pick your own.
- Settings → **Library history** records adds, removals, merges, imports, bulk edits and undos, and flags games that disappeared without a recorded reason.
- Covers from every source (not only the one used as the cover) are now saved into the Screenshots gallery.
- Logcat and Library history are saved in your storage folder (`savepoint-db/logcat.json` and `savepoint-db/library-history.json`) with no 200/400 cap, so older entries stay searchable; both pages have a search box with From / To date filters and Storage has "Clear logcat" and "Clear library history" buttons.

### Changed

- The Sync page's Back button returns to where it was opened from (the page under the floating button, or Settings → Metadata Sync).
- App Info lists metadata sync, Fix match, Library history and Backups, and shows games in library, library size and sources enabled.

- Settings → **Metadata Sync** (new page): run a sync for exactly the games you pick (needs it / no data / failed / every game), choose what pull-to-refresh syncs, refresh interval, sources per game, which sources to look up, parallel games, pause between games, lookup timeout, retries and wait before retry, automatic second pass, and pause in background. Open sync status links to the Sync page.

- Sync: failed games get one automatic second pass after a short cool-down; HowLongToBeat/Steam lookups are throttled per source (with a quiet retry), so a full re-check no longer fails in bulk. Sources that already said "no such game" are not searched again on every refresh (a forced pull or manual retry re-checks them). Saved source ids are never removed by a re-sync.
- Sync page: new "Check these matches" list for games whose matched title differs from yours (Fix match or "Looks right"); Retry / Ignore buttons are laid out on their own row; failed rows keep their buttons while syncing; the page scrolls again on phones; the games list can show more than 60.
- Fix match shows the name of the game each source is linked to, and every result has a View popup (cover, year, description, source page) to confirm before using it.
- Statistics → Play time lists the games that have no play time by name and shows which one is being looked up.
- Details top bar: edit, favourite, share and delete buttons are the same size.
- Game details use a nested back stack: opening another saved game's details from a details page returns to the previous game first; Back from the first details page returns to the originating collection.
- Library history merges the saved file with this device's recent entries and re-reads it each time the page opens.

- Selected cards in select mode have a rounded frame.
- The date filters on Logcat and Library history are laid out as two equal fields with a full-width Clear dates button.
- Pull-to-refresh on Home syncs only games that need it (never fetched, a newly enabled source not yet tried, older than the refresh interval, or a failed lookup); pull again within 20 seconds to re-check everything.
- A game saved from HowLongToBeat (or any source) stays led by that source; Steam can no longer overwrite it when a sync runs.
- Mix and "All sources" search wait longer for HowLongToBeat and merge the same game from Steam and HowLongToBeat into one row; exact title matches are listed first.
- Steam covers use the portrait library art when the game has it instead of the cropped wide banner.
- Going Back from a Settings sub-page returns to the position you left instead of the top.
- The floating sync button hides on the Add page and disappears shortly after a sync finishes.
- Explore no longer has a search box for the three metadata sources.
- Select mode, the Fix match dialog, the details Fix match / Change cover buttons and the Settings search focus ring were tidied.

### Fixed

- Sync page not scrolling on phones; Retry / Ignore buttons squeezed; failed rows losing their buttons during a live sync.
- Pull-to-recheck failing in bulk (timeouts and rate limits); a game fixed with Fix match during a sync no longer appears twice or loses the new match; facts from the old match no longer linger after Fix match / Unlink.
- Details top-bar buttons different sizes; Fix match / Change cover moved into their own card above Playtime & Goal.
- Library history and Logcat could loop re-reading an unreadable file and hid recent entries; date filters now live in a popup opened from a button beside search.
- Option popups for the new sync settings had identical dots; each choice has its own icon.

- Home share dialog error "PER_PAGE is not defined".
- Games added a moment after a sync finished could stay on "Waiting" forever.
- Control matched "Control Resonant" because titles only had to contain each other; matching now requires the same title or a real edition subtitle.
- A source that timed out or was blocked is retried on the next refresh instead of being recorded as already checked.

## [0.1.2] — 2026-11-05

### Added

- **Upcoming** status for games you are waiting on: its own pill with a count on Home, a Home filter option, a "Mark as Upcoming" action, timeline support and its own colour.
- Rotate button in the screenshot viewer: turn any screenshot or thumbnail to landscape inside the viewer only (the rest of the app is not rotated).
- Statistics → Play time redesigned: a summary card (logged time, time left and saved, library value, status bar, pace), a By status list (Completed avg length; Playing to finish; On Hold and Backlog time needed; Dropped time saved; money for each), a card to find missing play times, and a paginated game-by-game breakdown. Metrics are memoized so the page scrolls smoothly.
- Statistics: Library breakdown, Ratings and Activity lists are paginated (10 per page).
- Statistics → Ratings: a Clear all button that removes every rating (with a confirmation).
- Settings → Backups → Export opens an Export page: pick JSON, TXT or CSV, then tick what to include (names always, ratings, reviews). Import List also accepts `.txt` and `.csv` lists (a CSV `Rating` column is read), which are then synced from your sources.
- Home sharing: every group header (for example Playing) has a labelled **Share** button. Its popup has an **Images | PDF** switch. Images: pages that look like the Home list (cover, name, developer · genres, rating, status, hours and a progress bar) in your theme colours, with "Games per page" and "Pages to share" steppers, a paged preview, and Save / Share for the current page or for all chosen pages ("Share all" sends them together). Every page has the group header. Covers and finished pages are cached in IndexedDB, so reopening is fast.
- Home PDF: a real text PDF (not pictures of pages) listing every game in the group in one continuous list: number, cover (or a letter tile when there is none), name, tags, rating and hours, in your theme colours, with Save (to Downloads) and Share.
- Game details: a Share button in the top bar shares that game as a PDF (2–3 A4 pages) or one long image, with checkboxes for details & stats, time to beat, overview, system requirements, tags & languages and all screenshots. It uses the saved metadata (developer, publisher, release date, price, scores, DLC, achievements, HowLongToBeat times and counts, requirements, tags, languages) and has Save and Share.
- Explore has a fixed, shaded top bar like Home; Home and Explore, Details and Settings sub-page headers are translucent and blurred.
- Metadata sync pauses while the app is in the background and resumes when you return (Settings → Metadata → Pause Sync In Background).
- Statistics sub-pages use an icon (following Icon style) instead of a text badge.
- Status chip rows on Add and Details fade at the scrolling edge, show a swipe hint on Add, and start scrolled to the selected status.
- Add Game: the Status chips scroll sideways in one row like the Home pills.

### Changed

- Home: tapping a card's image, name or anywhere on the card opens its details, and Discover cards open details from the image or card too, not just from the name or Details button.
- Home ⋮ menu order is now Edit entry, View Full Details, Add/Remove favorites, the Mark as options, then Remove from Collection; the heart is filled once a game is a favorite.
- Rating Format: switching between 5 stars and 10 points rescales saved ratings (4/5 becomes 8/10 and back) instead of reading old stars as points.
- Restoring a backup keeps each game's saved sources (single or mix) and only fetches details for games that have none; games already in the library get blank ratings, favorites, progress and source details filled in from the backup.
- Logcat times are shown in the device's own time zone with seconds, newest first.
- Progress and Goal accept decimals (for example 62.4), and the quick progress step can be below 1.
- Removed the Games / Sources / Library data tiles from App Info, and the extra helper texts on Discover.
- Home status pills hug their content, the gap between the pills and the first group is smaller, and their order is Playing, Completed, Backlog, Upcoming, On Hold, Dropped, All. The Timeline filter order is This week, This month, All time.
- Quick Rate lists only Completed, Dropped and On Hold games that have no score.
- Home search bar uses the same box as Discover; the Discover header no longer shows the source count or tagline; Back from Metadata Sources returns to Explore or Discover when it was opened from there.
- The ⋮ menu has a solid sheet, centred options and a fixed colour per action that stays distinct with any Main color or theme.
- Every Android device now uses the lighter visual effects (no card entrance animations or layered blur), images far off screen are the only ones unloaded, and sticky bars sit on their own layer, so scrolling is smoother on fast phones.
- A game from a single source now keeps trying to become Mix: new games wait longer for slow sources such as HowLongToBeat, opening details retries in the background (at most every 6 hours), and pull-to-refresh or the refresh button always checks every source.
- Settings → Backups & sync is reordered: storage folder, Export/Import/Restore Preview, Backup schedule, then Include Ratings & Reviews (the default for the Export page checkboxes).
- The Play on Steam / Buy on Steam button no longer shows an underline and fits narrow screens.

### Fixed

- Android launch no longer fetches the whole encrypted library over the native bridge when the database already has it; that call blocked saving, sharing and exporting for about a minute after every start.
- Saving or sharing a share image now shows its result inside the popup; large images no longer stall Android saves (images are kept under about 235 KB and Capacitor payload logging is off).
- Names exports write through the native side so the file is complete even if Android discards the page while Save As is open.
- Discover → Details → "In library · Open" opened "That entry is no longer in your library"; it now opens the saved game.
- Discover showed "+ Add" again for a game that was already added once its details were enriched; matching now uses the source id and original title.
- Discover search could fall back to blank/suggestions after a re-render or on Android keyboards whose Enter key is not reported as Enter; the search now survives re-renders and fires once.
- Home thumbnails stayed blank after searching or filtering until the filter was cleared and the app refreshed.
- Metadata Sync page could not be scrolled while syncing (it rebuilt the list twice a second) and its header was inset instead of full width.
- Backups: ratings, favorites and source identity are no longer lost when restoring over an existing or re-synced library.
- Names lists (.txt / .csv) and old backups without a status import with the default status, so those games appear under a Home group; games already saved without a status are repaired on launch.

## [0.1.1] — 2026-11-04

### Added

- Background metadata sync after importing a list: games are added to the library first, then their details are fetched in the background.
- Floating progress pie with percentage that opens a Metadata Sync page showing what is syncing, what finished, and what failed, with a Retry failed action.
- Pause and resume for metadata sync from the sync page and from the Android progress notification.
- Android progress notification (percentage and "done / total") while metadata syncs.
- Pull-to-refresh on the Home library now syncs every game that has no saved metadata yet.
- IndexedDB library store with one record per game and indexes on status, category, updated and created dates. Existing libraries move over automatically on first launch.
- Data worker: library diffing, IndexedDB writes and (during background sync) merging of multi-source metadata run off the UI thread, with an automatic in-thread fallback where workers are unavailable.
- Adaptive sync concurrency based on CPU cores, device memory, network type, data saver and tab visibility, never above the existing Metadata workers setting.
- Priority network queue: your own requests (opening a game, searching) go ahead of background sync requests on the same source.
- Export List now opens Android's Save as screen and streams the file in small chunks, so large libraries export without crashing; Backup Before Destructive Actions saves quietly into the backup folder.
- Device artwork cache in IndexedDB: covers load from the device first, then online straight away, and the saved folder only fills the cache in the background.
- Currency display now offers 32 currencies, each with its symbol, and an editable exchange rate for the selected currency; prices in Statistics and game details convert between any pair.
- Redesigned App Info page (hero, stat tiles, grouped lists) that follows the Icon style setting.
- Redesigned Home filter sheet with flat sections and wrapping chips.
- Favorites: a heart in the details top bar, a Favorite option in the ⋮ menu, a Favorites filter pill with a count on Home, and a ♥ on favorite cards.
- Statistics → Ratings: rated games are grouped by score (closed by default) and a "Games without a score" list lets you rate games with outline stars, with "Show more" buttons.
- Installed version: App Info shows the version of the installed app instead of a fixed string.

### Changed

- Saving, editing, rating, progress changes, adding and deleting a game now write only that game (plus preferences/history). Preference changes no longer rewrite any games. Bursts of changes are batched into a single write.
- Android folder snapshots are batched (up to 8 seconds, or immediately when the app is backgrounded or a game is deleted); per-game data is saved to the encrypted store right away.
- localStorage now holds only the small startup mirror (preferences and history), removing the 5 MB library size limit.
- Mix fetch no longer waits on a slow or unreachable source: once one source answers, the others get a short grace period before results are merged. Repeated source lookups are cached for the session (a manual refresh bypasses the cache), and background syncs skip unseen intermediate merges.
- Home sorting reuses one collator, and status counts no longer sort games just to count them.
- Timeline and Statistics reduce repeated date formatting, timestamp parsing and full-library scans with shared formatters and lookup maps.
- Android artwork loading caches the saved-games folder listing instead of re-listing it for every batch.
- The splash screen now waits for the saved library to load (up to 1.5 seconds).
- Background sync runs in idle time and yields to pending taps and scrolls.
- Long Home lists skip rendering of off-screen cards (`content-visibility`) and empty cards far from the viewport, rebuilding them before they scroll back, so DOM size and memory stay flat (about 2,000 elements with 5,000 games after scrolling through 850 cards).
- Smoother animations on Android and low-end devices: a three-tier performance mode (low / mid / high, with Android WebViews treated as mid unless the device has 6+ GB and 6+ cores) swaps heavy page, sheet and progress transitions for short fades, removes backdrop blur from dialog scrims, and drops decorative motion on the weakest tier. Taps no longer wait for the double-tap delay, and sheets no longer scroll the page behind them.
- The floating sync pie pulses with a compositor-only ring instead of animating a box-shadow; `transition: all` rules were narrowed to the properties that actually change.
- Sync progress is painted at most once per frame, the sync page re-renders at most twice a second, and the native notification is updated at most once a second (plus immediately on pause, resume and finish).
- Statistics page: activity is counted in one pass over history instead of one scan per day, results are reused until the library, history, range or related preferences change, and long statistics lists skip layout for off-screen rows.
- Game lookups by id use an O(1) position index that is re-validated on every hit, replacing repeated full-library scans on edit, sync and detail paths.
- Changed Dashboard status filters to match Discover source chips, stay in one horizontally scrollable row, and retain readable selected-state text and counts.
- Made page top bars use square corners for a consistent edge-to-edge layout.
- Matched Statistics subpage title sizing and placement to Settings headers so titles fit between the back control and right badge.
- Simplified the Import List preview by removing its repeated section heading while keeping the file summary and confirmation steps.
- Updated the import preview top bar to match other subpages.
- Startup shows the library straight from IndexedDB; the folder and encrypted-store sync runs in the background, and launches no longer re-parse the encrypted copy, rewrite the folder snapshot or re-save every game when nothing changed.
- Folder mirroring, cover caching and the Storage page's cache measurement yield to taps and scrolling, pause while the app is hidden, and stop when you leave the page.
- Storage and Settings pages use a sampled size estimate instead of serialising the whole library; cache sizes are remembered and re-measured only when a cache changes.
- Database folder check no longer lists every game folder when a database file already exists.
- Background metadata sync waits longer for slower sources so imports merge Steam, HowLongToBeat and other enabled sources.
- Edit entry from the three-dot menu opens the game's details page in edit mode.
- Settings → Backups: Folder Sync Delay and Restore Preview now take effect.
- Removed Settings → Tracking's USD-only exchange row in favour of the per-currency rate.
- Importing a list now also writes history (from the backup, or from each game's status) and keeps the backup's own dates, so imported games appear on Timeline and Statistics → Activity.
- Mix fetch has the standard sub-page header and no longer shows the sources panel or the large title block.
- Statistics action buttons (Open full timeline, Find play times) are full-width and easier to tap.
- Launches no longer parse the encrypted copy of the library, rewrite the folder snapshot or re-save every game when nothing changed.

### Fixed

- Home list no longer jumps back to the first batch of cards, or loses your scroll position, when metadata finishes loading, when you pull to refresh, or when the page re-renders. Loaded batches are remembered per group.
- Import progress card is vertically centered on mobile.
- Metadata Sync page layout on small screens, including clipped status labels.
- Home platform filter no longer hides games without platform data or leaves the selected platform unhighlighted; Steam games count as PC.
- Edit entry and View Details from the three-dot menu no longer fail intermittently.
- Add Game no longer opens pre-filled from the last edited game, and its search results collapse once a match is used.
- Discover and Metadata Sync headers sit flush under the status bar.
- Export no longer force-closes the app on large libraries.
- Platform pills in the filter sheet no longer show a pill inside a pill.
- Home grid views (Detailed, Compact, Poster) loaded wide artwork only after slow folder reads; images now show straight away, and Compact is denser.
- Statistics pages did not update when tapping "Show more" or opening a section until something else changed.
- Metadata Sync header sits flush under the status bar.

### Removed

- Settings that did nothing: Backup Password Reminder, Maximum Backup Size, Validate Backup Location, Metadata Retry Limit, Metadata Sync Frequency, Automatic Thumbnail Cleanup, Thumbnail Quality, Storage Warning Limit and Backup Storage Limit.
- Intro lines on the App Info, Logcat and Storage pages.

## [0.1.0] — 2026-11-04

### Added

- IGDB game search and details using a Twitch Client ID and access token.
- Browser-preview HowLongToBeat search and detail requests through the local allowlisted proxy, alongside the Android consent/session flow.
- Mix fetch for combined source search and merged metadata when a result is saved.
- More detailed playtime, activity, ratings, and library statistics pages.
- Touch drag-and-drop ordering for bottom-bar destinations and source priorities.
- Pull-to-refresh on library, Discover, Timeline, Statistics, and source views.
- Inline Steam trailer playback on game detail pages; trailer streams load only when played and their links remain in saved metadata.

### Changed

- Updated responsive layouts for tablet views, including dashboard, details, and statistics pages.
- Refined navigation history so browser and Android system back follow the in-app route stack and dismiss open sheets first.
- Saved discovery additions with source identity, merged provider metadata, and cached artwork for faster reopening and offline access.
- Preferred HowLongToBeat portrait covers for Mix fetch results and detail pages, while keeping landscape artwork for wide backgrounds.
- Deferred off-screen artwork and paged large library lists to reduce rendering and storage work while scrolling.
- Limited blocking touch handlers to active pull-to-refresh and drag gestures to keep regular Android scrolling responsive.
- Fresh-install appearance defaults: Light theme, inline icons, icon-color navigation, icon-only labels, solid background, sharp corners, and Home/Discover/Explore/Settings destinations.
- Updated Settings, source configuration, filter sheets, details actions, and collection cards for clearer mobile and tablet use.

### Fixed

- Home game action menus, including View details and status/color actions.
- Details navigation during metadata loading, source-options back navigation, and deletion returning to the library.
- Missing separators between grouped dashboard game rows.
- Bottom-bar placement and excess page spacing across scrollable screens and settings subpages.
- Discover cards accurately reflecting games already in the library.

### Notes

- HowLongToBeat can still reject requests or require renewed consent/session data.
- Custom sources provide JSON only. A browser endpoint must allow CORS unless requests pass through a supported local preview proxy.
- JSON import currently imports items only; it does not restore history or preferences. JSON and folder backups are plaintext unless separately protected.
- Opening the app with `file://` can block browser metadata requests; use `npm run serve` for browser preview.

Initial tracked version of SavePoint, a local-first game library and playtime tracker for browsers and Android (Capacitor application ID `com.cuemark.savepoint`). Version 0.1.0 includes game status/playtime/rating tracking, Home, Discover, Details, Add Game, Timeline, Statistics, Explore, and Settings; browser localStorage, Android storage and folder backups; provider-based metadata; responsive layouts; and the additions, changes, and fixes listed above.
