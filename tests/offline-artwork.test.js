"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "..", "frontend", "app.js"), "utf8");

test("deferred artwork keeps local blobs and never assigns remote URLs offline", () => {
  const start = app.indexOf("  function setDeferredImageSource(image, source) {");
  const end = app.indexOf("\n  // Device artwork cache", start);
  assert.ok(start >= 0 && end > start);
  const setSource = new Function("navigator", "nativeAndroid", "showTimelineArtworkPlaceholder", `${app.slice(start, end)}\nreturn setDeferredImageSource;`)({ onLine: false }, false, () => {});
  const makeImage = () => ({
    isConnected: true, dataset: {}, hidden: false,
    closest: () => null, matches: () => false,
    addEventListener() {}, nextElementSibling: { hidden: true }
  });

  const remote = makeImage();
  setSource(remote, "https://images.example/cover.jpg");
  assert.equal(remote.src, undefined);
  assert.equal(remote.hidden, true);
  assert.equal(remote.nextElementSibling.hidden, false);

  const local = makeImage();
  setSource(local, "blob:local-cover");
  assert.equal(local.src, "blob:local-cover");
  assert.equal(local.hidden, false);

  const onlineLocalOnlySetter = new Function("navigator", "nativeAndroid", "showTimelineArtworkPlaceholder", `${app.slice(start, end)}\nreturn setDeferredImageSource;`)({ onLine: true }, false, () => {});
  const localOnly = makeImage();
  localOnly.dataset.localOnly = "true";
  onlineLocalOnlySetter(localOnly, "https://images.example/profile.jpg");
  assert.equal(localOnly.src, undefined);
  assert.equal(localOnly.hidden, true);
});
