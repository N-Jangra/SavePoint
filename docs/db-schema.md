# SavePoint data schema

SavePoint stores its canonical library in IndexedDB database `savepoint_library` (schema version 6). The `items` store contains one row per game, `meta` stores history and preferences, `details` keeps full provider details separate from list rows, `thumbs` holds the bounded cover cache, and `images` holds saved detail artwork with a `sig` index for source-URL recovery. TVmaze artwork lookups recognize `original_untouched` and `medium_*` sizes as variants of the same asset. Saves update only changed games through a data worker when available. The `localStorage` key `splitapp_savepoint_v1` is a small startup/compatibility mirror, not the canonical full library:

```json
{
  "items": [],
  "history": [],
  "preferences": {}
}
```

This is the app-state/JSON shape. While IndexedDB is healthy, its localStorage mirror has an empty `items` array; if IndexedDB is unavailable, SavePoint falls back to storing the full item list there.

## Library item

The add/edit flow writes these core fields. Additional source fields are retained when a discovery result is added.

| Field | Meaning |
|---|---|
| `id` | UUID used as the local item identifier. |
| `title` | Required game title. |
| `category` | `game` for every current entry. |
| `status` | One of the configured game statuses: Backlog, Playing, On Hold, Dropped, Completed, or Upcoming. |
| `originKeys`, `originYear` | Catalog identity captured when a game is added from Discover (`id:<source>:<providerId>` and `t:<title>`), used to keep "In library" matching after enrichment renames it. |
| `mixTriedAt` | Timestamp of the last attempt to upgrade a single-source game to Mix; details retry at most every 6 hours. |
| `ratingExact` | The exact 10-point score kept while ratings are shown as 5 stars, so switching back restores it. |
| `progress` | Nonnegative playtime value, in hours. |
| `rating` | Numeric rating; the UI uses 1–5 or 1–10 according to the rating preference. Zero means no rating. |
| `goal` | Nonnegative playtime goal, in hours; zero means no goal. |
| `image`, `description` | Artwork reference and game summary. A gallery/camera cover is held as transient `localThumbnailData` in the app state and written as an image file in the selected Android folder; portable JSON omits the base64 data. |
| `createdAt`, `updatedAt` | Unix epoch timestamps in milliseconds. |
| `metadataSource`, `providerId` | Optional registry key and provider ID used for source-backed details. |
| `thumbnailPath`, `thumbnailMime`, `localImageFiles` | Android folder mirror references for the cover and cached image files. Image bytes are kept in adjacent files, not repeated in the portable item JSON. |
| `cachedDetails` | Last provider details (see [metadata analysis](metadata-analysis.md)), including all gallery, series, achievement and team images; their images are turned into thumbnails and stored beside the item. |
| `facts` | Provider-independent summary (play time, price, developers, requirements, names, team) used by Statistics. |
| `localImageData`, `localThumbnailData` | Transient in-memory image data; not written to portable JSON. |
| `url`, `year`, `subtitle`, `fields`, … | Optional provider result/detail fields. Provider results can include additional properties and the app currently preserves them in the item JSON. |

## Activity history

Each activity record has `{ "itemId", "title", "action", "status", "at" }`. Activity views join `itemId` (or the title) to a saved game to show its cover. `at` is a Unix epoch timestamp in milliseconds. The app prepends records for add, update, progress changes, discovery add, and delete. Deletion history retains the item ID/title even after the corresponding item is gone.

## Preferences

Preferences are a flat object for settings, with nested objects where needed. Important groups include appearance/navigation (`theme`, `font`, `categoryColors`, `navBar`), library display and tracking, backup/storage limits, and metadata (`metadataSources`, `metadataSourceOrder`, `apiKeys`, `customSources`, `sourceOptions`). The metadata registry removes source preferences for unknown providers. Built-in registry keys are `freetogame`, `steamdb`, `howlongtobeat`, `rawg`, and `igdb`; custom sources use runtime keys in the form `custom:<id>`.

## Export and import

Export format:

```json
{
  "app": "SavePoint",
  "version": 1,
  "exportedAt": "ISO-8601 timestamp",
  "items": [],
  "history": [],
  "preferences": {}
}
```

Manual list imports validate titles, normalize category to `game`, and skip duplicates; their behavior depends on the selected import flow. Full JSON backups and password-protected `.sqx` transfers can also carry library history, preferences and cached artwork, as described in [storage](storage.md). Games restored with saved details are not fetched again, so their original source (single provider or Mix) is kept.

**Ratings and reviews.** The Export page (Settings → Backups → Export) lets you pick JSON, TXT or CSV and whether ratings and reviews are included; for JSON that controls whether manual exports contain `rating`, `ratingExact`, `review`/`reviews` and `notes`. Automatic safety backups always keep everything.

**Names lists.** TXT writes one title per line (optionally with rating/review); CSV writes `Title,Year,Status[,Rating][,Review]`. Import List also accepts these files: a `.txt` line or the first/“Title”/“Name” column of a `.csv` becomes a game with default status (a `Status` column is honoured), and its details are then fetched from the enabled sources.

**Rating scale.** `rating` follows Settings → Dashboard → Rating Format. Switching between 5 stars and 10 points rescales saved ratings (×2 up, ÷2 rounded down); the exact 10-point score is kept in `ratingExact` so switching back restores it.

See [database analysis](database-analysis.md) for how this shape is read and written and [storage](storage.md) for browser/native persistence details.
