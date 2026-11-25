"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../frontend");
const details = fs.readFileSync(path.join(root, "pages/details.js"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

test("detail swipe tab selection advances one visible tab and stops at either end", () => {
  const window = { SplitAppPages: {} };
  vm.runInNewContext(details, { window });
  const next = window.SplitAppPages.adjacentDetailTab;
  const tabs = ["overview", "details", "media", "achievements"];
  assert.equal(next(tabs, "details", 1), "media");
  assert.equal(next(tabs, "details", -1), "overview");
  assert.equal(next(tabs, "achievements", 1), null);
  assert.equal(next(tabs, "overview", -1), null);
  assert.equal(next(tabs, "missing", 1), null);
});

test("mobile detail swipes preserve a nested horizontal scroller until it reaches the edge", () => {
  assert.match(app, /document\.addEventListener\("touchstart", event => \{[\s\S]*?capture: true, passive: true/);
  assert.match(app, /detailSwipeRowCanScroll\(swipe, dx\)/);
  assert.match(app, /adjacentDetailTab\(buttons\.map\(button => button\.dataset\.detailTab\), current, dx < 0 \? 1 : -1\)/);
});
