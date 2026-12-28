const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "frontend");
const WORKSPACE_FRONTEND_PREFIX = "/z/SavePoint/frontend/";
const START_PORT = Number(process.env.PORT) || 3000;
let currentPort = START_PORT;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

// Only pages served by this server may read its answers; other sites open in the same browser may not.
function allowedOrigin(origin) {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) && Number(parsed.port || 80) === currentPort ? parsed.origin : "";
  } catch { return ""; }
}

// setHeader values set per request (below) are merged into every response.
function corsHeaders() {
  return { "Cache-Control": "no-store", Vary: "Origin" };
}

function staticHeaders(contentType) {
  return {
    "Cache-Control": process.env.NODE_ENV === "production"
      ? "public, max-age=31536000, immutable"
      : "no-cache",
    "Content-Type": contentType
  };
}

function send(res, statusCode, headers, body) {
  res.writeHead(statusCode, headers);
  res.end(body);
}

function sendJson(res, statusCode, payload) {
  send(res, statusCode, { ...corsHeaders(), "Content-Type": "application/json; charset=utf-8" }, JSON.stringify(payload));
}

function safeJoin(base, target) {
  const resolved = path.resolve(base, `.${target}`);
  const relative = path.relative(path.resolve(base), resolved);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) ? null : resolved;
}

const ALLOWED_SOURCE_HOSTS = new Set(['store.steampowered.com', 'api.steampowered.com', 'howlongtobeat.com', 'www.freetogame.com', 'api.rawg.io', 'api.igdb.com']);

async function proxyRequest(targetUrl, req, res) {
  let target;
  try { target = new URL(targetUrl); } catch { sendJson(res, 400, { error: "Invalid source URL" }); return; }
  if (target.protocol !== "https:" || (target.port && target.port !== "443") || target.hash || target.username || target.password || !ALLOWED_SOURCE_HOSTS.has(target.hostname)) {
    sendJson(res, 403, { error: "This app cannot proxy that metadata source" }); return;
  }
  const isHowLongToBeat = target.hostname === "howlongtobeat.com";
  const isHowLongToBeatSearch = isHowLongToBeat && target.pathname === "/api/search/site";
  const isIgdbQuery = target.hostname === "api.igdb.com" && target.pathname === "/v4/games";
  if (req.method !== "GET" && !(req.method === "POST" && (isHowLongToBeatSearch || isIgdbQuery))) {
    sendJson(res, 405, { error: "Unsupported metadata proxy method" }); return;
  }
  let body;
  if (req.method === "POST") {
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 1024 * 1024) { sendJson(res, 413, { error: "Metadata request body too large" }); return; } chunks.push(chunk); }
    body = Buffer.concat(chunks);
  }
  const userAgent = isHowLongToBeat || target.hostname === "www.freetogame.com" ? (req.headers["user-agent"] || "Mozilla/5.0") : "SavePoint/1.0 metadata client";
  const headers = { Accept: req.headers.accept || "application/json,text/plain,*/*", "User-Agent": userAgent };
  for (const name of ["content-type", "origin", "referer", "authorization", "client-id", "x-auth-token", "x-hp-key", "x-hp-val"]) if (req.headers[name]) headers[name] = req.headers[name];
  // Per-source user agent and cookies chosen in Settings → Metadata Sources (browsers cannot set these themselves).
  if (req.headers["x-source-user-agent"]) headers["User-Agent"] = String(req.headers["x-source-user-agent"]).slice(0, 400);
  if (req.headers["x-source-cookie"]) headers.Cookie = String(req.headers["x-source-cookie"]).slice(0, 4000);
  if (isHowLongToBeat) { headers.origin = "https://howlongtobeat.com"; headers.referer = "https://howlongtobeat.com/"; }
  const upstream = await fetch(target, { method: req.method, headers, body, redirect: "error" });
  const contentType = upstream.headers.get("content-type") || "application/octet-stream";
  send(res, upstream.status, { ...corsHeaders(), "Content-Type": contentType }, Buffer.from(await upstream.arrayBuffer()));
}

const server = http.createServer(async (req, res) => {
  const origin = allowedOrigin(req.headers.origin);
  // A request from another site is refused outright, so it cannot even make the proxy fetch something.
  if (req.headers.origin && !origin) { sendJson(res, 403, { error: "Forbidden" }); return; }
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Accept, Authorization, Client-ID, Content-Type, X-Auth-Token, X-HP-Key, X-HP-Val, X-Source-Cookie, X-Source-User-Agent");
  }
  if (req.method === "OPTIONS") {
    send(res, 204, corsHeaders(), "");
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);

  if (url.pathname === "/proxy") {
    const target = url.searchParams.get("url");
    if (!target) {
      sendJson(res, 400, { error: "Missing url parameter" });
      return;
    }
    try {
      await proxyRequest(target, req, res);
    } catch (err) {
      sendJson(res, 502, { error: "Proxy request failed", details: err.message });
    }
    return;
  }

  let pathname = url.pathname;
  if (pathname === "/") pathname = "/index.html";
  // Match the workspace URL used when opening ScreenMark beside SavePoint.
  // Relative asset and worker URLs then resolve under this same prefix.
  if (pathname.startsWith(WORKSPACE_FRONTEND_PREFIX)) {
    pathname = `/${pathname.slice(WORKSPACE_FRONTEND_PREFIX.length)}`;
  }

  const filePath = safeJoin(ROOT, pathname);
  if (!filePath) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  if (stat.isDirectory()) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const headers = staticHeaders(MIME_TYPES[ext] || "application/octet-stream");
  fs.createReadStream(filePath).pipe(res.writeHead(200, headers));
});

function startServer(port) {
  server.listen(port, "127.0.0.1");
}

server.on("listening", () => {
  const address = server.address();
  const port = address && typeof address === "object" ? address.port : currentPort;
  console.log(`SavePoint server listening on http://127.0.0.1:${port}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE" && currentPort < START_PORT + 20) {
    currentPort += 1;
    startServer(currentPort);
    return;
  }
  throw err;
});

startServer(currentPort);
