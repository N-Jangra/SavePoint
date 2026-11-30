"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");
const backend = fs.readFileSync(path.join(__dirname, "../frontend/backend/app.js"), "utf8");

test("SavePoint scoped writes pass indexed changed rows instead of filtering the whole library", () => {
  const flushAt = app.indexOf("function flushPersist()");
  const flushEnd = app.indexOf("function recordLog", flushAt);
  const flush = app.slice(flushAt, flushEnd);
  assert.match(flush, /scope\.ids\?\.length \? scope\.ids\.map\(itemById\)\.filter\(Boolean\) : undefined/);
  assert.match(flush, /save\(\{ items, history, preferences: prefs, changedItems \}, scope\)/);

  const saveAt = backend.indexOf("function save(data, scope = { full: true })");
  const saveEnd = backend.indexOf("let lastMetaJson", saveAt);
  const save = backend.slice(saveAt, saveEnd);
  assert.match(save, /Array\.isArray\(data\.changedItems\) \? data\.changedItems : \(data\.items \|\| \[\]\)\.filter/);
  assert.match(save, /trackedItems = wanted\.size \? candidates\.filter\(item => wanted\.has\(String\(item\.id\)\)\) : \[\]/);
  assert.match(save, /const changed = clone\(trackedItems\)/);
});
