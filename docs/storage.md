# SavePoint storage

Selected-folder artwork is the rebuildable source for files whose IndexedDB
blobs are absent. Local-only repair preserves unreferenced files; a full sync
prunes old artwork only after it writes a complete, non-empty replacement set.
When an item's stored file references are incomplete, detail loading reconstructs
them from the stable `.thumbnail` and `.image-N` filenames.

## Native detail cache

On ARM64 Android, the optional Rust data core keeps a small FIFO cache of serialized detail records used after the WebView releases them from memory. Cache hits do not update eviction order; IndexedDB remains durable and authoritative. Each entry is tied to a detail revision, so stale data becomes a miss. JavaScript continues to own network fetches, IndexedDB transactions, and recovery. Browser builds, unsupported ABIs, cache misses, and native errors use the IndexedDB path. Image Blobs do not cross JNI. The cache follows Library memory mode (Automatic up to 8 MiB, Low 3 MiB, Minimum 1 MiB, Off 0), with 4 MiB per-record and 16 MiB total hard caps. Source and build commands are in [rust-data-core](../rust-data-core/README.md).

In Rust and combined modes, SavePoint releases hydrated provider details from JavaScript memory according to the Library memory setting. Row facts and a URL-only `detailGalleryUrls` projection stay on the item so list metadata and profile art choices survive release; full detail sections are reloaded from Rust or IndexedDB when the Details page opens again.

## Artwork cache and folder pack

SavePoint stores artwork Blobs in IndexedDB and can mirror them into per-game
`art.pack` files in the selected folder (the pack index is stored by Android as `art.index.json`; lookups accept both names). Artwork trim is persisted-only: it
removes rows only when `persisted` is true, which is set after pack verification
or a successful pack refill. Replacing a cache row resets that marker unless
the new bytes have just been verified in the pack. With no selected folder,
normal cache writes remain unpersisted and are not removed by app-level artwork
trim. This does not prevent the browser or WebView from evicting origin storage;
Settings reports its persistence grant and usage estimate for that reason.
Legacy `.image-*` files remain available during pack migration until native
device verification is complete. Migration also repairs missing or
signature-mismatched keys in a partial existing pack. Native migration reads
each legacy image with a 16 MiB cap, appends in batches capped at 4 MiB of image
bytes, and only reports verified key/signature pairs. Current folder sync also writes legacy image
files for prior-version compatibility, so the pack has not yet reduced total
production write-call count.
During lazy migration, only native-verified pack key/signature pairs become
eligible, and persisted IndexedDB Blobs are read back from those pack records
rather than copied from possibly stale cache or legacy-file bytes.

The SPK1 native writer skips unchanged records and verifies the latest stored
signature and checksum for every requested key. Replacements compact through a
verified temporary pack; `art.pack.previous` is retained until the rewritten
index is read back and checked.

## Cover backfill

Detail image collection keeps the provider cover URL as its source even when a title currently displays a local object URL. That lets a cache miss be persisted to IndexedDB on the next online cache pass instead of accidentally discarding the remote source.

## Artwork source matching

Detail artwork stays in the IndexedDB `images` store and is linked by image source signature. For TVmaze, detail hydration also checks the known `original_untouched`, `medium_portrait`, and `medium_landscape` variants of the same upload path. This lets an already saved cover satisfy a detail URL that requests another size while preserving exact matching for other hosts.

## Portable storage and durability

IndexedDB is WebView origin storage, not a file in `/sdcard/Android/data`. On Android it is stored inside the app's private WebView profile, under `app_webview/Default/IndexedDB/https_localhost_0.indexeddb.leveldb` (plus a sibling `.blob` directory for large values). For the installed debug test package, ADB can inspect it with `adb shell run-as com.cuemark.savepoint.test ls app_webview/Default/IndexedDB`; production uses `com.cuemark.savepoint` instead of the `.test` suffix. It is a LevelDB database, not one portable SQLite/JSON file, and the app should access it through IndexedDB. Startup makes a best-effort request for Chromium persistent-storage status; the tested Android WebView returned `false` from `navigator.storage.persisted()`, so this request does not guarantee protection from storage pressure. In addition to the internal Keystore-backed records, Android now keeps an encrypted per-title recovery mirror under `/sdcard/Android/data/<package>/files/CueMark/SavePoint/` (`records/*.enc`, `meta.enc`, and any legacy `state.enc`). The first full startup backfills every library record from IndexedDB in small background batches; later title changes/deletions update individual files atomically. If IndexedDB and the internal record store are empty, the app can recover titles and metadata from this mirror. Inspect the test mirror with `adb shell ls -la /sdcard/Android/data/com.cuemark.savepoint.test/files/CueMark/SavePoint`. App-specific storage survives cache clearing, but Android removes it when app data is cleared or the app is uninstalled. The selected Storage Access Framework folder is the portable database/artwork mirror; artwork blobs remain in IndexedDB and/or that selected folder. Export a `.json.gz` backup or a password-protected `.sqx` transfer file for device migration/recovery. `.sqx` uses PBKDF2-SHA-256 (310,000 iterations) to derive an AES-256-GCM key and encrypts independently authenticated chunks; do not lose the password.

Encrypted `.sqx` transfers include the full library, source links, saved details, ratings, preferences, history, and cached artwork found in IndexedDB and the selected folder. Imports remap saved image paths and restore backup preferences and activity history. Sender folder URIs are discarded because Android SAF permissions are device-local. Save the transfer through Android's Save As picker, share it directly from Settings → Backups → Export, or send the saved file from a file manager and import it on another device. Android shows export progress and completion notifications when notifications are allowed.

## Library state

The app state is `{ items, history, preferences }`. Games are stored in **IndexedDB** (`savepoint_library`: `items` for games, `meta` for preferences and history, `details` for full provider data, `images` for saved detail artwork, and `thumbs` for the bounded cover cache); only a small mirror stays in localStorage under `splitapp_savepoint_v1`.

- **Browser preview:** IndexedDB is the state store; the localStorage mirror holds preferences and history for fast startup. Saves are scoped (only changed games are written) and run in a data worker.
- **Startup:** the library is shown straight from IndexedDB; the folder database and encrypted store are reconciled in the background, and changes made while that runs win. The folder snapshot is rewritten only when it is behind the device.
- **Artwork:** covers and detail images load from the IndexedDB cache, then the selected folder can refill missing entries before online fallback. Background warming reads saved details one title at a time, consolidates folder mirroring and yields while a Details page is open. Deferred image URLs stay alive until their lazy-loaded images activate. On RMX3242, Assassin's Creed II loaded all six screenshots offline after its IndexedDB image and thumbnail caches were cleared; full-library coverage remains pending.
- **Export:** Settings → Backups → Export writes Android backups through the system Save as screen (backup-before-destructive saves quietly into the configured backup folder). Browser exports load each game's saved artwork through the IndexedDB image cache and stream JSON entries into the browser Save File picker when available; other browsers download the generated JSON. JSON, TXT and CSV exports can include or omit ratings; written reviews and notes are excluded from SavePoint exports. Artwork remains stored in IndexedDB and is embedded into JSON backup entries when available.
- **Android:** `frontend/backend/app.js` still writes the full state to localStorage as a compatibility mirror. When the `EncryptedStore` plugin is available, it stores each item as an individually encrypted native record and stores history/preferences together as encrypted metadata. The same encrypted values are mirrored atomically into app-specific external files. On load, the internal native store is preferred; if it has no item records, the app reads the external mirror. Native history/preferences merge over mirror values.
- **Android folder database:** SavePoint opens directly from its app-private local store, so the library remains usable if no shared folder has been selected yet. A shared Storage Access Framework folder can be selected in Settings → Backups; its permission is remembered in Android preferences and its URI in localStorage. Once selected, the folder contains `<app-key>_database.json` and `<app-key>-db/database.json`, each with `{ items, history, preferences }`. The in-folder database takes precedence on startup, then the root compatibility database, so the same folder can restore the library after reinstalling. If neither database exists, SavePoint can rebuild the collection from `<app-key>-db/games/<item-id>/index.json` records. A dated `<app-key>-backup-YYYY-MM-DD.json` export can also initialize the database when the main files are absent. If a previously selected folder becomes unavailable, startup asks the user to choose it again rather than silently switching away from that folder's data.
- **Android item and image mirror:** every saved game is mirrored to `<app-key>-db/games/<item-id>/index.json`, including its description, provider identifiers, status, progress, cached provider details, and other item fields. The Add Game gallery and camera controls place picked cover bytes in app state; folder sync writes the cover and cached detail/gallery images as adjacent `.thumbnail` and `.image-*` files. Images are reduced to a maximum 500-pixel WebP when supported; each file's MIME type and the JSON paths it serves are recorded in `localImageFiles`. Inline image data is removed from portable JSON, including image data nested inside cached provider details, so the same bytes are not duplicated in JSON. If WebView cannot fetch a provider image because of CORS, the Android plugin downloads and downsizes it natively. Startup hydrates the cover for collection cards; details load their image files on demand. The central `database.json` is the collection index; each per-game `index.json` is the full portable game record and is written first, allowing startup to recover the latest item fields if a save was interrupted before the central index was updated. A `.nomedia` marker keeps Android gallery apps from indexing app artwork.
- **Folder traversal:** the Android SAF bridge accepts both the selected root URI and child-folder URIs when listing files. It uses the URI's current document ID so restore can descend from the database folder into the games directory and each game's image files.
- **Browser-only artwork:** when Android folder storage is unavailable, the localStorage mirror retains locally selected cover bytes so a browser reload does not lose them. Transient detail-gallery bytes are loaded from the folder when requested and are not duplicated into the browser mirror.
- **Activity history:** status changes to Dropped, Completed, On Hold, Playing, and Upcoming are recorded in activity history storage and feed Statistics → Activity. Other library edits and progress updates are stored there too.
- **Android encryption:** `EncryptedStorePlugin` encrypts values with AES-GCM. API 23+ uses an AES key in Android Keystore; API 22 uses a randomly generated AES key wrapped by an RSA key held in Android Keystore.

The Android plugin encrypts native records, but the app continues to maintain a localStorage mirror and plain JSON databases in the user-selected folder. Neither should be treated as encrypted storage. Exported JSON and folder TAR backups are also plaintext unless protected separately by the user.

## Saved provider data

Opening a game's details, adding a metadata result, or using **Fetch details** on Statistics can save provider data in `cachedDetails` and a compact `facts` summary on the item. Sources can include HowLongToBeat completion targets, RAWG average hours, IGDB details, and other provider fields. On Android these are part of the saved item and are mirrored to native storage and, when selected, the folder `index.json`. With image storage enabled, cached detail artwork is copied into adjacent `.image-*` files for offline use. **Settings → Metadata & Storage** shows estimated library/cache usage and provides cache-clearing controls. Browser caching and Android folder image storage are separate mechanisms.

## Metadata cache

JSON GET metadata responses are stored in browser Cache Storage under `splitapp_savepoint_metadata`. Fresh cache entries are reused for six hours, and stale entries can be used after request failures unless the Offline Fallback preference is set to `none`. Requests with an API key in `key`/`apikey` query parameters, IGDB and HowLongToBeat POST searches, and HTML text requests are not cached by this JSON cache. See [metadata analysis](metadata-analysis.md).

## Backups and secrets

When `Backup Schedule` is set to Daily, changed data refreshes one `<app-key>_backup-YYYY-MM-DD.tar` snapshot in the selected folder. It contains the full `<app-key>-db` tree (central JSON database, per-game JSON records, and image files) plus a portable root JSON database copy. The configured retention count removes older SavePoint TAR and native `.sqdb` background snapshots. The native `.sqdb` format is an encrypted-state snapshot and does not include the separate folder image files.

JSON and `.sqx` transfer exports include preferences, which can contain configured API keys; treat them as sensitive. The `.sqx` transfer is password-encrypted; ordinary JSON and TAR folder snapshots are not. On Android, the import picker accepts `.sqx` and binary MIME files as well as JSON, gzip, TXT and CSV backups. **Encrypted transfer file → Create** opens Android's document picker; **Share encrypted transfer → Share** builds the file in bounded chunks and opens the system share chooser directly. Transfers include artwork already present in IndexedDB's saved image cache or the selected folder, and restore included image data, activity history and preferences. Cached image reads run in small parallel groups, reduced further on low-memory devices. Uncached images are not fetched during export. Native `.sqdb` background backups use a separate, device-bound format.

## Scope

The key and cache names are app-specific to SavePoint. This local storage model does not provide account sync or remote backup by itself. See [database analysis](database-analysis.md) for the data model and read/write sequence.


## Logcat and library history files (0.1.3)

Next to `games/`, `.nomedia` and `database.json`, `savepoint-db/` holds `logcat.json` and `library-history.json`: the full history, newest first (capped at 20,000 entries each). The device keeps only the latest 200 logcat entries and 400 history entries for quick display; the Logcat and Library history pages load the full files and can search all of it. Clear them from either page or from Settings → Storage ("Clear logcat", "Clear library history"), which empties the files too. Without a chosen storage folder, only the recent local copy exists.

Both pages also have **From** and **To** date pickers (inclusive, whole days) that combine with the text search; "Clear dates" resets them.

## Transfers: progress, notifications and images (0.1.10)

- `.sqx`/JSON imports report **bytes read** from the file while reading (`SplitAppBackupStream.parseFile(file, { onBytes })`), then count games saved and images cached. The same percentage drives the import page, the floating transfer button and the Android notification (`ShareIntent` plugin, `kind: "import"`).
- Export and import move a game's images concurrently (up to 4 per game; imports process 3 games at once, 2 on low-memory devices). Images travel inside the file as data URLs and are written back to the artwork cache by path.
- An ongoing export/import notification is cancelled when the activity is destroyed, swept on the next launch, and expires after two minutes without updates.
- Trailer links (`videos` sections: mp4, webm or HLS) are stored with the game in `cachedDetails`, so they remain available as fallback links offline.

## Achievements page performance (0.1.10)

- `entries()` caches its last result keyed by the library array, its length, the sum of `updatedAt` stamps and the favourite count; a changed library recomputes. The profile, the achievements page, award checks and shares all share that result.
- Badge placeholders are static (no `ach-shimmer` animation), `.ach-section` and grid tiles use `content-visibility:auto`, and badge images are `loading="lazy" decoding="async"`.

## Game details, RAWG and profile (0.2.0)

- RAWG details load up to 120 achievements (40 per page) and keep them in the game's `cachedDetails` (IndexedDB, like every other detail section). Games saved by an older version only held 8, so they are refreshed once when opened online. RAWG requests are spaced 0.15 s apart instead of the 1.2 s used for other hosts, because one game page needs several calls.
- API keys are entered only on a source's options page (`#settings/source-options?id=<source>`); the Metadata Sources list no longer shows key fields.
- Hidden profile sections are stored in `localStorage` as `savepoint_profile_hidden_sections` (an array of section keys); they are excluded from the profile page but stay in the reorder sheet.
- Quick Setup keeps a per-session cache of HowLongToBeat search results and cancels the previous request when you keep typing.

## Artwork storage settings

Settings → Storage → Artwork storage controls how artwork is kept in the selected folder. **Artwork files**: *Images and packs* (default), *Images only* (no packs) or *Packs only* (no new gallery image files; the poster thumbnail stays a file). **Stored image size**: 500, 800, 1000 or 1280 px for backdrops, screenshots and gallery pictures (posters stay 500 px). Switching deletes nothing and sizes apply to artwork saved from now on. Folder Sync Delay defaults to 5 seconds.

## Artwork folder check

Settings → Storage → Artwork folder → "Check artwork folder" lists the title folders and reports how many titles have a pack, picture files only, only a poster thumbnail or nothing, how much space each kind uses, a per-category breakdown and the five largest titles. It only lists folders and file sizes; it never writes or deletes.

## Artwork pack backfill

Settings → Storage → Artwork packs → "Build artwork packs" builds `art.pack` for every game folder from its existing picture files (`SplitAppBackend.backfillArtPacks`). It never deletes picture files, skips games whose pack is already complete, pauses while the app is hidden, while you scroll or tap and during a metadata sync, and also runs once automatically when the app is idle. It does nothing in Images only mode.

## Storage page wording and price data (0.2.4)

Settings → Storage lists Storage health after Storage breakdown and has an Image cache note: with a storage folder selected a verified copy is also saved there, so automatic cleanup may free the cached copy and reload it from the folder; without a folder the cache is the only offline copy, kept by automatic cleanup but removed by "Clear image cache".

Steam prices are stored in two places. The game itself keeps `facts.price`, `facts.priceValue` and `facts.priceCurrency` (and the details copy of the price) after a refresh, so Statistics and the details page work offline. A small 12-hour lookup cache of Steam's per-currency prices for games opened from sources lives in localStorage under `<app key>_steam_prices`.

## Thumbnails refresh and artwork names (0.2.5)

- Profile ⋯ → Refresh thumbnails opens a page that runs posters, linked sources, media, achievements, folder save and art packs. It opens idle; Start, Pause, Resume and Stop control it.
- Linked-source details (RAWG screenshots and achievements, HowLongToBeat, Steam, FreeToGame) are fetched once per game and kept; media and achievement icons are cached on the device, then written to the game's folder as one art pack plus a poster file.
- Picture files are named `.image-<hash of source URL>`; old `.image-N` files stay and keep working. Art packs are written by one queue.
- Discover shelves and Steam lists are cached for 24 hours (database meta values). A Discover result saved while a source was failing is fetched again after ten minutes.

## Backups and restore (0.2.7)

- Backups include the saved details of unopened games and the custom status list.
- Automatic backups copy the data before the change that triggers them.
- Edits made while the library loads are kept.
- An empty Discover result is not cached.

Folder writes read saved details back from the database first, so `database.json` and each game's `index.json` carry them.

## Secrets, backups and widget data (0.2.6)

- API keys and cookies are left out of the folder database and plain backups; password-protected transfers still carry them.
- Folder restore reads `.json` and gzip-compressed `.json.gz` backups.
- The widget keeps a small summary (status counts, monthly counts and up to four titles) in the app's private preferences. It is not shown while App lock is on.
- Android system backup is off.
