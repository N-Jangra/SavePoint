"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const backend = fs.readFileSync(path.join(__dirname, "..", "frontend", "backend", "app.js"), "utf8");

test("selected-folder artwork recovery links stable poster and screenshot filenames", () => {
  const relink = backend.slice(backend.indexOf("function relinkExistingArtwork("), backend.indexOf("function hasCompleteArtworkRefs("));
  const helpers = backend.slice(backend.indexOf("function artworkMimeType("), backend.indexOf("function hasCompleteArtworkRefs("));
  const { relinkExistingArtwork, artworkStem } = new Function(`${helpers}; return { relinkExistingArtwork, artworkStem };`)();
  const candidates = [
    { paths: [["image"]], source: "https://example.test/poster.jpg" },
    { paths: [["cachedDetails", "sections", 0, "items", 0, "image"]], source: "https://example.test/still.jpg" }
  ];
  const files = [
    { name: ".thumbnail.webp", uri: "tree/poster" },
    { name: `${artworkStem(candidates[1])}.jpg`, uri: "tree/still" }
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(relinkExistingArtwork(candidates, files))), [
    { paths: [["image"]], fileName: ".thumbnail.webp", mimeType: "image/webp" },
    { paths: [["cachedDetails", "sections", 0, "items", 0, "image"]], fileName: `${artworkStem(candidates[1])}.jpg`, mimeType: "image/jpeg" }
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
  assert.match(sync, /const candidatesAreComplete = Boolean\(item\.cachedDetails && !item\.cachedDetails\.compact\) && imageStorage === "all";\s*if \(!localOnlyArtwork && candidatesAreComplete && candidates\.length && imageWritten && plugin\.deleteFile && existingItem\)/, "incomplete or local-only artwork passes must preserve existing folder files");
  assert.match(sync, /plugin\.deleteNestedFile\(\{ uri, dirPath, fileName: oldFile\.name \}\)/);
  assert.match(sync, /fileName: "index\.json"/);
});

test("detail image loader can read image-only folders without index references", () => {
  const load = backend.slice(backend.indexOf("async function loadItemImagesCore("), backend.indexOf("function decodeImageBlob("));
  assert.match(load, /relinkExistingArtwork\(candidates, files\)/);
  assert.match(load, /hasCompleteArtworkRefs\(indexedCandidateRefs, candidates, files\)/, "partial index references must be rebuilt from the folder's stable artwork filenames");
  assert.match(load, /savedArtworkRefs/);
  assert.match(load, /files\.some\(file => file\.uri && isArtworkFileName\(file\.name\)\)/);
  assert.match(load, /result\.image \|\|= objectUrl/);
  assert.match(load, /imageUrl:\$\{candidate\.source\}/);
});

test("deferred detail images keep their object URLs live before activation", () => {
  assert.match(backend, /const imageObjectUrlIsLive = url => \[\.\.\.document\.images\]\.some\(image => image\.currentSrc === url \|\| image\.src === url \|\| image\.dataset\.lazySrc === url\)/);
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
  assert.ok(sync.includes("localOnlyArtwork && !/^data:image\\//i.test(candidate.source) ? null : await makeThumbnail(candidate.source, artworkEdgeFor(candidate))"));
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
  assert.match(warmup, /const mirrored = \[\]/);
  assert.match(warmup, /shouldContinue\(\)/);
  assert.match(warmup, /syncCachedArtworkToFolder\(mirrored\)/);
  assert.match(warmup, /imageStorage === "all"/);
  assert.match(backend, /async function artworkItemForWarmup\(item\)[\s\S]*?window\.SplitAppIDB\?\.getDetails/);
  assert.match(warmup, /warmLibraryItemArtwork\(item\)/);
  const itemWarmup = backend.slice(backend.indexOf("async function warmLibraryItemArtwork("), backend.indexOf("async function cacheLibraryImages("));
  assert.match(itemWarmup, /await artworkItemForWarmup\(item\)/);
  assert.match(itemWarmup, /await loadItemImages\(artworkItem, \{ background: true \}\)/);
  assert.match(itemWarmup, /cacheItemImages\(artworkItem\)/);
  assert.ok(itemWarmup.indexOf("loadItemImages(artworkItem, { background: true })") < itemWarmup.indexOf("cacheItemImages(artworkItem)"));
  const mirror = backend.slice(backend.indexOf("async function syncCachedArtworkToFolder("), backend.indexOf("function itemFingerprint("));
  assert.match(mirror, /folderWriteQueue\.catch\(\(\) => \{\}\)\.then\(async \(\) =>/);
  assert.match(mirror, /syncFolderTree\(\{ items: rows, history: \[\], preferences: \{\} \}, uri, \{ localOnlyArtwork: true, preserveUnlisted: true \}\)/);
});

test("background artwork warmup yields to the Details page and resumes after leaving", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "frontend", "app.js"), "utf8");
  assert.match(app, /cacheLibraryImages\?\.\(items, \{ shouldContinue: \(\) => page !== "details" \}\)/);
  assert.match(app, /previousPage === "details" && page !== "details"[\s\S]*?Promise\.resolve\(window\.SplitAppBackend\?\.cacheLibraryImages/);
});

test("library warmup reloads full details when the restored item only has a compact placeholder", async () => {
  const helper = backend.slice(backend.indexOf("async function artworkItemForWarmup("), backend.indexOf("async function cacheLibraryImages("));
  let reads = 0;
  const full = { sections: [{ kind: "gallery", items: [{ image: "https://example.test/screenshot.jpg" }] }] };
  const load = new Function("window", `${helper}\nreturn artworkItemForWarmup;`)({ SplitAppIDB: { async getDetails(id) { reads++; assert.equal(id, "game-1"); return full; } } });
  const item = { id: "game-1", cachedDetails: { compact: true, sections: [] } };
  const hydrated = await load(item);
  assert.equal(reads, 1);
  assert.equal(hydrated.cachedDetails, full);
  assert.notEqual(hydrated, item);
  assert.equal(await load({ id: "game-2", cachedDetails: { sections: [] } }).then(value => value.cachedDetails.sections.length), 0);
  assert.equal(reads, 1, "already full details do not cause another database read");
});

test("library warmup restores folder artwork before online cache fill while offline", async () => {
  const helper = backend.slice(backend.indexOf("async function warmLibraryItemArtwork("), backend.indexOf("async function cacheLibraryImages("));
  const order = [];
  const fullItem = { id: "game-1", cachedDetails: { sections: [{ items: [{ image: "https://example.test/screenshot.jpg" }] }] } };
  const warm = new Function(
    "artworkItemForWarmup", "loadItemImages", "cacheItemImages", "syncCachedArtworkToFolder",
    `${helper}\nreturn warmLibraryItemArtwork;`
  )(
    async item => { order.push("details"); return { ...item, cachedDetails: fullItem.cachedDetails }; },
    async item => { order.push("folder"); assert.equal(item.cachedDetails, fullItem.cachedDetails); return { "cachedDetails.sections.0.items.0.image": "blob:folder" }; },
    async item => { order.push("cache"); assert.equal(item.cachedDetails, fullItem.cachedDetails); return 1; },
    async rows => { order.push("mirror"); assert.equal(rows[0].cachedDetails, fullItem.cachedDetails); }
  );
  const result = await warm({ id: "game-1", cachedDetails: { compact: true } });
  assert.equal(result.cached, 1);
  assert.equal(result.item.cachedDetails, fullItem.cachedDetails);
  assert.deepEqual(order, ["details", "folder", "cache"]);
  assert.match(backend, /if \(mirrored\.length && shouldContinue\(\)\)[\s\S]*?syncCachedArtworkToFolder\(mirrored\)[\s\S]*?mirrored\.forEach\(item => warmedLibraryImageIds\.add/);
});
