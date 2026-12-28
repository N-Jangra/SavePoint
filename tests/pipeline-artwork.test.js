const test = require("node:test");
const assert = require("node:assert/strict");
const { createFolder, startBackend, openApp, game, settle } = require("./helpers/pipeline");

const save = async (app, items) => { await app.backend.save({ items, history: [], preferences: {} }, { full: true, urgent: true }); await settle(app.folder); };
const pictures = app => app.folder.names().filter(name => /\/\.(thumbnail|image-)/.test(name));
const withShots = (id, shots, extra = {}) => game(id, { cachedDetails: { sections: [{ title: "Screenshots", kind: "gallery", items: shots.map(name => ({ title: name, image: `https://img.test/${name}.jpg` })) }] }, ...extra });
// The app's order: cache a title's pictures, write them into its folder, then save it with the new references.
const keep = async (app, items) => {
  app.backend.setImageStorage("all");
  await save(app, items);
  for (const item of items) { await app.backend.cacheItemImages(item); await app.backend.saveItemArtworkToFolder(item); }
  await settle(app.folder);
  await save(app, items);
};

test("poster and screenshots are written with no file name used twice", async () => {
  const app = await openApp();
  await keep(app, [withShots("g1", ["a", "b", "c"])]);
  const files = pictures(app);
  assert.equal(new Set(files).size, files.length);
  assert.ok(files.some(name => name.includes(".thumbnail")), "has a poster");
  assert.ok(files.length >= 2, "has screenshots");
});

test("file names stay the same when a picture is inserted before them", async () => {
  const app = await openApp();
  await keep(app, [withShots("g1", ["a", "b"])]);
  const before = pictures(app);
  await keep(app, [withShots("g1", ["new", "a", "b"], { updatedAt: 2 })]);
  assert.deepEqual(before.filter(name => !pictures(app).includes(name)), []);
});

test("syncing an unchanged game again downloads and writes nothing new", async () => {
  const app = await openApp();
  const items = [withShots("g1", ["a", "b"])];
  await keep(app, items);
  const files = pictures(app), downloads = app.folder.downloads.length;
  await keep(app, items);
  assert.deepEqual(pictures(app), files);
  assert.equal(app.folder.downloads.length, downloads);
});

test("overlapping artwork syncs leave one copy of each picture", async () => {
  const app = await openApp({ folder: createFolder({ latency: 2 }) });
  const item = withShots("g1", ["a", "b"]);
  app.backend.setImageStorage("all");
  await save(app, [item]);
  await app.backend.cacheItemImages(item);
  await Promise.all([app.backend.saveItemArtworkToFolder(item), app.backend.saveItemArtworkToFolder(item), app.backend.repairFolderArtwork([item], () => {})]);
  await settle(app.folder);
  assert.ok(!pictures(app).some(name => / \(\d+\)/.test(name)));
  assert.equal(new Set(pictures(app)).size, pictures(app).length);
});

test("saved posters are read back with the network off", async () => {
  const app = await openApp();
  await keep(app, [withShots("g1", ["a"]), game("g2")]);
  const later = startBackend({ folder: app.folder, database: app.database, local: app.local });
  const loaded = await later.backend.load();
  const downloads = later.folder.downloads.length, fetched = later.network.length;
  await later.backend.hydrateThumbnails(loaded.items, () => {});
  for (const item of loaded.items) assert.ok(item.localThumbnailData, `${item.title} has a list poster`);
  assert.equal(later.folder.downloads.length, downloads);
  assert.deepEqual(later.network.slice(fetched), []);
});

test("the storage report counts every title's artwork and changes nothing", async () => {
  const app = await openApp();
  await keep(app, [withShots("g1", ["a"]), game("g2")]);
  const before = app.folder.names();
  const report = await app.backend.inspectArtworkFiles({ onProgress: () => {} });
  assert.equal(report.titles, 2);
  assert.ok(report.bytes > 0);
  assert.deepEqual(app.folder.names(), before);
});

test("older folders get an artwork pack without losing a picture", async () => {
  const app = await openApp();
  const items = [withShots("g1", ["a", "b"])];
  await keep(app, items);
  const before = pictures(app);
  const summary = await app.backend.backfillArtPacks(items, { onProgress: () => {} });
  assert.equal(summary.checked, 1);
  assert.equal(summary.failed, 0);
  assert.deepEqual(before.filter(name => !pictures(app).includes(name)), []);
});
