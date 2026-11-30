"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const backend = fs.readFileSync(path.join(__dirname, "..", "frontend", "backend", "app.js"), "utf8");

test("selected-folder artwork recovery links stable poster and screenshot filenames", () => {
  const relink = backend.slice(backend.indexOf("function relinkExistingArtwork("), backend.indexOf("function hasCompleteArtworkRefs("));
  const helpers = backend.slice(backend.indexOf("function artworkMimeType("), backend.indexOf("function hasCompleteArtworkRefs("));
  const { relinkExistingArtwork } = new Function(`${helpers}; return { relinkExistingArtwork };`)();
  const candidates = [
    { paths: [["image"]], source: "https://example.test/poster.jpg" },
    { paths: [["cachedDetails", "sections", 0, "items", 0, "image"]], source: "https://example.test/still.jpg" }
  ];
  const files = [
    { name: ".thumbnail.webp", uri: "tree/poster" },
    { name: ".image-1.jpg", uri: "tree/still" }
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(relinkExistingArtwork(candidates, files))), [
    { paths: [["image"]], fileName: ".thumbnail.webp", mimeType: "image/webp" },
    { paths: [["cachedDetails", "sections", 0, "items", 0, "image"]], fileName: ".image-1.jpg", mimeType: "image/jpeg" }
  ]);
});

test("dot-prefixed stems are migrated until a supported image extension is present", () => {
  const helperStart = backend.indexOf("function artworkHasFormatExtension(");
  const helperEnd = backend.indexOf("function isArtworkFileName(");
  const { artworkHasFormatExtension } = new Function(`${backend.slice(helperStart, helperEnd)}; return { artworkHasFormatExtension };`)();
  assert.equal(artworkHasFormatExtension(".thumbnail"), false);
  assert.equal(artworkHasFormatExtension(".image-1"), false);
  assert.equal(artworkHasFormatExtension(".thumbnail.webp"), true);
  assert.equal(artworkHasFormatExtension(".image-1.jpeg"), true);
});

test("folder sync repairs missing or incomplete indexes before taking its fast path", () => {
  const sync = backend.slice(backend.indexOf("async function syncFolderTree("), backend.indexOf("async function save("));
  assert.match(sync, /indexCurrent = Boolean\(diskItem\.id != null\) && hasCompleteArtworkRefs\(diskItem\.localImageFiles, candidates, existingFiles\)/);
  assert.match(sync, /referencesComplete = !candidates\.length \|\| hasCompleteArtworkRefs\(diskRefs, candidates, existingFiles\)/);
  assert.match(sync, /relinkExistingArtwork\(candidates, existingFiles\)/);
  assert.match(sync, /normalizedName = `\$\{fileName\}\.\$\{artworkExtension\(mimeType\)\}`/);
  assert.match(sync, /for \(const oldFile of refreshed\)/);
  assert.match(sync, /plugin\.deleteNestedFile\(\{ uri, dirPath, fileName: oldFile\.name \}\)/);
  assert.match(sync, /fileName: "index\.json"/);
});

test("detail image loader can read image-only folders without index references", () => {
  const load = backend.slice(backend.indexOf("async function loadItemImages("), backend.indexOf("function decodeImageBlob("));
  assert.match(load, /relinkExistingArtwork\(candidates, files\)/);
  assert.match(load, /files\.some\(file => file\.uri && isArtworkFileName\(file\.name\)\)/);
  assert.match(load, /result\.image \|\|= objectUrl/);
  assert.match(load, /imageUrl:\$\{candidate\.source\}/);
});

test("folder hydration limits per-game index reads to rows missing artwork references", () => {
  const listing = backend.slice(backend.indexOf("async function listFolderTreeItems("), backend.indexOf("// Listing the games folder"));
  assert.match(listing, /onlyIds = null/);
  assert.match(listing, /wantedIds\.has\(String\(folder\.name\)\)/);
  const hydration = backend.slice(backend.indexOf("async function hydrateFolderData("), backend.indexOf("function queueFolderDatabaseWrite("));
  assert.match(hydration, /collectImageCandidates\(item\)\.length/);
  assert.match(hydration, /item\.localImageFiles\.length/);
  assert.match(hydration, /onlyIds: needsArtworkRefs\.map\(item => itemDirectoryName\(item\)\)/);
});

test("the selected-folder image repair action copies only local artwork and rescans titles", () => {
  const repair = backend.slice(backend.indexOf("async function repairFolderArtwork("), backend.indexOf("function artworkSignatureKey("));
  assert.match(repair, /syncFolderTree\(payload, uri, \{ onProgress, localOnlyArtwork: true, preserveUnlisted: true \}\)/);
  const sync = backend.slice(backend.indexOf("async function syncFolderTree("), backend.indexOf("async function save("));
  assert.match(sync, /if \(localOnlyArtwork && indexCurrent && referencesComplete && !legacyArtworkNeedsMigration\)/);
  assert.match(sync, /await cachedImageForFolder\(item, candidate\)/);
  assert.match(sync, /for \(const \[candidateIndex, candidate\] of candidates\.entries\(\)\) \{[\s\S]{0,220}localImageFiles\.some\(ref => JSON\.stringify\(ref\.paths\) === JSON\.stringify\(candidate\.paths\)\)/);
  assert.ok(sync.includes("localOnlyArtwork && !/^data:image\\//i.test(candidate.source) ? null : await makeThumbnail(candidate.source)"));
  const cacheLookup = backend.slice(backend.indexOf("async function cachedImageForFolder("), backend.indexOf("function artworkSignatureKey("));
  assert.match(cacheLookup, /getImages\?\./);
  assert.match(cacheLookup, /getThumbs/);
  assert.match(cacheLookup, /getImagesBySignature/);
  assert.match(sync, /if \(plugin\.deleteFile && !preserveUnlisted\)/);
  assert.match(sync, /if \(!preserveUnlisted\) \{\s*const liveIds/);
  const settings = fs.readFileSync(path.join(__dirname, "..", "frontend", "pages", "settings.js"), "utf8");
  assert.match(settings, /data-backup-folder-action="repair"/);
  const app = fs.readFileSync(path.join(__dirname, "..", "frontend", "app.js"), "utf8");
  assert.match(app, /repairFolderArtwork\(items, done/);
});

test("library artwork warmup mirrors existing IndexedDB images into the selected folder", () => {
  const warmup = backend.slice(backend.indexOf("async function cacheLibraryImages("), backend.indexOf("async function syncCachedArtworkToFolder("));
  assert.match(warmup, /await syncCachedArtworkToFolder\(items\)/);
  const mirror = backend.slice(backend.indexOf("async function syncCachedArtworkToFolder("), backend.indexOf("function itemFingerprint("));
  assert.match(mirror, /folderWriteQueue\.catch\(\(\) => \{\}\)\.then\(async \(\) =>/);
  assert.match(mirror, /syncFolderTree\(\{ items: rows, history: \[\], preferences: \{\} \}, uri, \{ localOnlyArtwork: true, preserveUnlisted: true \}\)/);
});
