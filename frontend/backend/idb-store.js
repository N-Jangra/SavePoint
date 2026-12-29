// IndexedDB store for the library. One record per game, written incrementally,
// so a save touches only changed games instead of rewriting one huge JSON blob
// into localStorage (5 MB cap, synchronous, blocks the UI thread).
(root => {
  const DB_NAME = "savepoint_library", VERSION = 7;
  let dbPromise = null;
  // Relaxed durability is reserved for rebuildable artwork caches. Library
  // rows, details, preferences and history keep IndexedDB's default durability.
  const writeCacheTransaction = (db, storeName) => {
    try { return db.transaction(storeName, "readwrite", { durability: "relaxed" }); }
    catch (_) { return db.transaction(storeName, "readwrite"); }
  };
  const writeLibraryTransaction = db => {
    return db.transaction(["items", "meta", "details"], "readwrite");
  };
  // Keep compact signatures instead of a second full JSON copy of every game.
  // With 10k records the old cache duplicated the complete library in JS heap.
  const known = new Map(); // id -> game-row fingerprint (provider details are tracked by identity below)
  const knownDetails = new Map(); // id -> last persisted cachedDetails object reference
  let knownMetaSignature = null;
  const withoutDetails = item => {
    if (!item || typeof item !== "object") return item;
    const { cachedDetails, ...row } = item;
    return row;
  };
  function signature(value) {
    const json = JSON.stringify(value);
    let first = 0x811c9dc5, second = 0x9e3779b9;
    for (let index = 0; index < json.length; index++) {
      const code = json.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193);
      second = Math.imul(second ^ (code + index), 0x85ebca6b);
    }
    return `${json.length}:${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!root.indexedDB) { reject(new Error("IndexedDB unavailable")); return; }
      const request = indexedDB.open(DB_NAME, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("items")) {
          const items = db.createObjectStore("items", { keyPath: "id" });
          items.createIndex("status", "status");
          items.createIndex("category", "category");
          items.createIndex("updatedAt", "updatedAt");
          items.createIndex("createdAt", "createdAt");
        }
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
        // Keep rich provider details out of the list records. The library can
        // paint from compact game records immediately and hydrate details only
        // for a full restore or when a game's detail page is opened.
        const details = db.objectStoreNames.contains("details") ? request.transaction.objectStore("details") : db.createObjectStore("details", { keyPath: "id" });
        if (request.oldVersion < 5 && db.objectStoreNames.contains("items")) {
          const cursorRequest = request.transaction.objectStore("items").openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const record = cursor.value;
            if (record?.cachedDetails && typeof record.cachedDetails === "object") {
              details.put({ id: String(record.id), value: record.cachedDetails });
              delete record.cachedDetails;
              cursor.update(record);
            }
            cursor.continue();
          };
        }
        // Device-local artwork cache: one small Blob per game/artwork kind, read in one fast batch.
        const thumbs = db.objectStoreNames.contains("thumbs") ? request.transaction.objectStore("thumbs") : db.createObjectStore("thumbs", { keyPath: "key" });
        if (!thumbs.indexNames.contains("at")) {
          thumbs.createIndex("at", "at");
          // Existing v2 artwork has no age field, so an index upgrade alone
          // would leave those rows without an age for any future age-based cleanup.
          const cursorRequest = thumbs.openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const value = cursor.value;
            if (!Number(value.at)) { value.at = Date.now(); cursor.update(value); }
            cursor.continue();
          };
        }
        // Full detail artwork has a separate, persistent cache. The bounded
        // `thumbs` store is also used by list cards and shares, so gallery and
        // still images must not be evicted by its bounded thumbnail cache.
        const images = db.objectStoreNames.contains("images") ? request.transaction.objectStore("images") : db.createObjectStore("images", { keyPath: "key" });
        if (!images.indexNames.contains("sig")) images.createIndex("sig", "sig", { unique: false });
        if (!db.objectStoreNames.contains("discover-art")) {
          const discoverArt = db.createObjectStore("discover-art", { keyPath: "key" });
          discoverArt.createIndex("at", "at", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }
  const done = tx => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); });
  const result = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

  // Returns { items, history, preferences, empty } or throws when IndexedDB is unusable.
  async function loadAll({ withDetails = true, detailBatchSize = 48 } = {}) {
    const db = await open();
    const stores = withDetails ? ["items", "meta", "details"] : ["items", "meta"];
    const tx = db.transaction(stores, "readonly");
    const reads = [result(tx.objectStore("items").getAll()), result(tx.objectStore("meta").get("state"))];
    const [items, meta] = await Promise.all(reads);
    // Attach detail payloads in bounded batches. getAll() held the complete
    // library and every multi-megabyte detail section in memory at once during
    // startup, competing with the first WebView paint on device.
    if (withDetails && items.length) {
      const batchSize = Math.max(8, Math.min(128, Number(detailBatchSize) || 48));
      for (let offset = 0; offset < items.length; offset += batchSize) {
        const batch = items.slice(offset, offset + batchSize);
        const detailTx = db.transaction("details", "readonly"), detailStore = detailTx.objectStore("details");
        // Issue direct key lookups together. Scanning the entire details store
        // once per batch made startup scale as batches × stored detail rows.
        // A bounded set of indexed reads keeps memory predictable without
        // repeatedly walking large galleries and episode guides.
        const rows = await Promise.all(batch.map(item =>
          result(detailStore.get(String(item.id))).catch(() => null)
        ));
        rows.forEach((row, index) => { if (row?.value) batch[index].cachedDetails = row.value; });
        if (offset + batchSize < items.length) await new Promise(resolve => setTimeout(resolve, 0));
      }
    } else if (items.length) {
      // Read detail IDs without hydrating payloads. This gives sync scopes an
      // accurate saved-details bit for older rows that predate metadataFetchedAt.
      const presenceTx = db.transaction("details", "readonly"), presenceDone = done(presenceTx);
      const ids = await result(presenceTx.objectStore("details").getAllKeys());
      await presenceDone;
      const present = new Set(ids.map(String));
      // An older flag can outlive its details (a restore from a folder that did not carry them): those games need a sync.
      items.forEach(item => { if (present.has(String(item.id))) item.detailsStore = true; else if (item.detailsStore) item.detailsStore = false; });
    }
    known.clear(); knownDetails.clear();
    items.forEach(item => {
      const id = String(item.id);
      known.set(id, signature(withoutDetails(item)));
      if (Object.prototype.hasOwnProperty.call(item, "cachedDetails")) knownDetails.set(id, item.cachedDetails);
    });
    knownMetaSignature = signature({ history: meta?.history || [], preferences: meta?.preferences || {} });
    return { items, history: meta?.history || [], preferences: meta?.preferences || {}, empty: !items.length && !meta };
  }

  // Writes only games whose content changed and deletes games that are gone.
  async function save({ items, history, preferences, detailsChangedIds }) {
    const explicitDetails = Array.isArray(detailsChangedIds) ? new Set(detailsChangedIds.map(String)) : null;
    const next = new Map();
    const writes = [];
    for (const item of items) {
      if (item?.id == null) continue;
      const id = String(item.id), snapshot = signature(withoutDetails(item));
      next.set(id, snapshot);
      const metadataChanged = known.get(id) !== snapshot;
      const hasDetails = Object.prototype.hasOwnProperty.call(item, "cachedDetails");
      const detailsChanged = hasDetails && (explicitDetails ? explicitDetails.has(id) : (!knownDetails.has(id) || knownDetails.get(id) !== item.cachedDetails));
      if (metadataChanged || detailsChanged) {
        const { cachedDetails, ...compact } = item;
        writes.push({ id, compact, cachedDetails, metadataChanged, detailsChanged });
      }
    }
    const removed = [...known.keys()].filter(id => !next.has(id));
    const metaSnapshot = signature({ history, preferences });
    if (!writes.length && !removed.length && metaSnapshot === knownMetaSignature) return;
    const db = await open();
    const tx = writeLibraryTransaction(db);
    const store = tx.objectStore("items"), detailStore = tx.objectStore("details");
    writes.forEach(({ id, compact, cachedDetails, metadataChanged, detailsChanged }) => {
      if (metadataChanged) store.put({ ...compact, id });
      if (detailsChanged) {
        if (cachedDetails && typeof cachedDetails === "object") detailStore.put({ id, value: cachedDetails });
        else detailStore.delete(id);
      }
    });
    removed.forEach(id => { store.delete(id); detailStore.delete(id); });
    if (metaSnapshot !== knownMetaSignature) tx.objectStore("meta").put({ key: "state", history, preferences });
    await done(tx);
    known.clear(); next.forEach((snapshot, id) => known.set(id, snapshot));
    for (const id of knownDetails.keys()) if (!next.has(id)) knownDetails.delete(id);
    items.forEach(item => {
      if (item?.id != null && Object.prototype.hasOwnProperty.call(item, "cachedDetails")) knownDetails.set(String(item.id), item.cachedDetails);
    });
    knownMetaSignature = metaSnapshot;
  }

  // Touches only the given games (plus the small meta record). No scan of the library.
  async function saveSome({ changed = [], removedIds = [], detailsChangedIds, history, preferences }) {
    const writes = [];
    const explicitDetails = Array.isArray(detailsChangedIds) ? new Set(detailsChangedIds.map(String)) : null;
    for (const item of changed) {
      if (item?.id == null) continue;
      const id = String(item.id), snapshot = signature(withoutDetails(item));
      const metadataChanged = known.get(id) !== snapshot;
      const hasDetails = Object.prototype.hasOwnProperty.call(item, "cachedDetails");
      const detailsChanged = hasDetails && (explicitDetails ? explicitDetails.has(id) : (!knownDetails.has(id) || knownDetails.get(id) !== item.cachedDetails));
      if (!metadataChanged && !detailsChanged) continue;
      const { cachedDetails, ...compact } = item;
      writes.push({ id, snapshot, hasDetails, details: item.cachedDetails, compact, metadataChanged, detailsChanged });
    }
    const removed = [...new Set(removedIds.map(String))];
    const metaSnapshot = signature({ history, preferences });
    if (!writes.length && !removed.length && metaSnapshot === knownMetaSignature) return;
    const db = await open();
    const tx = writeLibraryTransaction(db);
    const store = tx.objectStore("items"), detailStore = tx.objectStore("details");
    writes.forEach(({ id, compact, cachedDetails, details, metadataChanged, detailsChanged }) => {
      if (metadataChanged) store.put({ ...compact, id });
      if (detailsChanged) {
        if (details && typeof details === "object") detailStore.put({ id, value: details });
        else detailStore.delete(id);
      }
    });
    removed.forEach(id => { store.delete(id); detailStore.delete(id); });
    if (metaSnapshot !== knownMetaSignature) tx.objectStore("meta").put({ key: "state", history, preferences });
    await done(tx);
    writes.forEach(({ id, snapshot, hasDetails, details }) => {
      known.set(id, snapshot);
      if (hasDetails) knownDetails.set(id, details);
    });
    removed.forEach(id => { known.delete(id); knownDetails.delete(id); });
    knownMetaSignature = metaSnapshot;
  }

  // Thumbnail cache. entries: [[key, sig]] -> returns [[key, blob]] for entries whose stored signature still matches.
  async function getThumbs(entries) {
    const db = await open();
    const store = db.transaction("thumbs", "readonly").objectStore("thumbs");
    const rows = await Promise.all(entries.map(([key]) => result(store.get(key)).catch(() => null)));
    const hits = [];
    rows.forEach((row, index) => { if (row?.blob && row.sig === entries[index][1]) hits.push([row.key, row.blob]); });
    return hits;
  }
  async function getDiscoverArt(entries = []) {
    if (!entries.length) return [];
    const db = await open(), tx = db.transaction("discover-art", "readonly"), store = tx.objectStore("discover-art"), finished = done(tx);
    const rows = await Promise.all(entries.map(([key]) => result(store.get(String(key))).catch(() => null)));
    await finished;
    return rows.flatMap((row, index) => row?.blob && row.sig === entries[index][1] ? [[row.key, row.blob]] : []);
  }
  async function trimDiscoverArt(maxEntries = 256, maxBytes = 48 * 1024 * 1024) {
    const db = await open(), scan = db.transaction("discover-art", "readonly"), scanDone = done(scan), index = scan.objectStore("discover-art").index("at");
    let count = 0, bytes = 0;
    await new Promise((resolve, reject) => { const request = index.openCursor(); request.onerror = () => reject(request.error); request.onsuccess = () => { const cursor = request.result; if (!cursor) { resolve(); return; } count++; bytes += Number(cursor.value?.size) || Number(cursor.value?.blob?.size) || 0; cursor.continue(); }; });
    await scanDone;
    if (count <= maxEntries && bytes <= maxBytes) return;
    const tx = db.transaction("discover-art", "readwrite"), store = tx.objectStore("discover-art"), trimIndex = store.index("at"), finished = done(tx);
    await new Promise((resolve, reject) => { const request = trimIndex.openCursor(); request.onerror = () => reject(request.error); request.onsuccess = () => { const cursor = request.result; if (!cursor || (count <= maxEntries && bytes <= maxBytes)) { resolve(); return; } count--; bytes -= Number(cursor.value?.size) || Number(cursor.value?.blob?.size) || 0; cursor.delete(); cursor.continue(); }; });
    await finished;
  }
  async function putDiscoverArt(entries = []) {
    entries = entries.filter(entry => Array.isArray(entry) && entry.length >= 3 && entry[0] != null && typeof Blob !== "undefined" && entry[2] instanceof Blob);
    if (!entries.length) return;
    const db = await open(), tx = writeCacheTransaction(db, "discover-art"), store = tx.objectStore("discover-art"), finished = done(tx), at = Date.now();
    entries.forEach(([key, sig, blob]) => store.put({ key: String(key), sig: String(sig), blob, size: blob.size, at }));
    await finished;
    await trimDiscoverArt();
  }
  async function putThumbs(entries) {
    if (!entries.length) return;
    const db = await open();
    const tx = writeCacheTransaction(db, "thumbs");
    const store = tx.objectStore("thumbs");
    const finished = done(tx);
    const at = Date.now();
    entries.forEach(([key, sig, blob, metadata = {}]) => store.put({ key, sig, blob, persisted: Boolean(metadata?.persisted), at }));
    await finished;
  }
  // Which artwork is already cached ([[key, sig]]), so background fill only touches what is missing.
  async function listThumbKeys() {
    const db = await open();
    const store = db.transaction("thumbs", "readonly").objectStore("thumbs");
    return new Promise((resolve, reject) => {
      const rows = [], request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(rows); return; }
        rows.push([cursor.key, cursor.value.sig]);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  }
  async function clearThumbs() {
    const db = await open(), tx = db.transaction("thumbs", "readwrite");
    tx.objectStore("thumbs").clear(); await done(tx);
  }

  // Detail artwork rows are deliberately independent from the bounded list
  // thumbnail cache. Entries are [[key, sig]] and [[key, sig, blob]].
  async function getImages(entries) {
    const db = await open(), store = db.transaction("images", "readonly").objectStore("images");
    const rows = await Promise.all(entries.map(([key]) => result(store.get(key)).catch(() => null)));
    const hits = [];
    rows.forEach((row, index) => { if (row?.blob && row.sig === entries[index][1]) hits.push([row.key, row.blob]); });
    return hits;
  }
  async function getImagesBySignature(signatures = []) {
    const keys = [...new Set(signatures.filter(value => typeof value === "string" && value))];
    if (!keys.length) return [];
    const db = await open(), store = db.transaction("images", "readonly").objectStore("images");
    const groups = await Promise.all(keys.map(signature => result(store.index("sig").getAll(signature))));
    const hits = [];
    groups.forEach((rows, index) => {
      const row = rows.filter(value => value?.blob).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))[0];
      if (!row) return;
      hits.push([keys[index], row.blob]);
    });
    return hits;
  }
  async function putImages(entries) {
    if (!entries.length) return;
    const db = await open(), tx = db.transaction("images", "readwrite"), store = tx.objectStore("images"), at = Date.now(), finished = done(tx);
    entries.forEach(([key, sig, blob, metadata = {}]) => store.put({ key, sig, blob, persisted: Boolean(metadata?.persisted), at }));
    await finished;
  }
  async function clearImages() {
    const db = await open(), tx = db.transaction("images", "readwrite");
    tx.objectStore("images").clear(); await done(tx);
  }

  async function getDetails(id) {
    const db = await open(), row = await result(db.transaction("details", "readonly").objectStore("details").get(String(id)));
    return row?.value || null;
  }
  async function getDetailsBatch(ids = []) {
    const keys = ids.map(id => String(id));
    if (!keys.length) return [];
    const db = await open(), tx = db.transaction("details", "readonly"), store = tx.objectStore("details");
    // Issue all requested keys together in one transaction without scanning
    // unrelated full detail records from the store.
    const rows = await Promise.all(keys.map(key => result(store.get(key)).catch(() => null)));
    return rows.map(row => row?.value || null);
  }
  async function putDetailsBatch(entries = []) {
    if (!entries.length) return 0;
    const db = await open(), tx = db.transaction("details", "readwrite"), store = tx.objectStore("details");
    const finished = done(tx);
    entries.forEach(row => { if (row?.id != null && row.value && typeof row.value === "object") store.put({ id: String(row.id), value: row.value }); });
    await finished;
    return entries.length;
  }
  async function removeDetailsBatch(ids = []) {
    if (!ids.length) return 0;
    const db = await open(), tx = db.transaction("details", "readwrite"), store = tx.objectStore("details");
    const finished = done(tx);
    ids.forEach(id => store.delete(String(id)));
    await finished;
    return ids.length;
  }

  async function getMetaValue(key) {
    const db = await open(), row = await result(db.transaction("meta", "readonly").objectStore("meta").get(String(key)));
    return row?.value;
  }
  async function setMetaValue(key, value) {
    const db = await open(), tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ key: String(key), value });
    await done(tx);
  }
  const core = Object.freeze({ open, getMetaValue, setMetaValue, loadAll, save, saveSome, getThumbs, putThumbs, getDiscoverArt, putDiscoverArt, trimDiscoverArt, listThumbKeys, clearThumbs, getImages, getImagesBySignature, putImages, clearImages, getDetails, getDetailsBatch, putDetailsBatch, removeDetailsBatch });
  root.SplitAppIDBCore = core;
  if (typeof window === "undefined") return; // inside the data worker: expose the core only

  // On the page, every call goes to the data worker so diffing, serialising and IndexedDB
  // transactions never block scrolling. If workers are unavailable, use the core in-thread.
  let worker = null, nextId = 1, usable = typeof Worker === "function";
  const pending = new Map();
  function ensureWorker() {
    if (!usable) return null;
    if (worker) return worker;
    try {
      worker = new Worker("backend/data-worker.js");
      worker.onmessage = event => {
        const { id, ok, result, error } = event.data || {};
        const job = pending.get(id); if (!job) return;
        pending.delete(id);
        if (ok) job.resolve(result); else job.reject(new Error(error || "Data worker failed"));
      };
      worker.onerror = () => {
        // Worker could not start (e.g. file:// preview): retry every pending call in-thread.
        usable = false; worker = null;
        const jobs = [...pending.values()]; pending.clear();
        jobs.forEach(job => (job.op === "merge" ? Promise.resolve().then(() => root.SplitAppMixMerge.merge(...job.args)) : core[job.op](...job.args)).then(job.resolve, job.reject));
      };
    } catch (_) { usable = false; worker = null; }
    return worker;
  }
  function call(op, ...args) {
    const target = ensureWorker();
    if (!target) return core[op](...args);
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, op, args });
      target.postMessage({ id, op, args });
    });
  }
  root.SplitAppIDB = Object.freeze({
    open: () => call("open").then(() => undefined),
    // Ask Chromium to mark this origin's IndexedDB as persistent. This is
    // best-effort: user agents may deny it, but it prevents normal storage
    // pressure cleanup from treating the library as disposable cache data.
    persistStorage: async () => {
      try { return Boolean(await root.navigator?.storage?.persist?.()); } catch (_) { return false; }
    },
    estimateStorage: async () => {
      try { return await root.navigator?.storage?.estimate?.() || null; } catch (_) { return null; }
    },
    loadAll: options => call("loadAll", options),
    save: data => call("save", data),
    saveSome: data => call("saveSome", data),
    getThumbs: entries => call("getThumbs", entries),
    putThumbs: entries => call("putThumbs", entries),
    getDiscoverArt: entries => call("getDiscoverArt", entries),
    putDiscoverArt: entries => call("putDiscoverArt", entries),
    listThumbKeys: () => call("listThumbKeys"),
    clearThumbs: () => call("clearThumbs"),
    getImages: entries => call("getImages", entries),
    getImagesBySignature: signatures => call("getImagesBySignature", signatures),
    putImages: entries => call("putImages", entries),
    clearImages: () => call("clearImages"),
    getMetaValue: key => call("getMetaValue", key),
    setMetaValue: (key, value) => call("setMetaValue", key, value),
    getDetails: id => call("getDetails", id),
    getDetailsBatch: ids => call("getDetailsBatch", ids),
    putDetailsBatch: entries => call("putDetailsBatch", entries),
    removeDetailsBatch: ids => call("removeDetailsBatch", ids),
    // Merge several sources' details off the main thread (used by background sync).
    merge: (entries, title, item) => {
      const target = ensureWorker();
      if (!target) return Promise.resolve(root.SplitAppMixMerge.merge(entries, title, item));
      return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject, op: "merge", args: [entries, title, item] });
        target.postMessage({ id, op: "merge", args: [entries, title, item] });
      });
    }
  });
})(self);
