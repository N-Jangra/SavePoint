"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");

test("missing title lookups reuse the index until the library changes", () => {
  const start = app.indexOf("let itemIndex = new Map()"), end = app.indexOf("// Saving is scoped", start);
  assert.ok(start >= 0 && end > start);
  let builds = 0;
  class CountingMap extends Map {
    constructor(...args) { super(...args); if (args.length) builds++; }
  }
  const items = [{ id: "a" }, { id: "b" }];
  const context = vm.createContext({ items, localMutationRevision: 0, Map: CountingMap, String });
  vm.runInContext(app.slice(start, end), context);
  assert.equal(vm.runInContext('itemById("missing")', context), undefined);
  const buildsAfterFirstLookup = builds;
  assert.equal(vm.runInContext('itemById("missing")', context), undefined);
  assert.equal(builds, buildsAfterFirstLookup, "repeat misses must not rescan all library rows");

  context.localMutationRevision++;
  assert.equal(vm.runInContext('itemById("missing")', context), undefined);
  assert.equal(builds, 2, "a persisted mutation rebuilds the index once");

  items.push({ id: "new" });
  assert.equal(vm.runInContext('itemById("new")', context).id, "new");
  assert.equal(builds, 3, "an in-place insertion is detected by the library length");
});
