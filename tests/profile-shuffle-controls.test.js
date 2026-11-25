"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../frontend/pages/profile.js"), "utf8");
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const makePages = () => {
  const store = new Map();
  const localStorage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, String(value)) };
  const window = { SplitAppPages: { profileCoverAspect: () => "3 / 1" } };
  const math = Object.create(Math); math.random = () => 0;
  const context = vm.createContext({ window, localStorage, Intl, Date, Map, Set, WeakMap, Object, Array, String, Number, Math: math, JSON });
  vm.runInContext(source, context);
  return { pages: window.SplitAppPages, store };
};
const title = (id, art, extra = {}) => ({ id, title: `Title ${id}`, category: "game", image: art, backdrop: `${art}-background`, localPortraitData: "data:image/jpeg;base64,AA==", localLandscapeData: "data:image/jpeg;base64,Ag==", localImageData: { "cachedDetails.sections.0.items.0.image": "data:image/jpeg;base64,Aw==" }, cachedDetails: { sections: [{ kind: "gallery", title: "Screenshots", items: [{ image: `${art}-gallery` }] }] }, ...extra });

test("profile editor exposes selected-title and single-title shuffle pools", () => {
  const { pages } = makePages();
  const items = [title("a", "https://img/a.jpg"), title("b", "https://img/b.jpg")];
  pages.setCoverTab("cover");
  const selected = pages["profile-cover"]({ items, prefs: { profileCoverSource: "selected", profileCoverSelectedIds: ["b"] }, esc });
  assert.match(selected, /Selected games only/);
  assert.match(selected, /data-cover-select-mode="selected" data-cover-kind="cover" data-id="b"[^>]*aria-pressed="true"/);
  assert.match(selected, /Shuffle now/);
  const one = pages["profile-cover"]({ items, prefs: { profileCoverSource: "title", profileCoverTitleId: "a" }, esc });
  assert.match(one, /data-cover-select-mode="title" data-cover-kind="cover" data-id="a"[^>]*aria-pressed="true"/);
});

test("selected-title shuffle is constrained to chosen titles and a saved image from that title", () => {
  const { pages, store } = makePages();
  const items = [title("a", "https://img/a.jpg"), title("b", "https://img/b.jpg"), title("c", "https://img/c.jpg")];
  pages.shuffleProfileCover(items, { profileCoverSource: "selected", profileCoverSelectedIds: ["b", "c"] }, "cover");
  const saved = JSON.parse(store.get("savepoint_profile_cover"));
  assert.ok(["b", "c"].includes(saved.id));
  const candidates = pages.coverCandidates(items.find(item => item.id === saved.id), "cover");
  assert.ok(candidates.some(candidate => candidate.value === saved.image));
  pages.shuffleProfileCover(items, { profileCoverSource: "title", profileCoverTitleId: "a" }, "cover");
  const one = JSON.parse(store.get("savepoint_profile_cover"));
  assert.equal(one.id, "a");
  assert.ok(pages.coverCandidates(items[0], "cover").some(candidate => candidate.value === one.image));
});

test("profile title selections update and persist the scoped pool preferences", () => {
  const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");
  assert.match(app, /const coverSelect = event\.target\.closest\("\[data-cover-select-mode\]"\)/);
  assert.match(app, /prefs\[key\] = selected\.includes\(id\) \? selected\.filter\(value => value !== id\) : \[\.\.\.selected, id\]/);
  assert.match(app, /else prefs\[key\] = id;\s*setPreference\(key, prefs\[key\]\); render\(\); return;/);
});

test("cropped profile avatar and background data images remain the selected image", () => {
  const { pages } = makePages(), item = title("chosen", "https://img/chosen.jpg"), cropped = "data:image/jpeg;base64,AA==";
  pages.setCoverTab("cover");
  const background = pages["profile-cover"]({ items: [item], prefs: { profileCoverSource: "pinned", profileCoverPinned: "chosen", profileCoverPinnedImage: cropped }, esc });
  assert.ok(background.includes(cropped), "background preview renders the saved crop");
  pages.setCoverTab("avatar");
  const avatar = pages["profile-cover"]({ items: [item], prefs: { profileAvatarSource: "pinned", profileAvatarPinned: "chosen", profileAvatarPinnedImage: cropped }, esc });
  assert.ok(avatar.includes(cropped), "avatar preview renders the saved crop");
});

test("profile crop fallback renders the saved local copy and restores its crop settings", () => {
  const { pages } = makePages(), item = title("chosen", "https://img/chosen.jpg", { backdrop: "https://img/chosen-background.jpg" });
  pages.setCoverTab("cover");
  const background = pages["profile-cover"]({ items: [item], prefs: { profileCoverSource: "pinned", profileCoverPinned: "chosen", profileCoverPinnedImage: "https://img/chosen-background.jpg", profileCoverPinnedCrop: { positionX: 32, positionY: 61, zoom: 1.8 } }, esc });
  assert.ok(background.includes("data:image/jpeg;base64,Ag=="));
  assert.match(background, /--profile-image-position-x:32%;--profile-image-position-y:61%;--profile-image-zoom:1\.8/);
  const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");
  assert.match(app, /onApply\(\{ image: src, crop: \{ positionX: Number\(positionX\.toFixed\(2\)\), positionY: Number\(positionY\.toFixed\(2\)\), zoom: Number\(scale\.toFixed\(3\)\) \} \}\)/);
  assert.match(app, /prefs\[prefix \+ "PinnedCrop"\] = typeof result === "string" \? null : result\.crop/);
  assert.match(app, /persist\(\{ meta: true, urgent: \/\^profile\(Cover\|Avatar\)\/\.test\(key\) \}\)/);
  const backend = fs.readFileSync(path.join(__dirname, "../frontend/backend/app.js"), "utf8");
  assert.match(backend, /payload\.urgent \|\| payload\.removedIds\.length > 0/);
  assert.match(backend, /scheduleFolderWrite\(\(\) => payload, payload\.items\.length, payload\.urgent\)/);
});
