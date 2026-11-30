"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "../frontend/app.js"), "utf8");

test("SavePoint checkpoints terminal sync states immediately and recovers interrupted rows", () => {
  const start = app.indexOf("function persistSyncJob()");
  const end = app.indexOf("function restoreSyncJob()", start);
  assert.ok(start >= 0 && end > start);
  const persist = app.slice(start, end);
  assert.match(persist, /const terminal = Boolean\(syncJob\?\.finished\)[\s\S]*if \(terminal\) \{ syncJobSaveTimer = 0; save\(\); \}/);
  assert.match(persist, /setTimeout\(save, 250\)/);

  const restoreEnd = app.indexOf("const syncNotifier", end);
  const restore = app.slice(end, restoreEnd);
  assert.match(restore, /row\.status === "syncing"\) \{ row\.status = "queued"; row\.error \|\|= "Sync resumed after an interruption\."; \}/);

  const finish = app.indexOf("async function runSyncJob", restoreEnd);
  const finishEnd = app.indexOf("let syncActionListener", finish);
  assert.match(app.slice(finish, finishEnd), /job\.finished = true;[\s\S]*persistSyncJob\(\)/);
});
