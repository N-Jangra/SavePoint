const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function createAdapter(plugin, direct = null, jsonApi = JSON) {
  const window = { Capacitor: { Plugins: { RustDataCore: plugin } }, RustDataCoreDirect: direct };
  vm.runInNewContext(fs.readFileSync("frontend/backend/rust-data-core.js", "utf8"), { window, console, JSON: jsonApi, Number, String, Set, TextEncoder, TextDecoder, ArrayBuffer, DataView, Uint8Array, Blob, Response, CompressionStream, DecompressionStream, setTimeout, clearTimeout, queueMicrotask, performance });
  return window.SplitAppRustDataCore;
}

test("direct Android Rust batches pass UTF-8 byte arrays through JNI without Java String conversion", () => {
  const java = fs.readFileSync("android/app/src/main/java/com/cuemark/shared/RustDataCorePlugin.java", "utf8");
  const direct = java.slice(java.indexOf("private static void handleDirectBatch("), java.indexOf("private static String inflateBatch("));
  assert.match(java, /native byte\[\] nativePutDetailBatchDirect\(byte\[\] rowsJson\)/);
  assert.match(java, /native byte\[\] nativeGetDetailBatchDirect\(byte\[\] rowsJson\)/);
  assert.match(direct, /operation == 3 \? inflateDirectBatch\(body\) : body/);
  assert.match(direct, /operation == 4 && resultBytes != null[\s\S]*?deflateDirectBatch\(resultBytes\)/);
  assert.match(direct, /compressedResponse \? requestId \| 0x80000000 : requestId/);
  assert.match(direct, /nativePutDetailBatchDirect\(operation == 3 \? inflateDirectBatch\(body\) : body\)/);
  assert.match(direct, /resultBytes == null\) resultBytes = "\{\\"error\\":\\"Direct Rust batch operation is unavailable\\"\}"/);
});

test("single-record direct Rust frames use tuple-free payloads and reject stale revisions", async () => {
  const rows = new Map(), encoder = new TextEncoder(), decoder = new TextDecoder();
  const direct = { postMessage(buffer) {
    const frame = new Uint8Array(buffer), view = new DataView(buffer), id = view.getUint32(0, true), operation = frame[4];
    const row = JSON.parse(decoder.decode(frame.subarray(5)));
    let body;
    if (operation === 5) { assert.equal(row.length, 3); rows.set(row[0], { revision: row[1], details: row[2] }); body = "true"; }
    else { assert.equal(operation, 6); assert.equal(row.length, 2); const cached = rows.get(row[0]); body = JSON.stringify(cached?.revision === row[1] ? cached.details : null); }
    const payload = encoder.encode(body), response = new Uint8Array(12 + payload.length), responseView = new DataView(response.buffer);
    responseView.setUint32(0, id, true); responseView.setFloat64(4, 0, true); response.set(payload, 12);
    queueMicrotask(() => direct.onmessage({ data: response.buffer }));
  } };
  const plugin = { getDetail: async () => ({ available: true, hit: false }), putDetail: async () => ({ available: true, cached: false }) };
  const cache = createAdapter(plugin, direct), item = { id: "one", metadataFetchedAt: 5, updatedAt: 2 }, details = { sections: [{ title: "One" }] };
  assert.equal(await cache.putDetails(item, details), true);
  assert.deepEqual(JSON.parse(JSON.stringify(await cache.getDetails(item))), details);
  assert.equal(await cache.getDetails({ ...item, metadataFetchedAt: 6 }), null);
  assert.equal(cache.getDiagnostics().directReads, 2);
});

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

test("direct Rust batch writes serialize the full payload once and enforce the UTF-8 frame limit", () => {
  const source = fs.readFileSync("frontend/backend/rust-data-core.js", "utf8");
  const writer = source.slice(source.indexOf("async function putDetailsBatchDirect"), source.indexOf("async function getDetailsBatchDirect"));
  assert.match(writer, /const rowsJson = JSON\.stringify\(validRows\.map\(\(\{ key, revision, details \}\) => \[key, revision, details\]\)\)/);
  assert.match(writer, /const rowsByteLength = utf8Size\(rowsJson\)/);
  assert.match(writer, /directBatchRequest\(1, rowsJson, rowsByteLength, useCompression\)/);
  assert.doesNotMatch(writer, /JSON\.stringify\(details\)/);
});

test("experimental binary transport reads and writes batches without a Capacitor plugin", async () => {
  const rows = new Map(), decoder = new TextDecoder(), encoder = new TextEncoder();
  const direct = { postMessage(buffer) {
    const frame = new Uint8Array(buffer), request = new DataView(buffer), id = request.getUint32(0, true), operation = frame[4];
    const input = JSON.parse(decoder.decode(frame.subarray(5)));
    const output = operation === 1
      ? (input.forEach(([key, revision, details]) => rows.set(key, { revision, details })), JSON.stringify(input.map(() => true)))
      : JSON.stringify(input.map(([key, revision]) => { const row = rows.get(key); return row?.revision === revision ? row.details : null; }));
    const body = encoder.encode(output), response = new Uint8Array(12 + body.length), view = new DataView(response.buffer);
    view.setUint32(0, id, true); view.setFloat64(4, 2, true); response.set(body, 12);
    queueMicrotask(() => direct.onmessage({ data: response.buffer }));
  } };
  const cache = createAdapter(null, direct), items = [{ id: "a", updatedAt: 1, metadataFetchedAt: 2 }, { id: "b", updatedAt: 3, metadataFetchedAt: 4 }];
  const details = [{ title: "第一", sections: [{ title: "A" }] }, { title: "第二", sections: [{ title: "B" }] }];
  let writeTiming, readTiming;
  assert.equal(cache.directTransportAvailable(), true);
  assert.deepEqual(JSON.parse(JSON.stringify(await cache.putDetailsBatchDirect(items.map((item, index) => ({ item, details: details[index] })), () => {}, value => { writeTiming = value; }))), [true, true]);
  assert.deepEqual(JSON.parse(JSON.stringify(await cache.getDetailsBatchDirect(items, () => {}, value => { readTiming = value; }))), details);
  assert.equal(writeTiming.calls, 1);
  assert.equal(readTiming.nativeMs, 2);
});

test("direct successful batch responses are parsed once; object errors are still detected", async () => {
  const encoder = new TextEncoder(), decoder = new TextDecoder(); let parses = 0;
  const jsonApi = { stringify: JSON.stringify, parse: value => { parses++; return JSON.parse(value); } };
  const direct = { postMessage(buffer) {
    const frame = new Uint8Array(buffer), view = new DataView(buffer), id = view.getUint32(0, true), input = JSON.parse(decoder.decode(frame.subarray(5)));
    const body = encoder.encode(JSON.stringify(input.map(() => null))), response = new Uint8Array(12 + body.length);
    new DataView(response.buffer).setUint32(0, id, true); response.set(body, 12);
    queueMicrotask(() => direct.onmessage({ data: response.buffer }));
  } };
  const cache = createAdapter(null, direct, jsonApi);
  await cache.getDetailsBatchDirect([{ id: "missing", updatedAt: 1, metadataFetchedAt: 2 }]);
  assert.equal(parses, 1, "successful response should only be parsed by the batch reader");
});

test("large direct Rust writes pipeline 16-row chunks and preserve result order", async () => {
  const encoder = new TextEncoder(), decoder = new TextDecoder(), sizes = [], progress = [];
  const direct = { postMessage(buffer) {
    const frame = new Uint8Array(buffer), view = new DataView(buffer), id = view.getUint32(0, true);
    assert.equal(frame[4], 1);
    const rows = JSON.parse(decoder.decode(frame.subarray(5)));
    sizes.push(rows.length);
    const body = encoder.encode(JSON.stringify(rows.map(() => true))), response = new Uint8Array(12 + body.length), reply = new DataView(response.buffer);
    reply.setUint32(0, id, true); reply.setFloat64(4, 1, true); response.set(body, 12);
    queueMicrotask(() => direct.onmessage({ data: response.buffer }));
  } };
  const cache = createAdapter(null, direct), rows = Array.from({ length: 129 }, (_, index) => ({
    item: { id: `large-${index}`, updatedAt: index + 1, metadataFetchedAt: 100 },
    details: { title: `title-${index}`, sections: [] }
  }));
  let timing;
  const result = await cache.putDetailsBatchDirect(rows, value => progress.push(value), value => { timing = value; });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), rows.map(() => true));
  assert.deepEqual(sizes.sort((a, b) => a - b), [1, 16, 16, 16, 16, 16, 16, 16, 16]);
  assert.equal(progress.at(-1), rows.length);
  assert.equal(timing.calls, 9);
});

test("large direct Rust reads pipeline 16-row chunks and restore details in input order", async () => {
  const encoder = new TextEncoder(), decoder = new TextDecoder(), sizes = [], progress = [];
  const direct = { postMessage(buffer) {
    const frame = new Uint8Array(buffer), view = new DataView(buffer), id = view.getUint32(0, true);
    assert.equal(frame[4], 2);
    const rows = JSON.parse(decoder.decode(frame.subarray(5))); sizes.push(rows.length);
    const body = encoder.encode(JSON.stringify(rows.map(([key]) => ({ id: key, sections: [{ title: key }] })))), response = new Uint8Array(12 + body.length), reply = new DataView(response.buffer);
    reply.setUint32(0, id, true); reply.setFloat64(4, 1, true); response.set(body, 12);
    queueMicrotask(() => direct.onmessage({ data: response.buffer }));
  } };
  const cache = createAdapter(null, direct), items = Array.from({ length: 129 }, (_, index) => ({ id: `read-${index}`, metadataFetchedAt: 100, updatedAt: index + 1 }));
  let timing;
  const result = await cache.getDetailsBatchDirect(items, (done, total) => progress.push([done, total]), value => { timing = value; });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), items.map(item => ({ id: item.id, sections: [{ title: item.id }] })));
  assert.deepEqual(sizes.sort((a, b) => a - b), [1, 16, 16, 16, 16, 16, 16, 16, 16]);
  assert.deepEqual(progress.at(-1), [129, 129]);
  assert.equal(timing.calls, 9);
});

test("compressed direct Rust transport gzips large writes and responses with parity", async () => {
  const rows = new Map(), decoder = new TextDecoder(), encoder = new TextEncoder(), operations = [];
  const direct = { postMessage(buffer) {
    const process = async () => {
      const frame = new Uint8Array(buffer), request = new DataView(buffer), id = request.getUint32(0, true), operation = frame[4];
      operations.push(operation);
      let input = frame.subarray(5);
      if (operation === 3) input = new Uint8Array(await new Response(new Blob([input]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
      const parsed = JSON.parse(decoder.decode(input));
      let output;
      if (operation === 1 || operation === 3) {
        parsed.forEach(([key, revision, details]) => rows.set(key, { revision, details }));
        output = JSON.stringify(parsed.map(() => true));
      } else {
        output = JSON.stringify(parsed.map(([key, revision]) => { const row = rows.get(key); return row?.revision === revision ? row.details : null; }));
      }
      let body = encoder.encode(output), responseId = id;
      if (operation === 4 && body.length > 512 * 1024) {
        const compressed = new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
        if (compressed.length < body.length * 0.8) { body = compressed; responseId |= 0x80000000; }
      }
      const response = new Uint8Array(12 + body.length), reply = new DataView(response.buffer);
      reply.setUint32(0, responseId, true); reply.setFloat64(4, 1, true); response.set(body, 12);
      direct.onmessage({ data: response.buffer });
    };
    process().catch(error => { throw error; });
  } };
  const plugin = { putDetail: async () => { throw Error("direct write should be used"); }, getDetail: async () => { throw Error("direct read should be used"); } };
  const cache = createAdapter(plugin, direct), item = { id: "compressed", updatedAt: 7, metadataFetchedAt: 9 };
  const details = { title: "Compressed", sections: [{ title: "Long description", items: [{ description: "episode metadata ".repeat(40000) }] }] };
  const writes = await cache.putDetailsBatch([{ item, details }], undefined, undefined, "direct-compressed");
  assert.deepEqual(JSON.parse(JSON.stringify(writes)), [true]);
  const reads = await cache.getDetailsBatch([item], undefined, undefined, "direct-compressed");
  assert.deepEqual(JSON.parse(JSON.stringify(reads)), [details]);
  assert.deepEqual(operations, [3, 4]);
});

test("automatic single-title Rust operations prefer direct transport and retain Capacitor fallback", async () => {
  const rows = new Map(), decoder = new TextDecoder(), encoder = new TextEncoder();
  const direct = { postMessage(buffer) {
    const frame = new Uint8Array(buffer), view = new DataView(buffer), id = view.getUint32(0, true), operation = frame[4], input = JSON.parse(decoder.decode(frame.subarray(5)));
    let output;
    if (operation === 5) { rows.set(input[0], { revision: input[1], details: input[2] }); output = "true"; }
    else { assert.equal(operation, 6); const row = rows.get(input[0]); output = JSON.stringify(row?.revision === input[1] ? row.details : null); }
    const body = encoder.encode(output), response = new Uint8Array(12 + body.length), reply = new DataView(response.buffer);
    reply.setUint32(0, id, true); reply.setFloat64(4, 1, true); response.set(body, 12);
    queueMicrotask(() => direct.onmessage({ data: response.buffer }));
  } };
  const plugin = { putDetail: async () => { throw Error("direct write should be used"); }, getDetail: async () => { throw Error("direct read should be used"); } };
  const cache = createAdapter(plugin, direct), item = { id: "single", updatedAt: 7, metadataFetchedAt: 9 }, details = { title: "Direct", sections: [] };
  assert.equal(await cache.putDetails(item, details), true);
  assert.deepEqual(JSON.parse(JSON.stringify(await cache.getDetails(item))), details);
  assert.equal(cache.getDiagnostics().lastRead, "direct");
  assert.equal(cache.getDiagnostics().directReads, 1);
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

test("Rust cache clear is exposed and deletion and storage cleanup release native entries", async () => {
  let clears = 0;
  const cache = createAdapter({ clear: async () => { clears++; return { available: true }; } });
  assert.equal(await cache.clear(), true);
  assert.equal(clears, 1);
  const app = fs.readFileSync("frontend/app.js", "utf8");
  assert.match(app, /scope\.removed[\s\S]*?SplitAppRustDataCore\?\.removeDetail/);
  assert.match(app, /kind === "metadata" \|\| kind === "temporary"[\s\S]*?SplitAppRustDataCore\?\.clear/);
});

test("detail revisions stay identical between full records and cold-start compact rows", () => {
  const cache = createAdapter(null);
  const item = { id: "show-1", metadataFetchedAt: 50, updatedAt: 17 };
  const full = { fetchedAt: 41, facts: { fetchedAt: 42 }, sections: [] };
  assert.equal(cache.revisionOf(item, full), "50:17");
  assert.equal(cache.revisionOf(item, null), "50:17");
  const factsOnly = { id: "game-1", updatedAt: 23, facts: { fetchedAt: 61 } };
  const gameDetails = { fetchedAt: 61, facts: { fetchedAt: 61 }, sections: [] };
  assert.equal(cache.revisionOf(factsOnly, gameDetails), "61:23");
  assert.equal(cache.revisionOf(factsOnly, null), "61:23");
});

test("transfer backup and restore records use the Rust sanitizer and safe browser fallback", async () => {
  const received = [];
  const plugin = { sanitizeTransferRecord: async ({ json }) => {
    const rows = JSON.parse(json);
    received.push(rows.map(row => ({ ...row })));
    for (const row of rows) { delete row.thumbnailPath; delete row.localImageFiles; if (String(row.image).startsWith("blob:")) row.image = ""; }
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
  assert.equal(received[0][0].transferImages, undefined, "large image attachments stay outside the JNI payload");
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

test("detail screens skip cold Rust misses and avoid rewriting warm cache hits", () => {
  const app = fs.readFileSync("frontend/app.js", "utf8");
  const warmRead = app.slice(app.indexOf("async function getWarmRustDetails"), app.indexOf("async function cacheRustDetails"));
  assert.match(warmRead, /if \(!rustDetailWarmIds\.has\(id\)\) \{ recordDetailBypass\("not-warm"\); return null; \}/);
  assert.ok(warmRead.indexOf("rustDetailWarmIds.has(id)") < warmRead.indexOf("SplitAppRustDataCore?.getDetails"));
  const load = app.slice(app.indexOf("async function loadDetails({ force = false } = {})"), app.indexOf("function toggleEpisodeWatched"));
  assert.ok(load.indexOf("getWarmRustDetails(item)") < load.indexOf("SplitAppIDB?.getDetails"));
  assert.match(load, /scheduleRustDetailRefill\(item, cached\)/);
  const backend = fs.readFileSync("frontend/backend/app.js", "utf8");
  assert.match(backend, /getImagesBySignature/);
  assert.match(backend, /imageUrl:\$\{ref\.candidate\.source\}/);
  const details = fs.readFileSync("frontend/pages/details.js", "utf8");
  assert.match(details, /imageUrl:\$\{entry\.image/);
});
