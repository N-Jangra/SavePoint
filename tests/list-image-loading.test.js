"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const read = file => fs.readFileSync(path.join(__dirname, "..", "frontend", file), "utf8");
const app = read("app.js");

test("a windowed grid is redrawn for the restored scroll position after Back", () => {
  const restore = app.slice(app.indexOf("const restoreScroll = () => {"), app.indexOf("let lastVisibleScrollHash"));
  assert.match(restore, /updateVirtualGrid\(entry, force\); observeDeferredImages\(entry\.grid\)/);
  assert.match(restore, /requestAnimationFrame\(\(\) => \{ window\.scrollTo\(\{ top, behavior: "auto" \}\); refreshGrids\(false\); \}\)/);
  assert.match(app, /updateVirtualGrid\(entry, true, hint\)/, "the first draw on Back already targets the remembered rows");
});

test("virtual grid tiles are reused by title id instead of rebuilt on every update", () => {
  const update = app.slice(app.indexOf("function updateVirtualGrid("), app.indexOf("function scheduleVirtualUpdate()"));
  assert.doesNotMatch(update, /grid\.innerHTML = html/);
  assert.match(update, /available\.get\(key\)/);
  assert.match(read("pages/library.js"), /key: index => String\(list\[index\]\?\.id \?\? index\)/);
});

test("posters already in memory paint synchronously and the warm cache is checked before the slow fallbacks", () => {
  assert.match(app, /function immediateImageSource\(image\)/);
  assert.match(app, /image\.decoding = "sync"; setDeferredImageSource\(image, ready\)/);
  const activate = app.slice(app.indexOf("function activateDeferredImage("), app.indexOf("function trackPosterLoading("));
  assert.ok(activate.indexOf("warmThumb") < activate.indexOf("timelineLocalThumbnailChecked.has(id)"), "warm cache comes first");
});

test("saved thumbnails are used before the folder, kept in memory, and every title is filled in the background", () => {
  assert.match(app, /async function primeThumbUrls\(\)/);
  assert.match(app, /if \(nativeAndroid\) primeThumbUrls\(\)/);
  const recover = app.slice(app.indexOf("window.SplitAppPages.recoverArt = async image"), app.indexOf("// ---- Artwork pipeline"));
  assert.ok(recover.indexOf("cachedThumbUrls") < recover.indexOf("folderCopy()"), "saved thumbnail is tried before the folder");
  const fill = app.slice(app.indexOf("async function fillThumbCache()"), app.indexOf("// Offline (or dead link) recovery"));
  assert.doesNotMatch(fill, /item\.thumbnailPath &&/, "titles without a thumbnailPath are filled too");
});

test("background artwork work pauses while the user is scrolling", () => {
  assert.match(read("backend/app.js"), /Date\.now\(\) - lastUserInputAt < 1500/);
});

test("artwork storage settings: format and stored size reach the backend and the Storage page", () => {
  const settings = read("pages/settings.js"), backend = read("backend/app.js");
  assert.match(app, /setArtworkFormat\?\.\(prefs\.artworkFormat\)/);
  assert.match(app, /setArtworkMaxEdge\?\.\(prefs\.artworkMaxEdge\)/);
  assert.match(settings, /"artworkFormat", \["both\|Images and packs", "images\|Images only", "packs\|Packs only"\]/);
  assert.match(settings, /"artworkMaxEdge", \["500\|Standard \(500 px\)"/);
  assert.match(backend, /if \(\(artworkFormat !== "packs" && !packArtwork\) \|\| stem === "\.thumbnail"\) await plugin\.writeNestedBinaryFile/);
  assert.match(backend, /plugin\.packAppend && artworkFormat !== "images"/);
  assert.match(backend, /artworkEdgeFor\(candidate\)/);
});

test("the artwork folder check is read-only and reachable from Settings → Storage", () => {
  const backend = read("backend/app.js");
  const start = backend.indexOf("async function inspectArtworkFiles("), end = backend.indexOf("async function getFolderUri(", start);
  const check = backend.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.match(check, /plugin\.listFiles/);
  assert.doesNotMatch(check, /deleteFile|writeNested|writeFile|packAppend|packMigrate|renameFolderFile/);
  assert.match(read("pages/settings.js"), /button\("art-folder-scan"/);
});

test("the SavePoint pack backfill is additive, has a Storage button and a one-time automatic run that waits for quiet", () => {
  const backend = read("backend/app.js");
  const start = backend.indexOf("async function backfillArtPacks("), end = backend.indexOf("// Read-only check of the artwork files", start);
  const body = backend.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.match(body, /plugin\.packMigrate\(/);
  assert.match(body, /artworkFormat !== "images"/);
  assert.doesNotMatch(body, /deleteFile|removeFile|deleteFolder/);
  assert.match(backend, /backfillArtPacks,\n\s+inspectArtworkFiles,/);
  assert.match(read("pages/settings.js"), /button\("art-pack-backfill"/);
  assert.match(app, /action === "art-pack-backfill"/);
  assert.match(app, /scheduleAutoPackBackfill\(\);/);
  assert.match(app, /packBackfillSaved\(\)\?\.done && packBackfillSaved\(\)\?\.format === prefs\.artworkFormat/);
  assert.match(app, /document\.hidden \|\| \(auto && Date\.now\(\) - packBackfill\.lastInputAt < 2500\) \|\| \(auto && syncJob && !syncJob\.finished && !syncJob\.paused\)/);
});

test("the folder write delay adapts to how long the last write took", () => {
  const backend = read("backend/app.js");
  assert.match(backend, /const adaptiveFolderDelay = base => base === 0 \? 0 : Math\.max\(base, Math\.min\(30000, Math\.round\(folderLastWriteMs \* 1\.5\)\)\);/);
  assert.match(backend, /setTimeout\(runFolderWrite, adaptiveFolderDelay\(folderDelayMs\)\)/);
});
