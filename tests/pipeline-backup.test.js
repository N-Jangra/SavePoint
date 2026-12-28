const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const { openApp, game, settle } = require("./helpers/pipeline");

const library = () => ({ items: [game("m1"), game("s1")], history: [{ action: "added", detail: "Added Game m1" }], preferences: { theme: "dark", apiKeys: { tmdb: "SECRET-KEY" } } });
const exported = (app, fileName) => JSON.parse(zlib.gunzipSync(Buffer.from(app.folder.read(fileName), "base64")).toString("utf8"));

test("a backup holds every title and its history, without secrets", async () => {
  const app = await openApp();
  const data = library(), progress = [];
  const result = await app.backend.exportLibrary(data, { mode: "folder", onProgress: done => progress.push(done) });
  const backup = exported(app, result.fileName);
  assert.deepEqual(backup.items.map(item => item.id).sort(), ["m1", "s1"]);
  assert.equal(backup.index.length, 2);
  assert.equal(backup.history.length, 1);
  assert.equal(backup.preferences.theme, "dark");
  assert.ok(!JSON.stringify(backup).includes("SECRET-KEY"));
  assert.equal(progress.at(-1), 2);
});

test("a folder that only has a backup file restores from it", async () => {
  const app = await openApp();
  const { fileName } = await app.backend.exportLibrary(library(), { mode: "folder" });
  const bytes = app.folder.read(fileName);
  app.folder.files.clear();
  app.folder.put(fileName, bytes, true);
  const restored = await app.backend.chooseFolder({ items: [] });
  assert.equal(restored.loadedFromFolder, true);
  assert.deepEqual(restored.items.map(item => item.id).sort(), ["m1", "s1"]);
  assert.equal((await app.backend.inspectFolder()).databaseExists, true);
});

test("choosing an empty folder writes the current library into it", async () => {
  const app = await openApp();
  app.folder.files.clear();
  const chosen = await app.backend.chooseFolder(library());
  await settle(app.folder);
  assert.equal(chosen.loadedFromFolder, false);
  assert.equal(JSON.parse(app.folder.read("savepoint-db/database.json")).items.length, 2);
  const state = await app.backend.inspectFolder();
  assert.equal(state.databaseExists, true);
});

test("the library history survives in the folder", async () => {
  const app = await openApp();
  // The app keeps each entry locally as well; the first write to the folder starts from that list.
  app.local.set(`${app.storageKey}_changes`, JSON.stringify([{ detail: "second" }, { detail: "first" }]));
  app.backend.appendLog("history", { at: 1, action: "added", detail: "first", ids: [] });
  app.backend.appendLog("history", { at: 2, action: "removed", detail: "second", ids: [] });
  await app.backend.flushFolderWrites();
  await settle(app.folder, 200);
  const rows = await app.backend.readLog("history");
  assert.deepEqual(rows.map(row => row.detail).sort(), ["first", "second"]);
  await app.backend.clearLog("history");
  assert.deepEqual(await app.backend.readLog("history"), []);
});
