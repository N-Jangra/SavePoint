"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

function declaration(source, name) {
  const functionStart = source.indexOf(`function ${name}(`);
  assert.notEqual(functionStart, -1, `${name} declaration exists`);
  const start = source.slice(Math.max(0, functionStart - 6), functionStart) === "async " ? functionStart - 6 : functionStart;
  const open = source.indexOf("{", functionStart);
  let depth = 0, quote = "", escaped = false;
  for (let index = open; index < source.length; index++) {
    const ch = source[index];
    if (quote) { if (escaped) escaped = false; else if (ch === "\\") escaped = true; else if (ch === quote) quote = ""; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return source.slice(start, index + 1);
  }
  assert.fail(`${name} declaration is balanced`);
}

test("0.2.0 release notes remain archived", () => {
  assert.match(read("CHANGELOG.md"), /## \[0\.2\.0\] — 2026-11-18/);
  assert.match(read("CHANGELOG.md"), /Version metadata is 0\.2\.0 \(Android versionCode 200\)/);
});

test("leaving the empty favorites picker replaces its temporary setup history entry", () => {
  const app = read("frontend/app.js");
  assert.match(app, /const destination = save && setupState\.picks\[0\]\.size \? "favorites" : "profile";[\s\S]*?goto\(destination, false\); historyPush\(true\);/);
});

test("moving a game to Backlog clears progress in detail and bulk status changes", () => {
  const app = read("frontend/app.js");
  assert.match(app, /item\.status = status; item\.updatedAt = Date\.now\(\);\s*if \(status === "Backlog"\) \{ item\.progress = 0; delete item\.lastProgressAt; \}/);
  assert.match(app, /if \(status === "Backlog"\) \{ item\.progress = 0; delete item\.lastProgressAt; \}/);
  assert.match(app, /lastProgressAt: item\.lastProgressAt, updatedAt: item\.updatedAt/);
  assert.match(app, /if \(row\.lastProgressAt === undefined\) delete row\.item\.lastProgressAt; else row\.item\.lastProgressAt = row\.lastProgressAt/);
});

test("detail status transition to Backlog sets playtime to zero", async () => {
  const app = read("frontend/app.js"), context = {
    history: [], category: () => ({ statuses: ["Backlog", "Playing", "Completed"] }),
    completionChoices: () => [], chooseCompletionTarget: async () => null,
    persist: async () => {}, Date, Number, Math
  };
  const setItemStatus = vm.runInNewContext(`(${declaration(app, "setItemStatus")})`, context);
  const item = { id: "x", title: "Test", status: "Completed", progress: 42, goal: 42, lastProgressAt: 123 };
  assert.equal(await setItemStatus(item, "Backlog"), true);
  assert.equal(item.progress, 0);
  assert.equal(item.status, "Backlog");
  assert.equal("lastProgressAt" in item, false);
});

test("bulk status transition to Backlog clears progress and Undo restores it", () => {
  const app = read("frontend/app.js"), context = {
    backupBeforeBulk() {}, category: () => ({ statuses: ["Backlog"] }), Number, Date, Math,
    history: [], titlesOf: () => "Test", logChange() {}, persist() {}, exitSelectMode() {}, render() {},
    toastUndo(_message, undo) { context.undo = undo; }
  };
  const applyBulkStatus = vm.runInNewContext(`(${declaration(app, "applyBulkStatus")})`, context);
  const item = { id: "x", title: "Test", status: "Playing", progress: 12, lastProgressAt: 99, goal: 40, updatedAt: 1 };
  applyBulkStatus([item], "Backlog");
  assert.equal(item.progress, 0);
  assert.equal("lastProgressAt" in item, false);
  context.undo();
  assert.equal(item.status, "Playing");
  assert.equal(item.progress, 12);
  assert.equal(item.lastProgressAt, 99);
});

test("back links have no underline across every app surface and interactive state", () => {
  const styles = read("frontend/styles.css");
  assert.match(styles, /a\.detail-back,\s*a\.detail-back:visited,\s*a\.detail-back:hover,\s*a\.detail-back:focus-visible\s*\{\s*text-decoration:\s*none\s*!important;/);
});
