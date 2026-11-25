const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function createAdapter(plugin) {
  const window = { Capacitor: { Plugins: { RustDataCore: plugin } } };
  vm.runInNewContext(fs.readFileSync("frontend/backend/rust-data-core.js", "utf8"), { window, console, JSON, Number, String, Set });
  return window.SplitAppRustDataCore;
}

test("Rust detail cache round-trips Unicode JSON using a stable revision", async () => {
  const rows = new Map();
  const plugin = {
    putDetail: async row => { rows.set(row.key, row); return { available: true, cached: true }; },
    getDetail: async ({ key, revision }) => { const row = rows.get(key); return row?.revision === revision ? { available: true, hit: true, json: row.json } : { available: true, hit: false }; }
  };
  const cache = createAdapter(plugin), item = { id: "savepoint-1", updatedAt: 20, metadataFetchedAt: 42 };
  const details = { title: "攻殻機動隊", fetchedAt: 42, sections: [{ title: "Screenshots", image: "data:image" }] };
  assert.equal(await cache.putDetails(item, details), true);
  assert.deepEqual(JSON.parse(JSON.stringify(await cache.getDetails(item))), details);
});

test("native cache failure and non-object values safely fall back", async () => {
  const cache = createAdapter({
    getDetail: async () => ({ available: true, hit: true, json: "null" }),
    putDetail: async () => { throw new Error("native unavailable"); }
  });
  assert.equal(await cache.getDetails({ id: "x", updatedAt: 1, fullDetailsAt: 2 }), null);
  assert.equal(await cache.putDetails({ id: "x", updatedAt: 1, fullDetailsAt: 2 }, { fetchedAt: 2 }), false);
  assert.deepEqual(JSON.parse(JSON.stringify(await createAdapter(null).configure("low"))), { available: false, budgetBytes: 0 });
});

test("transfer backup and restore records use the Rust sanitizer and safe browser fallback", async () => {
  const received = [];
  const plugin = { sanitizeTransferRecord: async ({ json }) => {
    const rows = JSON.parse(json);
    received.push(rows.map(row => ({ ...row })));
    for (const row of rows) { delete row.thumbnailPath; delete row.localImageFiles; if (String(row.image).startsWith("blob:")) row.image = ""; }
    assert.equal(rows[0].transferImages, undefined, "large image attachments stay outside the JNI payload");
    return { available: true, processed: true, json: JSON.stringify(rows) };
  } };
  const input = [
    { title: "Series fixture", category: "series", thumbnailPath: "device/series.webp", localImageFiles: [{ fileName: ".thumbnail.webp" }], image: "blob:series", transferImages: { poster: "data:image/webp;base64,AA==" } },
    { title: "Movie fixture", category: "movie", thumbnailPath: "device/movie.webp", localImageFiles: [{ fileName: ".thumbnail.webp" }], image: "blob:movie", transferImages: { poster: "data:image/jpeg;base64,AA==" } }
  ];
  const native = await createAdapter(plugin).sanitizeTransferRecords(input);
  assert.equal(native[0].thumbnailPath, undefined);
  assert.equal(native[0].localImageFiles, undefined);
  assert.equal(native[0].image, "");
  assert.equal(native[0].transferImages.poster, "data:image/webp;base64,AA==");
  assert.deepEqual(received.flat().map(row => row.category), ["series", "movie"]);
  assert.equal(native[1].image, "");
  assert.equal(native[1].transferImages.poster, "data:image/jpeg;base64,AA==");
  const fallback = await createAdapter(null).sanitizeTransferRecords(input);
  assert.equal(fallback[0].thumbnailPath, undefined);
  assert.equal(fallback[0].image, "");
  assert.equal(fallback[0].transferImages.poster, "data:image/webp;base64,AA==");
});

test("restore patches are planned in Rust batches and retain the bounded JavaScript fallback", async () => {
  const received = [];
  const native = createAdapter({ planTransferPatches: async ({ json }) => {
    const rows = JSON.parse(json); received.push(rows);
    return { available: true, processed: true, json: JSON.stringify(rows.map(row => {
      const patch = {};
      for (const field of row.fields) { const blank = value => value == null || value === "" || value === false || value === 0 || (Array.isArray(value) && !value.length) || (value && typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length); if (blank(row.existing[field]) && !blank(row.incoming[field])) patch[field] = row.incoming[field]; }
      return Object.keys(patch).length ? patch : null;
    })) };
  } });
  const fields = ["favorite", "progress", "cachedDetails", "year"];
  const rows = [{ existing: { favorite: false, progress: 0, cachedDetails: {}, year: "2020", title: "Kept" }, incoming: { favorite: true, progress: 5, cachedDetails: { synopsis: "saved" }, year: "2024", title: "Changed" } }, { existing: { progress: 9 }, incoming: { progress: 2 } }];
  const patches = await native.planTransferPatches(rows, fields);
  assert.equal(patches[0].favorite, true);
  assert.equal(patches[0].progress, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(patches[0].cachedDetails)), { synopsis: "saved" });
  assert.equal(patches[0].year, undefined, "existing non-empty fields are preserved");
  assert.equal(patches[0].title, undefined);
  assert.equal(patches[1], null);
  assert.deepEqual(received[0][0].fields, fields);
  assert.equal(received[0][0].existing.title, undefined, "only restore fields cross JNI");
  const fallback = await createAdapter(null).planTransferPatches(rows, fields);
  assert.equal(fallback[0].favorite, true);
  assert.equal(fallback[0].progress, 5);
  assert.equal(fallback[0].year, undefined);
  assert.equal(fallback[1], null);

});

test("detail screens use the Rust read-through cache before IndexedDB", () => {
  const app = fs.readFileSync("frontend/app.js", "utf8");
  const load = app.slice(app.indexOf("async function loadDetails({ force = false } = {})"), app.indexOf("function toggleEpisodeWatched"));
  assert.ok(load.indexOf("SplitAppRustDataCore?.getDetails") < load.indexOf("SplitAppIDB?.getDetails"));
  assert.match(load, /SplitAppRustDataCore\?\.putDetails/);
  const backend = fs.readFileSync("frontend/backend/app.js", "utf8");
  assert.match(backend, /getImagesBySignature/);
  assert.match(backend, /imageUrl:\$\{ref\.candidate\.source\}/);
  assert.match(load, /SplitAppRustDataCore\?\.getDetails/);
  const details = fs.readFileSync("frontend/pages/details.js", "utf8");
  assert.match(details, /imageUrl:\$\{entry\.image/);
});
