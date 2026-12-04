const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "frontend", "backend", "idb-store.js"), "utf8");

test("the database exposes meta values, which the Discover and Steam one-day caches depend on", () => {
  assert.match(source, /async function getMetaValue\(key\)/);
  assert.match(source, /async function setMetaValue\(key, value\)/);
  assert.match(source, /const core = Object\.freeze\(\{[^}]*getMetaValue, setMetaValue/);
  assert.match(source, /getMetaValue: key => call\("getMetaValue", key\)/);
  assert.match(source, /setMetaValue: \(key, value\) => call\("setMetaValue", key, value\)/);
});
