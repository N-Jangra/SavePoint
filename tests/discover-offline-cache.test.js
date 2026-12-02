"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");
const store = fs.readFileSync(path.join(__dirname, "../frontend/backend/idb-store.js"), "utf8");

test("Discover suggestions persist by source and category in IndexedDB and remain available stale offline", () => {
  assert.match(app, /getMetaValue\?\.\(storageKey\)/);
  assert.match(app, /typeof window\.SplitAppIDB\?\.setMetaValue === "function"/);
  assert.match(app, /const legacyFetchedAt = Date\.parse\(String\(legacy\?\.day \|\| ""\)\)/);
  assert.match(app, /version: 1, fetchedAt: legacyFetchedAt, sections: legacy\.sections/);
  assert.match(app, /const record = \{ version: 1, fetchedAt: Date\.now\(\), sections \}/);
  assert.match(app, /await window\.SplitAppIDB\.setMetaValue\(storageKey, migrated\)/);
  assert.match(app, /function cachedDiscoverSections\(record, \{ forceRefresh = false, offline = false, now = Date\.now\(\) \} = \{\}\)/);
  assert.match(app, /Math\.max\(0, now - fetchedAt\) < 24 \* 60 \* 60 \* 1000/);
  assert.match(app, /return !forceRefresh && \(fresh \|\| offline\) \? record\.sections : null/);
  assert.match(app, /Showing saved suggestions from/);
  assert.match(app, /setMetaValue\?\.\(`discover-shelf-v1:\$\{cacheKey\}`, record\)/);
  assert.match(store, /VERSION = 7/);
  assert.match(store, /createObjectStore\("discover-art"/);
  assert.match(store, /getDiscoverArt/);
  assert.match(store, /maxEntries = 256, maxBytes = 48 \* 1024 \* 1024/);
});
