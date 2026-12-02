"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const backend = fs.readFileSync(path.join(root, "frontend/backend/app.js"), "utf8");
const frontend = fs.readFileSync(path.join(root, "frontend/app.js"), "utf8");

test("folder list hydration retains managed Blob URLs, not base64 data URLs", () => {
  const start = backend.indexOf("async function hydrateThumbnails(items, onBatch, { background = false } = {})");
  const end = backend.indexOf("async function repairFolderArtwork", start);
  assert.ok(start >= 0 && end > start);
  const hydrate = backend.slice(start, end);
  assert.match(hydrate, /imageObjectUrl\(key, sig, blob\)/);
  assert.match(hydrate, /imageObjectUrl\(`\$\{String\(item\.id\)\}:l`/);
  assert.doesNotMatch(hydrate, /item\.local(?:Portrait|Thumbnail|Landscape)Data\s*=\s*`data:/);
  assert.doesNotMatch(backend, /item\.local(?:Portrait|Thumbnail)Data\s*=\s*`data:/);
  assert.match(frontend, /if \(\/\^blob:\/i\.test\(dataUrl \|\| ""\)\).*fetch\(dataUrl\)/s);

  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, "frontend/components/library.js"), "utf8"), vm.createContext({ window, Intl, Map, Set, Object, Array, String, Number, Math }));
  const item = { id: "stale", title: "Stale folder art", status: "Playing", category: "game", image: "https://images.example/cover.jpg", localThumbnailData: "blob:revoked", thumbnailPath: ".thumbnail" };
  const library = window.SplitAppLibrary.create({
    prefs: { dashboardView: "list", showThumbnails: true, categoryColors: {}, mainColor: "#123456", dashboardRowActions: "quick", showRatings: true, showProgress: true, ratingFormat: "5-point", favoritesOnly: false, dashboardSort: "title" },
    items: [item], activeCategory: "all", category: () => ({ icon: "gamepad", color: "#123456", unit: "hours" }), labelCategory: value => value,
    esc: value => String(value), isLocalImageUrlAvailable: () => false
  });
  const html = library.card(item);
  assert.match(html, /data-local-item-id="stale"/);
  assert.doesNotMatch(html, /data-lazy-src="blob:revoked"/);
});
