"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("frontend/app.js", "utf8");

test("SavePoint defers Rust cache refill until after the Details page can paint", () => {
  const start = app.indexOf("function scheduleRustDetailRefill");
  const end = app.indexOf("async function loadDetails", start);
  assert.ok(start >= 0 && end > start);
  const refill = app.slice(start, end);
  assert.match(refill, /requestAnimationFrame\(\(\) => requestAnimationFrame\(write\)\)/);
  assert.match(app, /scheduleRustDetailRefill\(item, cached\)/);
  assert.match(app, /scheduleRustDetailRefill\(item, loaded\)/);
});
