"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const frontend = path.join(__dirname, "../frontend");
const source = fs.readFileSync(path.join(frontend, "pages/achievements.js"), "utf8");
const window = { SplitAppPages: {}, SplitAppDates: { text: value => String(value ?? "") } };
const localStorage = { getItem: () => null, setItem: () => {} };
vm.runInNewContext(source, { window, localStorage, Date, Math, Number, String, Array, Object, Set, Map, JSON, RegExp, Error, Promise, URL, Blob, Image: function Image() {} });

test("every SavePoint achievement uses a bundled SVG asset that exists locally", () => {
  const entries = window.SplitAppAchievements.entries([]);
  assert.equal(entries.length, 140);
  for (const entry of entries) {
    assert.match(entry.asset, /^icons\/achievement-badges\/[\w-]+\.svg$/);
    assert.equal(fs.existsSync(path.join(frontend, entry.asset)), true, `${entry.id} asset exists`);
  }
  const page = window.SplitAppPages.achievements({ items: [], roles: {}, esc: String, route: "" });
  assert.match(page, /src="icons\/achievement-badges\/[\w-]+\.svg"/);
  assert.doesNotMatch(page, /src="https?:\/\//);
});

test("bundled achievement SVGs do not load external image resources", () => {
  const dir = path.join(frontend, "icons/achievement-badges");
  const files = fs.readdirSync(dir).filter(file => file.endsWith(".svg"));
  assert.equal(files.length, 140);
  for (const file of files) {
    const svg = fs.readFileSync(path.join(dir, file), "utf8");
    assert.doesNotMatch(svg, /<(?:image|use)\b[^>]+(?:href|xlink:href)=["']https?:/i, `${file} uses only bundled artwork`);
  }
});

test("achievement image sharing has an offline-cache SVG fallback and Android PNG transport", () => {
  const page = fs.readFileSync(path.join(frontend, "pages/achievements.js"), "utf8");
  assert.match(page, /cache: "force-cache"/);
  assert.match(page, /data:image\/svg\+xml;charset=utf-8/);
  assert.match(page, /canvas\.toBlob\(resolve, "image\/png"\)/);
  const app = fs.readFileSync(path.join(frontend, "app.js"), "utf8");
  assert.match(app, /async function shareAchievementBadge\(id\)/);
  assert.match(app, /window\.Capacitor\?\.Plugins\?\.ShareIntent/);
  assert.match(app, /nativeShare\.shareImage/);
  assert.match(app, /async function blobAsDataUrl\(blob\)[\s\S]*?reader\.readAsDataURL\(blob\)/);
  assert.match(app, /const src = await blobAsDataUrl\(image\.blob\); await nativeShare\.shareImage\(\{ src,/);
});
