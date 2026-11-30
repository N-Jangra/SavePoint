"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("frontend/backend/app.js", "utf8");
const start = source.indexOf("  function artworkSignatureKey(source) {");
const end = source.indexOf("\n  async function loadItemImages(", start);
const helpers = new Function(`${source.slice(start, end)}\nreturn { artworkSignatureKey, artworkSignatureVariants };`)();

test("TVmaze image size variants share one local artwork identity", () => {
  const poster = "https://static.tvmaze.com/uploads/images/original_untouched/0/1239.jpg";
  const saved = "https://static.tvmaze.com/uploads/images/medium_portrait/0/1239.jpg";
  assert.equal(helpers.artworkSignatureKey(poster), helpers.artworkSignatureKey(saved));
  assert.ok(helpers.artworkSignatureVariants(poster).includes(saved));
});
test("unrecognized image hosts retain exact URL identity", () => {
  const url = "https://images.example/uploads/images/full/poster.jpg";
  assert.deepEqual(helpers.artworkSignatureVariants(url), [url]);
  assert.equal(helpers.artworkSignatureKey(url), url);
});

test("a hydrated local cover does not hide the canonical remote cover from persistence", () => {
  const app = fs.readFileSync("frontend/backend/app.js", "utf8");
  const start = app.indexOf("  function collectAllImageCandidates(item) {");
  const end = app.indexOf("\n  const imageHash", start);
  const { collectAllImageCandidates } = new Function("imageStorage", `${app.slice(start, end)}\nreturn { collectAllImageCandidates };`)("all");
  const item = { id: "game-1", image: "https://store.example/poster.jpg", localThumbnailData: "blob:hydrated-cover" };
  const poster = collectAllImageCandidates(item).find(candidate => candidate.paths.some(path => path.join(".") === "image"));
  assert.equal(poster.source, item.image);
});

test("the benchmark enumerates the same saved-image keys used by detail-art reads", () => {
  const start = source.indexOf("  const imageHash = value =>");
  const end = source.indexOf("  const imageObjectUrls =", start);
  const helpers = new Function("collectImageCandidates", `${source.slice(start, end)}\nreturn { artworkCacheEntries };`)(() => [{
    source: "https://store.example/game-cover.jpg", paths: [["image"], ["cachedDetails", "portraitImage"]]
  }]);
  const item = { id: "game-2" };
  const entries = helpers.artworkCacheEntries(item);
  assert.equal(entries.length, 2);
  assert.notEqual(entries[0].key, entries[1].key);
  assert.deepEqual(entries.map(entry => entry.path), [["image"], ["cachedDetails", "portraitImage"]]);
  assert.equal(entries[0].signature, entries[0].cacheSignature);
  assert.equal(entries[0].source, "https://store.example/game-cover.jpg");
});
