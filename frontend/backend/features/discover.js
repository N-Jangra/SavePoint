// App-specific metadata search service.
(() => {
  const metadata = window.SplitAppMetadata;
  const appKey = metadata.appKey;
  const cacheName = `splitapp_${appKey}_metadata`;
  const capacitor = window.Capacitor;
  const nativeApp = Boolean(capacitor?.isNativePlatform?.() || ["android", "ios"].includes(capacitor?.getPlatform?.()));
  const nativeHttp = window.CapacitorHttp || capacitor?.Plugins?.CapacitorHttp || capacitor?.Plugins?.Http || null;
  const localPreview = !nativeApp && location.protocol.startsWith("http") && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const encode = value => encodeURIComponent(String(value || "").trim());
  const abortError = () => { const error = new Error("The operation was aborted."); error.name = "AbortError"; return error; };
  const igdbCredentials = settings => {
    const clientId = String(settings.sourceOptions?.igdb?.clientId || "").trim();
    const token = String(settings.apiKeys?.igdb || "").trim();
    if (!clientId || !token) throw new Error("Add the Twitch Client ID and access token in Settings → Metadata Sources → IGDB options.");
    return { "Client-ID": clientId, Authorization: `Bearer ${token}`, "Content-Type": "text/plain" };
  };
  const igdbRequest = (query, settings = {}) => requestJson("https://api.igdb.com/v4/games", { ...settings, method: "POST", noCache: true, headers: igdbCredentials(settings), body: query });
  const igdbImage = (url, size = "t_cover_big") => url ? `https:${String(url).startsWith("//") ? url : `//${String(url).replace(/^https?:\/\//, "")}`}`.replace(/\/t_[^/]+\//, `/${size}/`) : "";
  const igdbYear = stamp => Number(stamp) > 0 ? String(new Date(Number(stamp) * 1000).getUTCFullYear()) : "";
  const igdbSearchText = value => String(value || "").replace(/[\\"]/g, char => `\\${char}`).replace(/[\r\n]/g, " ").trim();
  function responseError(status, statusText, data, retryAfter = "") {
    let payload = data;
    if (typeof payload === "string") { try { payload = JSON.parse(payload); } catch (_) {} }
    const detail = payload?.detail || payload?.error || payload?.message || statusText || "Metadata request failed";
    const retrySeconds = Number(retryAfter);
    const retryDate = Date.parse(retryAfter);
    const retryAfterMs = retrySeconds > 0 ? retrySeconds * 1000 : Number.isFinite(retryDate) ? Math.max(0, retryDate - Date.now()) : 0;
    return Object.assign(new Error(`${status} ${detail}`), { status, retryAfterMs });
  }
  async function wireRequest(url, options = {}, responseType = "json") {
    if (options.signal?.aborted) throw abortError();
    const method = String(options.method || "GET").toUpperCase();
    const headers = { Accept: responseType === "text" ? "text/html,application/xhtml+xml,*/*" : "application/json", ...(options.headers || {}) };
    // Browsers refuse to set Cookie / User-Agent. The Android app sends them as-is; the local preview passes them to its proxy; a plain website drops them.
    if (!nativeApp) {
      for (const [name, key] of [["Cookie", "x-source-cookie"], ["User-Agent", "x-source-user-agent"]]) {
        if (headers[name] && localPreview) headers[key] = headers[name];
        delete headers[name];
      }
    }
    if (nativeApp && nativeHttp?.request) {
      const response = await nativeHttp.request({
        url, method, headers, data: options.body || null,
        responseType: responseType === "text" ? "text" : "json", connectTimeout: 15000, readTimeout: 20000
      });
      if (options.signal?.aborted) throw abortError();
      const status = Number(response?.status || 0);
      const data = response?.data;
      if (status >= 400) throw responseError(status, response.statusText, data, response.headers?.["retry-after"] || response.headers?.["Retry-After"] || "");
      if (responseType === "text") return typeof data === "string" ? data : String(data ?? "");
      if (typeof data === "string") {
        try { return JSON.parse(data); }
        catch { throw new Error("Metadata provider returned invalid JSON."); }
      }
      return data;
    }
    const requestUrl = localPreview ? `/proxy?url=${encodeURIComponent(url)}` : url;
    const response = await fetch(requestUrl, { method, headers, body: options.body, ...(options.signal ? { signal: options.signal } : {}) });
    if (!response.ok) {
      const data = await response.text().catch(() => "");
      throw responseError(response.status, response.statusText, data, response.headers.get("retry-after") || "");
    }
    return responseType === "text" ? await response.text() : await response.json();
  }
  // Per-host request queue: one request at a time per host, spaced apart (and paused after
  // HTTP 429). User-initiated requests jump ahead of background sync requests, so opening
  // a game never waits behind hundreds of queued sync lookups.
  const hostStates = new Map();
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function pumpHost(state) {
    if (state.running) return;
    state.running = true;
    while (state.queue.length) {
      // Wait out the spacing first, then pick: a user request that arrived meanwhile wins.
      const wait = Math.max(0, state.nextAt - Date.now());
      if (wait) await delay(wait);
      const index = state.queue.findIndex(job => !job.background);
      const [job] = state.queue.splice(index >= 0 ? index : 0, 1);
      job.signal?.removeEventListener("abort", job.onAbort);
      try {
        if (job.options.signal?.aborted) throw abortError();
        const result = await wireRequest(job.url, job.options, job.responseType);
        state.nextAt = Date.now() + (state.gap ?? 1200);
        job.resolve(result);
      } catch (error) {
        const cooldown = error?.status === 429 ? Math.max(60_000, Number(error.retryAfterMs) || 0) : error?.name === "AbortError" ? 0 : 1200;
        state.nextAt = Date.now() + (cooldown === 1200 ? (state.gap ?? 1200) : cooldown);
        job.reject(error);
      }
    }
    state.running = false;
  }
  function pacedWireRequest(url, options = {}, responseType = "json") {
    let host = "unknown";
    try { host = new URL(url, location?.href).host || host; } catch (_) {}
    if (!hostStates.has(host)) hostStates.set(host, { queue: [], running: false, nextAt: 0, gap: host === "api.rawg.io" ? 150 : 1200 }); // RAWG tolerates quick requests; a game page needs several
    const state = hostStates.get(host);
    return new Promise((resolve, reject) => {
      const job = { url, options, responseType, resolve, reject, background: options.background === true, signal: options.signal, onAbort: null };
      if (job.signal?.aborted) { reject(abortError()); return; }
      if (job.signal) {
        job.onAbort = () => {
          const index = state.queue.indexOf(job);
          if (index < 0) return; // An active fetch receives the same AbortSignal directly.
          state.queue.splice(index, 1);
          reject(abortError());
        };
        job.signal.addEventListener("abort", job.onAbort, { once: true });
      }
      state.queue.push(job);
      pumpHost(state);
    });
  }
  // Every request to a known source picks up that source's domain / user agent / cookies from Settings (the user's values win over built-in headers).
  function applySource(url, options = {}) {
    let host = ""; try { host = new URL(url).hostname; } catch (_) { return { url, options }; }
    const provider = metadata.providers.find(source => source.domain === host); if (!provider) return { url, options };
    const resolved = metadata.resolve(provider.key, url, options);
    return { url: resolved.url, options: { ...options, headers: { ...(options.headers || {}), ...resolved.headers } } };
  }
  const requestFlights = new Map();
  function requestJson(url, options = {}) {
    ({ url, options } = applySource(url, options));
    const method = String(options.method || "GET").toUpperCase();
    if (method !== "GET" || options.noCache || options.signal) return requestJsonDirect(url, options);
    const key = JSON.stringify([url, options.headers || {}, Boolean(options.forceRefresh), options.offlineFallback || "", options.background === true]);
    const active = requestFlights.get(key);
    if (active) return active;
    const request = requestJsonDirect(url, options);
    requestFlights.set(key, request);
    request.finally(() => { if (requestFlights.get(key) === request) requestFlights.delete(key); }).catch(() => {});
    return request;
  }
  async function requestJsonDirect(url, options = {}) {
    const method = String(options.method || "GET").toUpperCase();
    const canCache = method === "GET" && !options.noCache && window.caches && !/[?&](?:key|apikey)=/i.test(url);
    let cache = null, stale = null;
    if (canCache) {
      try {
        cache = await window.caches.open(cacheName); stale = await cache.match(url);
        const fetchedAt = Number(stale?.headers.get("x-splitapp-cached-at")) || 0;
        if (stale && !options.forceRefresh && fetchedAt && Date.now() - fetchedAt < 6 * 60 * 60 * 1000) return stale.json();
      } catch { cache = null; stale = null; }
    }
    try {
      const data = await pacedWireRequest(url, options, "json");
      if (cache) {
        const headers = new Headers({ "Content-Type": "application/json", "x-splitapp-cached-at": String(Date.now()) });
        await cache.put(url, new Response(JSON.stringify(data), { status: 200, headers }));
      }
      return data;
    } catch (error) {
      if (stale && options.offlineFallback !== "none") return stale.json();
      throw error;
    }
  }
  // CueMark's HowLongToBeat flow tries the native/direct request first and
  // then uses the local metadata proxy when a file:// browser blocks CORS.
  // Keep SavePoint's normal source-aware request path first; only use this
  // portable fallback for HLTB when that transport fails.
  async function requestHowLongToBeat(url, options = {}, responseType = "json") {
    try {
      const requestOptions = { ...options, noCache: true };
      return responseType === "text" ? await requestText(url, requestOptions) : await requestJson(url, requestOptions);
    } catch (directError) {
      if (options.signal?.aborted || directError?.name === "AbortError") throw directError;
      if (localPreview) throw directError; // requestJson already used the preview proxy.
      const origin = location?.origin;
      const proxyBase = location?.protocol === "file:"
        ? "http://127.0.0.1:3000/proxy"
        : origin && origin !== "null" ? new URL("/proxy", origin).toString() : "";
      if (!proxyBase) throw directError;

      const resolved = applySource(url, options);
      const target = resolved.url;
      const proxyUrl = new URL(proxyBase);
      proxyUrl.searchParams.set("url", target);
      const headers = { ...(resolved.options.headers || {}) };
      if (headers.Cookie) { headers["x-source-cookie"] = headers.Cookie; delete headers.Cookie; }
      if (headers["User-Agent"]) { headers["x-source-user-agent"] = headers["User-Agent"]; delete headers["User-Agent"]; }
      // The local proxy sets HLTB's Origin and Referer upstream; don't ask a
      // browser to send these restricted headers to the cross-origin proxy.
      delete headers.Origin;
      delete headers.Referer;
      try {
        return await pacedWireRequest(proxyUrl.toString(), { ...resolved.options, noCache: true, headers }, responseType);
      } catch {
        throw directError;
      }
    }
  }
  const requestHowLongToBeatJson = (url, options = {}) => requestHowLongToBeat(url, options, "json");
  const requestHowLongToBeatText = (url, options = {}) => requestHowLongToBeat(url, options, "text");
  const requestText = (url, options = {}) => { ({ url, options } = applySource(url, options)); return pacedWireRequest(url, options, "text"); };
  const result = (source, category, providerId, title, fields = {}) => ({
    source, category, providerId: String(providerId || ""), title: String(title || "").trim(),
    year: fields.year || "", image: fields.image || "", description: fields.description || "",
    rating: fields.rating || 0, goal: Number(fields.goal) || 0, url: fields.url || "", subtitle: fields.subtitle || "", ...fields
  });
  const textFromHtml = html => String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

  const searchers = {
    freetogame: async (query, category, settings) => {
      const data = await requestJson("https://www.freetogame.com/api/games", settings), q = query.toLowerCase();
      return (Array.isArray(data) ? data : []).filter(row => [row.title,row.genre,row.developer].some(value => String(value || "").toLowerCase().includes(q))).slice(0,15).map(row => result("freetogame", category, row.id, row.title, { year: row.release_date?.slice(0,4), image: row.thumbnail, description: row.short_description, url: row.game_url, subtitle: [row.genre,row.release_date,row.developer].filter(Boolean).join(" · ") }));
    },
    steamdb: async (query, category, settings) => {
      const data = await requestJson(`https://store.steampowered.com/api/storesearch/?term=${encode(query)}&l=english&cc=us`, settings);
      return (data.items || []).slice(0,20).map(row => result("steamdb", category, `app:${row.id}`, row.name, { image: row.tiny_image, url: `https://steamdb.info/app/${row.id}/`, subtitle: [row.type,row.price?.final_formatted].filter(Boolean).join(" · ") }));
    },
    howlongtobeat: async (query, category, settings) => {
      const base = "https://howlongtobeat.com";
      const token = await fetchHowLongToBeatToken(base);
      const payload = howLongToBeatPayload(query, token);
      const sessionHeaders = await howLongToBeatSessionHeaders();
      const headers = { ...howLongToBeatHeaders(base, token), ...sessionHeaders };
      let data;
      try {
        data = await requestHowLongToBeatJson(`${base}/api/search/site`, { ...settings, method:"POST", noCache:true, headers, body:JSON.stringify(payload) });
      } catch (error) {
        if (![401, 403, 404].includes(Number(error?.status)) && !/\b(401|403|404)\b/.test(error?.message || "")) throw error;
        const freshToken = await fetchHowLongToBeatToken(base, true);
        data = await requestHowLongToBeatJson(`${base}/api/search/site`, { ...settings, method:"POST", noCache:true, headers:{ ...howLongToBeatHeaders(base, freshToken), ...sessionHeaders }, body:JSON.stringify(howLongToBeatPayload(query, freshToken)) });
      }
      return (data.data || []).filter(row => row.game_type === "game").map(row => result("howlongtobeat",category,row.game_id,row.game_name,{year:row.release_world,image:row.game_image ? `${base}/games/${row.game_image}` : "",description:row.profile_summary,url:`${base}/game/${row.game_id}`,rating:Number(row.review_score)/10,subtitle:[row.release_world,row.comp_main ? `${Math.round(row.comp_main/360)/10}h main` : "",row.comp_plus ? `${Math.round(row.comp_plus/360)/10}h +extras` : ""].filter(Boolean).join(" · ")}));
    },
    rawg: async (query, category, settings) => {
      const key = settings.apiKeys?.rawg?.trim(); if (!key) throw new Error("Add a RAWG API key in Settings → Metadata Sources.");
      const data = await requestJson(`https://api.rawg.io/api/games?key=${encode(key)}&search=${encode(query)}&page_size=15`, settings);
      return (data.results || []).map(row => result("rawg",category,row.id,row.name,{year:row.released?.slice(0,4),image:row.background_image,description:row.rating ? `RAWG rating ${row.rating}/5` : "",rating:row.rating,url:`https://rawg.io/games/${row.slug}`,subtitle:[row.released?.slice(0,4),row.rating ? `★ ${row.rating}` : ""].filter(Boolean).join(" · ")}));
    },
    igdb: async (query, category, settings) => {
      const text = igdbSearchText(query);
      if (!text) return [];
      const data = await igdbRequest(`fields id,name,slug,summary,first_release_date,cover.url,rating,rating_count,genres.name,platforms.name,url; search "${text}"; where category = 0; limit 15;`, settings);
      return (Array.isArray(data) ? data : []).map(row => result("igdb", category, row.id, row.name, {
        year: igdbYear(row.first_release_date), image: igdbImage(row.cover?.url, "t_cover_big"), description: row.summary || "",
        rating: Number(row.rating) ? Number((row.rating / 20).toFixed(1)) : 0, url: row.url || (row.slug ? `https://www.igdb.com/games/${row.slug}` : ""),
        subtitle: [igdbYear(row.first_release_date), (row.genres || []).slice(0, 2).map(entry => entry.name).filter(Boolean).join(", "), (row.platforms || []).slice(0, 2).map(entry => entry.name).filter(Boolean).join(", ")].filter(Boolean).join(" · ")
      }));
    },
  };
  // ---- Custom JSON API sources ----
  const pickPath = (object, path) => {
    if (!path) return undefined;
    return String(path).replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean).reduce((value, key) => value == null ? undefined : value[key], object);
  };
  const pickText = (object, path) => {
    const value = pickPath(object, path);
    if (Array.isArray(value)) return value.map(entry => typeof entry === "object" ? entry?.name || entry?.title || entry?.label || "" : entry).filter(Boolean).join(", ");
    if (value && typeof value === "object") return value.name || value.title || value.url || "";
    return value == null ? "" : String(value);
  };
  const pickList = (object, path) => {
    const value = pickPath(object, path);
    if (Array.isArray(value)) return value.map(entry => typeof entry === "object" ? entry?.name || entry?.title || entry?.label || "" : String(entry)).filter(Boolean);
    return value ? String(value).split(/,\s*/).filter(Boolean) : [];
  };
  const fillTemplate = (template, values) => String(template || "").replace(/\{(query|id|apikey)\}/g, (_, key) => key === "apikey" ? encodeURIComponent(values.apikey || "") : encodeURIComponent(values[key] ?? ""));
  const safeHttp = url => { try { const parsed = new URL(url); return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : ""; } catch { return ""; } };
  function customRequest(config, url, settings) {
    const safe = safeHttp(url);
    if (!safe) throw new Error("The custom source URL must start with http:// or https://.");
    const headers = {};
    if (config.apiKey && config.apiKeyHeader) headers[config.apiKeyHeader] = config.apiKey;
    return requestJson(safe, { ...settings, headers });
  }
  const mapCustomResult = (config, row, category, index) => {
    const map = config.map || {};
    const id = pickText(row, map.id) || pickText(row, map.title) || String(index);
    const image = pickText(row, map.image) || (config.imageTemplate ? config.imageTemplate.replace(/\{id\}/g, encodeURIComponent(id)) : "");
    return result(`custom:${config.id}`, category, id, pickText(row, map.title), { year: pickText(row, map.year).slice(0, 4), image, description: pickText(row, map.description), rating: Number(pickText(row, map.rating)) || 0, url: pickText(row, map.url), subtitle: pickText(row, map.subtitle) || pickText(row, map.year).slice(0, 4) });
  };
  async function searchCustom(config, query, category, settings) {
    const url = fillTemplate(config.searchUrl, { query, apikey: config.apiKey });
    const data = await customRequest(config, url, settings);
    const rows = config.resultsPath ? pickPath(data, config.resultsPath) : data;
    return (Array.isArray(rows) ? rows : []).slice(0, 25).map((row, index) => mapCustomResult(config, row, category, index)).filter(row => row.title);
  }
  // Used by the "Test" button in the custom source editor.
  async function testCustomSource(config, query = "zelda", settings = {}) {
    const results = await searchCustom(config, query, "game", settings);
    return results.slice(0, 5);
  }
  async function loadCustomDetails(config, item, settings) {
    if (!config.detailUrl) return null;
    const data = await customRequest(config, fillTemplate(config.detailUrl, { id: item.providerId, query: item.title, apikey: config.apiKey }), settings);
    const root = config.detailRoot ? pickPath(data, config.detailRoot) : data;
    return { root, pickText, pickList };
  }
  const searcherFor = source => searchers[source.key] || (source.custom ? (query, category, settings) => searchCustom(source.config, query, category, settings) : null);
  let howLongToBeatToken = null;
  let howLongToBeatTokenRequest = null;
  let howLongToBeatBlockedUntil = 0;
  let howLongToBeatBlockedError = null;
  async function runSourceSearchRaw(source, query, category, settings) {
    if (source.key === "howlongtobeat" && Date.now() < howLongToBeatBlockedUntil) {
      throw Object.assign(new Error(howLongToBeatBlockedError?.message || "HowLongToBeat temporarily denied search requests."), { status: howLongToBeatBlockedError?.status || 403 });
    }
    try {
      return await searcherFor(source)(query, category, settings);
    } catch (error) {
      const status = Number(error?.status) || Number(/\b(\d{3})\b/.exec(error?.message || "")?.[1]);
      if (source.key === "howlongtobeat" && status === 403) {
        // Avoid repeatedly calling a provider endpoint while it is denying the
        // mobile client. A fresh user search can retry after this short window.
        howLongToBeatBlockedUntil = Date.now() + 60 * 1000;
        howLongToBeatBlockedError = error;
      }
      throw error;
    }
  }
  // Source health: a source that fails several times in a row is paused for a while (growing up to 15 minutes), so one dead or blocked
  // catalog stops slowing every search. An empty result is not a failure. Testing a source from its settings page bypasses the pause.
  const sourceHealth = new Map();
  const HEALTH_FAILS = 3, HEALTH_BASE_MS = 120000, HEALTH_MAX_MS = 15 * 60000;
  async function runSourceSearch(source, query, category, settings) {
    const held = sourceHealth.get(source.key);
    if (!settings?.bypassSourceHealth && held && held.fails >= HEALTH_FAILS && Date.now() < held.until) {
      throw new Error(`${source.name || source.key} is paused after repeated failures; it retries in ${Math.ceil((held.until - Date.now()) / 1000)}s.`);
    }
    try {
      const results = await runSourceSearchRaw(source, query, category, settings);
      sourceHealth.set(source.key, { fails: 0, until: 0, lastOk: Date.now(), lastError: "" });
      return results;
    } catch (error) {
      // A user changing screens or queries is not a provider failure. Counting
      // cancellations here could pause a healthy source after three quick
      // navigation changes.
      if (error?.name === "AbortError") throw error;
      const fails = (held?.fails || 0) + 1;
      sourceHealth.set(source.key, { fails, until: fails >= HEALTH_FAILS ? Date.now() + Math.min(HEALTH_MAX_MS, HEALTH_BASE_MS * 2 ** (fails - HEALTH_FAILS)) : 0, lastOk: held?.lastOk || 0, lastError: String(error?.message || error) });
      throw error;
    }
  }
  const sourceHealthOf = key => { const row = sourceHealth.get(key); return row ? { ...row, paused: row.fails >= HEALTH_FAILS && Date.now() < row.until } : { fails: 0, until: 0, lastOk: 0, lastError: "", paused: false }; };
  async function collectProviderJobs(jobs, { timeoutMs = 10000, graceMs = 1200 } = {}) {
    const results = [], errors = [];
    let completed = 0, resolveFirstResult;
    const firstResult = new Promise(resolve => { resolveFirstResult = resolve; });
    const running = jobs.map(async job => {
      try {
        const value = await job.run();
        if (Array.isArray(value)) results.push(...value);
        if (value?.length) resolveFirstResult();
      } catch (error) {
        errors.push(`${job.name}: ${error?.message || String(error)}`);
      } finally { completed++; }
    });
    const allDone = Promise.all(running);
    let deadline;
    const timedOut = new Promise(resolve => { deadline = setTimeout(resolve, timeoutMs); });
    const collectAfterFirst = firstResult.then(() => new Promise(resolve => {
      const grace = setTimeout(resolve, graceMs);
      allDone.then(() => { clearTimeout(grace); resolve(); });
    }));
    await Promise.race([allDone, collectAfterFirst, timedOut]);
    clearTimeout(deadline);
    return { results, errors, pending: Math.max(0, jobs.length - completed) };
  }
  function howLongToBeatPayload(query, token) {
    const payload = { searchType:"games", searchTerms:String(query).trim().split(/\s+/).filter(Boolean), searchPage:1, size:15, searchOptions:{ games:{userId:0,platform:"",sortCategory:"popular",rangeCategory:"main",rangeTime:{min:null,max:null},gameplay:{perspective:"",flow:"",genre:"",difficulty:""},rangeYear:{min:"",max:""},modifier:""},users:{sortCategory:"postcount"},lists:{sortCategory:"follows"},filter:"",sort:0,randomizer:0 }, useCache:true };
    if (token.hpKey && token.hpVal != null) payload[token.hpKey] = token.hpVal;
    return payload;
  }
  function howLongToBeatHeaders(base, token) {
    const headers = { Accept:"application/json", "Content-Type":"application/json", Origin:base, Referer:`${base}/`, "x-auth-token":token.token };
    if (token.hpKey && token.hpVal != null) { headers["x-hp-key"] = token.hpKey; headers["x-hp-val"] = token.hpVal; }
    return headers;
  }
  // Session from the in-app popup the user completed (cookies + that WebView's own User-Agent).
  async function howLongToBeatSessionHeaders() {
    try {
      const session = await capacitor?.Plugins?.ProviderConsent?.getHowLongToBeatSession?.();
      const headers = {};
      if (session?.cookie) headers.Cookie = session.cookie;
      if (session?.userAgent) headers["User-Agent"] = session.userAgent;
      return headers;
    } catch { return {}; }
  }
  async function fetchHowLongToBeatToken(base, refresh = false) {
    if (!refresh && howLongToBeatToken && Date.now() - howLongToBeatToken.fetchedAt < 10 * 60 * 1000) return howLongToBeatToken;
    if (howLongToBeatTokenRequest) return howLongToBeatTokenRequest;
    howLongToBeatTokenRequest = (async () => {
      const token = await requestHowLongToBeatJson(`${base}/api/search/site/init?t=${Date.now()}`, { noCache:true, headers:{ Accept:"application/json", Referer:`${base}/`, ...(await howLongToBeatSessionHeaders()) } });
      if (!token?.token) throw new Error("HowLongToBeat session unavailable.");
      howLongToBeatToken = { ...token, fetchedAt:Date.now() };
      return howLongToBeatToken;
    })();
    try { return await howLongToBeatTokenRequest; }
    finally { howLongToBeatTokenRequest = null; }
  }
  async function search(query, category, settings = {}) {
    if (!String(query || "").trim()) return [];
    const sources = metadata.available(category, settings).filter(source => typeof searcherFor(source) === "function");
    if (!sources.length) throw new Error(`No enabled metadata sources are available for ${category}.`);
    const hasHowLongToBeat = sources.some(source => source.key === "howlongtobeat") && Date.now() >= howLongToBeatBlockedUntil;
    // Native HTTP uses a 15s connect + 20s read timeout. Give every source the
    // same full window so slower networks don't turn a healthy fetch into an error.
    // HowLongToBeat needs extra time after the first result to join combined searches.
    const searchWait = { timeoutMs: nativeApp ? 35000 : 25000, graceMs: hasHowLongToBeat ? 9000 : 1200 };
    const { results, errors, pending } = await collectProviderJobs(sources.map(source => ({
      name: source.name || source.key,
      run: () => runSourceSearch(source, query.trim(), category, settings)
    })), searchWait);
    if (pending) errors.push(`${pending} source(s) still responding.`);
    const unique = new Map();
    for (const item of results) if (item?.title) unique.set(`${item.source}:${item.providerId || item.title.toLowerCase()}`, item);
    if (!unique.size && errors.length) throw new Error(errors.join("; "));
    // Exact title first, then titles that start with the query, then the rest in source order (sort is stable).
    const clean = text => String(text || "").toLowerCase().replace(/[™®©]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const wanted = clean(query), rank = item => { const title = clean(item.title); return title === wanted ? 0 : title.startsWith(wanted + " ") || title.startsWith(wanted) ? 1 : 2; };
    const output = [...unique.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 36);
    await withSteamPortraits(output, settings);
    output.warnings = errors;
    return output;
  }
  async function searchSource(query, category, settings = {}, sourceKey) {
    if (!String(query || "").trim()) return [];
    const source = metadata.available(category, settings).find(entry => entry.key === sourceKey);
    if (!source) throw new Error("Enable this metadata source in Settings → Metadata Sources first.");
    const searcher = searcherFor(source);
    if (typeof searcher !== "function") throw new Error("This metadata source does not support search.");
    // RAWG can take longer on mobile networks than the other providers. Its
    // Android HTTP bridge allows a 15s connect + 20s read window, so don't
    // mark a healthy request as failed after only the old 10s UI deadline.
    const sourceTimeout = nativeApp ? 35000 : 25000;
    const { results, errors, pending } = await collectProviderJobs([{ name: source.name || source.key, run: () => runSourceSearch(source, query.trim(), category, settings) }], { timeoutMs: sourceTimeout, graceMs: 0 });
    if (pending) throw new Error(errors[0] || `${source.name || source.key} did not respond in time.`);
    if (!results.length && errors.length) throw new Error(errors.join("; "));
    const unique = new Map();
    for (const item of results) if (item?.title) unique.set(`${item.source}:${item.providerId || item.title.toLowerCase()}`, item);
    const found = [...unique.values()].slice(0, 36);
    await withSteamPortraits(found, settings);
    return found;
  }
  // Suggestions for the empty Discover page: popular / new / upcoming lists from the enabled sources.
  // Steam's search and featured lists only carry wide headers. Swap in the portrait capsule where the store has one,
  // and keep the wide picture as the fallback.
  async function withSteamPortraits(rows, settings) {
    const wanted = rows.filter(row => row.source === "steamdb" && /^app:\d+$/.test(row.providerId) && !row.fallbackImage);
    if (!wanted.length) return true;
    const input = encode(JSON.stringify({ ids: wanted.map(row => ({ appid: Number(row.providerId.slice(4)) })), context: { language: "english", country_code: "US" }, data_request: { include_assets: true } }));
    let timer;
    try {
      const data = await Promise.race([requestJson(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${input}`, settings), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 8000); })]);
      const assets = new Map((data?.response?.store_items || []).map(item => [`app:${item.appid}`, item.assets]));
      wanted.forEach(row => {
        const found = assets.get(row.providerId), file = found?.library_capsule_2x || found?.library_capsule;
        if (!file || !found.asset_url_format) return;
        row.fallbackImage = row.image;
        row.image = `https://shared.akamai.steamstatic.com/store_item_assets/${found.asset_url_format.replace("${FILENAME}", file)}`;
      });
      return true;
    } catch (_) { return false; /* the wide pictures stay */ }
    finally { clearTimeout(timer); }
  }
  // FreeToGame only has wide thumbnails. Many of its games are also on Steam, so borrow the portrait capsule by title.
  // The title has to match exactly, or differ only by a "Prefix:" or ":Subtitle" on Steam's top result.
  const titleKey = value => String(value || "").toLowerCase().replace(/[^\p{L}\p{N}:]+/gu, "");
  function steamMatch(title, items = []) {
    const want = titleKey(title), top = titleKey(items[0]?.name);
    return items.find(item => titleKey(item.name) === want) || (top.startsWith(`${want}:`) || top.endsWith(`:${want}`) ? items[0] : null);
  }
  async function withSteamArtByTitle(rows, settings) {
    const matches = await Promise.all(rows.map(async row => {
      let timer;
      try {
        // Not queued with the other Steam requests: twelve lookups spaced a second apart would hold up every shelf.
        const data = await Promise.race([wireRequest(`https://store.steampowered.com/api/storesearch/?l=english&cc=us&term=${encode(row.title)}`, settings, "json"), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 6000); })]);
        const match = steamMatch(row.title, data?.items);
        return match ? { row, art: { source: "steamdb", providerId: `app:${match.id}`, image: "" } } : null;
      } catch (_) { return null; }
      finally { clearTimeout(timer); }
    }));
    const found = matches.filter(Boolean);
    await withSteamPortraits(found.map(match => match.art), settings);
    found.forEach(({ row, art }) => { if (art.image) { row.fallbackImage = row.image; row.image = art.image; } });
  }
  async function trending(category, settings = {}, sourceKey = "") {
    const enabled = new Set(metadata.available(category, settings).map(source => source.key));
    const want = key => enabled.has(key) && (!sourceKey || sourceKey === key);
    const year = new Date().getFullYear(), today = new Date().toISOString().slice(0, 10);
    const jobs = [], artErrors = [];
    if (want("steamdb")) jobs.push(async () => {
      const data = await requestJson("https://store.steampowered.com/api/featuredcategories?cc=us&l=english", settings);
      const money = row => `${row.currency === "USD" ? "$" : ""}${(row.final_price / 100).toFixed(2)}${row.currency && row.currency !== "USD" ? ` ${row.currency}` : ""}`;
      const pick = (title, list, upcoming = false) => ({ source: "steamdb", title, items: (list?.items || []).filter(row => row.type === 0 || row.type === undefined).slice(0, 12).map(row => result("steamdb", category, `app:${row.id}`, row.name, { image: row.header_image || row.small_capsule_image, url: `https://steamdb.info/app/${row.id}/`, subtitle: row.discounted ? `-${row.discount_percent}% · ${money(row)}` : row.final_price ? money(row) : upcoming ? "Coming soon" : "Free" })) });
      const shelves = [pick("Top sellers on Steam", data.top_sellers), pick("New on Steam", data.new_releases), pick("On sale", data.specials), pick("Coming soon", data.coming_soon, true)];
      // Fetched with the shelves, so a slow source elsewhere cannot leave Steam on its wide pictures.
      if (!await withSteamPortraits(shelves.flatMap(shelf => shelf.items), settings)) artErrors.push("Steam portrait art did not load.");
      return shelves;
    });
    if (want("howlongtobeat")) jobs.push(async () => {
      // HowLongToBeat's home page embeds its "Popular Games" and "Latest on Xbox Game Pass" lists as page data.
      const base = "https://howlongtobeat.com";
      const html = await requestHowLongToBeatText(`${base}/`, { ...settings, headers: { Accept: "text/html", Referer: `${base}/`, ...(await howLongToBeatSessionHeaders()) } });
      const raw = /__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ""))?.[1];
      const props = raw ? JSON.parse(raw)?.props?.pageProps || {} : {};
      const hours = value => value ? `${Math.round(value / 360) / 10}h main` : "";
      const map = (rows, extra = () => "") => (Array.isArray(rows) ? rows : []).filter(row => row.game_id && row.game_name).slice(0, 12).map(row => result("howlongtobeat", category, row.game_id, row.game_name, {
        year: String(row.release_world || "").slice(0, 4), image: row.game_image ? `${base}/games/${row.game_image}` : "", url: `${base}/game/${row.game_id}`,
        rating: Number(row.review_score) ? Number(row.review_score) / 10 : 0, subtitle: [extra(row), hours(row.comp_main)].filter(Boolean).join(" · ")
      }));
      return [
        { source: "howlongtobeat", title: "Popular on HowLongToBeat", items: map(props.indexStats?.data?.popularGames, row => row.profile_platform) },
        { source: "howlongtobeat", title: "Latest on Xbox Game Pass", items: map(props.gamepassData, row => row.xbox_genre) }
      ];
    });
    if (want("freetogame")) jobs.push(async () => {
      const data = await requestJson("https://www.freetogame.com/api/games?sort-by=popularity", settings);
      const items = (Array.isArray(data) ? data : []).slice(0, 12).map(row => result("freetogame", category, row.id, row.title, { year: row.release_date?.slice(0, 4), image: row.thumbnail, description: row.short_description, url: row.game_url, subtitle: [row.genre, row.platform].filter(Boolean).join(" · ") }));
      await withSteamArtByTitle(items, settings);
      return [{ source: "freetogame", title: "Popular free-to-play", items }];
    });
    metadata.available(category, settings).filter(source => source.custom && source.config.suggestionsUrl && (!sourceKey || sourceKey === source.key)).forEach(source => jobs.push(async () => {
      const config = source.config;
      const data = await customRequest(config, fillTemplate(config.suggestionsUrl, { apikey: config.apiKey }), settings);
      const rows = config.suggestionsPath || config.resultsPath ? pickPath(data, config.suggestionsPath || config.resultsPath) : data;
      return [{ source: source.key, title: `${source.name}`, items: (Array.isArray(rows) ? rows : []).slice(0, 12).map((row, index) => mapCustomResult(config, row, category, index)).filter(row => row.title) }];
    }));
    const rawgKey = settings.apiKeys?.rawg?.trim();
    if (want("rawg") && rawgKey) jobs.push(async () => {
      const list = async (query) => (await requestJson(`https://api.rawg.io/api/games?key=${encode(rawgKey)}&page_size=12&${query}`, settings)).results || [];
      const map = rows => rows.map(row => result("rawg", category, row.id, row.name, { year: row.released?.slice(0, 4), image: row.background_image, description: row.rating ? `RAWG rating ${row.rating}/5` : "", rating: row.rating, url: `https://rawg.io/games/${row.slug}`, subtitle: [row.released?.slice(0, 4), row.rating ? `★ ${row.rating}` : "", row.genres?.[0]?.name].filter(Boolean).join(" · ") }));
      const [hot, best, upcoming] = await Promise.all([list(`ordering=-added&dates=${year - 1}-01-01,${year}-12-31`), list(`ordering=-metacritic&metacritic=80,100&dates=${year - 2}-01-01,${year}-12-31`), list(`ordering=-added&dates=${today},${year + 1}-12-31`)]);
      return [{ source: "rawg", title: "Trending on RAWG", items: map(hot) }, { source: "rawg", title: "Critically acclaimed", items: map(best) }, { source: "rawg", title: "Upcoming", items: map(upcoming) }];
    });
    if (want("igdb") && settings.apiKeys?.igdb?.trim() && settings.sourceOptions?.igdb?.clientId?.trim()) jobs.push(async () => {
      const rows = await igdbRequest("fields id,name,slug,first_release_date,cover.url,rating,rating_count,genres.name,url; where category = 0 & rating > 75 & rating_count > 100; sort follows desc; limit 12;", settings);
      const items = (Array.isArray(rows) ? rows : []).map(row => result("igdb", category, row.id, row.name, {
        year: igdbYear(row.first_release_date), image: igdbImage(row.cover?.url, "t_cover_big"), rating: Number(row.rating) ? Number((row.rating / 20).toFixed(1)) : 0,
        url: row.url || (row.slug ? `https://www.igdb.com/games/${row.slug}` : ""), subtitle: [igdbYear(row.first_release_date), (row.genres || []).slice(0, 2).map(entry => entry.name).filter(Boolean).join(", ")].filter(Boolean).join(" · ")
      }));
      return [{ source: "igdb", title: "Popular on IGDB", items }];
    });
    const { results: collected, errors, pending } = await collectProviderJobs(jobs.map((run, index) => ({ name: `Suggestion source ${index + 1}`, run })), { timeoutMs: 20000, graceMs: 15000 });
    const sections = collected.filter(section => section.items.length);
    if (!sections.length && (errors.length || pending)) throw new Error(errors[0] || "Suggestion sources are taking too long. Try a search above.");
    sections.warnings = [...errors, ...artErrors, ...(pending ? [`${pending} source(s) still responding.`] : [])];
    return sections;
  }
  function clearSourceCooldown(sourceKey) {
    if (sourceKey !== "howlongtobeat") return;
    howLongToBeatBlockedUntil = 0;
    howLongToBeatBlockedError = null;
  }
  window.SplitAppDiscovery = Object.freeze({ search, searchSource, trending, testCustomSource, loadCustomDetails, requestJson, requestText, requestHowLongToBeatJson, requestHowLongToBeatText, igdbRequest, igdbImage, igdbYear, encode, result, textFromHtml, clearSourceCooldown });
})();
