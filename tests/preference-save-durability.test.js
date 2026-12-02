"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const source = fs.readFileSync(path.join(__dirname, "..", "frontend", "app.js"), "utf8");

test("preference-only saves write the selected folder immediately", () => {
  assert.match(source, /if \(scope\.urgent \|\| scope\.meta\) persistUrgent = true;/);
  assert.match(source, /persist\(\{ meta: true/);
});

test("pack index lookup matches the provider-renamed art.index.json", () => {
  const java = fs.readFileSync(path.join(__dirname, "..", "android", "app", "src", "main", "java", "com", "cuemark", "savepoint", "BackupFolderPlugin.java"), "utf8");
  assert.match(java, /"art\.index"\.equals\(childName\) && "art\.index\.json"\.equals\(name\)/);
});

test("pruning unlisted artwork never deletes the pack", () => {
  const backend = fs.readFileSync(path.join(__dirname, "..", "frontend", "backend", "app.js"), "utf8");
  assert.match(backend, /isArtworkFileName\(oldFile\.name\) && oldFile\.name !== "art\.pack" && !usedFileNames\.has\(oldFile\.name\)/);
});
