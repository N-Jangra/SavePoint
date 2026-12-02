"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("device benchmark repeats IndexedDB and Rust cache writes for the selected passes", () => {
  const app = read("frontend/app.js"), settings = read("frontend/pages/settings.js");
  assert.match(app, /for \(let pass = 0; pass < selection\.passes; pass\+\+\) \{\s*update\(`Writing IndexedDB/);
  assert.match(app, /for \(let pass = 0; pass < selection\.passes; pass\+\+\) \{\s*update\(`Writing Rust cache/);
  assert.match(app, /writePassMs, singleWritePassMs, singleWriteMedianMs:/);
  assert.match(settings, /Batch write \(p50 \/ max\)/);
  assert.match(settings, /Single write \(p50 \/ max\)/);
});

test("selected page benchmarks measure template work and DOM mount/layout separately", () => {
  const app = read("frontend/app.js"), settings = read("frontend/pages/settings.js");
  assert.match(app, /mount\.innerHTML = html/);
  assert.match(app, /root\.getBoundingClientRect\(\); void root\.scrollHeight/);
  assert.match(app, /domMedianMs:[\s\S]*?nodeCount/);
  assert.match(settings, /Template p50/);
  assert.match(settings, /DOM mount \+ layout/);
  assert.match(settings, /do not measure display paint/);
});

test("batch sample controls include the Rust cache capacity for full production libraries", () => {
  const app = read("frontend/app.js"), settings = read("frontend/pages/settings.js");
  assert.match(app, /records: \[16, 32, 64, 128, 256\]/);
  assert.match(app, /Math\.min\(256, 256 - Number\(stats\.entries\)\)/);
  assert.match(app, /bounded\.length >= 256/);
  assert.match(settings, /data-perf-bench-records/);
  assert.match(app, /records: \[16, 32, 64, 128, 256\]/);
});

test("single-title measurements time each production lookup and combined cache reports its own latency", () => {
  const app = read("frontend/app.js"), settings = read("frontend/pages/settings.js");
  assert.match(app, /for \(const id of idbKeys\.slice\(0, selection\.singleRecords\)\)[\s\S]{0,180}SplitAppIDB\.getDetails\(id\)[\s\S]{0,120}singleReadPassMs\.push\(performance\.now\(\) - before\)/);
  assert.match(app, /rustItems\.slice\(0, selection\.singleRecords\)[\s\S]{0,180}native\.getDetails\(item, selection\.transport\)[\s\S]{0,120}singleReadPassMs\.push\(performance\.now\(\) - before\)/);
  assert.match(app, /singleReadPassMs, singleReadMedianMs:/);
  assert.match(app, /schemaVersion: 13, at: Date\.now\(\), device:/);
  assert.match(app, /if \(selection\.diagnostics\) \{[\s\S]*?result\.detailSizeDistribution = \{/);
  assert.match(settings, /p50 \$\{Number\(sizeDistribution\.p50Bytes/);
  assert.match(settings, /over64KiB/);
  assert.match(app, /transport: selection\.transport/);
  assert.match(app, /canonical full-record JSON equality on selected cache warm-ups/);
  assert.match(app, /if \(!matchesDetails\(warmBatch\)\)/);
  assert.match(app, /result\.validation = \{ method:/);
  assert.match(app, /const readCombinedBatch = async items => \{[\s\S]*?native\.getDetailsBatch\(items,[\s\S]*?SplitAppIDB\.getDetailsBatch\(missing\.map\(index => items\[index\]\.id\)\)/);
  assert.match(app, /if \(wants\("batch-read"\)\) \{\s*const cold = await readCombinedBatch\(combinedItems\)/);
  assert.match(app, /native\.getDetailsBatch\(items, undefined, value => \{ timing = value; \}, selection\.transport\)/);
  assert.match(app, /writeTimingPassMs: refillWriteTimingPassMs,[\s\S]*?readTimingPassMs/);
  assert.match(app, /if \(wants\("single-read"\)\) for \(const item of combinedItems\.slice\(0, selection\.singleRecords\)\) \{ const before = performance\.now\(\)/);
  assert.match(app, /singleWritePassMs, singleWriteMedianMs:/);
  assert.match(app, /storageSemantics: \{ javascript: "durable IndexedDB", rust: "volatile native memory cache"/);
  assert.match(app, /warmupPasses: 1/);
  assert.match(app, /if \(wants\("batch-read"\) \|\| wants\("single-read"\)\) \{\s*const warmBatch = await native\.getDetailsBatch\(rustItems, undefined, undefined, selection\.transport\)/);
  assert.match(app, /if \(wants\("single-read"\) && rustItems\.length\)/);
  assert.match(app, /if \(wants\("batch-read"\) \|\| wants\("single-read"\)\) \{\s*const warmBatch = await window\.SplitAppIDB\.getDetailsBatch\(idbKeys\)/);
  assert.match(settings, /result\?\.schemaVersion >= 10/);
  assert.match(settings, /result\.validation\?\.cachePaths\?\.\[key\] === true/);
  assert.match(settings, /Single read \(p50 \/ max\)/);
  assert.match(settings, /rustSplit\(row\)/);
  assert.match(settings, /Write <strong>\$\{recordsPerSecond\(row\.records, row\.writeMs\)\}/);
  assert.match(settings, /recordsPerSecond\(row\.records, row\.readMedianMs\)/);
  assert.match(settings, /timingP50\(row\.writeTimingPassMs, "calls"\)/);
  assert.match(settings, /row\.writeTimingPassMs/);
  assert.match(settings, /\["batch-write", "Batch writes"\]/);
  assert.match(settings, /\["single-read", "Single-title reads"\]/);
  assert.match(app, /const wants = operation => selection\.operations\.includes\(operation\)/);
  assert.match(app, /data-perf-bench-operation/);
  assert.match(settings, /data-perf-bench-single-records/);
  assert.match(settings, /data-perf-bench-transport/);
  assert.match(settings, /Direct Android binary/);
  assert.match(settings, /Direct Android binary · gzip A\/B/);
  assert.match(settings, /"direct-compressed"/);
  assert.match(settings, /\["artwork", "Saved artwork cache"\]/);
  assert.match(app, /error: readArtwork \? "" : "IndexedDB artwork store unavailable"/);
  assert.match(app, /const root = event\.target\.closest\("\.perf-benchmark-page"\)/);
  assert.match(app, /performanceBenchmarkSelection\.operations = \["batch-write", "batch-read", "single-write", "single-read", "pages"\]\.filter\(key => checked/);
});

test("detail-size diagnostic reports the sampled share above the sync-read limit", () => {
  const settings = read("frontend/pages/settings.js");
  assert.match(settings, /Number\(sizeDistribution\.over64KiB \|\| 0\) \* 100 \/ Number\(sizeDistribution\.records\)/);
  assert.match(settings, /exceed the 64 KiB sync limit/);
});

test("real-record device benchmark compares IndexedDB writes and refuses a hidden WebView", () => {
  const benchmark = read("tests/device/rust-cache-production-benchmark.cdp.js");
  assert.match(benchmark, /visibility\.visible === false/);
  assert.match(benchmark, /putDetailsBatch\(idbEntries\)/);
  assert.match(benchmark, /batchReadThreePassesMs/);
  assert.match(benchmark, /singleReadThreePassesMs/);
  assert.match(benchmark, /--direct/);
  assert.match(benchmark, /const chunkRows = Number\([\s\S]*?\|\| 16/);
  assert.match(benchmark, /adapter\.setDirectChunkRowsForBenchmark\(chunkRows\)/);
  assert.match(benchmark, /putDetailsBatchDirect\(rows, onProgress, onTiming, wants\("direct-compressed"\)\)/);
  assert.match(benchmark, /getDetailsBatchDirect\(items, onProgress, onTiming, wants\("direct-compressed"\)\)/);
  assert.match(benchmark, /--capacitor/);
  assert.match(benchmark, /writeMedianMs: \[\.\.\.idbWritePasses\]/);
  assert.doesNotMatch(benchmark, /\bjsWriteMs\b|\bjsReadMs\b/);
  assert.match(benchmark, /finally \{[\s\S]*?adapter\.removeDetail\(key\)[\s\S]*?removeDetailsBatch\(idbKeys\)/);
});

test("Saved artwork benchmark uses production image-store references and reports cache hit coverage", () => {
  const app = read("frontend/app.js"), backend = read("frontend/backend/app.js"), settings = read("frontend/pages/settings.js");
  assert.ok(backend.includes("function artworkCacheEntries(item)"));
  assert.ok(backend.includes("artworkCacheEntries,"));
  assert.ok(app.includes("readArtwork = window.SplitAppIDB?.getImages"));
  assert.ok(app.includes("entryCount: entries.length, cacheHits:"));
  assert.ok(!app.includes("getThumbs?.(thumbLookups)"));
  assert.ok(settings.includes('row.key === "artwork"'));
});
