const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");

test("restore snapshots the library before waiting for it", () => {
  const body = app.slice(app.indexOf("async function restoreNativeData("));
  assert.ok(body.indexOf("const initialItems = new Map(") < body.indexOf("SplitAppBackend.load("));
});

test("an automatic backup keeps the values from before the change", () => {
  const start = app.indexOf("  function exportableItems("), end = app.indexOf("\n  const csvCell", start);
  const items = [{ id: "a", rating: 4, status: "Playing" }];
  const exportable = new Function("items", "exportOptions", `${app.slice(start, end)}; return exportableItems;`)(items, {});
  const copy = exportable(true);
  items[0].rating = 0; items[0].status = "Dropped";
  assert.deepEqual(copy[0], { id: "a", rating: 4, status: "Playing" });
});

test("a backup entry reads details that are not in memory", () => {
  const backend = fs.readFileSync(path.join(__dirname, "../frontend/backend/app.js"), "utf8");
  assert.match(backend.slice(backend.indexOf("async function backupEntry(")), /SplitAppIDB\.getDetails\(item\.id\)/);
});

test("custom statuses are copied into preferences and merged on import", () => {
  const start = app.indexOf("  const copyStatusOptions"), end = app.indexOf("\n  const ", app.indexOf("function withLocalStatuses", start));
  const prefs = {}, statusOptions = { custom: { game: ["Replaying"] }, hidden: {} };
  const api = new Function("prefs", "statusOptions", "statusOptionsKey", "localStorage", "applyStatusOptions", "persist",
    `${app.slice(start, end)}; return { syncStatusOptions, withLocalStatuses };`)(prefs, statusOptions, "k", { setItem() {} }, () => {}, () => {});
  api.syncStatusOptions();
  assert.deepEqual(prefs.statusOptions.custom.game, ["Replaying"]);
  assert.deepEqual(api.withLocalStatuses({ statusOptions: { custom: { game: ["Wishlist"] } } }).statusOptions.custom.game, ["Wishlist", "Replaying"]);
});

test("Upcoming games sort and count down by the fetched release date", () => {
  const games = fs.readFileSync(path.join(__dirname, "../frontend/pages/games.js"), "utf8");
  const start = games.indexOf("  const releaseStamp"), end = games.indexOf("\n  const ongoingOf", start);
  const stamp = new Function(`${games.slice(start, end)}; return releaseStamp;`)();
  assert.ok(stamp({ facts: { released: "5 Jan, 2027" } }) < stamp({ facts: { released: "2027-11-05" } }));
  assert.equal(stamp({ facts: { released: "2027" } }), 0);
});

test("discover shelves wait for slow sources and retry a partial result soon", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "../frontend/app.js"), "utf8");
  const start = source.indexOf("function cachedDiscoverSections");
  const cached = new Function(`${source.slice(start, source.indexOf("async function loadDiscoverSuggestions", start))}; return cachedDiscoverSections;`)();
  const now = Date.now(), record = { fetchedAt: now - 60 * 60 * 1000, sections: [{ title: "A" }] };
  assert.ok(cached(record, { now }));
  assert.equal(cached({ ...record, partial: true }, { now }), null);
  assert.ok(cached({ ...record, partial: true }, { now, offline: true }));
  const discover = require("node:fs").readFileSync(require("node:path").join(__dirname, "../frontend/backend/features/discover.js"), "utf8");
  assert.match(discover, /graceMs: 15000/);
});

test("free-to-play art only borrows a Steam poster for the same game", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "../frontend/backend/features/discover.js"), "utf8");
  const start = source.indexOf("const titleKey");
  const match = new Function(`${source.slice(start, source.indexOf("async function withSteamArtByTitle", start))}; return steamMatch;`)();
  assert.equal(match("Neverness to Everness", [{ name: "NTE: Neverness to Everness" }]).name, "NTE: Neverness to Everness");
  assert.equal(match("Battlefield REDSEC", [{ name: "Battlefield™ REDSEC" }]).name, "Battlefield™ REDSEC");
  assert.equal(match("Gloria Victis", [{ name: "Siege Survival" }, { name: "Siege Survival: Gloria Victis" }]), null);
  assert.equal(match("Fortnite", []), null);
});

test("folder writes carry saved details that are not held in memory", async () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "../frontend/backend/app.js"), "utf8");
  const start = source.indexOf("async function withSavedDetails"), end = source.indexOf("function queueFolderDatabaseWrite", start);
  const window = { SplitAppIDB: { getDetailsBatch: async ids => ids.map(id => id === "a" ? { description: "saved" } : null) } };
  const fill = new Function("window", `${source.slice(start, end)}; return withSavedDetails;`)(window);
  const input = [{ id: "a" }, { id: "b" }, { id: "c", cachedDetails: { description: "held" } }];
  const out = await fill(input);
  assert.equal(out[0].cachedDetails.description, "saved");
  assert.equal(out[1].cachedDetails, undefined);
  assert.equal(out[2], input[2]);
  assert.equal(input[0].cachedDetails, undefined);
});

test("a silent known source only blocks a sync when there are saved details to protect", async () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "../frontend/backend/features/mix.js"), "utf8");
  const start = source.indexOf("    const missing = [...expected]"), end = source.indexOf("    // Background sync merges", start);
  const check = (item, stored) => new (Object.getPrototypeOf(async () => {}).constructor)("window", "item", "expected", "entries", "fail", source.slice(start, end))(
    { SplitAppIDB: { getDetails: async () => stored } }, item, new Set(["rawg"]), [{ key: "steamdb" }], message => new Error(message));
  await check({ id: "a", detailsStore: true }, null);
  await assert.rejects(check({ id: "a" }, { description: "saved" }), /did not answer/);
  await assert.rejects(check({ id: "a", cachedDetails: {} }, null), /did not answer/);
});
