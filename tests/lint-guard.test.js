"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("npm test runs the undefined-name lint first", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  assert.equal(pkg.scripts.lint, "eslint frontend");
  assert.equal(pkg.scripts.pretest, "npm run lint");
  assert.match(fs.readFileSync("eslint.config.js", "utf8"), /"no-undef": "error"/);
});

