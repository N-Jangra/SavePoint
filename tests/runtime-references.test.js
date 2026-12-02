"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("frontend/app.js", "utf8");
const settings = fs.readFileSync("frontend/pages/settings.js", "utf8");
const backend = fs.readFileSync("frontend/backend/app.js", "utf8");

test("settings declares icons before extending it, so sub-pages can render", () => {
  const declared = settings.indexOf("const icons = {");
  const firstUse = settings.indexOf("Object.assign(icons");
  assert.ok(declared > 0, "const icons must be declared");
  assert.ok(firstUse > declared, "icons must be declared before Object.assign(icons, ...)");
});

test("app.js only reaches isImageObjectUrlAvailable through the backend object", () => {
  const bare = app.split("\n").filter(line => /(^|[^.?\w])isImageObjectUrlAvailable\(/.test(line) && !line.includes("SplitAppBackend"));
  assert.deepEqual(bare, []);
});

test("background folder work yields to on-screen loads", () => {
  assert.match(backend, /async function yieldToForeground\(/);
  assert.match(backend, /await yieldToForeground\(\);\s*await syncItem\(itemQueue\.shift\(\)\)/);
  assert.match(backend, /loadItemImages\(artworkItem, \{ background: true \}\)/);
  assert.match(app, /hydrate\(clones, undefined, \{ background: true \}\)/);
});
