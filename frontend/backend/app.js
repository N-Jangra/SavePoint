// SavePoint's app-specific state and Android encrypted-storage bridge.
(() => {
  "use strict";
  const app = window.APP_CONFIG;
  const storageKey = `splitapp_${app.key}_v1`;
  const folderUriKey = `${storageKey}_folder_uri`;
  const databaseFileName = `${app.key}_database.json`;
  const folderTreeName = `${app.key}-db`;
  const folderItemHashKey = `${storageKey}_folder_item_hashes`;
  const folderImageHashKey = `${storageKey}_folder_image_hashes`;
  const folderArchiveHashKey = `${storageKey}_folder_archive_hashes_v2`;
  const itemIds = new Set();
  const itemSnapshots = new Map(); // id -> compact fingerprint, never a second copy of the serialized library
  const itemDetailsRefs = new Map(); // main-thread references detect replacement before payloads are cloned to the IDB worker
  function snapshotFingerprint(value) {
    let first = 0x811c9dc5, second = 0x9e3779b9;
    for (let index = 0; index < value.length; index++) {
      const code = value.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193);
      second = Math.imul(second ^ (code + index), 0x85ebca6b);
    }
    return `${value.length}:${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
  }
  let activeFolderUri = "";
  let folderSnapshotQueue = Promise.resolve();
  let folderWriteQueue = Promise.resolve();
  let pendingFolderSync = null;
  let folderSyncDrain = null;

  function discardRemovedFields(data) {
    delete data.preferences.defaultCategory;
    if (Array.isArray(data.items)) data.items.forEach(item => { if (item && typeof item === "object") delete item.notes; });
    return data;
  }

  // With IndexedDB healthy, localStorage keeps only the small boot-time mirror
  // (preferences + history); games live in IndexedDB.
  let idbHealthy = Boolean(window.SplitAppIDB);
  function writeMirror(data) {
    const mirror = idbHealthy ? { ...data, items: [] } : data;
    try { localStorage.setItem(storageKey, JSON.stringify(mirror)); }
    catch (error) { console.warn("Could not write the local mirror", error); }
  }

  function readMirror() {
    try { return JSON.parse(localStorage.getItem(storageKey) || "{}"); }
    catch (_) { return {}; }
  }

  function itemDirectoryName(item) {
    const id = String(item?.id || "").replace(/[^a-z0-9_-]/gi, "_").slice(0, 100);
    return id || `item_${String(item?.title || "untitled").toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 70)}`;
  }

  function itemFolderPath(item) {
    return [folderTreeName, "games", itemDirectoryName(item)];
  }

  function portableItem(item) {
    const copy = { ...item };
    delete copy.notes;
    delete copy.localThumbnailData;
    delete copy.localPortraitData;
    delete copy.localLandscapeData;
    delete copy.localImageData;
    // Image bytes belong in adjacent files in the selected folder. Provider
    // detail payloads can contain data URLs several levels below `image`; strip
    // those too so database.json and index.json stay small and portable.
    const imageKey = /(image|thumbnail|backdrop|cover|poster|artwork)/i;
    const stripInlineImages = value => {
      if (Array.isArray(value)) return value.map(stripInlineImages);
      if (!value || typeof value !== "object") return value;
      const result = {};
      for (const [key, child] of Object.entries(value)) {
        if (imageKey.test(key) && typeof child === "string" && /^data:image\//i.test(child)) {
          result[key] = "";
        } else {
          result[key] = stripInlineImages(child);
        }
      }
      return result;
    };
    Object.assign(copy, stripInlineImages(copy));
    // A cover the user uploaded has no other copy, so it stays in the database.
    if (/^data:image\//i.test(item.image || "")) copy.image = item.uploadedCover ? item.image : "";
    return copy;
  }

  // Settings → Metadata & Storage → Image storage: "all" saves every image, "posters" only covers and backdrops, "online" none.
  let imageStorage = "all";
  function setImageStorage(mode) { imageStorage = ["all", "posters", "online"].includes(mode) ? mode : "all"; }
  // Artwork storage settings (Settings -> Storage): which files hold the artwork in the selected folder, and how large pictures are
  // kept. "images" = per-picture files only, "packs" = one pack per title (the poster thumbnail stays a file), "both" = both.
  let artworkFormat = "both", artworkMaxEdge = 500;
  function setArtworkFormat(value) { artworkFormat = ["images", "packs", "both"].includes(value) ? value : "both"; }
  function setArtworkMaxEdge(value) { const edge = Number(value); artworkMaxEdge = [500, 800, 1000, 1280].includes(edge) ? edge : 500; }
  // Posters and list art stay at the standard size; backdrops, screenshots and gallery pictures follow the chosen size.
  const artworkEdgeFor = candidate => candidate?.paths?.some(path => path.length === 1 && path[0] === "image") ? 342 : artworkMaxEdge;
  function collectImageCandidates(item) {
    if (imageStorage === "online") return [];
    const candidates = collectAllImageCandidates(item);
    return imageStorage === "posters" ? candidates.filter(candidate => candidate.paths.some(path => !path.includes("sections"))) : candidates;
  }
  function collectAllImageCandidates(item) {
    const candidates = [];
    const bySource = new Map();
    const add = (path, source) => {
      if (typeof source !== "string" || !source) return;
      if (!/^https?:\/\//i.test(source) && !/^data:image\//i.test(source)) return;
      let candidate = bySource.get(source);
      if (!candidate) {
        candidate = { source, paths: [] };
        bySource.set(source, candidate);
        candidates.push(candidate);
      }
      if (!candidate.paths.some(existing => existing.length === path.length && existing.every((part, index) => part === path[index]))) candidate.paths.push(path);
    };
    const customPoster = /^https?:\/\//i.test(String(item.customCover || "")) ? item.customCover : "";
    add(["image"], customPoster || item.image || item.cachedDetails?.portraitImage || item.localPortraitData || item.localThumbnailData);
    add(["backdrop"], item.localLandscapeData || item.backdrop || item.cachedDetails?.landscapeImage || item.cachedDetails?.backgroundImage);
    // Steam's portrait art is not stored on the game, but it is the preferred list cover, so keep a copy for offline use.
    const steamId = String((item.sourceIds || {}).steamdb || (item.metadataSource === "steamdb" ? item.providerId : "") || "").replace(/^app:/, "");
    if (/^\d+$/.test(steamId)) add(["steamPortrait"], `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${steamId}/library_600x900.jpg`);
    const imageKey = /(image|thumbnail|backdrop|cover|poster|artwork)/i;
    const visit = (value, path = []) => {
      if (Array.isArray(value)) {
        value.forEach((entry, index) => visit(entry, [...path, index]));
        return;
      }
      if (!value || typeof value !== "object") return;
      Object.entries(value).forEach(([key, child]) => {
        if (["localThumbnailData", "localPortraitData", "localLandscapeData", "localImageData", "localImageFiles"].includes(key)) return;
        const childPath = [...path, key];
        if (key === "image" && path.length === 0) return;
        if (typeof child === "string" && imageKey.test(key)) add(childPath, child);
        else if (child && typeof child === "object") visit(child, childPath);
      });
    };
    visit(item);
    return candidates;
  }

  const imageHash = value => {
    const text = String(value || ""); let first = 0x811c9dc5, second = 0x9e3779b9;
    for (let index = 0; index < text.length; index++) { const code = text.charCodeAt(index); first = Math.imul(first ^ code, 0x01000193); second = Math.imul(second ^ (code + index), 0x85ebca6b); }
    return `${text.length}:${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
  };
  const imageCacheRef = (item, path, source) => ({ key: `${String(item.id)}:image:${imageHash(JSON.stringify(path))}`, sig: imageHash(source) });
  function artworkCacheEntries(item) {
    if (!item?.id) return [];
    return collectImageCandidates(item).flatMap(candidate => candidate.paths.map(path => {
      const ref = imageCacheRef(item, path, candidate.source);
      return { key: ref.key, packKey: `art:${String(item.id)}:${ref.sig}`, kind: path[0] === "image" || path[0] === "steamPortrait" ? "poster" : "art", signature: ref.sig, cacheSignature: ref.sig, path, source: candidate.source };
    }));
  }
  const imageObjectUrls = new Map();
  const imageObjectUrlKeyIndex = new Map();
  const staleImageObjectUrls = new Set();
  // A link to a stored blob is only a handle, so keeping one is far cheaper than revoking and re-creating it
  // (about 1-4 ms each on a phone). The cap has to clear a whole library, or every visit churns the cache.
  const maxLiveImageUrls = 1500;
  // Detail pages create object URLs before their lazy images enter the viewport.
  // Keep those URLs alive while they are held in data-lazy-src, or the first
  // foreground trim can revoke saved gallery art before the image is activated.
  const imageObjectUrlIsLive = url => [...document.images].some(image => image.currentSrc === url || image.src === url || image.dataset.lazySrc === url);
  function trimImageObjectUrls() {
    if (!staleImageObjectUrls.size && imageObjectUrls.size <= maxLiveImageUrls) return;
    for (const cacheId of staleImageObjectUrls) {
      const url = imageObjectUrls.get(cacheId);
      if (!url || imageObjectUrlIsLive(url)) continue;
      URL.revokeObjectURL(url); imageObjectUrls.delete(cacheId); staleImageObjectUrls.delete(cacheId);
    }
    if (imageObjectUrls.size <= maxLiveImageUrls) return;
    const keep = Math.floor(maxLiveImageUrls * .75);
    // One pass over the page instead of one per cached link.
    const live = new Set([...document.images].flatMap(image => [image.currentSrc, image.src, image.dataset.lazySrc]));
    for (const [cacheId, url] of imageObjectUrls) {
      if (imageObjectUrls.size <= keep) break;
      if (live.has(url)) continue;
      URL.revokeObjectURL(url); imageObjectUrls.delete(cacheId); staleImageObjectUrls.delete(cacheId);
      const key = cacheId.slice(0, cacheId.lastIndexOf("|"));
      if (imageObjectUrlKeyIndex.get(key) === cacheId) imageObjectUrlKeyIndex.delete(key);
    }
  }
  window.addEventListener("pagehide", () => { imageObjectUrls.forEach(url => URL.revokeObjectURL(url)); imageObjectUrls.clear(); imageObjectUrlKeyIndex.clear(); staleImageObjectUrls.clear(); });
  function imageObjectUrl(key, sig, blob) {
    const cacheId = `${key}|${sig}`;
    if (imageObjectUrls.has(cacheId)) {
      const url = imageObjectUrls.get(cacheId);
      imageObjectUrls.delete(cacheId); imageObjectUrls.set(cacheId, url);
      imageObjectUrlKeyIndex.set(key, cacheId);
      trimImageObjectUrls();
      return url;
    }
    const previous = imageObjectUrlKeyIndex.get(key), previousUrl = previous && imageObjectUrls.get(previous);
    if (previous && previous !== cacheId && previousUrl) {
      if (imageObjectUrlIsLive(previousUrl)) staleImageObjectUrls.add(previous);
      else { URL.revokeObjectURL(previousUrl); imageObjectUrls.delete(previous); staleImageObjectUrls.delete(previous); }
    }
    imageObjectUrls.set(cacheId, URL.createObjectURL(blob));
    imageObjectUrlKeyIndex.set(key, cacheId);
    trimImageObjectUrls();
    return imageObjectUrls.get(cacheId);
  }
  const isImageObjectUrlAvailable = url => [...imageObjectUrls.values()].includes(String(url || ""));
  function thumbnailBlob(image) {
    if (image?.blob instanceof Blob) return image.blob;
    if (!image?.base64Content) return null;
    try { const binary = atob(image.base64Content), bytes = new Uint8Array(binary.length); for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index); return new Blob([bytes], { type: image.mimeType || "image/webp" }); } catch (_) { return null; }
  }

  async function cacheItemImages(item, maxEntries = 0) {
    const api = window.SplitAppIDB;
    if (!item?.id || imageStorage === "online" || !api?.getImages || !api?.putImages) return 0;
    const candidates = collectImageCandidates(item);
    if (!candidates.length) return 0;
    const refs = candidates.flatMap(candidate => candidate.paths.map(path => ({ candidate, path, ...imageCacheRef(item, path, candidate.source) })));
    let hits = new Map();
    try { hits = new Map(await api.getImages(refs.map(ref => [ref.key, ref.sig]))); } catch (_) {}
    const legacyRefs = refs.filter(ref => !hits.has(ref.key));
    if (legacyRefs.length && api.getThumbs) {
      try {
        const legacy = await api.getThumbs(legacyRefs.map(ref => [ref.key, ref.sig]));
        legacy.forEach(([key, blob]) => hits.set(key, blob));
        if (legacy.length) await api.putImages(legacy.map(([key, blob]) => { const ref = legacyRefs.find(row => row.key === key); return [key, ref.sig, blob]; }));
      } catch (_) {}
    }
    const signatureRefs = refs.filter(ref => !hits.has(ref.key));
    if (signatureRefs.length && api.getImagesBySignature) {
      try {
        const bySignature = new Map(await api.getImagesBySignature([...new Set(signatureRefs.map(ref => ref.sig))]));
        const promotions = new Map();
        for (const ref of signatureRefs) {
          const blob = bySignature.get(ref.sig) || [...bySignature].find(([signature]) => artworkSignatureKey(signature) === artworkSignatureKey(ref.sig))?.[1];
          if (!blob) continue;
          hits.set(ref.key, blob); promotions.set(ref.key, [ref.key, ref.sig, blob]);
        }
        if (promotions.size) await api.putImages([...promotions.values()]);
      } catch (_) {}
    }
    const writes = [];
    for (const candidate of candidates) {
      const related = refs.filter(ref => ref.candidate === candidate), existing = related.map(ref => hits.get(ref.key)).find(Boolean);
      let blob = existing || null;
      if (!blob && (navigator.onLine || /^data:image\//i.test(candidate.source))) {
        try { blob = thumbnailBlob(await makeThumbnail(candidate.source, artworkEdgeFor(candidate))); } catch (_) {}
      }
      if (!blob) continue;
      related.forEach(ref => { if (!hits.has(ref.key)) writes.push([ref.key, ref.sig, blob, { persisted: false }]); });
    }
    if (writes.length) {
      try { await api.putImages(writes); } catch (_) {}
    }
    return writes.length;
  }

  // Offline recovery for list pages: the best saved copy (IndexedDB image store) of this game's artwork, in the caller's preferred order.
  async function cachedItemArt(item, order = []) {
    const api = window.SplitAppIDB;
    if (!item?.id || !api?.getImages) return "";
    let artworkItem = item;
    if (!collectImageCandidates(artworkItem).length && api.getDetails) {
      try {
        const details = await api.getDetails(item.id);
        if (details && typeof details === "object") artworkItem = { ...item, cachedDetails: details };
      } catch (_) {}
    }
    const refs = collectImageCandidates(artworkItem).flatMap(candidate => candidate.paths.map(path => ({ candidate, ...imageCacheRef(artworkItem, path, candidate.source) })));
    if (!refs.length) return "";
    let hits;
    try { hits = new Map(await api.getImages(refs.map(ref => [ref.key, ref.sig]))); } catch (_) { return ""; }
    const rank = source => { const at = order.indexOf(source); return at < 0 ? 1e6 : at; };
    const best = refs.filter(ref => hits.has(ref.key)).sort((a, b) => rank(a.candidate.source) - rank(b.candidate.source))[0];
    return best ? imageObjectUrl(best.key, best.sig, hits.get(best.key)) : "";
  }

  let libraryImageWarmup = null;
  const warmedLibraryImageIds = new Set();
  // Startup deliberately restores compact rows without details. Load one full
  // record only when its background artwork job runs, then release it as soon
  // as this title's folder/cache work has completed.
  // Foreground priority. The selected folder is one serial native queue, so background mirroring, warm-up and
  // cache fills must not run ahead of what the user is looking at. Visible reads register here; background loops
  // call yieldToForeground() between units of work and wait for them to finish plus a short quiet period.
  let foregroundReads = 0, foregroundQuietAt = 0;
  async function foregroundWork(task) {
    foregroundReads++;
    try { return await task(); }
    finally { foregroundReads--; foregroundQuietAt = Date.now(); }
  }
  // Background artwork work also waits while the user is scrolling or tapping, so it never competes with posters being drawn.
  let lastUserInputAt = 0;
  ["scroll", "touchstart", "touchmove", "pointerdown", "wheel"].forEach(type => window.addEventListener(type, () => { lastUserInputAt = Date.now(); }, { passive: true, capture: true }));
  async function yieldToForeground(quietMs = 500, maxWaitMs = 30000) {
    const started = Date.now();
    while ((foregroundReads > 0 || Date.now() - foregroundQuietAt < quietMs || Date.now() - lastUserInputAt < 1500) && Date.now() - started < maxWaitMs) {
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }
  async function artworkItemForWarmup(item) {
    if (!item?.id || (item.cachedDetails && !item.cachedDetails.compact) || !window.SplitAppIDB?.getDetails) return item;
    try {
      const details = await window.SplitAppIDB.getDetails(item.id);
      if (details && typeof details === "object" && !details.compact) return { ...item, cachedDetails: details };
    } catch (_) {}
    return item;
  }
  async function warmLibraryItemArtwork(item) {
    const artworkItem = await artworkItemForWarmup(item);
    // The selected folder is the offline source of truth. Refill missing
    // IndexedDB entries from it before attempting any network-backed cache fill.
    await loadItemImages(artworkItem, { background: true }).catch(() => ({}));
    const cached = await cacheItemImages(artworkItem).catch(() => 0);
    return { cached, item: artworkItem };
  }
  async function cacheLibraryImages(items, { shouldContinue = () => true } = {}) {
    if (libraryImageWarmup) return libraryImageWarmup;
    if (!Array.isArray(items) || imageStorage === "online") return 0;
    libraryImageWarmup = (async () => {
      let cached = 0;
      const mirrored = [];
      const queue = items.filter(item => item?.id && !warmedLibraryImageIds.has(String(item.id)) && (imageStorage === "all" || collectImageCandidates(item).length));
      const memory = Number(navigator.deviceMemory) || 4;
      const workers = Math.min(queue.length, memory <= 2 ? 1 : 2);
      await Promise.all(Array.from({ length: workers }, async () => {
        while (queue.length && shouldContinue()) {
          while (document.hidden) await new Promise(resolve => setTimeout(resolve, 3000));
          if (!shouldContinue()) break;
          await yieldToForeground();
          await new Promise(resolve => {
            if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 1200 });
            else setTimeout(resolve, 30);
          });
          if (!shouldContinue()) break;
          const item = queue.shift();
          // Keep a small pool so cached art backfill makes progress without
          // flooding the network or IndexedDB on low-memory devices.
          const result = await warmLibraryItemArtwork(item);
          cached += result.cached;
          mirrored.push(result.item);
          if (queue.length > 1) await new Promise(resolve => setTimeout(resolve, 60));
        }
      }));
      if (mirrored.length && shouldContinue()) {
        await syncCachedArtworkToFolder(mirrored).catch(error => console.warn("Could not mirror cached artwork into the selected folder", error));
        mirrored.forEach(item => warmedLibraryImageIds.add(String(item.id)));
      }
      return cached;
    })().finally(() => { libraryImageWarmup = null; });
    return libraryImageWarmup;
  }

  // One game's saved pictures go into its folder as one art pack (plus the poster file), read only from the device cache, with no network.
  async function saveItemArtworkToFolder(item) {
    const uri = activeFolderUri || await getFolderUri({ prompt: false }).catch(() => "");
    if (!uri || !item?.id || imageStorage === "online") return { files: 0 };
    const task = folderWriteQueue.catch(() => {}).then(async () => {
      await syncFolderTree({ items: [item], history: [], preferences: {} }, uri, { localOnlyArtwork: true, preserveUnlisted: true, packArtwork: true });
      invalidateGamesIndex();
      return { files: (item.localImageFiles || []).length };
    });
    folderWriteQueue = task.catch(() => {});
    return task;
  }

  async function syncCachedArtworkToFolder(items) {
    if (!Array.isArray(items) || imageStorage === "online") return 0;
    const uri = activeFolderUri || await getFolderUri({ prompt: false }).catch(() => "");
    if (!uri) return 0;
    const rows = items.filter(item => item?.id && collectImageCandidates(item).length);
    if (!rows.length) return 0;
    const task = folderWriteQueue.catch(() => {}).then(async () => {
      if (activeFolderUri && activeFolderUri !== uri) return 0;
      // Read artwork from IndexedDB (or existing data URLs) only. Missing
      // files are left pending for the regular online artwork warmup.
      await syncFolderTree({ items: rows, history: [], preferences: {} }, uri, { localOnlyArtwork: true, preserveUnlisted: true });
      invalidateGamesIndex();
      return rows.length;
    });
    folderWriteQueue = task.catch(() => {});
    return task;
  }

  function itemFingerprint(item) {
    // Portable JSON deliberately omits inline image bytes. Include their
    // sources separately so replacing an uploaded cover (whose `image` field
    // is also stripped from JSON) invalidates the folder mirror hash.
    const value = JSON.stringify({
      item: portableItem(item),
      images: collectImageCandidates(item).map(candidate => ({ paths: candidate.paths, source: candidate.source }))
    });
    let first = 0x811c9dc5, second = 0x9e3779b9;
    for (let index = 0; index < value.length; index++) {
      const code = value.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193);
      second = Math.imul(second ^ (code + index), 0x85ebca6b);
    }
    return `${value.length}:${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
  }

  function imageFingerprint(candidates) {
    const value = JSON.stringify(candidates.map(candidate => ({ paths: candidate.paths, source: candidate.source })));
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 0x01000193);
    return `${value.length}:${(hash >>> 0).toString(16)}`;
  }
  // One pack writer: every pack append / migrate runs through this queue, one at a time, so sync, open and the Artwork page never interleave writes.
  let packWriterTail = Promise.resolve();
  function packWriter(task) {
    const run = packWriterTail.then(task, task);
    packWriterTail = run.catch(() => {});
    return run;
  }
  function artworkExtension(mimeType) {
    const mime = String(mimeType || "").split(";")[0].trim().toLowerCase();
    return ({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif", "image/gif": "gif" })[mime] || "bin";
  }
  function artworkMimeType(fileName) {
    const extension = String(fileName || "").match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
    return ({ webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", avif: "image/avif", gif: "image/gif" })[extension] || "image/webp";
  }
  function artworkHasFormatExtension(fileName) { return /\.(?:webp|jpe?g|png|avif|gif)$/i.test(String(fileName || "")); }
  // File names come from the picture's source URL, not its list position, so a refreshed list never shifts them.
  function artworkStem(candidate) {
    if (candidate.paths.some(path => path.length === 1 && path[0] === "image")) return ".thumbnail";
    let hash = 0x811c9dc5;
    const text = String(candidate.source || "");
    for (let index = 0; index < text.length; index++) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193) >>> 0; }
    return `.image-${hash.toString(16).padStart(8, "0")}`;
  }
  function isArtworkFileName(name) { return name === "art.pack" || /^\.(?:thumbnail|image-[0-9a-f]+)(?:\.[a-z0-9]+)?$/i.test(String(name || "")); }
  function isThumbnailFileName(name) { return /^\.thumbnail(?:\.[a-z0-9]+)?$/i.test(String(name || "")); }
  function relinkExistingArtwork(candidates, files) {
    const available = (Array.isArray(files) ? files : []).filter(file => file?.uri && isArtworkFileName(file.name));
    return (Array.isArray(candidates) ? candidates : []).flatMap((candidate, index) => {
      const stem = artworkStem(candidate);
      const matches = available.filter(file => file.name === stem || file.name.startsWith(`${stem}.`));
      matches.sort((left, right) => Number(right.name !== stem) - Number(left.name !== stem) || left.name.localeCompare(right.name));
      const saved = matches[0];
      return saved ? [{ paths: candidate.paths, fileName: saved.name, mimeType: artworkMimeType(saved.name) }] : [];
    });
  }
  function hasCompleteArtworkRefs(refs, candidates, files) {
    if (!Array.isArray(refs) || !Array.isArray(candidates) || refs.length !== candidates.length) return false;
    const fileNames = new Set(), existing = new Set((Array.isArray(files) ? files : []).filter(file => file?.uri).map(file => String(file.name)));
    const pathsOf = value => JSON.stringify((Array.isArray(value) ? value : []).map(path => Array.isArray(path) ? path.map(String) : []).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
    return refs.every((ref, index) => {
      const name = String(ref?.fileName || "");
      const held = existing.has(name) || (artworkFormat === "packs" && ref?.packKey && existing.has("art.pack"));
      if (!name || fileNames.has(name) || !held || pathsOf(ref.paths) !== pathsOf(candidates[index]?.paths)) return false;
      fileNames.add(name); return true;
    });
  }

  function readFolderImageHashes(uri) {
    try {
      const value = JSON.parse(localStorage.getItem(folderImageHashKey) || "{}");
      return value && typeof value === "object" && value[uri] && typeof value[uri] === "object" ? value[uri] : {};
    } catch (_) { return {}; }
  }

  function folderArchiveFingerprint(data) {
    const value = JSON.stringify({
      data: portableData(data),
      itemImages: (data.items || []).map(item => [String(item?.id || ""), itemFingerprint(item)])
    });
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 0x01000193);
    return `${value.length}:${(hash >>> 0).toString(16)}`;
  }

  // API keys and source cookies belong to this device: they are left out of the folder database and plain backups.
  // Only the password-protected transfer carries them.
  function withoutSecrets(preferences) {
    const copy = { ...(preferences || {}) };
    delete copy.apiKeys;
    if (copy.sourceOptions) copy.sourceOptions = Object.fromEntries(Object.entries(copy.sourceOptions).map(([key, { cookies, ...rest } = {}]) => [key, rest]));
    if (Array.isArray(copy.customSources)) copy.customSources = copy.customSources.map(({ apiKey, ...rest }) => rest);
    return copy;
  }
  // Loading preferences that were saved without secrets must not wipe the ones this device already has.
  function keepSecrets(incoming, current) {
    if (!incoming || "apiKeys" in incoming) return incoming;
    const merged = { ...incoming, apiKeys: { ...(current?.apiKeys || {}) } };
    const options = { ...(incoming.sourceOptions || {}) };
    for (const [key, value] of Object.entries(current?.sourceOptions || {})) if (value?.cookies) options[key] = { cookies: value.cookies, ...options[key] };
    merged.sourceOptions = options;
    if (Array.isArray(incoming.customSources)) merged.customSources = incoming.customSources.map(row => {
      const apiKey = (current?.customSources || []).find(known => known.id === row.id)?.apiKey;
      return apiKey ? { apiKey, ...row } : row;
    });
    return merged;
  }

  function portableData(data) {
    return {
      items: Array.isArray(data.items) ? data.items.map(portableItem) : [],
      history: Array.isArray(data.history) ? data.history : [],
      preferences: withoutSecrets(data.preferences && typeof data.preferences === "object" ? data.preferences : {})
    };
  }

  function browserData(data) {
    return {
      items: Array.isArray(data.items) ? data.items.map(item => {
        const copy = { ...item };
        delete copy.localImageData;
        delete copy.localThumbnailData;
        delete copy.localPortraitData;
        delete copy.localLandscapeData;
        return copy;
      }) : [],
      history: Array.isArray(data.history) ? data.history : [],
      preferences: data.preferences && typeof data.preferences === "object" ? data.preferences : {}
    };
  }

  function readFolderHashes(uri) {
    try {
      const value = JSON.parse(localStorage.getItem(folderItemHashKey) || "{}");
      return value && typeof value === "object" && value[uri] && typeof value[uri] === "object" ? value[uri] : {};
    } catch (_) { return {}; }
  }

  async function listFolderTreeItems(uri, { hydrate = true, onlyIds = null } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!uri || !plugin?.listFiles) return [];
    const rootFiles = (await plugin.listFiles({ uri }))?.files || [];
    const tree = rootFiles.find(file => file.name === folderTreeName && file.uri);
    if (!tree) return [];
    const treeFiles = (await plugin.listFiles({ uri: tree.uri }))?.files || [];
    const games = treeFiles.find(file => file.name === "games" && file.uri);
    if (!games) return [];
    const gameFolders = (await plugin.listFiles({ uri: games.uri }))?.files || [];
    const wantedIds = onlyIds ? new Set([...onlyIds].map(String)) : null;
    const queue = gameFolders.filter(folder => folder.uri && (!wantedIds || wantedIds.has(String(folder.name))));
    const items = [];
    const worker = async () => {
      while (queue.length) {
        const folder = queue.shift();
        try {
          const files = (await plugin.listFiles({ uri: folder.uri }))?.files || [];
          const index = files.find(file => file.name === "index.json" && file.uri);
          if (!index) continue;
          const parsed = JSON.parse((await plugin.readFile({ uri: index.uri })).content || "{}");
          if (!parsed || typeof parsed !== "object" || parsed.id == null) continue;
          const item = parsed;
          if (hydrate && item.thumbnailPath) {
            const thumbnailName = item.thumbnailPath.split("/").pop();
            const thumbnail = files.find(file => file.name === thumbnailName && file.uri);
            if (thumbnail && plugin.readBinaryFile) {
              try {
                const { base64Content } = await plugin.readBinaryFile({ uri: thumbnail.uri });
                if (base64Content) {
                  const binary = atob(base64Content), bytes = new Uint8Array(binary.length);
                  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
                  const blob = new Blob([bytes], { type: item.thumbnailMime || "image/webp" });
                  item.localPortraitData = item.localThumbnailData = imageObjectUrl(`${String(item.id)}:p`, String(item.localImageFingerprint || item.thumbnailPath || ""), blob);
                }
              } catch (error) { console.warn(`Could not read local artwork for ${item.title || item.id}`, error); }
            }
          }
          items.push(item);
        } catch (error) { console.warn(`Could not read SavePoint item folder ${folder.name}`, error); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, queue.length) }, worker));
    return items;
  }

  // Listing the games folder through Android's storage framework is slow (one call per
  // directory level, ~1000 entries), and every artwork batch used to repeat it. Cache the
  // index for a short time and drop it whenever we write to the folder.
  // Game folder name -> folder document. Writing files inside a game folder or the database files does not change it; only creating or
  // deleting a game folder does, so it is kept for ten minutes and refreshed on demand when a game is not found in it.
  let gamesIndexCache = null;
  function invalidateGamesIndex() { gamesIndexCache = null; }
  async function findGameFolder(plugin, uri, item) {
    let folder = (await getGamesIndex(plugin, uri)).get(itemDirectoryName(item));
    if (!folder && gamesIndexCache && Date.now() - gamesIndexCache.at > 60000) { invalidateGamesIndex(); folder = (await getGamesIndex(plugin, uri)).get(itemDirectoryName(item)); }
    return folder;
  }
  function getGamesIndex(plugin, uri) {
    if (gamesIndexCache && gamesIndexCache.uri === uri && Date.now() - gamesIndexCache.at < 600000) return gamesIndexCache.promise;
    const promise = (async () => {
      const root = (await plugin.listFiles({ uri }))?.files || [];
      const tree = root.find(file => file.name === folderTreeName && file.uri);
      const treeFiles = tree ? (await plugin.listFiles({ uri: tree.uri }))?.files || [] : [];
      const titlesDir = treeFiles.find(file => file.name === "games" && file.uri);
      if (!titlesDir) return new Map();
      return new Map(((await plugin.listFiles({ uri: titlesDir.uri }))?.files || []).filter(file => file.uri).map(file => [file.name, file]));
    })();
    gamesIndexCache = { uri, at: Date.now(), promise };
    promise.catch(() => { if (gamesIndexCache?.promise === promise) gamesIndexCache = null; });
    return promise;
  }

  // Fills in object URLs for saved folder artwork without retaining base64 data URLs on every library row.
  async function hydrateThumbnails(items, onBatch, { background = false } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!Array.isArray(items) || !plugin?.listFiles || !plugin?.readBinaryFile) return 0;
    const uri = await getFolderUri({ prompt: false });
    if (!uri) return 0;
    const folders = await getGamesIndex(plugin, uri);
    if (!folders.size) return 0;
    const hasLocalUrl = value => Boolean(value) && (!/^blob:/i.test(String(value)) || isImageObjectUrlAvailable(value));
    const queue = items.filter(item => ((!hasLocalUrl(item.localPortraitData) && !hasLocalUrl(item.localThumbnailData)) || (!hasLocalUrl(item.localLandscapeData) && (item.backdrop || item.cachedDetails?.landscapeImage))) && (item.thumbnailPath || item.localImageFiles?.length || collectImageCandidates(item).length));
    let done = 0;
    const worker = async () => {
      while (queue.length) {
        const item = queue.shift(), folder = folders.get(itemDirectoryName(item));
        if (!folder) continue;
        if (background) await yieldToForeground();
        if (!background) foregroundReads++;
        try {
          const files = (await plugin.listFiles({ uri: folder.uri }))?.files || [];
          let refs = Array.isArray(item.localImageFiles) ? item.localImageFiles : [];
          if (!refs.length) refs = relinkExistingArtwork(collectImageCandidates(item), files);
          const savedThumbnail = refs.find(image => isThumbnailFileName(image.fileName));
          const name = savedThumbnail?.fileName || (item.thumbnailPath ? String(item.thumbnailPath).split("/").pop() : ".thumbnail");
          const thumbnail = files.find(file => file.name === name && file.uri);
          const { base64Content } = thumbnail ? await plugin.readBinaryFile({ uri: thumbnail.uri }) : {};
          if (base64Content) {
            const binary = atob(base64Content), bytes = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
            const blob = new Blob([bytes], { type: item.thumbnailMime || "image/webp" });
            const key = `${String(item.id)}:p`, sig = String(item.localImageFingerprint || item.thumbnailPath || "");
            item.localPortraitData = item.localThumbnailData = imageObjectUrl(key, sig, blob);
          }
          const landscapeRef = refs.find(image => (image.paths || []).some(path => path.some(part => /backdrop|landscapeImage|backgroundImage/i.test(String(part)))));
          if (landscapeRef) {
            const landscapeFile = files.find(file => file.name === landscapeRef.fileName && file.uri);
            const landscape = landscapeFile ? await plugin.readBinaryFile({ uri: landscapeFile.uri }) : {};
            if (landscape.base64Content) {
              const binary = atob(landscape.base64Content), bytes = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
              const blob = new Blob([bytes], { type: landscapeRef.mimeType || "image/webp" });
              item.localLandscapeData = imageObjectUrl(`${String(item.id)}:l`, `${String(item.localImageFingerprint || item.thumbnailPath || "")}:${landscapeRef.fileName}`, blob);
            }
          }
          if (base64Content || item.localLandscapeData) { done += 1; if (done % 6 === 0) onBatch?.(done); }
        } catch (error) { console.warn(`Could not read saved artwork for ${item.title || item.id}`, error); }
        finally { if (!background) { foregroundReads--; foregroundQuietAt = Date.now(); } }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return done;
  }

  async function repairFolderArtwork(items, onProgress) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const uri = await getFolderUri({ prompt: false });
    if (!uri || !plugin?.listFiles || !plugin?.readBinaryFile) throw new Error("Choose an available SavePoint database folder first.");
    const payload = { items: Array.isArray(items) ? items : [], history: [], preferences: {} };
    await syncFolderTree(payload, uri, { onProgress, localOnlyArtwork: true, preserveUnlisted: true });
    invalidateGamesIndex();
    return { repaired: payload.items.length };
  }

  async function cachedImageForFolder(item, candidate) {
    const api = window.SplitAppIDB;
    if (!api || !item?.id || !candidate?.source) return null;
    const refs = (candidate.paths || []).map(path => ({ ...imageCacheRef(item, path, candidate.source), path }));
    const keys = refs.map(ref => [ref.key, ref.sig]);
    try {
      const hits = new Map(await api.getImages?.(keys) || []);
      let blob = refs.map(ref => hits.get(ref.key)).find(Boolean);
      if (!blob && api.getThumbs) {
        const legacy = new Map(await api.getThumbs(keys));
        blob = refs.map(ref => legacy.get(ref.key)).find(Boolean);
      }
      if (!blob && api.getImagesBySignature) {
        const signatures = [...new Set(refs.map(ref => ref.sig))];
        const bySignature = new Map(await api.getImagesBySignature(signatures));
        blob = signatures.map(signature => bySignature.get(signature)).find(Boolean);
      }
      return blob ? { base64Content: await blobAsBase64(blob), mimeType: blob.type || "image/webp" } : null;
    } catch (_) { return null; }
  }

  function artworkSignatureKey(source) {
    try {
      const url = new URL(String(source));
      if (!/(^|\.)tvmaze\.com$/i.test(url.hostname)) return url.href;
      url.pathname = url.pathname.replace(/(\/uploads\/images\/)[^/]+(\/)/i, "$1:variant:$2");
      return url.href;
    } catch (_) { return String(source); }
  }

  function artworkSignatureVariants(source) {
    const value = String(source), variants = new Set([value]);
    const match = value.match(/^(https?:\/\/(?:[^/]+\.)?tvmaze\.com\/uploads\/images\/)([^/]+)(\/.*)$/i);
    if (match) for (const size of ["original_untouched", "medium_portrait", "medium_landscape"]) variants.add(`${match[1]}${size}${match[3]}`);
    return [...variants];
  }

  function loadItemImages(item, { background = false } = {}) {
    // The background pass only fills the image store. Nothing shows its pictures, so it makes no links for them:
    // one per stored image would push the posters on screen out of the link cache.
    return background ? loadItemImagesCore(item, () => "") : foregroundWork(() => loadItemImagesCore(item));
  }
  const folderFallbackTried = new Set();
  async function loadItemImagesCore(item, link = imageObjectUrl) {
    const result = {};
    const candidates = collectImageCandidates(item);
    const refs = candidates.flatMap(candidate => candidate.paths.map(path => ({ candidate, path, ...imageCacheRef(item, path, candidate.source) })));
    const cached = new Map();
    if (refs.length && window.SplitAppIDB?.getImages) {
      try {
        const hits = await window.SplitAppIDB.getImages(refs.map(ref => [ref.key, ref.sig]));
        hits.forEach(([key, blob]) => cached.set(key, blob));
        const missing = refs.filter(ref => !cached.has(ref.key));
        if (missing.length && window.SplitAppIDB.getImagesBySignature) {
          const bySignature = new Map(await window.SplitAppIDB.getImagesBySignature([...new Set(missing.flatMap(ref => artworkSignatureVariants(ref.sig)))]));
          const promotions = new Map();
          for (const ref of missing) {
            const blob = bySignature.get(ref.sig);
            if (!blob) continue;
            cached.set(ref.key, blob); promotions.set(ref.key, [ref.key, ref.sig, blob]);
          }
          if (promotions.size) await window.SplitAppIDB.putImages([...promotions.values()]);
        }
        refs.forEach(ref => {
          const blob = cached.get(ref.key);
          if (!blob) return;
          const url = link(ref.key, ref.sig, blob);
          result[ref.path.join(".")] = url;
          result[`imageUrl:${ref.candidate.source}`] ||= url;
        });
      } catch (_) {}
    }
    const legacyRefs = refs.filter(ref => !cached.has(ref.key));
    if (legacyRefs.length && window.SplitAppIDB?.getThumbs) {
      try {
        const legacy = await window.SplitAppIDB.getThumbs(legacyRefs.map(ref => [ref.key, ref.sig]));
        legacy.forEach(([key, blob]) => cached.set(key, blob));
        if (legacy.length && window.SplitAppIDB.putImages) {
          await window.SplitAppIDB.putImages(legacy.map(([key, blob]) => { const ref = legacyRefs.find(row => row.key === key); return [key, ref.sig, blob]; }));
        }
        refs.forEach(ref => { const blob = cached.get(ref.key); if (blob && !result[ref.path.join(".")]) result[ref.path.join(".")] = link(ref.key, ref.sig, blob); });
      } catch (_) {}
    }
    if (refs.length && refs.every(ref => cached.has(ref.key))) return result;
    // A few pictures that are not in the cache would otherwise send every open of this game through the slow folder again.
    // Try the folder once per session for a given set of missing pictures; later opens use what is cached.
    const fallbackId = `${item.id}:${refs.length}:${refs.filter(ref => !cached.has(ref.key)).length}`;
    if (cached.size > 0 && folderFallbackTried.has(fallbackId)) return result;
    folderFallbackTried.add(fallbackId);
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const uri = await getFolderUri({ prompt: false });
    if (!uri || !plugin?.listFiles || !plugin?.readBinaryFile) {
      if (navigator.onLine && refs.some(ref => !cached.has(ref.key))) cacheItemImages(item).catch(() => {});
      return result;
    }
    const folder = await findGameFolder(plugin, uri, item);
    const files = folder ? (await plugin.listFiles({ uri: folder.uri }))?.files || [] : [];
    let indexedLocalImageFiles = Array.isArray(item?.localImageFiles) ? item.localImageFiles : [];
    if (folder && !indexedLocalImageFiles.length) {
      const indexFile = files.find(file => file.name === "index.json" && file.uri);
      if (indexFile && plugin.readFile) {
        try {
          const saved = JSON.parse((await plugin.readFile({ uri: indexFile.uri }))?.content || "null");
          if (String(saved?.id) === String(item.id)) indexedLocalImageFiles = Array.isArray(saved.localImageFiles) ? saved.localImageFiles : [];
        } catch (_) {}
      }
    }
    const packEntries = artworkCacheEntries(item);
    const indexedImageFiles = indexedLocalImageFiles;
    const indexedCandidateRefs = indexedImageFiles.filter(image => image && (!Array.isArray(image.paths) || !image.paths.some(path => String(path?.[0]) === "savedArtwork")));
    const savedArtworkRefs = indexedImageFiles.filter(image => image && Array.isArray(image.paths) && image.paths.some(path => String(path?.[0]) === "savedArtwork")
      && files.some(file => file.name === image.fileName && file.uri));
    const candidateRefsComplete = hasCompleteArtworkRefs(indexedCandidateRefs, candidates, files);
    let localImageFiles = [
      ...(candidateRefsComplete ? indexedCandidateRefs : relinkExistingArtwork(candidates, files)),
      ...savedArtworkRefs
    ];
    if (!localImageFiles.length && files.some(file => file.uri && isArtworkFileName(file.name))) {
      localImageFiles = files.filter(file => file.uri && isArtworkFileName(file.name)).map(file => ({
        paths: [isThumbnailFileName(file.name) ? ["image"] : ["savedArtwork", file.name]],
        fileName: file.name,
        mimeType: artworkMimeType(file.name)
      }));
    }
    let packMigration = null;
    if (folder && plugin.packMigrate && artworkFormat !== "images" && localImageFiles.length && !files.some(file => file.name === "art.pack" && file.uri)) {
      const migrationRefs = localImageFiles.map(imageRef => {
        const candidate = candidates.find(row => row.paths.some(path => imageRef.paths?.some(saved => saved.length === path.length && saved.every((part, index) => String(part) === String(path[index])))));
        const cacheEntry = candidate && packEntries.find(entry => entry.source === candidate.source);
        return cacheEntry ? { fileName: imageRef.fileName, packKey: cacheEntry.packKey, signature: cacheEntry.signature, mimeType: imageRef.mimeType, kind: cacheEntry.kind } : imageRef;
      });
      try { packMigration = await packWriter(() => plugin.packMigrate({ uri, dirPath: itemFolderPath(item), refs: migrationRefs })); }
      catch (error) { console.warn(`Could not migrate legacy game artwork pack for ${item.title || item.id}`, error); }
    }
    const verifiedMigrationEntries = window.SplitAppArtPack?.verifiedMigrationEntries(packEntries, packMigration) || [];
    if (folder && verifiedMigrationEntries.length && plugin.packRead && window.SplitAppIDB?.putImages) {
      const request = { uri, dirPath: itemFolderPath(item), keys: verifiedMigrationEntries.map(entry => entry.packKey) };
      let packed;
      try { packed = window.SplitAppArtPackBridge?.read ? await window.SplitAppArtPackBridge.read(request) : await plugin.packRead(request); }
      catch (_) { packed = await plugin.packRead(request); }
      const byPackKey = new Map((packed?.entries || []).map(row => [String(row.key), row])), persistedRows = [];
      for (const entry of verifiedMigrationEntries) {
        const row = byPackKey.get(String(entry.packKey));
        if (!row || String(row.sig || row.signature || "") !== String(entry.signature)) continue;
        const blob = row.blob || (row.base64Content
          ? await (await fetch(`data:${row.mime || "application/octet-stream"};base64,${row.base64Content}`)).blob()
          : null);
        if (!blob) continue;
        for (const ref of refs.filter(value => value.candidate.source === entry.source)) {
          cached.set(ref.key, blob);
          persistedRows.push([ref.key, ref.sig, blob, { persisted: true }]);
        }
      }
      if (persistedRows.length) await window.SplitAppIDB.putImages(persistedRows);
    }
    const missingPackedRefs = refs.filter(ref => !cached.has(ref.key));
    const unresolvedPackKeys = new Set(missingPackedRefs.map(ref => packEntries.find(entry => entry.path === ref.path && entry.source === ref.candidate.source)?.packKey).filter(Boolean));
    if (folder && missingPackedRefs.length && plugin.packRead) {
      try {
        const keys = [...new Set(missingPackedRefs.map(ref => packEntries.find(entry => entry.path === ref.path && entry.source === ref.candidate.source)?.packKey).filter(Boolean))];
        const request = { uri, dirPath: itemFolderPath(item), keys };
        let packed;
        try { packed = window.SplitAppArtPackBridge?.read ? await window.SplitAppArtPackBridge.read(request) : await plugin.packRead(request); }
        catch (_) { packed = await plugin.packRead(request); }
        const byPackKey = new Map((packed?.entries || []).map(row => [String(row.key), row])), refill = [];
        for (const ref of missingPackedRefs) {
          const entry = packEntries.find(row => row.path === ref.path && row.source === ref.candidate.source), row = entry && byPackKey.get(entry.packKey);
          if (!row || String(row.sig || row.signature || "") !== String(entry.signature)) continue;
          if (!row?.blob && !row?.base64Content) continue;
          const blob = row.blob || await (await fetch(`data:${row.mime || "application/octet-stream"};base64,${row.base64Content}`)).blob();
          cached.set(ref.key, blob); unresolvedPackKeys.delete(entry.packKey); refill.push([ref.key, ref.sig, blob, { persisted: true }]);
          result[ref.path.join(".")] = link(ref.key, ref.sig, blob);
          result[`imageUrl:${ref.candidate.source}`] ||= result[ref.path.join(".")];
        }
        if (refill.length && window.SplitAppIDB?.putImages) await window.SplitAppIDB.putImages(refill);
      } catch (error) { console.warn(`Could not refill game art from the folder pack for ${item.title || item.id}`, error); }
    }
    if (folder && unresolvedPackKeys.size && plugin.packMigrate && artworkFormat !== "images") {
      const migrationRefs = localImageFiles.flatMap(imageRef => {
        const candidate = candidates.find(row => row.paths.some(path => imageRef.paths?.some(saved => saved.length === path.length && saved.every((part, index) => String(part) === String(path[index])))));
        const entry = candidate && packEntries.find(row => row.source === candidate.source);
        return entry && unresolvedPackKeys.has(entry.packKey) ? [{ fileName: imageRef.fileName, packKey: entry.packKey, signature: entry.signature, mimeType: imageRef.mimeType, kind: entry.kind }] : [];
      });
      if (migrationRefs.length) {
        try {
          const migration = await packWriter(() => plugin.packMigrate({ uri, dirPath: itemFolderPath(item), refs: migrationRefs }));
          const migratedEntries = (window.SplitAppArtPack?.verifiedMigrationEntries(packEntries, migration) || []).filter(entry => unresolvedPackKeys.has(entry.packKey));
          if (migratedEntries.length) {
            const request = { uri, dirPath: itemFolderPath(item), keys: migratedEntries.map(entry => entry.packKey) };
            let packed;
            try { packed = window.SplitAppArtPackBridge?.read ? await window.SplitAppArtPackBridge.read(request) : await plugin.packRead(request); }
            catch (_) { packed = await plugin.packRead(request); }
            const byPackKey = new Map((packed?.entries || []).map(row => [String(row.key), row])), refill = [];
            for (const entry of migratedEntries) {
              const row = byPackKey.get(entry.packKey);
              if (!row || String(row.sig || row.signature || "") !== String(entry.signature)) continue;
              const blob = row.blob || (row.base64Content ? await (await fetch(`data:${row.mime || "application/octet-stream"};base64,${row.base64Content}`)).blob() : null);
              if (!blob) continue;
              for (const ref of refs.filter(value => value.candidate.source === entry.source)) {
                cached.set(ref.key, blob); refill.push([ref.key, ref.sig, blob, { persisted: true }]);
                result[ref.path.join(".")] = link(ref.key, ref.sig, blob);
                result[`imageUrl:${ref.candidate.source}`] ||= result[ref.path.join(".")];
              }
            }
            if (refill.length) await window.SplitAppIDB?.putImages?.(refill);
          }
        } catch (error) { console.warn(`Could not repair incomplete game artwork pack for ${item.title || item.id}`, error); }
      }
    }
    const localByPath = new Map(), cacheWrites = [];
    for (const image of localImageFiles) {
      const missingPaths = (image.paths || []).filter(path => !result[path.join(".")]);
      if (!missingPaths.length) continue;
      const file = files.find(entry => entry.name === image.fileName && entry.uri);
      if (!file) continue;
      try {
        const value = await plugin.readBinaryFile({ uri: file.uri });
        if (!value?.base64Content) continue;
        const dataUrl = `data:${image.mimeType || "image/jpeg"};base64,${value.base64Content}`;
        const blob = await (await fetch(dataUrl)).blob();
        const objectUrl = link(`${item.id}:folder:${image.fileName}`, imageHash(image.fileName), blob);
        if (isThumbnailFileName(image.fileName)) {
          result.image ||= objectUrl; result[`imageUrl:${image.fileName}`] ||= objectUrl;
        }
        for (const path of missingPaths) {
          result[path.join(".")] = objectUrl; localByPath.set(path.join("."), dataUrl);
          const candidate = candidates.find(entry => entry.paths.some(savedPath => savedPath.length === path.length && savedPath.every((part, index) => String(part) === String(path[index]))));
          if (candidate) result[`imageUrl:${candidate.source}`] ||= objectUrl;
        }
      } catch (error) { console.warn(`Could not read local image ${image.fileName}`, error); }
    }
    if (localByPath.size && refs.length && window.SplitAppIDB?.putImages) {
      for (const ref of refs) {
        if (cached.has(ref.key)) continue;
        const dataUrl = localByPath.get(ref.path.join("."));
        if (!dataUrl) continue;
        try { const blob = await (await fetch(dataUrl)).blob(); cacheWrites.push([ref.key, ref.sig, blob]); result[ref.path.join(".")] = link(ref.key, ref.sig, blob); } catch (_) {}
      }
      if (cacheWrites.length) window.SplitAppIDB.putImages(cacheWrites).catch(() => {});
    }
    if (navigator.onLine && refs.some(ref => !cached.has(ref.key))) cacheItemImages(item).catch(() => {});
    return result;
  }

  function decodeImageBlob(blob) {
    if (typeof createImageBitmap === "function") return createImageBitmap(blob);
    const objectUrl = URL.createObjectURL(blob);
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => { URL.revokeObjectURL(objectUrl); resolve(image); };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Image could not be decoded")); };
      image.src = objectUrl;
    });
  }

  function blobAsBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",", 2)[1] || "");
      reader.onerror = () => reject(reader.error || new Error("Image could not be encoded"));
      reader.readAsDataURL(blob);
    });
  }

  async function makeThumbnail(source, edge = 500) {
    if (typeof source !== "string" || !source) return null;
    let requestTimer;
    try {
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      if (controller) requestTimer = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(source, controller ? { signal: controller.signal } : undefined);
      if (!response.ok) throw new Error(`Image request failed (${response.status})`);
      const original = await response.blob();
      let output = original;
      try {
        const bitmap = await decodeImageBlob(original);
        const width = bitmap.width || bitmap.naturalWidth || 1;
        const height = bitmap.height || bitmap.naturalHeight || 1;
        const scale = Math.min(1, edge / width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        if (typeof bitmap.close === "function") bitmap.close();
        output = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.88)) || original;
      } catch (_) { output = original; }
      return { base64Content: await blobAsBase64(output), mimeType: output.type || original.type || "image/jpeg", blob: output };
    } catch (error) {
      const match = source.match(/^data:([^;,]+);base64,(.*)$/s);
      if (match) return { base64Content: match[2], mimeType: match[1] };
      const plugin = window.Capacitor?.Plugins?.BackupFolder;
      if (/^https?:\/\//i.test(source) && plugin?.downloadImage) {
        const image = await plugin.downloadImage({ url: source, maxDimension: edge });
        if (image?.base64Content) return image;
      }
      throw error;
    } finally { if (requestTimer) clearTimeout(requestTimer); }
  }

  // Hashing one title's artwork can take tens of milliseconds; not while a finger is moving the page.
  let lastInputAt = 0;
  ["touchstart", "touchmove", "wheel", "scroll"].forEach(type => window.addEventListener?.(type, () => { lastInputAt = Date.now(); }, { passive: true, capture: true }));
  const waitForQuietInput = async () => { while (Date.now() - lastInputAt < 600) await new Promise(resolve => setTimeout(resolve, 200)); };
  async function syncFolderTree(payload, uri, { forceScan = false, onProgress, localOnlyArtwork = false, preserveUnlisted = false, packArtwork = false } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!uri || !plugin?.writeNestedFile || !plugin?.writeNestedBinaryFile) return;
    const treePath = [folderTreeName];
    const hashes = readFolderHashes(uri);
    const imageHashes = readFolderImageHashes(uri);
    const markerKey = `${folderItemHashKey}_nomedia_v2`;
    // Keep gallery scanning disabled if a document provider or user removes
    // the marker while the selected folder URI remains the same.
    try { await plugin.writeNestedFile({ uri, dirPath: treePath, fileName: ".nomedia", content: "" }); } catch (_) {}
    if (localStorage.getItem(markerKey) !== uri) {
      try {
        const rootFiles = (await plugin.listFiles({ uri }))?.files || [];
        const tree = rootFiles.find(file => file.name === folderTreeName && file.uri);
        const treeFiles = tree ? (await plugin.listFiles({ uri: tree.uri }))?.files || [] : [];
        for (const legacyMarker of treeFiles.filter(file => file.name === ".nomedia.json" && file.uri)) {
          try { await plugin.deleteFile?.({ uri: legacyMarker.uri }); } catch (_) {}
        }
        localStorage.setItem(markerKey, uri);
      } catch (_) {}
    }

    const pendingItems = payload.items.filter(item => item?.id);
    const rootFiles = (await plugin.listFiles({ uri }))?.files || [];
    const tree = rootFiles.find(file => file.name === folderTreeName && file.uri);
    const oldTreeFiles = tree ? (await plugin.listFiles({ uri: tree.uri }))?.files || [] : [];
    const existingGames = oldTreeFiles.find(file => file.name === "games" && file.uri);
    const existingGameFolders = new Map(existingGames
      ? ((await plugin.listFiles({ uri: existingGames.uri }))?.files || []).filter(file => file.uri).map(file => [file.name, file])
      : []);
    let completedItems = 0;
    const reportProgress = () => onProgress?.(++completedItems);
    const syncItem = async item => {
      const dirPath = itemFolderPath(item);
      const thumbnailDirectory = dirPath.join("/");
      let imageWritten = true;
      try {
        const itemHash = itemFingerprint(item);
        const id = String(item.id), candidates = collectImageCandidates(item), imageHash = imageFingerprint(candidates);
        const cachedImages = imageHashes[id];
        const existingItem = existingGameFolders.get(itemDirectoryName(item));
        const existingFiles = existingItem ? (await plugin.listFiles({ uri: existingItem.uri }))?.files || [] : [];
        let diskIndexRefs = [];
        let indexCurrent = false;
        const indexFile = existingFiles.find(file => file.name === "index.json" && file.uri);
        if (indexFile) {
          try {
            const diskItem = JSON.parse((await plugin.readFile({ uri: indexFile.uri })).content || "{}");
            diskIndexRefs = Array.isArray(diskItem.localImageFiles) ? diskItem.localImageFiles : [];
            indexCurrent = Boolean(diskItem.id != null) && hasCompleteArtworkRefs(diskItem.localImageFiles, candidates, existingFiles);
          } catch (_) {}
        }
        const diskRefs = Array.isArray(cachedImages?.files) ? cachedImages.files
          : Array.isArray(item.localImageFiles) && item.localImageFiles.length ? item.localImageFiles : diskIndexRefs;
        const referencesComplete = !candidates.length || hasCompleteArtworkRefs(diskRefs, candidates, existingFiles);
        const legacyArtworkNeedsMigration = existingFiles.some(file => file.uri && isArtworkFileName(file.name) && !artworkHasFormatExtension(file.name));
        // A local-only repair can safely skip a title whose on-disk index
        // already maps every candidate to a real file. It still scans every
        // title folder, so missing indexes, links and legacy names are repaired.
        if (localOnlyArtwork && indexCurrent && referencesComplete && !legacyArtworkNeedsMigration) {
          reportProgress();
          return;
        }
        if (!forceScan && hashes[id] === itemHash && cachedImages?.fingerprint === imageHash && indexCurrent && referencesComplete && !legacyArtworkNeedsMigration) {
          reportProgress();
          return;
        }
    let localImageFiles = [];
        const packPayloadByCandidate = new Map();
        const usedFileNames = new Set();
        if (!legacyArtworkNeedsMigration && cachedImages?.fingerprint === imageHash && Array.isArray(cachedImages.files) && hasCompleteArtworkRefs(cachedImages.files, candidates, existingFiles)) {
          localImageFiles.push(...cachedImages.files);
          cachedImages.files.forEach(file => usedFileNames.add(file.fileName));
        } else if (!legacyArtworkNeedsMigration && item.localImageFingerprint === imageHash && Array.isArray(item.localImageFiles) && hasCompleteArtworkRefs(item.localImageFiles, candidates, existingFiles)) {
          localImageFiles.push(...item.localImageFiles);
          item.localImageFiles.forEach(file => usedFileNames.add(file.fileName));
        } else if (relinkExistingArtwork(candidates, existingFiles).length || existingFiles.some(file => file.uri && isArtworkFileName(file.name))) {
          const linked = relinkExistingArtwork(candidates, existingFiles);
          for (const ref of linked) {
            let fileName = ref.fileName, mimeType = ref.mimeType;
            let source = existingFiles.find(file => file.name === fileName && file.uri);
            if (!artworkHasFormatExtension(fileName)) {
              const normalizedName = `${fileName}.${artworkExtension(mimeType)}`;
              const normalizedExists = existingFiles.some(file => file.name === normalizedName && file.uri);
              let bytes = source && plugin.readBinaryFile ? await plugin.readBinaryFile({ uri: source.uri }) : null;
              if (!bytes?.base64Content) {
                const fresh = (await plugin.listFiles({ uri: existingItem?.uri || "" }))?.files || [];
                source = fresh.find(file => file.name === fileName && file.uri);
                bytes = source && plugin.readBinaryFile ? await plugin.readBinaryFile({ uri: source.uri }) : null;
              }
              if (!normalizedExists && bytes?.base64Content) await plugin.writeNestedBinaryFile({ uri, dirPath, fileName: normalizedName, mimeType, base64Content: bytes.base64Content });
              if (normalizedExists || bytes?.base64Content) {
                fileName = normalizedName;
              }
            }
            const normalized = { ...ref, fileName, mimeType };
            localImageFiles.push(normalized); usedFileNames.add(fileName);
          }
          for (const [candidateIndex, candidate] of candidates.entries()) {
            if (localImageFiles.some(ref => JSON.stringify(ref.paths) === JSON.stringify(candidate.paths))) continue;
            const image = await cachedImageForFolder(item, candidate)
              || (localOnlyArtwork && !/^data:image\//i.test(candidate.source) ? null : await makeThumbnail(candidate.source, artworkEdgeFor(candidate)));
            if (!image?.base64Content) { imageWritten = false; continue; }
            const stem = artworkStem(candidate);
            const fileName = `${stem}.${artworkExtension(image.mimeType)}`;
            if ((artworkFormat !== "packs" && !packArtwork) || stem === ".thumbnail") await plugin.writeNestedBinaryFile({ uri, dirPath, fileName, mimeType: image.mimeType || "image/webp", base64Content: image.base64Content });
            packPayloadByCandidate.set(candidate, image.base64Content);
            const ref = { paths: candidate.paths, fileName, mimeType: image.mimeType || artworkMimeType(fileName) };
            localImageFiles.push(ref); usedFileNames.add(fileName);
          }
          if (localImageFiles.filter(image => Array.isArray(image.paths) && !image.paths.some(path => String(path[0]) === "savedArtwork")).length !== candidates.length) imageWritten = false;
        } else {
          for (const [candidateIndex, candidate] of candidates.entries()) {
            const image = await cachedImageForFolder(item, candidate)
              || (localOnlyArtwork && !/^data:image\//i.test(candidate.source) ? null : await makeThumbnail(candidate.source, artworkEdgeFor(candidate)));
            if (image?.base64Content) {
              const stem = artworkStem(candidate);
              const fileName = `${stem}.${artworkExtension(image.mimeType)}`;
              usedFileNames.add(fileName);
              if ((artworkFormat !== "packs" && !packArtwork) || stem === ".thumbnail") await plugin.writeNestedBinaryFile({ uri, dirPath, fileName, mimeType: image.mimeType || "image/webp", base64Content: image.base64Content });
              packPayloadByCandidate.set(candidate, image.base64Content);
              localImageFiles.push({ paths: candidate.paths, fileName, mimeType: image.mimeType });
              const blob = thumbnailBlob(image);
              if (blob && window.SplitAppIDB?.putImages) {
                const cacheRows = candidate.paths.map(path => { const ref = imageCacheRef(item, path, candidate.source); return [ref.key, ref.sig, blob, { persisted: false }]; });
                await window.SplitAppIDB.putImages(cacheRows).catch(() => {});
              }
            } else {
              imageWritten = false;
            }
          }
        }
        const thumbnail = localImageFiles.find(file => isThumbnailFileName(file.fileName));
        if (imageWritten) item.localImageFingerprint = imageHash;
        else delete item.localImageFingerprint;
        item.thumbnailPath = thumbnail ? `${thumbnailDirectory}/${thumbnail.fileName}` : "";
        item.thumbnailMime = thumbnail?.mimeType || "";
        item.localImageFiles = localImageFiles.map(ref => {
          const candidate = candidates.find(row => row.paths.some(path => ref.paths?.some(saved => saved.length === path.length && saved.every((part, index) => String(part) === String(path[index])))));
          const entry = candidate && artworkCacheEntries(item).find(row => row.source === candidate.source);
          return entry ? { ...ref, packKey: entry.packKey, signature: entry.signature, kind: entry.kind } : ref;
        });
        if (imageWritten && (!localOnlyArtwork || packArtwork) && plugin.packAppend && artworkFormat !== "images") {
          try {
            const entriesByKey = new Map();
            for (const ref of item.localImageFiles) {
              if (!ref.packKey) continue;
              const candidate = candidates.find(row => row.paths.some(path => ref.paths?.some(saved => saved.length === path.length && saved.every((part, index) => String(part) === String(path[index])))));
              let base64Content = candidate && packPayloadByCandidate.get(candidate) || "";
              if (!base64Content && existingItem) continue;
              if (base64Content) entriesByKey.set(ref.packKey, { key: ref.packKey, sig: ref.signature || ref.fileName, mime: ref.mimeType || "application/octet-stream", kind: ref.kind || "art", base64Content });
            }
            const entries = [...entriesByKey.values()];
            if (entries.length) {
              await packWriter(() => plugin.packAppend({ uri, dirPath, entries }));
              const persisted = entries.map(entry => {
                const cacheEntry = artworkCacheEntries(item).find(row => row.packKey === entry.key);
                const binary = atob(entry.base64Content), bytes = new Uint8Array(binary.length);
                for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
                const blob = new Blob([bytes], { type: entry.mime || "image/webp" });
                return cacheEntry ? [cacheEntry.key, cacheEntry.signature, blob, { persisted: true }] : null;
              }).filter(Boolean);
              if (persisted.length) await window.SplitAppIDB?.putImages?.(persisted);
            }
          } catch (error) { console.warn(`Could not append SavePoint title art pack for ${item.title || item.id}`, error); }
        }
        // A local-only cache repair cannot decide that an unreferenced folder
        // file is stale: its IndexedDB source may simply have been evicted.
        // Keep those files as the durable artwork source until a full sync has
        // enough data to replace or remove them safely.
        // Candidates are derived from the in-memory details. Startup loads games without details, so unless the full
        // record is present every gallery/screenshot file looks "unused" and would be deleted. Never prune without it.
        const candidatesAreComplete = Boolean(item.cachedDetails && !item.cachedDetails.compact) && imageStorage === "all";
        if (!localOnlyArtwork && candidatesAreComplete && candidates.length && imageWritten && plugin.deleteFile && existingItem) {
          const refreshed = (await plugin.listFiles({ uri: existingItem.uri }))?.files || [];
          for (const oldFile of refreshed) {
            // art.pack is managed by the pack code (append, compaction, migration), never by this list of picture files.
            if (isArtworkFileName(oldFile.name) && oldFile.name !== "art.pack" && !usedFileNames.has(oldFile.name) && oldFile.uri) {
              try {
                if (plugin.deleteNestedFile) {
                  const removed = await plugin.deleteNestedFile({ uri, dirPath, fileName: oldFile.name });
                  if (removed?.success === false) await plugin.deleteFile({ uri: oldFile.uri });
                } else await plugin.deleteFile({ uri: oldFile.uri });
              } catch (_) {}
            }
          }
        }
        await plugin.writeNestedFile({ uri, dirPath, fileName: "index.json", content: JSON.stringify(portableItem((await withSavedDetails([item]))[0]), null, 2) });
        hashes[id] = itemFingerprint(item);
        if (imageWritten) imageHashes[id] = { fingerprint: imageHash, files: localImageFiles };
        else delete imageHashes[id];
      } catch (error) {
        delete hashes[String(item.id)];
        console.warn(`Could not sync SavePoint item ${item.title || item.id} to the selected folder`, error);
      }
      reportProgress();
    };
    const itemQueue = [...pendingItems];
    const workerCount = Math.max(1, Math.min(6, Number(payload.preferences?.metadataWorkers) || 4, itemQueue.length || 1));
    // Folder mirroring is background work: hand the main thread back between games (image resizing and hashing
    // for ~1500 games otherwise freezes taps and scrolling), and pause while the app is hidden.
    const idle = () => new Promise(resolve => (window.requestIdleCallback ? window.requestIdleCallback(() => resolve(), { timeout: 800 }) : setTimeout(resolve, 20)));
    await Promise.all(Array.from({ length: Math.min(workerCount, 3) }, async () => {
      while (itemQueue.length) {
        await idle(); await waitForQuietInput(); await yieldToForeground();
        // Another worker may have taken the last game while this one was waiting.
        const next = itemQueue.shift(); if (next) await syncItem(next);
      }
    }));

    if (plugin.deleteFile && !preserveUnlisted) {
      try {
        const rootFiles = (await plugin.listFiles({ uri }))?.files || [];
        const tree = rootFiles.find(file => file.name === folderTreeName && file.uri);
        const treeFiles = tree ? (await plugin.listFiles({ uri: tree.uri }))?.files || [] : [];
        const games = treeFiles.find(file => file.name === "games" && file.uri);
        const liveDirectories = new Set(payload.items.filter(item => item?.id).map(item => itemDirectoryName(item)));
        // Games in Recently deleted keep their folder, so restoring one brings its artwork back.
        try { for (const row of JSON.parse(localStorage.getItem(`${storageKey}_trash_v1`) || "[]")) if (row?.item?.id) liveDirectories.add(itemDirectoryName(row.item)); } catch (_) {}
        if (games) {
          for (const folder of (await plugin.listFiles({ uri: games.uri }))?.files || []) {
            if (!folder.uri || liveDirectories.has(folder.name)) continue;
            try {
              const files = (await plugin.listFiles({ uri: folder.uri }))?.files || [];
              for (const file of files) if (file.uri) await plugin.deleteFile({ uri: file.uri });
              await plugin.deleteFile({ uri: folder.uri }); invalidateGamesIndex();
            } catch (error) { console.warn(`Could not remove old SavePoint item folder ${folder.name}`, error); }
          }
        }
      } catch (error) { console.warn("Could not check for removed SavePoint item folders", error); }
    }
    if (!preserveUnlisted) {
      const liveIds = new Set(payload.items.filter(item => item?.id != null).map(item => String(item.id)));
      for (const id of Object.keys(hashes)) if (!liveIds.has(id)) delete hashes[id];
      for (const id of Object.keys(imageHashes)) if (!liveIds.has(id)) delete imageHashes[id];
    }
    let allHashes = {};
    try { allHashes = JSON.parse(localStorage.getItem(folderItemHashKey) || "{}"); } catch (_) {}
    if (!allHashes || typeof allHashes !== "object") allHashes = {};
    allHashes[uri] = hashes;
    try { localStorage.setItem(folderItemHashKey, JSON.stringify(allHashes)); } catch (_) {}
    let allImageHashes = {};
    try { allImageHashes = JSON.parse(localStorage.getItem(folderImageHashKey) || "{}"); } catch (_) {}
    if (!allImageHashes || typeof allImageHashes !== "object") allImageHashes = {};
    allImageHashes[uri] = imageHashes;
    try { localStorage.setItem(folderImageHashKey, JSON.stringify(allImageHashes)); } catch (_) {}
  }

  function hasFolderPlugin() {
    return Boolean(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.BackupFolder);
  }

  // One-time backfill: give every game folder an art.pack built from its existing picture files (the same migration opening a game
  // runs lazily). Additive only: no picture file is deleted, a title whose pack is already complete is left unchanged (the native
  // migration skips records it already holds), and it reports counts. Not used in "images only" mode.
  async function backfillArtPacks(items, { onProgress, shouldStop, beforeEach } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const summary = { checked: 0, migrated: 0, verifiedEntries: 0, alreadyPacked: 0, noArtwork: 0, noFolder: 0, failed: 0, unavailable: false };
    const uri = plugin?.packMigrate && plugin?.listFiles && artworkFormat !== "images" ? await getFolderUri({ prompt: false }) : "";
    if (!uri) { summary.unavailable = true; return summary; }
    const list = Array.isArray(items) ? items : [];
    // Listing the folder of a large library is slow the first time; say so (and do it once, up front) instead of sitting on 0%.
    if (onProgress) onProgress({ ...summary, total: list.length, current: "", indexing: true });
    try { await getGamesIndex(plugin, uri); } catch (_) {}
    for (let position = 0; position < list.length; position++) {
      if (shouldStop?.()) break;
      if (beforeEach) { await beforeEach(); if (shouldStop?.()) break; }
      await new Promise(resolve => setTimeout(resolve, 0));
      if (onProgress) onProgress({ ...summary, total: list.length, current: list[position]?.title || "", working: true });
      summary.checked += 1;
      let item = list[position];
      try {
        item = await artworkItemForWarmup(item);
        const folder = await findGameFolder(plugin, uri, item);
        if (!folder) { summary.noFolder += 1; continue; }
        const files = (await plugin.listFiles({ uri: folder.uri }))?.files || [];
        const hadPack = files.some(file => file.name === "art.pack" && file.uri);
        const candidates = collectImageCandidates(item), packEntries = artworkCacheEntries(item);
        let indexed = Array.isArray(item.localImageFiles) ? item.localImageFiles : [];
        const indexFile = files.find(file => file.name === "index.json" && file.uri);
        if (!indexed.length && indexFile && plugin.readFile) {
          try { const saved = JSON.parse((await plugin.readFile({ uri: indexFile.uri }))?.content || "null"); if (saved && String(saved.id) === String(item.id) && Array.isArray(saved.localImageFiles)) indexed = saved.localImageFiles; } catch (_) {}
        }
        const refsComplete = hasCompleteArtworkRefs(indexed, candidates, files);
        const localImageFiles = refsComplete ? indexed : relinkExistingArtwork(candidates, files);
        const refs = localImageFiles.flatMap(imageRef => {
          const candidate = candidates.find(row => row.paths.some(path => imageRef.paths?.some(saved => saved.length === path.length && saved.every((part, index) => String(part) === String(path[index])))));
          const entry = candidate && packEntries.find(row => row.source === candidate.source);
          return entry && files.some(file => file.name === imageRef.fileName && file.uri) ? [{ fileName: imageRef.fileName, packKey: entry.packKey, signature: entry.signature, mimeType: imageRef.mimeType, kind: entry.kind }] : [];
        });
        if (!refs.length) { summary.noArtwork += 1; continue; }
        const migration = await packWriter(() => plugin.packMigrate({ uri, dirPath: itemFolderPath(item), refs }));
        const verified = window.SplitAppArtPack?.verifiedMigrationEntries(packEntries, migration) || [];
        if (verified.length) { summary.migrated += 1; summary.verifiedEntries += verified.length; }
        else if (hadPack && migration?.success === true) summary.alreadyPacked += 1;
        else summary.failed += 1;
      } catch (error) { summary.failed += 1; console.warn(`Could not build the artwork pack for ${item?.title || item?.id}`, error); }
      if (onProgress) onProgress({ ...summary, total: list.length, current: item?.title || "" });
    }
    return summary;
  }

  // Read-only check of the artwork files in the selected folder: how many titles have a pack, only per-picture files, or neither, and
  // how much space each kind uses (per category and the largest titles). Lists folders and reads nothing else; it never writes or deletes.
  async function inspectArtworkFiles({ onProgress, shouldStop } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const uri = plugin?.listFiles ? await getFolderUri({ prompt: false }) : "";
    if (!uri) return { unavailable: true };
    const list = async dirUri => (await plugin.listFiles({ uri: dirUri }))?.files || [];
    const isFolder = file => file.uri && !String(file.name).includes(".");
    const titles = await (async () => {
      const games = (await getGamesIndex(plugin, uri)); return [...games.values()].filter(isFolder).map(file => ({ ...file, category: "games" }));
    })();
    const result = { unavailable: false, titles: 0, withPack: 0, legacyOnly: 0, thumbOnly: 0, neither: 0, bytes: 0, packBytes: 0, legacyBytes: 0, thumbBytes: 0, byCategory: {}, largest: [], checkedAt: Date.now() };
    let next = 0, done = 0;
    const worker = async () => {
      while (next < titles.length && !shouldStop?.()) {
        const title = titles[next++];
        let files = [];
        try { files = await list(title.uri); } catch (_) { continue; }
        const pack = files.find(file => file.name === "art.pack"), legacy = files.filter(file => /^\.image-[0-9a-f]+\./.test(file.name)), thumb = files.find(file => /^\.thumbnail\./.test(file.name));
        const packBytes = Number(pack?.size) || 0, legacyBytes = legacy.reduce((sum, file) => sum + (Number(file.size) || 0), 0), thumbBytes = Number(thumb?.size) || 0;
        const total = packBytes + legacyBytes + thumbBytes;
        result.titles += 1;
        if (pack) result.withPack += 1; else if (legacy.length) result.legacyOnly += 1; else if (thumb) result.thumbOnly += 1; else result.neither += 1;
        result.bytes += total; result.packBytes += packBytes; result.legacyBytes += legacyBytes; result.thumbBytes += thumbBytes;
        const row = result.byCategory[title.category] || (result.byCategory[title.category] = { titles: 0, withPack: 0, bytes: 0 });
        row.titles += 1; row.bytes += total; if (pack) row.withPack += 1;
        result.largest.push({ id: title.name, bytes: total, pack: Boolean(pack), images: legacy.length });
        result.largest.sort((a, b) => b.bytes - a.bytes); if (result.largest.length > 5) result.largest.length = 5;
        done += 1; if (onProgress && (done % 10 === 0 || done === titles.length)) onProgress({ done, total: titles.length });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return result;
  }

  async function getFolderUri({ prompt = true } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!hasFolderPlugin() || !plugin) return "";

    let uri = localStorage.getItem(folderUriKey) || "";
    if (!uri && plugin.getRememberedFolder) {
      try { uri = (await plugin.getRememberedFolder())?.uri || ""; } catch (_) {}
    }
    if (uri) {
      try {
        const result = await plugin.hasPersistedFolder({ uri });
        if (result?.valid) {
          activeFolderUri = uri;
          localStorage.setItem(folderUriKey, uri);
          return uri;
        }
      } catch (_) {}
      if (!prompt) throw new Error("The previously selected storage folder is unavailable. Choose it again in Settings → Backups.");
      uri = "";
    }
    if (!prompt) return "";

    const picked = await plugin.pickFolder();
    if (!picked?.uri) throw new Error("Choose a storage folder to continue.");
    uri = picked.uri;
    localStorage.setItem(folderUriKey, uri);
    activeFolderUri = uri;
    try { await plugin.rememberFolder?.({ uri }); } catch (_) {}
    return uri;
  }

  async function readFolderDatabase(uri) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const listing = await plugin.listFiles({ uri });
    const files = listing?.files || [];
    const tree = files.find(entry => entry.name === folderTreeName && entry.uri);
    const treeFiles = tree ? (await plugin.listFiles({ uri: tree.uri }))?.files || [] : [];
    const backups = files.filter(entry => entry.uri && new RegExp(`^${app.key}(?:-backup-|_backup_)\\d{4}-\\d{2}-\\d{2}\\.json(?:\\.gz)?$`, "i").test(entry.name))
      .sort((a, b) => (Number(b.lastModified) || 0) - (Number(a.lastModified) || 0) || b.name.localeCompare(a.name));
    const candidates = [
      treeFiles.find(entry => entry.name === "database.json" && entry.uri),
      files.find(entry => entry.name === databaseFileName && entry.uri),
      ...backups
    ].filter((entry, index, all) => entry && all.findIndex(other => other?.uri === entry.uri) === index);
    for (const file of candidates) {
      try {
        let content;
        if (/\.gz$/i.test(file.name) && plugin.readBinaryFile && typeof DecompressionStream === "function") {
          // Compressed backup copy: read the bytes and inflate them.
          const { base64Content } = await plugin.readBinaryFile({ uri: file.uri, maxBytes: 64 * 1024 * 1024 });
          const binary = atob(base64Content || ""), bytes = new Uint8Array(binary.length);
          for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at);
          content = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
        } else content = (await plugin.readFile({ uri: file.uri })).content;
        const parsed = JSON.parse(content);
        const items = Array.isArray(parsed) ? parsed : parsed?.items;
        if (!Array.isArray(items)) throw new Error("Database has no game list");
        return {
          items,
          history: Array.isArray(parsed.history) ? parsed.history : [],
          preferences: parsed.preferences && typeof parsed.preferences === "object" ? parsed.preferences : {}
        };
      } catch (error) {
        console.warn(`Could not read SavePoint database file ${file.name}; trying the next recovery copy`, error);
      }
    }
    const tarBackups = files.filter(entry => entry.uri && new RegExp(`^${app.key}_backup_\\d{4}-\\d{2}-\\d{2}\\.tar$`, "i").test(entry.name))
      .sort((a, b) => (Number(b.lastModified) || 0) - (Number(a.lastModified) || 0) || b.name.localeCompare(a.name));
    for (const file of tarBackups) {
      try {
        if (!plugin.readTarEntry) break;
        const result = await plugin.readTarEntry({ uri: file.uri, entryName: databaseFileName });
        const parsed = JSON.parse(result.content);
        const items = Array.isArray(parsed) ? parsed : parsed?.items;
        if (!Array.isArray(items)) throw new Error("Archive database has no game list");
        return {
          items,
          history: Array.isArray(parsed.history) ? parsed.history : [],
          preferences: parsed.preferences && typeof parsed.preferences === "object" ? parsed.preferences : {}
        };
      } catch (error) {
        console.warn(`Could not restore SavePoint database from ${file.name}; trying the next recovery copy`, error);
      }
    }
    const mirroredItems = await listFolderTreeItems(uri, { hydrate: false });
    return mirroredItems.length ? { items: mirroredItems, history: [], preferences: {}, fromItemTree: true } : null;
  }

  async function hydrateFolderData(data, uri) {
    if (!data || !Array.isArray(data.items)) return data;
    // Portable database snapshots already carry complete rows and artwork refs.
    // Only read per-game index files when a row is missing artwork references;
    // scanning every SAF directory here adds hundreds of serialized bridge calls.
    const needsArtworkRefs = data.items.filter(item => collectImageCandidates(item).length
      && !(Array.isArray(item.localImageFiles) && item.localImageFiles.length));
    if (!needsArtworkRefs.length) return data;
    const mirroredItems = await listFolderTreeItems(uri, {
      hydrate: false,
      onlyIds: needsArtworkRefs.map(item => itemDirectoryName(item))
    });
    if (!mirroredItems.length) return data;
    const mirroredById = new Map(mirroredItems.map(item => [String(item.id), item]));
    return {
      ...data,
      items: data.items.map(item => {
        const mirrored = mirroredById.get(String(item.id));
        if (!mirrored) return item;
        const databaseIsNewer = (Number(item.updatedAt) || 0) >= (Number(mirrored.updatedAt) || 0);
        const freshest = databaseIsNewer ? item : mirrored;
        return {
          // Use the newest tracked record while taking portable artwork refs
          // and cached provider details from whichever copy has them.
          ...freshest,
          cachedDetails: freshest.cachedDetails || (databaseIsNewer ? mirrored.cachedDetails : item.cachedDetails),
          localImageFiles: mirrored.localImageFiles || item.localImageFiles,
          thumbnailPath: mirrored.thumbnailPath || item.thumbnailPath,
          thumbnailMime: mirrored.thumbnailMime || item.thumbnailMime,
          ...(mirrored.localThumbnailData ? { localThumbnailData: mirrored.localThumbnailData } : {})
        };
      })
    };
  }

  // Startup keeps saved details out of memory. Anything written to the folder reads them back first,
  // or the folder loses the details of every game that was not opened since the app started.
  async function withSavedDetails(items) {
    const missing = items.filter(item => item?.id != null && (!item.cachedDetails || item.cachedDetails.compact));
    if (!missing.length || !window.SplitAppIDB?.getDetailsBatch) return items;
    const found = new Map();
    for (let offset = 0; offset < missing.length; offset += 32) {
      const batch = missing.slice(offset, offset + 32);
      const rows = await window.SplitAppIDB.getDetailsBatch(batch.map(item => item.id));
      batch.forEach((item, index) => { if (rows?.[index]) found.set(item, rows[index]); });
    }
    return items.map(item => found.has(item) ? { ...item, cachedDetails: found.get(item) } : item);
  }

  function queueFolderDatabaseWrite(payload, uri = activeFolderUri) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!uri || !plugin?.writeFile) return Promise.resolve();
    // Commit the portable database snapshot immediately. Artwork downloads and
    // per-game mirrors can be slow; the library's status/details must survive
    // an app being closed while those files are syncing.
    const snapshotWrite = folderSnapshotQueue.catch(() => {}).then(async () => {
      if (plugin.openFolderStream && plugin.writeFolderStream && plugin.closeFolderStream && payload.items.length >= 1500) {
        await writeDatabaseStreamed(payload, uri, plugin);
      } else {
        const content = JSON.stringify(portableData({ ...payload, items: await withSavedDetails(payload.items) }));
        if (plugin.writeNestedFile) await plugin.writeNestedFile({ uri, dirPath: [folderTreeName], fileName: "database.json", content });
        await plugin.writeFile({ uri, fileName: databaseFileName, content });
      }
    });
    // Keep portable snapshots ordered by save revision. Concurrent SAF writes
    // to the same document can otherwise finish out of order and restore stale data.
    folderSnapshotQueue = snapshotWrite.catch(() => {});
    pendingFolderSync = { payload, uri, plugin, snapshotWrite };
    scheduleFolderSyncDrain();
    return snapshotWrite;
  }

  async function writeDatabaseStreamed(payload, uri, plugin, { batchSize = 8 } = {}) {
    const atomic = typeof plugin.renameFolderFile === "function";
    const temporary = name => atomic ? name.replace(/\.json$/i, ".tmp.json") : name;
    const targets = [
      { id: `db-tree-${Date.now()}`, dirPath: [folderTreeName], fileName: temporary("database.json"), finalName: "database.json" },
      { id: `db-root-${Date.now()}`, fileName: temporary(databaseFileName), finalName: databaseFileName }
    ];
    const opened = [];
    const write = content => Promise.all(opened.map(target => plugin.writeFolderStream({ id: target.id, content })));
    try {
      for (const target of targets) {
        await plugin.openFolderStream({ uri, id: target.id, dirPath: target.dirPath, fileName: target.fileName });
        opened.push(target);
      }
      await write('{"items":[');
      for (let offset = 0; offset < payload.items.length; offset += batchSize) {
        const rows = await withSavedDetails(payload.items.slice(offset, offset + batchSize));
        let chunk = "";
        for (let index = 0; index < rows.length; index++) chunk += `${offset || index ? "," : ""}${JSON.stringify(portableItem(rows[index]))}`;
        await write(chunk);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      await write(`],"history":${JSON.stringify(Array.isArray(payload.history) ? payload.history : [])},"preferences":${JSON.stringify(withoutSecrets(payload.preferences && typeof payload.preferences === "object" ? payload.preferences : {}))}}`);
    } finally {
      await Promise.all(opened.map(target => plugin.closeFolderStream({ id: target.id }).catch(() => {})));
    }
    if (atomic) await Promise.all(targets.map(target => plugin.renameFolderFile({ uri, dirPath: target.dirPath, fromName: target.fileName, toName: target.finalName })));
  }

  function scheduleFolderSyncDrain() {
    if (folderSyncDrain || !pendingFolderSync) return;
    const drain = folderWriteQueue.catch(() => {}).then(async () => {
      while (pendingFolderSync) {
        const next = pendingFolderSync;
        pendingFolderSync = null;
        try {
          await next.snapshotWrite;
          await syncFolderTree(next.payload, next.uri);
          await writeFolderBackup(next.payload, next.uri, next.plugin);
          if (activeFolderUri === next.uri) writeMirror(portableData(next.payload));
        } catch (error) { console.warn("Could not finish syncing SavePoint data to the selected folder", error); }
      }
    });
    folderSyncDrain = drain;
    folderWriteQueue = drain.finally(() => {
      folderSyncDrain = null;
      if (pendingFolderSync) scheduleFolderSyncDrain();
    });
  }

  async function writeFolderBackup(payload, uri, plugin) {
    // An emptied library never becomes an archive: it could push a good one out of retention.
    if (payload.preferences?.backupSchedule !== "daily" || !plugin?.exportTarArchive || !payload.items?.length) return;
    let hashes = {};
    try { hashes = JSON.parse(localStorage.getItem(folderArchiveHashKey) || "{}"); } catch (_) {}
    if (!hashes || typeof hashes !== "object") hashes = {};
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const datedHashes = hashes[uri] && typeof hashes[uri] === "object" ? hashes[uri] : {};
    // The archive schedule is daily. Once today's archive exists, avoid serializing and
    // hashing the full library on every incremental folder sync (especially costly at 10k items).
    if (datedHashes[date]) return;
    const fingerprint = folderArchiveFingerprint(payload);
    const prefix = `${app.key}_backup_`;
    const tarFileName = `${prefix}${date}.tar`;
    await plugin.exportTarArchive({
      uri,
      sourceDirPath: [folderTreeName],
      tarFileName,
      extraJsonFileName: databaseFileName,
      extraJsonContent: JSON.stringify(portableData(payload), null, 2)
    });
    hashes[uri] = { ...datedHashes, [date]: fingerprint };
    try { localStorage.setItem(folderArchiveHashKey, JSON.stringify(hashes)); } catch (_) {}

    const retention = Math.max(1, Number(payload.preferences?.backupRetention) || 10);
    try {
      const backups = ((await plugin.listFiles({ uri }))?.files || [])
        .filter(file => file.uri && new RegExp(`^${prefix}\\d{4}-\\d{2}-\\d{2}\\.tar$`, "i").test(file.name))
        .sort((a, b) => b.name.localeCompare(a.name));
      for (const oldBackup of backups.slice(retention)) await plugin.deleteFile?.({ uri: oldBackup.uri });
    } catch (error) { console.warn("Could not apply SavePoint backup retention", error); }
  }

  let libraryMirrorBackfill = null;
  function backfillAndroidLibraryMirror(data) {
    const plugin = window.Capacitor?.Plugins?.EncryptedStore;
    if (!plugin?.isLibraryMirrorReady || !plugin?.syncMirrorBatch || !plugin?.finishLibraryMirrorSync || !Array.isArray(data?.items) || libraryMirrorBackfill) return;
    libraryMirrorBackfill = (async () => {
      const items = data.items.filter(item => item?.id != null);
      const status = await plugin.isLibraryMirrorReady({ ids: items.map(item => String(item.id)) });
      if (!status?.ready) {
        for (let offset = 0; offset < items.length; offset += 8) {
          const batch = items.slice(offset, offset + 8).map(portableItem);
          await plugin.syncMirrorBatch({ items: batch });
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      await plugin.setMeta?.({ data: JSON.stringify({ history: data.history || [], preferences: data.preferences || {} }) });
      // Readiness is based on exact record presence. A previous backfill may
      // have written every record but exited before publishing its completion
      // marker, so always finalize metadata/marker after the presence check.
      await plugin.finishLibraryMirrorSync({ count: items.length });
    })().catch(error => console.warn("Could not backfill the Android app-data mirror", error)).finally(() => { libraryMirrorBackfill = null; });
  }

  // fast: return what IndexedDB already holds without touching the (slow) Android folder, or
  // `null` when there is nothing local yet so the caller falls back to the full restore.
  async function load({ fast = false } = {}) {
    // Backfill the Android/data recovery mirror in the background; normal app
    // startup still reads the faster IndexedDB/internal record stores.
    try { window.Capacitor?.Plugins?.EncryptedStore?.ensureMirror?.().catch(error => console.warn("Could not prepare the Android app-data mirror", error)); } catch (_) {}
    const emptyData = { items: [], history: [], preferences: {} };
    const readLegacyData = () => {
      const mirror = readMirror();
      return {
        items: Array.isArray(mirror.items) ? mirror.items : [],
        history: Array.isArray(mirror.history) ? mirror.history : [],
        preferences: mirror.preferences && typeof mirror.preferences === "object" ? mirror.preferences : {}
      };
    };
    let data = emptyData;
    if (idbHealthy) {
      try {
        // Keep startup bounded: cached provider details are a separate IDB
        // store and are loaded on demand by the detail page. Hydrating every
        // detail row here duplicates a potentially large library in the WebView
        // heap before the first useful frame can render.
        const stored = await window.SplitAppIDB.loadAll({ withDetails: false });
        if (!stored.empty) {
          data = { items: stored.items, history: stored.history, preferences: stored.preferences };
        } else {
          // First run after upgrade: move the old localStorage library into IndexedDB.
          data = readLegacyData();
          if (data.items.length) {
            await window.SplitAppIDB.save(data);
            writeMirror(data);
          }
        }
      } catch (error) { console.warn("IndexedDB load failed; using localStorage", error); idbHealthy = false; data = readLegacyData(); }
    } else {
      data = readLegacyData();
    }
    if (fast) {
      if (!data.items.length) return null;
      discardRemovedFields(data);
      return { ...data, loadedFromFolder: false, fast: true };
    }
    let folderData = null;
    let encryptedItems = [];
    // Require a reachable shared database folder at every native app launch.
    // If the folder has not been chosen yet, or its persisted access was lost,
    // open Android's picker before loading the library.
    const folderUri = await getFolderUri({ prompt: true });
    if (folderUri) folderData = await readFolderDatabase(folderUri);

    const plugin = window.Capacitor?.Plugins?.EncryptedStore;
    if (plugin?.getItems && plugin?.getMeta) {
      try {
        // Fetching the whole encrypted library is a multi-megabyte bridge call that blocks every other plugin call
        // (share, save, export) for a long time after launch, so it is only fetched when the database is empty.
        const [itemsResult, metaResult] = await Promise.all([data.items.length ? Promise.resolve(null) : plugin.getItems(), plugin.getMeta()]);
        // IndexedDB already holds the library; parsing the encrypted copy (one huge JSON string over the bridge) only matters when it is empty.
        if (!data.items.length && itemsResult?.exists && itemsResult.data) {
          const items = JSON.parse(itemsResult.data);
          if (Array.isArray(items)) {
            encryptedItems = items;
            data.items = items;
          }
        }
        if (metaResult?.exists && metaResult.data) {
          const meta = JSON.parse(metaResult.data);
          if (Array.isArray(meta.history)) data.history = meta.history;
          if (meta.preferences && typeof meta.preferences === "object") data.preferences = { ...data.preferences, ...meta.preferences };
        }
      } catch (error) { console.warn(`${app.name} encrypted restore failed`, error); }
    }
    // The selected folder is the portable source of truth when it already has
    // a SavePoint database. Otherwise migrate this device's existing data into it.
    if (folderData) {
      // "Details saved" describes this device's database, never the folder.
      (folderData.items || []).forEach(item => { if (item) delete item.detailsStore; });
      const byId = new Map();
      for (const candidate of [...(data.items || []), ...(folderData.items || [])]) {
        if (!candidate || candidate.id == null) continue;
        const id = String(candidate.id), previous = byId.get(id);
        if (!previous) byId.set(id, candidate);
        else if ((Number(candidate.updatedAt) || 0) >= (Number(previous.updatedAt) || 0)) {
          byId.set(id, {
            ...previous,
            ...candidate,
            cachedDetails: candidate.cachedDetails || previous.cachedDetails,
            facts: candidate.facts || previous.facts,
            image: candidate.image || previous.image,
            backdrop: candidate.backdrop || previous.backdrop,
            description: candidate.description || previous.description,
            localImageFiles: candidate.localImageFiles || previous.localImageFiles,
            thumbnailPath: candidate.thumbnailPath || previous.thumbnailPath,
            thumbnailMime: candidate.thumbnailMime || previous.thumbnailMime
          });
        } else {
          if (!previous.cachedDetails && candidate.cachedDetails) previous.cachedDetails = candidate.cachedDetails;
          if (!previous.facts && candidate.facts) previous.facts = candidate.facts;
          if (!previous.localImageFiles && candidate.localImageFiles) previous.localImageFiles = candidate.localImageFiles;
          if (!previous.thumbnailPath && candidate.thumbnailPath) previous.thumbnailPath = candidate.thumbnailPath;
        }
      }
      const history = [...new Map([...(data.history || []), ...(folderData.history || [])].map(entry => [JSON.stringify(entry), entry])).values()];
      data = {
        items: [...byId.values()],
        history,
        preferences: folderData.fromItemTree ? { ...data.preferences, ...folderData.preferences } : keepSecrets(folderData.preferences, data.preferences)
      };
    }
    // database.json already carries every game's artwork refs; walking ~1500 game folders over the
    // storage framework (minutes) is only needed when the library itself came from that tree.
    if (folderUri && folderData?.fromItemTree) data = await hydrateFolderData(data, folderUri);
    discardRemovedFields(data);
    itemIds.clear();
    itemSnapshots.clear();
    // Encrypted copy skipped (IndexedDB supplied the library): treat it as in sync so a launch does not rewrite every title.
    // IndexedDB already supplied the current library when the encrypted bridge
    // copy was skipped. Seed only the id set in that case; serializing all 10k
    // rows again here duplicates the records during startup reconciliation.
    (encryptedItems.length ? encryptedItems : data.items).forEach(item => {
      if (item?.id == null) return;
      const id = String(item.id);
      itemIds.add(id);
    });
    // Rewriting a ~14 MB snapshot at every launch janks the app; only do it when the folder is behind this device.
    const folderStamp = new Map((folderData?.items || []).map(item => [String(item.id), Number(item.updatedAt) || 0]));
    const folderBehind = !folderData || folderStamp.size !== data.items.length || data.items.some(item => (Number(item.updatedAt) || 0) > (folderStamp.get(String(item.id)) ?? -1));
    if (folderUri && folderBehind) queueFolderDatabaseWrite(data, folderUri).catch(error => console.warn("Could not save the restored database snapshot", error));
    backfillAndroidLibraryMirror(data);
    return { ...data, loadedFromFolder: Boolean(folderData) };
  }

  let appSaveQueue = Promise.resolve();
  const clone = value => typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
  const hasEncryptedStore = () => Boolean(window.Capacitor?.Plugins?.EncryptedStore?.setItem);

  // Folder snapshots rewrite the whole library through Android's storage framework, so they
  // are coalesced (and the app's private encrypted store, written per game, stays the
  // durable copy). Deletions flush at once so a stale folder can never resurrect a game.
  let folderDelayMs = 5000; // Settings → Backups → Folder Sync Delay
  let folderTimer = 0, folderLatest = null, folderLastCount = -1, folderLastWriteMs = 0;
  // A short delay is only kept while a folder write is cheap: after a slow write the next one waits at least 1.5x as long as the last
  // took, up to 30 s, so a burst of edits cannot keep a long write running back to back.
  const adaptiveFolderDelay = base => base === 0 ? 0 : Math.max(base, Math.min(30000, Math.round(folderLastWriteMs * 1.5)));
  function runFolderWrite() {
    clearTimeout(folderTimer); folderTimer = 0;
    const latest = folderLatest; folderLatest = null;
    if (!latest) return Promise.resolve();
    const payload = latest();
    folderLastCount = payload.items.length;
    const startedAt = Date.now();
    return queueFolderDatabaseWrite(payload).finally(() => { folderLastWriteMs = Date.now() - startedAt; });
  }
  function scheduleFolderWrite(getPayload, count, urgent) {
    if (!activeFolderUri) return Promise.resolve();
    folderLatest = getPayload;
    if (urgent || folderDelayMs === 0 || !hasEncryptedStore() || (folderLastCount >= 0 && count < folderLastCount) || folderLastCount < 0) return runFolderWrite();
    clearTimeout(folderTimer); folderTimer = setTimeout(runFolderWrite, adaptiveFolderDelay(folderDelayMs));
    return Promise.resolve();
  }
  function flushFolderNow() { return folderLatest ? runFolderWrite() : Promise.resolve(); }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushFolderNow(); });
    window.addEventListener("pagehide", flushFolderNow);
  }

  // Capture each revision before waiting in the queue. Encrypted-store writes
  // must finish in the same order as user changes or an older snapshot can win.
  // scope: undefined/{full} rewrites by diffing everything; {ids, removed} touches only
  // those games; {meta} saves just preferences/history.
  function save(data, scope = { full: true }) {
    const history = Array.isArray(data.history) ? clone(data.history) : [];
    const preferences = data.preferences && typeof data.preferences === "object" ? clone(data.preferences) : {};
    if (preferences.folderSyncDelay !== undefined && Number.isFinite(Number(preferences.folderSyncDelay))) folderDelayMs = Math.max(0, Number(preferences.folderSyncDelay)) * 1000;
    let payload, trackedItems = [], removedIds = [], detailRefs = [];
    if (scope.full || !idbHealthy) {
      trackedItems = Array.isArray(data.items) ? data.items : [];
      const nextIds = new Set(trackedItems.map(item => String(item?.id)));
      removedIds = [...itemIds].filter(id => !nextIds.has(id));
      detailRefs = trackedItems.filter(item => item?.id != null && Object.prototype.hasOwnProperty.call(item, "cachedDetails"));
      payload = { items: Array.isArray(data.items) ? clone(data.items) : [], history, preferences, urgent: Boolean(scope.urgent) };
      payload.detailsChangedIds = detailRefs.filter(item => itemDetailsRefs.get(String(item.id)) !== item.cachedDetails).map(item => String(item.id));
    } else {
      const wanted = new Set([...(scope.ids || [])].map(String));
      const candidates = Array.isArray(data.changedItems) ? data.changedItems : (data.items || []).filter(item => wanted.has(String(item.id)));
      trackedItems = wanted.size ? candidates.filter(item => wanted.has(String(item.id))) : [];
      const changed = clone(trackedItems);
      removedIds = [...(scope.removed || [])].map(String);
      const live = data.items;
      payload = { scoped: true, changed, removedIds, history, preferences, live, count: Array.isArray(live) ? live.length : 0, urgent: Boolean(scope.urgent) };
      detailRefs = trackedItems.filter(item => Object.prototype.hasOwnProperty.call(item, "cachedDetails"));
      payload.detailsChangedIds = detailRefs.filter(item => itemDetailsRefs.get(String(item.id)) !== item.cachedDetails).map(item => String(item.id));
    }
    const write = appSaveQueue.then(() => saveSnapshot(payload), () => saveSnapshot(payload));
    const committed = write.then(() => {
      detailRefs.forEach(item => itemDetailsRefs.set(String(item.id), item.cachedDetails));
      removedIds.forEach(id => itemDetailsRefs.delete(String(id)));
    });
    appSaveQueue = committed.catch(() => {});
    return committed;
  }

  let lastMetaJson = "";
  async function saveScoped(payload) {
    const stored = payload.changed.map(item => (activeFolderUri ? portableItem(item) : browserData({ items: [item] }).items[0]));
    try { await window.SplitAppIDB.saveSome({ changed: stored, removedIds: payload.removedIds, detailsChangedIds: payload.detailsChangedIds, history: payload.history, preferences: payload.preferences }); }
    catch (error) { console.warn("IndexedDB save failed; falling back to a full save", error); idbHealthy = false; throw error; }
    writeMirror({ items: [], history: payload.history, preferences: payload.preferences });
    const folderWrite = scheduleFolderWrite(() => portableData({ items: payload.live, history: payload.history, preferences: payload.preferences }), payload.count, payload.urgent || payload.removedIds.length > 0);
    const plugin = window.Capacitor?.Plugins?.EncryptedStore;
    try {
      if (plugin?.setItem && plugin?.setMeta) {
        const writes = [];
        const changedSnapshots = [];
        for (const item of payload.changed) {
          const id = String(item.id), snapshot = JSON.stringify(portableItem(item));
          const fingerprint = snapshotFingerprint(snapshot);
          if (itemSnapshots.get(id) !== fingerprint) { writes.push(plugin.setItem({ id, data: snapshot })); changedSnapshots.push([id, fingerprint]); }
        }
        for (const id of payload.removedIds) writes.push(plugin.deleteItem({ id }));
        const meta = JSON.stringify({ history: payload.history, preferences: payload.preferences });
        if (meta !== lastMetaJson) writes.push(plugin.setMeta({ data: meta }));
        await Promise.all(writes);
        changedSnapshots.forEach(([id, snapshot]) => { itemSnapshots.set(id, snapshot); itemIds.add(id); });
        payload.removedIds.forEach(id => { itemSnapshots.delete(id); itemIds.delete(id); });
        lastMetaJson = meta;
      }
    } finally {
      await folderWrite;
    }
  }

  async function saveSnapshot(payload) {
    if (payload.scoped) {
      try { await saveScoped(payload); return; }
      catch (_) { /* fall through to a full save below */ }
      payload = { items: clone(payload.live || []), history: payload.history, preferences: payload.preferences, urgent: payload.urgent };
    }
    const stored = activeFolderUri ? portableData(payload) : browserData(payload);
    if (idbHealthy) {
      try { await window.SplitAppIDB.save({ ...stored, detailsChangedIds: payload.detailsChangedIds }); }
      catch (error) { console.warn("IndexedDB save failed; using localStorage", error); idbHealthy = false; }
    }
    writeMirror(stored);
    const folderWrite = scheduleFolderWrite(() => payload, payload.items.length, payload.urgent);
    const plugin = window.Capacitor?.Plugins?.EncryptedStore;
    try {
      if (plugin?.setItem && plugin?.setMeta) {
        const nextIds = new Set(payload.items.map(item => String(item.id)));
        const snapshots = new Map();
        const writes = [];
        for (const item of payload.items) {
          const id = String(item.id);
          const snapshot = JSON.stringify(portableItem(item));
          const fingerprint = snapshotFingerprint(snapshot);
          snapshots.set(id, fingerprint);
          if (itemSnapshots.get(id) !== fingerprint) writes.push(plugin.setItem({ id, data: snapshot }));
        }
        for (const id of itemIds) if (!nextIds.has(id)) writes.push(plugin.deleteItem({ id }));
        await Promise.all(writes);
        const meta = JSON.stringify({ history: payload.history, preferences: payload.preferences });
        await plugin.setMeta({ data: meta }); lastMetaJson = meta;
        itemIds.clear(); nextIds.forEach(id => itemIds.add(id));
        itemSnapshots.clear(); snapshots.forEach((fingerprint, id) => itemSnapshots.set(id, fingerprint));
      }
    } finally {
      await folderWrite;
    }
  }

  async function chooseFolder(currentData) {
    if (!hasFolderPlugin()) throw new Error("Folder storage is only available in the SavePoint Android app.");
    const plugin = window.Capacitor.Plugins.BackupFolder;
    const picked = await plugin.pickFolder();
    if (!picked?.uri) throw new Error("No storage folder was selected.");
    activeFolderUri = picked.uri;
    localStorage.setItem(folderUriKey, activeFolderUri);
    try { await plugin.rememberFolder?.({ uri: activeFolderUri }); } catch (_) {}
    let data = await readFolderDatabase(activeFolderUri);
    const loadedFromFolder = Boolean(data);
    if (!data) {
      data = {
        items: Array.isArray(currentData?.items) ? currentData.items : [],
        history: Array.isArray(currentData?.history) ? currentData.history : [],
        preferences: currentData?.preferences && typeof currentData.preferences === "object" ? currentData.preferences : {}
      };
      await queueFolderDatabaseWrite(data, activeFolderUri);
    }
    if (loadedFromFolder) data = await hydrateFolderData(data, activeFolderUri);
    return { ...data, loadedFromFolder };
  }

  async function inspectFolder() {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!hasFolderPlugin() || !plugin) return { configured: false, valid: false, databaseExists: false, unsupported: true };
    const uri = await getFolderUri({ prompt: false });
    if (!uri || !plugin) return { configured: false, valid: false, databaseExists: false };
    const result = await plugin.listFiles({ uri });
    const files = result?.files || [];
    const tree = files.find(file => file.name === folderTreeName && file.uri);
    const treeFiles = tree ? (await plugin.listFiles({ uri: tree.uri }))?.files || [] : [];
    const rootHasDatabase = files.some(file => file.name === databaseFileName
      || new RegExp(`^${app.key}_backup_\\d{4}-\\d{2}-\\d{2}\\.tar$`, "i").test(file.name)
      || new RegExp(`^${app.key}-backup-\\d{4}-\\d{2}-\\d{2}\\.json(?:\\.gz)?$`, "i").test(file.name));
    let itemTreeHasData = false;
    const games = treeFiles.find(file => file.name === "games" && file.uri);
    // Listing ~1500 game folders through the storage framework is slow; skip it when a database file already proves the folder is in use.
    if (games && !rootHasDatabase && !treeFiles.some(file => file.name === "database.json")) {
      const folders = (await plugin.listFiles({ uri: games.uri }))?.files || [];
      itemTreeHasData = folders.some(file => file.uri);
    }
    const databaseExists = rootHasDatabase || treeFiles.some(file => file.name === "database.json") || itemTreeHasData;
    return { configured: true, valid: true, databaseExists, uri };
  }

  // Streams the library to a file in small chunks, so a 1500-game export never builds one huge string
  // or sends one huge message across the Android bridge (that crashed the app).
  // mode "ask": Android's "Save as" screen. mode "folder": the chosen backup folder. mode "share": Android's share sheet.
  // Backups name where each game came from (source + source id) so a restore can match it exactly instead of guessing by title.
  const backupRefOf = item => ({ id: String(item?.id ?? ""), source: String(item?.metadataSource || item?.source || "manual"), providerId: String(item?.providerId ?? ""), category: String(item?.category || ""), title: String(item?.title || ""), year: String(item?.year || "") });
  async function backupEntry(record) {
    // Startup keeps saved details out of memory; a backup has to read them back.
    let item = record;
    if ((!item.cachedDetails || item.cachedDetails.compact) && window.SplitAppIDB?.getDetails) {
      try { const details = await window.SplitAppIDB.getDetails(item.id); if (details) item = { ...item, cachedDetails: details }; } catch (_) {}
    }
    const transferImages = {};
    try {
      const loaded = await loadItemImages(item);
      await Promise.all(Object.entries(loaded || {}).map(async ([path, source]) => {
        if (!source) return;
        if (/^data:image\//i.test(source)) transferImages[path] = source;
        else if (/^blob:/i.test(source)) {
          const blob = await (await fetch(source)).blob();
          transferImages[path] = `data:${blob.type || "image/webp"};base64,${await blobAsBase64(blob)}`;
        }
      }));
    } catch (error) { console.warn(`Could not package saved artwork for ${item.title || item.id}`, error); }
    return { ...portableItem(item), backupRef: backupRefOf(item), ...(Object.keys(transferImages).length ? { transferImages } : {}) };
  }
  async function exportLibrary({ items, history, preferences }, { mode = "ask", onProgress, password = "", label = "" } = {}) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const sharePlugin = window.Capacitor?.Plugins?.ShareIntent;
    // Backups are gzip-compressed when the WebView can compress; the importer opens both forms.
    const gzip = typeof CompressionStream === "function" && typeof TextEncoder === "function";
    const encrypted = Boolean(password);
    if (encrypted && (!gzip || !window.SplitAppTransferCrypto)) throw new Error("Password-protected transfers are not supported by this Android WebView.");
    const fileName = encrypted ? `${app.key}-transfer-${new Date().toISOString().slice(0, 10)}.sqx` : `${app.key}-backup-${label ? `${label}-` : ""}${new Date().toISOString().slice(0, 10)}.json${gzip ? ".gz" : ""}`;
    const sharing = mode === "share";
    if (sharing && !encrypted) throw new Error("Sharing a transfer requires a password-protected file.");
    if (sharing ? !sharePlugin?.beginFile || !sharePlugin?.appendFileChunk || !sharePlugin?.shareChunkedFile : !plugin?.writeDocumentChunk) throw new Error("This build cannot export files. Update the app.");
    const exportId = `${app.key}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const notifyExport = async (method, data = {}) => {
      try { if (sharePlugin?.[method]) await sharePlugin[method]({ id: exportId, filename: fileName, encrypted, ...data }); }
      catch (error) { console.warn(`Could not update export notification (${method})`, error); }
    };
    // Ask before Android opens its save picker. If the user grants permission,
    // progress notifications can start as soon as the destination is chosen.
    let notificationPermission;
    try { notificationPermission = await sharePlugin?.requestExportNotificationPermission?.(); }
    catch (error) { console.warn("Could not request export notification permission", error); }
    let opened;
    if (sharing) {
      const extension = fileName.split(".").pop();
      await sharePlugin.beginFile({ filename: fileName.slice(0, -(extension.length + 1)), extension });
      opened = {};
    } else if (mode === "folder") {
      const uri = await getFolderUri({ prompt: false });
      if (!uri) throw new Error("No backup folder selected. Pick one in Settings → Backups.");
      opened = await plugin.beginFolderExport({ uri, fileName });
    } else opened = await plugin.createDocument({ fileName, mimeType: encrypted ? "application/octet-stream" : gzip ? "application/gzip" : "application/json" });
    if (notificationPermission?.granted === false) onProgress?.(0, items.length, { notificationsAllowed: false });
    const notificationsAvailable = Boolean(sharePlugin?.startExportNotification);
    if (notificationsAvailable) await notifyExport("startExportNotification", { total: items.length, done: 0 });
    let exportSucceeded = false, lastNotification = 0;
    const toBase64 = bytes => { let binary = ""; for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(at, at + 0x8000)); return btoa(binary); };
    const writeOutputChunk = async value => {
      if (sharing) return sharePlugin.appendFileChunk({ data: typeof value === "string" ? toBase64(new TextEncoder().encode(value)) : toBase64(value) });
      return plugin.writeDocumentChunk({ content: typeof value === "string" ? value : toBase64(value), ...(typeof value === "string" ? {} : { base64: true }) });
    };
    let write = text => sharing ? writeOutputChunk(new TextEncoder().encode(text)) : plugin.writeDocumentChunk({ content: text }), finishStream = async () => {}, pumpError = null;
    if (gzip) {
      const compressor = new CompressionStream("gzip"), writer = compressor.writable.getWriter(), encoder = new TextEncoder();
      const output = encrypted ? await window.SplitAppTransferCrypto.encryptStream(compressor.readable, password) : compressor.readable;
      const outputReader = output.getReader();
      const pump = (async () => { for (;;) { const { done, value } = await outputReader.read(); if (done) break; await writeOutputChunk(value); } })()
        .catch(error => { pumpError = error; writer.abort(error).catch(() => {}); });
      write = async text => { if (pumpError) throw pumpError; await writer.write(encoder.encode(text)); };
      finishStream = async () => { if (!pumpError) await writer.close().catch(error => { pumpError = pumpError || error; }); await pump; if (pumpError) throw pumpError; };
    }
    try {
      const CHUNK = 256 * 1024;
      const deviceMemory = Number(typeof navigator !== "undefined" && navigator.deviceMemory) || 4;
      const imageBatchSize = deviceMemory <= 2 ? 2 : 4;
      let buffer = `{"app":${JSON.stringify(app.name)},"version":2,"exportedAt":${JSON.stringify(new Date().toISOString())},"index":${JSON.stringify(items.map(backupRefOf))},"items":[`;
      let first = true;
      for (let offset = 0; offset < items.length; offset += imageBatchSize) {
        const entries = await Promise.all(items.slice(offset, offset + imageBatchSize).map(backupEntry));
        const transferEntries = await window.SplitAppRustDataCore?.sanitizeTransferRecords?.(entries) || entries;
        for (const entry of transferEntries) {
          buffer += (first ? "" : ",") + JSON.stringify(entry); first = false;
          if (buffer.length >= CHUNK) { await write(buffer); buffer = ""; }
        }
        const done = Math.min(offset + entries.length, items.length);
        onProgress?.(done, items.length);
        if (Date.now() - lastNotification >= 1000 || done === items.length) {
          lastNotification = Date.now();
          await notifyExport("updateExportNotification", { done, total: items.length });
        }
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const profileImages = {};
      for (const [field, key] of [["avatar", "savepoint_profile_avatar"], ["cover", "savepoint_profile_cover"]]) {
        try { const image = localStorage.getItem(key) || ""; if (/^data:image\//i.test(image)) profileImages[field] = image; } catch (_) {}
      }
      buffer += `],"history":${JSON.stringify(history || [])},"preferences":${JSON.stringify(encrypted ? preferences || {} : withoutSecrets(preferences))},"profileImages":${JSON.stringify(profileImages)}}`;
      await write(buffer);
      await finishStream();
      if (sharing) await sharePlugin.shareChunkedFile({ mimeType: "application/octet-stream", title: fileName });
      onProgress?.(items.length, items.length);
      exportSucceeded = true;
    } finally {
      if (!sharing) await plugin.closeDocument().catch(() => {});
      if (notificationsAvailable) await notifyExport("finishExportNotification", { success: exportSucceeded, shared: sharing, message: exportSucceeded ? "" : "The export did not finish. Try again." });
    }
    return { fileName, uri: opened?.uri || "" };
  }

  // Plain-text exports (names lists): same Android "Save as" flow as the JSON backup.
  async function exportTextFile({ fileName, mimeType = "text/plain", content }) {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    if (!plugin?.writeDocumentChunk || !plugin?.createDocument) throw new Error("This build cannot save files. Update the app.");
    const opened = await plugin.createDocument({ fileName, mimeType, content });
    return { fileName, uri: opened?.uri || "" };
  }


  // ---- Logcat and library history live in savepoint-db/ as logcat.json and library-history.json (whole history, newest first) ----
  const LOG_FILES = { logcat: "logcat.json", history: "library-history.json" };
  const LOG_LOCAL = { logcat: `${storageKey}_log`, history: `${storageKey}_changes` };
  const LOG_MAX = 20000;
  const logCache = {}, logPending = { logcat: [], history: [] }, logTimers = {};
  let logQueue = Promise.resolve();
  const localLog = kind => { try { const list = JSON.parse(localStorage.getItem(LOG_LOCAL[kind]) || "[]"); return Array.isArray(list) ? list : []; } catch (_) { return []; } };
  async function logTarget() {
    const plugin = window.Capacitor?.Plugins?.BackupFolder;
    const uri = activeFolderUri || await getFolderUri({ prompt: false }).catch(() => "");
    if (!uri || !plugin?.listFiles || !plugin?.writeNestedFile) return null;
    return { plugin, uri };
  }
  async function loadLogFile(kind, target) {
    try {
      const root = (await target.plugin.listFiles({ uri: target.uri }))?.files || [];
      const tree = root.find(entry => entry.name === folderTreeName && entry.uri);
      if (!tree) return null;
      const file = ((await target.plugin.listFiles({ uri: tree.uri }))?.files || []).find(entry => entry.name === LOG_FILES[kind] && entry.uri);
      if (!file) return null;
      const list = JSON.parse((await target.plugin.readFile({ uri: file.uri })).content || "[]");
      return Array.isArray(list) ? list : null;
    } catch (_) { return null; }
  }
  const writeLogFile = (kind, target, list) => target.plugin.writeNestedFile({ uri: target.uri, dirPath: [folderTreeName], fileName: LOG_FILES[kind], content: JSON.stringify(list) });
  function flushLog(kind) {
    logQueue = logQueue.catch(() => {}).then(async () => {
      const target = await logTarget(); if (!target) return;
      const fresh = logPending[kind].splice(0);
      if (!logCache[kind]) {
        const fromFile = await loadLogFile(kind, target);
        // First write: start from what this device already holds (it includes the entries just queued).
        logCache[kind] = fromFile || localLog(kind);
        if (!fromFile) fresh.length = 0;
      }
      if (fresh.length) logCache[kind] = [...fresh.reverse(), ...logCache[kind]];
      logCache[kind] = logCache[kind].slice(0, LOG_MAX);
      await writeLogFile(kind, target, logCache[kind]);
    }).catch(() => {});
    return logQueue;
  }
  function appendLog(kind, entry) {
    if (!LOG_FILES[kind]) return;
    logPending[kind].push(entry);
    clearTimeout(logTimers[kind]); logTimers[kind] = setTimeout(() => flushLog(kind), 2500);
  }
  async function readLog(kind) {
    await flushLog(kind);
    const target = await logTarget();
    if (!target) return localLog(kind);
    if (!logCache[kind]) logCache[kind] = (await loadLogFile(kind, target)) || localLog(kind);
    return logCache[kind];
  }
  async function clearLog(kind) {
    try { localStorage.removeItem(LOG_LOCAL[kind]); } catch (_) {}
    logPending[kind].length = 0; logCache[kind] = [];
    const target = await logTarget(); if (target) await writeLogFile(kind, target, []).catch(() => {});
  }
  window.SplitAppBackend = Object.freeze({ keepSecrets,
    appendLog, readLog, clearLog,
    exportLibrary,
    backupRefOf,
    backupItem: backupEntry,
    exportTextFile,
    key: app.key,
    storageKey,
    folderUriKey,
    load,
    save,
    chooseFolder,
    getFolderUri: () => getFolderUri({ prompt: false }),
    backfillArtPacks,
    inspectArtworkFiles,
    makeThumbnail,
    loadItemImages,
    yieldToForeground,
    isImageObjectUrlAvailable,
    cacheItemImages,
    saveItemArtworkToFolder,
    cachedItemArt,
    cacheLibraryImages,
    hydrateThumbnails,
    repairFolderArtwork,
    flushFolderWrites: () => Promise.all([flushFolderNow(), folderSnapshotQueue, folderWriteQueue]),
    setImageStorage,
    setArtworkFormat,
    setArtworkMaxEdge,
    collectImageCandidates,
    collectAllImageCandidates,
    artworkCacheEntries,
    inspectFolder,
    isNativeFolderStorageAvailable: hasFolderPlugin
  });
})();
