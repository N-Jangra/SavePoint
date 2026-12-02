"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../frontend/backend/idb-store.js"), "utf8");

test("relaxed durability is used only for rebuildable artwork cache transactions", () => {
  assert.match(source, /const writeCacheTransaction[\s\S]*?durability: "relaxed"/);
  assert.match(source, /const writeLibraryTransaction = db => \{[\s\S]*?db\.transaction\(\["items", "meta", "details"\], "readwrite"\)/);
  assert.doesNotMatch(source, /writeLibraryTransaction[\s\S]{0,100}durability: "relaxed"/);
});

test("SavePoint fingerprints progress rows without serializing cached provider details", () => {
  const start = source.indexOf("const knownDetails = new Map()");
  const end = source.indexOf("  function open()", start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({ Map, Object });
  vm.runInContext(`${source.slice(start, end)}\nglobalThis.projectMetadata = withoutDetails;`, context);
  const details = { sections: [{ kind: "screenshots", items: [{ image: "x".repeat(1000) }] }] };
  const item = { id: "game-1", progress: 12, cachedDetails: details };
  const metadata = context.projectMetadata(item);
  assert.equal(metadata.id, item.id);
  assert.equal(metadata.progress, item.progress);
  assert.equal(Object.hasOwn(metadata, "cachedDetails"), false);
  assert.equal(item.cachedDetails, details, "projection must not mutate the live item");
});

test("SavePoint detail writes are gated by detail-object replacement", () => {
  const saveSomeAt = source.indexOf("async function saveSome(");
  const saveSomeEnd = source.indexOf("// Thumbnail cache", saveSomeAt);
  assert.ok(saveSomeAt >= 0 && saveSomeEnd > saveSomeAt);
  const saveSome = source.slice(saveSomeAt, saveSomeEnd);
  assert.match(saveSome, /signature\(withoutDetails\(item\)\)/);
  assert.match(saveSome, /explicitDetails \? explicitDetails\.has\(id\) : \(!knownDetails\.has\(id\) \|\| knownDetails\.get\(id\) !== item\.cachedDetails\)/);
  assert.match(saveSome, /if \(metadataChanged\) store\.put/);
  assert.match(saveSome, /if \(detailsChanged\) \{[\s\S]*?detailStore\.put/);
  const backend = fs.readFileSync(path.join(__dirname, "../frontend/backend/app.js"), "utf8");
  assert.match(backend, /const itemDetailsRefs = new Map\(\)/);
  assert.match(backend, /detailsChangedIds: payload\.detailsChangedIds/);
  assert.match(backend, /payload\.detailsChangedIds = detailRefs\.filter\(item => itemDetailsRefs\.get\(String\(item\.id\)\) !== item\.cachedDetails\)/);
});

test("SavePoint skips unchanged metadata transactions and meta-row rewrites", () => {
  const saveSomeAt = source.indexOf("async function saveSome(");
  const saveSomeEnd = source.indexOf("// Thumbnail cache", saveSomeAt);
  const saveSome = source.slice(saveSomeAt, saveSomeEnd);
  assert.match(saveSome, /if \(!writes\.length && !removed\.length && metaSnapshot === knownMetaSignature\) return/);
  assert.match(saveSome, /if \(metaSnapshot !== knownMetaSignature\) tx\.objectStore\("meta"\)\.put/);
});
