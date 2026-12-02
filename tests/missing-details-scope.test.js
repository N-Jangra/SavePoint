"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("frontend/app.js", "utf8");

test("missing-details sync scope uses persisted metadata after a fresh app start", () => {
  assert.match(app, /const hasSavedMetadata = item => Boolean\(item\?\.cachedDetails \|\| item\?\.detailsStore \|\| item\?\.metadataFetchedAt \|\| item\?\.fullDetailsAt \|\| item\?\.facts\?\.fetchedAt/);
  assert.match(app, /syncRunMissing: \(\) => games\.filter\(item => !hasSavedMetadata\(item\)\)/);
  assert.match(app, /scope === "missing" \? games\.filter\(item => !hasSavedMetadata\(item\)\)/);
  const settings = fs.readFileSync("frontend/pages/settings.js", "utf8");
  assert.match(settings, /const hasSavedMetadata = item => Boolean\(item\?\.cachedDetails \|\| item\?\.detailsStore \|\| item\?\.metadataFetchedAt \|\| item\?\.fullDetailsAt \|\| item\?\.facts\?\.fetchedAt/);
  assert.match(settings, /syncRunMissing: `Only games that have no saved details yet \(\$\{gamesOf\(item => !hasSavedMetadata\(item\)\)\}\)\.`/);
});
