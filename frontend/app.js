(() => {
  "use strict";

  const config = window.APP_CONFIG;
  // Keep the WebView origin's IndexedDB outside best-effort cache eviction
  // where Android/Chromium supports persistent storage. A portable backup is
  // still the recovery path if the app is uninstalled or storage is cleared.
  let storagePersistence = "checking";
  const storagePersistenceReady = Promise.resolve(window.SplitAppIDB?.persistStorage?.()).then(value => { storagePersistence = value ? "granted" : "not granted"; }).catch(() => { storagePersistence = "unavailable"; });
  const nativeAndroid = Boolean(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.getPlatform?.() === "android");
  const dashboardPageSize = nativeAndroid ? 8 : 12;
  // Android resizes the WebView when its soft keyboard opens. Track the closed
  // viewport so sticky actions can yield space to the focused form field.
  let keyboardBaselineHeight = window.visualViewport?.height || window.innerHeight;
  let viewportOrientation = window.screen?.orientation?.type || (window.innerWidth > window.innerHeight ? "landscape" : "portrait");
  let keyboardStateTimer = 0;
  const syncSoftKeyboardState = () => {
    clearTimeout(keyboardStateTimer);
    keyboardStateTimer = setTimeout(() => {
      const viewportHeight = window.visualViewport?.height || window.innerHeight;
      const orientation = window.screen?.orientation?.type || (window.innerWidth > window.innerHeight ? "landscape" : "portrait");
      if (orientation !== viewportOrientation) {
        viewportOrientation = orientation;
        keyboardBaselineHeight = viewportHeight;
        document.body.classList.remove("soft-keyboard-open");
        return;
      }
      const keyboardOpen = keyboardBaselineHeight - viewportHeight > Math.max(120, keyboardBaselineHeight * 0.18);
      document.body.classList.toggle("soft-keyboard-open", keyboardOpen);
      if (!keyboardOpen) keyboardBaselineHeight = viewportHeight;
    }, 80);
  };
  window.visualViewport?.addEventListener("resize", syncSoftKeyboardState, { passive: true });
  window.addEventListener("resize", syncSoftKeyboardState, { passive: true });
  const titles = { thumbnails: "Thumbnails", steam: "Steam", games: "Games", profile: "Profile", favorites: "Favorites", "profile-cover": "Edit profile", dashboard: "My games", library: "My games", discover: "Explore", explore: "Explore", mix: "Mix fetch", setup: "Quick setup", achievements: "Achievements", details: "Details", add: "Add Game", "import-preview": "Import List", export: "Export", sync: "Metadata Sync", statistics: "Statistics", settings: "Settings" };
  // Three tabs, like ScreenMark: Games (ongoing + upcoming), Explore (search and browse sources), Profile.
  const navItems = [
    { key: "games", label: "Games", icon: "gamepad-2", locked: true },
    { key: "discover", label: "Explore", icon: "compass" },
    { key: "profile", label: "Profile", icon: "user-round", locked: true }
  ];
  const steamNavItem = { key: "steam", label: "Steam", icon: "badge-percent" };
  // Which tab a page belongs to (details follow the page they were opened from).
  const navKeyFor = () => page === "games" ? "games"
    : page === "steam" || (page === "details" && detailReturnPage.startsWith("steam")) ? "steam"
    : page === "discover" || page === "mix" || page === "explore" ? "discover"
    : page === "details" ? (detailReturnPage === "games" ? "games" : detailReturnPage.startsWith("discover") ? "discover" : "profile")
    : "profile";
  const navKeys = navItems.map(item => item.key);
  const prefsDefaults = {
    splashStyle: "a", splashSize: 100, splashName: null,
    theme: "system", textSize: "normal", dateFormat: "auto", iconStyle: "inline", imageStorage: "all", artworkFormat: "both", artworkMaxEdge: 500, libraryMemory: "auto", detailCacheMode: "javascript", favoritesOnly: false, reduceMotion: false, animationSpeed: "normal", animationCustom: 100, animationEasing: "smooth", tabAnimation: "slide", pageTransition: "rise", cardEntrance: "none", animationStagger: false, sheetAnimation: "slide", pressEffect: "shrink", hoverLift: false, navBounce: true, progressAnimation: true, skeletonShimmer: true, font: "system", mainColor: "#6355f8", categoryColors: {},
    showSteamTab: false, showSidebar: true, showScrollbars: false, bloomEffect: false, bottomBarStyle: "icon-color", bottomBarCorners: "sharp", bottomBarLabels: "icons-only", bottomBarBackground: "solid", bottomBarTransparency: 100, bottomBarLayout: "spread", navIcons: { games: "gamepad-2", discover: "compass", steam: "badge-percent", profile: "user-round" },
    navLayoutVersion: 4, navBar: { order: ["games", "discover", "profile"], visible: { games: true, discover: true, profile: true } },
    metadataSourceOrder: ["howlongtobeat", "steamdb", "igdb", "rawg", "freetogame"], customSources: [],
    dashboardView: "list", dashboardDefaultCategory: "remember", dashboardDefaultPlatform: "all", dashboardPlatformFilter: "all", cardCorners: "rounded", dashboardDensity: "comfortable", dashboardGroupBy: "status", dashboardSort: "alphabetical-asc", dashboardStatusFilter: "all", dashboardRowActions: "menu", oneHandedMode: "off", tabletTwoColumn: true, showThumbnails: true, showRatings: true, showProgress: true, ratingFormat: "5-stars",
    automaticCompletion: "automatic", defaultStatus: "", progressIncrement: 1, humanReadableStats: false, currencyDisplay: "USD", usdToInrRate: 94.8,
    backupSchedule: "daily", backupRetention: 10, backupBeforeDestructive: true, pauseSyncInBackground: true, backupIncludeRatings: true, folderSyncDelay: 5, restorePreview: true,
    metadataMode: "online", metadataSources: { freetogame: true, steamdb: true, howlongtobeat: true, rawg: false, igdb: false }, metadataRefreshInterval: "weekly", metadataRetryLimit: 3, syncScope: "needed", syncRetries: 1, syncRetryDelay: 3, syncAutoRetry: true, syncTimeout: 20, syncRequestDelay: 0, syncMaxSources: 0, offlineFallback: "cached", metadataSyncFrequency: "immediate", metadataWorkers: 5, thumbnailCleanup: "weekly", metadataThumbnails: true, thumbnailSize: "medium", thumbnailQuality: "balanced",
    imageCacheMaxEntries: 0, storageWarningLimitMb: 500, backupStorageLimitMb: 1000, backgroundBackups: false,
    apiKeys: {}, sourceOptions: {},
    profileCoverSource: "all", profileCoverMode: "random", profileCoverInterval: "visit", profileAvatarSource: "custom", profileAvatarMode: "random", profileAvatarInterval: "visit", profileAvatarPinned: "", profileCoverPinned: "", profileAvatarPinnedImage: "", profileCoverPinnedImage: ""
  };
  const themePalettes = {
    light: { mode:"light", background:"#f8fafc", shell:"#f8fafc", surface:"#ffffff", surface2:"#f1f5f9", line:"rgba(15,23,42,.10)", text:"#0f172a", muted:"#64748b" },
    dark: { mode:"dark", background:"#030712", shell:"#0b0f19", surface:"#161c2d", surface2:"#111827", line:"rgba(255,255,255,.09)", text:"#f8fafc", muted:"#94a3b8" },
    grey: { mode:"dark", background:"#0b0f19", shell:"#111827", surface:"#1f2937", surface2:"#283548", line:"rgba(255,255,255,.10)", text:"#f9fafb", muted:"#9ca3af" },
    amoled: { mode:"dark", background:"#000000", shell:"#000000", surface:"#101010", surface2:"#1a1a1a", line:"rgba(255,255,255,.12)", text:"#f8fafc", muted:"#a1a1aa" },
    flashbang: { mode:"light", background:"#f8fafc", shell:"#f8fafc", surface:"#ffffff", surface2:"#f1f5f9", line:"rgba(15,23,42,.14)", text:"#0f172a", muted:"#475569" },
    "material-you": { mode:"dark", background:"#080a12", shell:"#10131d", surface:"#1a1e2b", surface2:"#252a3a", line:"rgba(255,255,255,.10)", text:"#f8fafc", muted:"#a3a8bb" },
    ocean: { mode:"dark", background:"#04111c", shell:"#081b2b", surface:"#10283a", surface2:"#18364b", line:"rgba(186,230,253,.12)", text:"#e0f2fe", muted:"#93b4c8" },
    forest: { mode:"dark", background:"#091710", shell:"#10221b", surface:"#173126", surface2:"#203e31", line:"rgba(187,247,208,.12)", text:"#ecfdf5", muted:"#9eb8a9" },
    sunset: { mode:"dark", background:"#180d0b", shell:"#261714", surface:"#38221d", surface2:"#482d25", line:"rgba(255,237,213,.13)", text:"#fff7ed", muted:"#c9a99a" },
    rose: { mode:"dark", background:"#170d15", shell:"#251722", surface:"#382333", surface2:"#482b40", line:"rgba(255,228,230,.12)", text:"#fff1f2", muted:"#c9a3b6" },
    lavender: { mode:"dark", background:"#120f20", shell:"#211d35", surface:"#302949", surface2:"#3d355b", line:"rgba(237,233,254,.13)", text:"#f5f3ff", muted:"#b4a8d4" },
    nord: { mode:"dark", background:"#151b25", shell:"#242d3b", surface:"#303b4b", surface2:"#3b485a", line:"rgba(236,239,244,.12)", text:"#eceff4", muted:"#aab6c5" },
    sand: { mode:"light", background:"#f7f0e3", shell:"#faf4e8", surface:"#fffaf0", surface2:"#f0e7d7", line:"rgba(68,54,38,.14)", text:"#29231d", muted:"#756858" },
    mint: { mode:"light", background:"#e8f6ef", shell:"#effaf5", surface:"#fafffc", surface2:"#e2f2eb", line:"rgba(18,53,45,.13)", text:"#12352d", muted:"#5d7d70" }
  };
  const fontFamilies = {
    system:"system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", inter:"Inter,system-ui,sans-serif", outfit:"Outfit,system-ui,sans-serif",
    serif:"Georgia,'Times New Roman',serif", monospace:"ui-monospace,SFMono-Regular,Menlo,monospace", mono:"ui-monospace,SFMono-Regular,Menlo,monospace", rounded:"ui-rounded,'Arial Rounded MT Bold',sans-serif",
    poppins:"Poppins,system-ui,sans-serif", roboto:"Roboto,system-ui,sans-serif", nunito:"Nunito,system-ui,sans-serif", lato:"Lato,system-ui,sans-serif", merriweather:"Merriweather,system-ui,serif",
    "jetbrains-mono":"'JetBrains Mono',system-ui,monospace", "open-sans":"'Open Sans',system-ui,sans-serif", montserrat:"Montserrat,system-ui,sans-serif", oswald:"Oswald,system-ui,sans-serif",
    raleway:"Raleway,system-ui,sans-serif", ubuntu:"Ubuntu,system-ui,sans-serif", "playfair-display":"'Playfair Display',system-ui,serif", "fira-sans":"'Fira Sans',system-ui,sans-serif",
    rubik:"Rubik,system-ui,sans-serif", quicksand:"Quicksand,system-ui,sans-serif", caveat:"Caveat,system-ui,cursive"
  };
  function safeLucideName(value, fallback = "circle") {
    const name = String(value || "");
    if (name === "↺" || name === "↻") return "rotate-ccw";
    const exportName = name.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase()).replace(/^./, char => char.toUpperCase());
    return window.lucide?.icons?.[exportName] ? name : fallback;
  }
  const storageKey = window.SplitAppBackend?.storageKey || `splitapp_${config.key}_v1`;
  const performanceBenchmarkKey = `${storageKey}_performance_benchmark_v1`;
  const performanceBenchmarkPages = ["dashboard", "games", "library", "game-details", "statistics", "profile", "achievements", "artwork"];
  const performanceBenchmarkModes = ["javascript", "rust", "combined"];
  const performanceBenchmarkSelectionKey = `${storageKey}_performance_benchmark_selection_v1`;
  const readPerformanceBenchmarkSelection = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(performanceBenchmarkSelectionKey) || "null");
      return { pages: saved ? performanceBenchmarkPages.filter(key => saved?.pages?.includes(key)) : [...performanceBenchmarkPages], modes: saved ? performanceBenchmarkModes.filter(key => saved?.modes?.includes(key)) : [...performanceBenchmarkModes], operations: ["batch-write", "batch-read", "single-write", "single-read", "pages"].filter(key => saved?.operations ? saved.operations.includes(key) : true), passes: [3, 5, 9].includes(Number(saved?.passes)) ? Number(saved.passes) : 3, records: [16, 32, 64, 128, 256].includes(Number(saved?.records)) ? Number(saved.records) : 32, singleRecords: [1, 4, 16].includes(Number(saved?.singleRecords)) ? Number(saved.singleRecords) : 4, transport: ["auto", "direct", "direct-compressed", "capacitor"].includes(saved?.transport) ? saved.transport : "auto", diagnostics: Boolean(saved?.diagnostics) };
    } catch (_) { return { pages: [...performanceBenchmarkPages], modes: [...performanceBenchmarkModes], operations: ["batch-write", "batch-read", "single-write", "single-read", "pages"], passes: 3, records: 32, singleRecords: 4, transport: "auto", diagnostics: false }; }
  };
  let performanceBenchmarkSelection = readPerformanceBenchmarkSelection();
  let performanceBenchmark = { running: false, phase: "", result: null, error: "" };
  try { performanceBenchmark.result = JSON.parse(localStorage.getItem(performanceBenchmarkKey) || "null"); } catch (_) {}
  const detailReadDiagnostics = { reads: [], bypasses: Object.create(null), limit: 100 };
  function recordDetailRead(source, item, started, details = null, revisionPresent = true) {
    if (!performanceBenchmarkSelection.diagnostics) return;
    let bytes = 0;
    try { if (details) bytes = new TextEncoder().encode(JSON.stringify(details)).byteLength; } catch (_) {}
    detailReadDiagnostics.reads.push({ id: String(item?.id ?? ""), source, bytes, ms: Math.max(0, performance.now() - started), revisionPresent: Boolean(revisionPresent), at: Date.now() });
    if (detailReadDiagnostics.reads.length > detailReadDiagnostics.limit) detailReadDiagnostics.reads.splice(0, detailReadDiagnostics.reads.length - detailReadDiagnostics.limit);
  }
  function recordDetailBypass(reason) { if (!performanceBenchmarkSelection.diagnostics) return; detailReadDiagnostics.bypasses[reason] = (detailReadDiagnostics.bypasses[reason] || 0) + 1; }
  const customCategoryKey = `${storageKey}_custom_categories_v1`;
  try { const rows = JSON.parse(localStorage.getItem(customCategoryKey) || "[]"); (Array.isArray(rows) ? rows : []).forEach(row => { if (row?.key && !config.categories.some(category => category.key === row.key)) config.categories.push(row); }); } catch (_) {}

  // User-defined status options: custom statuses can be added, renamed and removed; built-in ones can be hidden (Completed and Backlog always stay).
  const statusOptionsKey = `${storageKey}_status_options_v1`, PROTECTED_STATUSES = ["Completed", "Backlog"];
  const statusOptions = (() => { try { const value = JSON.parse(localStorage.getItem(statusOptionsKey) || "null"); return { custom: value?.custom || {}, hidden: value?.hidden || {} }; } catch (_) { return { custom: {}, hidden: {} }; } })();
  function applyStatusOptions() {
    config.categories.forEach(row => {
      if (!row.baseStatuses) row.baseStatuses = [...(row.statuses || [])];
      const hidden = new Set(statusOptions.hidden[row.key] || []);
      row.statuses = [...row.baseStatuses.filter(name => PROTECTED_STATUSES.includes(name) || !hidden.has(name)), ...(statusOptions.custom[row.key] || []).filter(name => !row.baseStatuses.includes(name))];
    });
  }
  const copyStatusOptions = () => JSON.parse(JSON.stringify(statusOptions));
  function storeStatusOptions() { try { localStorage.setItem(statusOptionsKey, JSON.stringify(statusOptions)); } catch (_) {} applyStatusOptions(); }
  function saveStatusOptions() { storeStatusOptions(); prefs.statusOptions = copyStatusOptions(); persist(); }
  // The saved preferences are the copy that backups carry; a device that only has the older local list adds it to them.
  function syncStatusOptions() {
    const saved = prefs.statusOptions;
    if (saved) { statusOptions.custom = { ...(saved.custom || {}) }; statusOptions.hidden = { ...(saved.hidden || {}) }; storeStatusOptions(); }
    else if (Object.keys(statusOptions.custom).length || Object.keys(statusOptions.hidden).length) prefs.statusOptions = copyStatusOptions();
  }
  // Importing adds the backup's custom statuses to the ones already on this device.
  function withLocalStatuses(incoming) {
    if (!incoming?.statusOptions) return incoming;
    const custom = { ...(incoming.statusOptions.custom || {}) };
    Object.entries(statusOptions.custom).forEach(([key, names]) => { custom[key] = [...new Set([...(custom[key] || []), ...names])]; });
    return { ...incoming, statusOptions: { custom, hidden: { ...(incoming.statusOptions.hidden || {}) } } };
  }
  applyStatusOptions();
  const trashStorageKey = `${storageKey}_trash_v1`;
  const readTrash = () => { try { const rows = JSON.parse(localStorage.getItem(trashStorageKey) || "[]"); const fresh = (Array.isArray(rows) ? rows : []).filter(row => row?.item && Date.now() - Number(row.deletedAt) < 30 * 86400000); if (fresh.length !== rows.length) localStorage.setItem(trashStorageKey, JSON.stringify(fresh)); return fresh; } catch (_) { return []; } };
  // localStorage is small (about 5 MB). Temporary blob links are dead after a restart, and fetched details can be
  // fetched again, so they are what gets dropped when space runs out. Returns false when the rows still do not fit.
  const writeTrash = rows => {
    const lasting = (key, value) => typeof value === "string" && value.startsWith("blob:") || key === "localImageData" ? undefined : value;
    for (const replacer of [lasting, (key, value) => key === "cachedDetails" ? undefined : lasting(key, value)]) {
      try { localStorage.setItem(trashStorageKey, JSON.stringify(rows, replacer)); return true; } catch (_) {}
    }
    return false;
  };
  let stored = {};
  // The complete library is mirrored in localStorage for migration/recovery,
  // but parsing that multi-megabyte value synchronously delays first paint.
  // IndexedDB is authoritative when present; backend.load reads the mirror only
  // if IndexedDB is unavailable or still needs its one-time migration.
  if (!window.indexedDB || !window.SplitAppIDB?.loadAll) {
    try { stored = JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch (_) { stored = {}; }
  }
  const prefs = { ...prefsDefaults, ...(stored.preferences || {}) };
  delete prefs.appLook;
  delete prefs.recentlyAddedLimit;
  delete prefs.appDisplayName;
  prefs.categoryColors = { ...prefsDefaults.categoryColors, ...(stored.preferences?.categoryColors || {}) };
  prefs.apiKeys = { ...prefsDefaults.apiKeys, ...(stored.preferences?.apiKeys || {}) };
  prefs.sourceOptions = { ...(stored.preferences?.sourceOptions || {}) };
  prefs.metadataSources = { ...prefsDefaults.metadataSources, ...(stored.preferences?.metadataSources || {}) };
  function refreshSourceRegistry() {
    prefs.customSources = Array.isArray(prefs.customSources) ? prefs.customSources.filter(config => config && config.id && /^https?:\/\//i.test(config.searchUrl || "")) : [];
    window.SplitAppMetadata.setCustom(prefs.customSources);
    window.SplitAppMetadata.normalize(prefs);
    const keys = window.SplitAppSources.list().map(source => source.key), saved = Array.isArray(prefs.metadataSourceOrder) ? prefs.metadataSourceOrder : [];
    prefs.metadataSourceOrder = [...saved.filter((key, index) => keys.includes(key) && saved.indexOf(key) === index), ...keys.filter(key => !saved.includes(key))];
  }
  refreshSourceRegistry();
  normalizeNavigationPrefs();
  Promise.resolve(window.SplitAppRustDataCore?.configure(prefs.libraryMemory)).catch(error => recordLog("warning", `Could not configure the native detail cache: ${error?.message || error}`));
  function normalizeNavigationPrefs() {
    if (["icon", "icons-only"].includes(prefs.bottomBarStyle) && !Object.prototype.hasOwnProperty.call(stored.preferences || {}, "bottomBarLabels")) prefs.bottomBarLabels = "icons-only";
    if (prefs.bottomBarStyle === "soft") prefs.bottomBarStyle = "box";
    if (["icon", "icons-only", "pill"].includes(prefs.bottomBarStyle)) prefs.bottomBarStyle = "box";
    if (!["box", "icon-color", "underline"].includes(prefs.bottomBarStyle)) prefs.bottomBarStyle = prefsDefaults.bottomBarStyle;
    if (!["auto", "low", "minimum", "off"].includes(prefs.libraryMemory)) prefs.libraryMemory = prefsDefaults.libraryMemory;
    if (!["javascript", "rust", "combined"].includes(prefs.detailCacheMode)) prefs.detailCacheMode = prefsDefaults.detailCacheMode;
    // The folder is the source of truth on relaunch, so it is written sooner: the old 30 s default moves to 5 s once.
    if (!prefs.folderSyncDelayShortened) { if (Number(prefs.folderSyncDelay) === 30) prefs.folderSyncDelay = 5; prefs.folderSyncDelayShortened = true; }
    prefs.bottomBarCorners = "sharp"; // no longer a setting: always sharp on every device
    if (!["icons-labels", "icons-only"].includes(prefs.bottomBarLabels)) prefs.bottomBarLabels = prefsDefaults.bottomBarLabels;
    prefs.showSteamTab = prefs.showSteamTab === true;
    prefs.showSidebar = prefs.showSidebar !== false;
    prefs.showScrollbars = prefs.showScrollbars === true;
    prefs.bloomEffect = prefs.bloomEffect === true;
    if (prefs.bottomBarBackground !== "transparent") prefs.bottomBarTransparency = 100;
    prefs.navIcons = { ...prefsDefaults.navIcons, ...(prefs.navIcons || {}) };
    // "Bookmark" was the old default icon for Explore. It reads as Saved/Favorites,
    // so migrate only pre-v4 defaults while preserving icons the user chose later.
    if (Number(prefs.navLayoutVersion) < 4 && prefs.navIcons.discover === "bookmark") prefs.navIcons.discover = "compass";
    const legacyIcons = { "⌂": "controller", "⌕": "search", "✧": "sparkles", "◷": "calendar-days", "▥": "pie-chart", "⚙": "settings" };
    navKeys.forEach(key => {
      const icon = prefs.navIcons[key];
      if (legacyIcons[icon]) prefs.navIcons[key] = legacyIcons[icon];
      else if (icon !== "controller") prefs.navIcons[key] = safeLucideName(icon, prefsDefaults.navIcons[key]);
    });
    const savedNav = prefs.navBar || {};
    const savedOrder = Array.isArray(savedNav.order) ? savedNav.order.filter((key, index, keys) => navKeys.includes(key) && keys.indexOf(key) === index) : [];
    // The old tab order (Home, Discover, Explore ...) carried over as "Explore, Games, Profile": start from Games, Explore, Profile once.
    const navOrder = Number(prefs.navLayoutVersion) >= 3 ? [...savedOrder, ...navKeys.filter(key => !savedOrder.includes(key))] : [...prefsDefaults.navBar.order];
    prefs.navLayoutVersion = 4;
    prefs.navBar = { order: navOrder, visible: { ...prefsDefaults.navBar.visible, ...(savedNav.visible || {}), games: true, profile: true } };
    const savedSourceOrder = Array.isArray(prefs.metadataSourceOrder) ? prefs.metadataSourceOrder : [];
    const sourceKeys = window.SplitAppSources.list().map(source => source.key);
    prefs.metadataSourceOrder = [...savedSourceOrder.filter((key, index) => sourceKeys.includes(key) && savedSourceOrder.indexOf(key) === index), ...sourceKeys.filter(key => !savedSourceOrder.includes(key))];
  }
  let items = Array.isArray(stored.items) ? stored.items : [];
  let libraryLoading = true;
  // Quick setup wizard state (see pages/setup.js).
  const SETUP_DONE_KEY = `${(window.SplitAppBackend?.storageKey || `splitapp_${config.key}_v1`)}_setup_done`;
  const setupState = { mode: "", step: 0, query: "", rows: [], loading: false, error: "", selected: new Map(), picks: Array.from({ length: 5 }, () => new Map()) };
  const setupSearchCache = new Map(); let setupAbort = null, setupStarted = false, setupFromFavorites = false, setupRequest = 0, setupSearchTimer = 0; const setupTrending = { rows: null, promise: null };
  let history = Array.isArray(stored.history) ? stored.history : [];
  const [initialHashPath, initialHashQuery = ""] = location.hash.slice(1).split("?");
  const initialRoute = initialHashPath.split("/");
  let discoverSource = new URLSearchParams(initialHashQuery).get("source") || "";
  let achievementId = initialRoute[0] === "achievements" ? initialRoute[1] || "" : "";
  let page = (initialRoute[0] === "search" || initialRoute[0] === "dashboard") ? "library" : initialRoute[0] === "explore" ? "discover" : initialRoute[0] in titles ? initialRoute[0] : "games";
  const statsSections = ["playtime", "library", "breakdown", "activity", "ratings"];
  const normalizeStatsSection = section => section === "breakdown" ? "library" : section;
  let statsSubpage = page === "statistics" && statsSections.includes(initialRoute[1]) ? normalizeStatsSection(initialRoute[1]) : "";
  let settingsGroup = page === "settings" ? (initialRoute[1] === "manage-backups" ? "backups" : initialRoute[1] || null) : null;
  let settingsParam = initialRoute[0] === "settings" ? new URLSearchParams(initialHashQuery).get("id") || "" : "", settingsFrom = "", settingsOrigin = "", lastOutsidePage = "", renderedSettingsGroup;
  let statsLimits = { rated: 10, quick: 8 };
  // Statistics: Overall board or the Detailed play-time breakdown; remembered between launches.
  let statsView = "overall"; // Statistics always opens on Overall; Detailed is only kept while you stay on the page
  let renderedRoute = null, inAppNav = false, mixCache = null, mixRequest = 0, statsRange = "week", statsActivityDate = "";
  let metadataSourceFilter = "all";
  let entryDraftId = null, addReturnPage = "games";
  // Games home: which tab (Ongoing / Upcoming) and view (List / Posters), remembered between launches.
  const gamesStore = `${config.key}_games_view`;
  const gamesTabStore = `${config.key}_games_tab`;
  const libraryStore = `${config.key}_library_state`;
  let libraryState = (() => { try { const saved = JSON.parse(localStorage.getItem(libraryStore) || "{}"); return { view: ["grid", "large", "list"].includes(saved.view) ? saved.view : "grid", sort: saved.sort || "alpha", status: saved.status || "all", platform: saved.platform || "all", tag: saved.tag || "", favorites: false, query: "" }; } catch (_) { return { view: "grid", sort: "alpha", status: "all", platform: "all", tag: "", favorites: false, query: "" }; } })();
  let libraryStatusGroups = (() => { try { return localStorage.getItem(`${config.key}_library_status_groups`) === "1"; } catch (_) { return false; } })();
  const builtInRouteStatuses = new Set(["Playing", "Backlog", "On Hold", "Dropped", "Completed"]);
  const libraryRouteStatuses = { has: name => builtInRouteStatuses.has(name) || Object.values(statusOptions.custom || {}).some(list => list.includes(name)) };
  const saveLibraryState = () => { try { const { query, ...rest } = libraryState; localStorage.setItem(libraryStore, JSON.stringify(rest)); } catch (_) {} };
  let gamesTab = (() => { try { return localStorage.getItem(gamesTabStore) === "upcoming" ? "upcoming" : "ongoing"; } catch (_) { return "ongoing"; } })(), gamesView = (() => { try { return ["posters", "cards", "large"].includes(localStorage.getItem(gamesStore)) ? localStorage.getItem(gamesStore) : "list"; } catch (_) { return "list"; } })();
  let importState = null;
  let libraryQuery = new URLSearchParams(location.search).get("q") || "";
  let discoverQuery = "", exploreQuery = "";
  let addMetadataQuery = "";
  let dashboardStatusFilter = prefs.dashboardDefaultCategory === "remember"
    ? prefs.dashboardLastStatus || "all"
    : prefs.dashboardDefaultCategory && prefs.dashboardDefaultCategory !== "all"
      ? prefs.dashboardDefaultCategory
      : prefs.dashboardStatusFilter || "all";
  let dashboardPlatformFilter = prefs.dashboardDefaultPlatform && prefs.dashboardDefaultPlatform !== "all" ? prefs.dashboardDefaultPlatform : prefs.dashboardPlatformFilter || "all";
  const platformFilters = ["all", "pc", "mac", "mobile", "xbox", "playstation", "nintendo"];
  if (!platformFilters.includes(dashboardPlatformFilter)) dashboardPlatformFilter = prefs.dashboardPlatformFilter = "all";
  function itemPlatformText(item) {
    const raw = item.facts?.platforms || item.cachedDetails?.facts?.platforms || item.platforms || "";
    const flatten = value => Array.isArray(value) ? value.map(flatten).join(" ") : value && typeof value === "object" ? Object.values(value).map(flatten).join(" ") : String(value || "");
    return flatten(raw).toLowerCase();
  }
  // Platform buckets are computed once per item (cached by the identity of the data they derive from),
  // so filtering/counting 1500+ games does not re-run regexes on every render.
  const platformMaskCache = new WeakMap();
  const PLATFORM_BITS = { pc: 1, mac: 2, mobile: 4, xbox: 8, playstation: 16, nintendo: 32 };
  function itemPlatformMask(item) {
    const cached = platformMaskCache.get(item);
    if (cached && cached.facts === item.facts && cached.details === item.cachedDetails) return cached.mask;
    const value = itemPlatformText(item);
    let mask = 0;
    if (value) {
      if (/\bpc\b|windows|linux|steam deck/.test(value)) mask |= PLATFORM_BITS.pc;
      if (/macos?|macintosh|os x/.test(value)) mask |= PLATFORM_BITS.mac;
      if (/android|ios|iphone|ipad|mobile|\bphone\b|tablet/.test(value)) mask |= PLATFORM_BITS.mobile;
      if (/xbox/.test(value)) mask |= PLATFORM_BITS.xbox;
      if (/playstation|\bps[1-5]\b/.test(value)) mask |= PLATFORM_BITS.playstation;
      if (/nintendo|switch|\bwii\b|\bds\b/.test(value)) mask |= PLATFORM_BITS.nintendo;
    } else if (/steam/i.test(`${item.metadataSource || ""} ${item.facts?.source || ""} ${(item.mixSourceKeys || []).join(" ")} ${item.url || ""}`) || item.steamAppId || item.appId) {
      // Steam-library games often carry no platform field; they are PC games.
      mask = PLATFORM_BITS.pc;
    }
    platformMaskCache.set(item, { facts: item.facts, details: item.cachedDetails, mask });
    return mask;
  }
  function matchesPlatform(item, filter = dashboardPlatformFilter) {
    if (!filter || filter === "all") return true;
    const bit = PLATFORM_BITS[filter];
    return bit ? Boolean(itemPlatformMask(item) & bit) : true;
  }
  function normalizeDashboardView() {
    const legacyDashboardViews = { cards: "detailed-grid", grid: "detailed-grid", "compact-list": "list", timeline: "list" };
    if (legacyDashboardViews[prefs.dashboardView]) prefs.dashboardView = legacyDashboardViews[prefs.dashboardView];
    if (!["list", "detailed-grid", "compact-grid", "large-grid"].includes(prefs.dashboardView)) prefs.dashboardView = "list";
  }
  normalizeDashboardView();
  if (prefs.dashboardSort === "title") prefs.dashboardSort = "alphabetical-asc";
  else if (prefs.dashboardSort === "recent") prefs.dashboardSort = "created-desc";
  else if (prefs.dashboardSort === "rating") prefs.dashboardSort = "rating-desc";
  if (!["all", ...config.categories[0].statuses].includes(dashboardStatusFilter)) dashboardStatusFilter = prefs.dashboardStatusFilter = "all";
  delete prefs.defaultCategory;
  let activeCategory = "all";
  let toastTimer;
  const detailIdFromQuery = query => { const raw = String(query || ""); return raw.startsWith("=") ? decodeURIComponent(raw.slice(1)) : new URLSearchParams(raw).get("id") || ""; };
  let detailTab = "";
  let detailItemId = initialRoute[0] === "details" ? detailIdFromQuery(initialHashQuery) || null : null, detailPreview = null, detailData = null, detailError = "", detailLoading = false, detailEditMode = false, detailReturnPage = "games", detailStack = [], detailRequest = 0;
  let detailRestorePending = Boolean(detailItemId);
  let detailImagePosition = 0, detailImageOpener = null;
  let dashboardLazyObserver = null;
  let dashboardLoadPending = false;
  let dashboardSortedItemsCache = null;
  let deferredImageObserver = null, deferredImageFlushTimer = 0, deferredImageDrain = null;
  const deferredLocalImageQueue = [], deferredLocalImageRequests = new Map();
  let searchRenderTimer = null;
  let discoverRequestId = 0, discoverAbortController = null;
  let addMetadataRequestId = 0;
  let localMutationRevision = 0;
  const mixEnrichmentByItem = new Map();
  const detailRefreshByItem = new Map();
  let discoverCache = null, discoverSubmitted = "", discoverSubmittedAt = 0, discoverInFlight = "";
  const timelineLocalThumbnailChecked = new Set();
  const timelineImageCacheRequests = new Map();

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const category = key => config.categories.find(item => item.key === key) || config.categories[0];
  const labelCategory = key => category(key)?.label || key;
  const defaultStatus = key => category(key)?.statuses?.[0] || "Backlog";
  // Android WebView does not implement window.prompt(), so sensitive transfer
  // passwords use the same native-friendly in-app dialog pattern as confirms.
  function appPrompt(message, { title = "Password required", inputLabel = "Password", confirmLabel = "Continue", autocomplete = "current-password", minLength = 0 } = {}) {
    return new Promise(resolve => {
      let dialog = document.getElementById("app-prompt");
      if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "app-prompt"; dialog.className = "app-confirm app-prompt"; dialog.setAttribute("aria-labelledby", "app-prompt-title"); document.body.appendChild(dialog); }
      dialog.innerHTML = `<div class="app-confirm-card"><h2 id="app-prompt-title">${esc(title)}</h2><p>${esc(message)}</p><label class="app-prompt-field"><span>${esc(inputLabel)}</span><input type="password" autocomplete="${esc(autocomplete)}" minlength="${Math.max(0, Number(minLength) || 0)}" data-app-prompt-input></label><p class="app-prompt-error" data-app-prompt-error role="alert" hidden></p><div class="app-confirm-actions"><button type="button" class="button secondary" data-prompt="cancel">Cancel</button><button type="button" class="button primary" data-prompt="submit">${esc(confirmLabel)}</button></div></div>`;
      let settled = false;
      const finish = value => { if (settled) return; settled = true; try { dialog.close(); } catch (_) {} dialog.removeAttribute("open"); dialog.remove(); resolve(value); };
      dialog.onclose = () => finish(null); dialog.oncancel = () => finish(null);
      dialog.onclick = event => {
        const action = event.target.closest("[data-prompt]");
        if (!action) { if (event.target === dialog) finish(null); return; }
        if (action.dataset.prompt === "cancel") { finish(null); return; }
        const input = dialog.querySelector("[data-app-prompt-input]"), error = dialog.querySelector("[data-app-prompt-error]");
        if ((Number(minLength) || 0) > 0 && input.value.length < Number(minLength)) { error.textContent = `Use at least ${Number(minLength)} characters.`; error.hidden = false; input.focus(); return; }
        finish(input.value);
      };
      try { dialog.showModal(); } catch (_) { dialog.setAttribute("open", ""); }
      dialog.querySelector("[data-app-prompt-input]")?.focus();
    });
  }
  // Each open sheet/dialog gets a history entry so the back button (or Android back) closes it first.
  let dialogEntries = 0, skipNextPop = false, closingFromPop = false, dialogPopCallback = null;
  function pushDialogEntry() { try { window.history.pushState({ dialog: true }, "", location.href); dialogEntries += 1; } catch (_) {} }
  function popDialogEntry(afterPop) { if (dialogEntries > 0 && window.history.state?.dialog) { dialogEntries -= 1; skipNextPop = true; dialogPopCallback = afterPop || null; window.history.back(); } else afterPop?.(); }
  // In-app confirmation sheet (replaces the browser's window.confirm). Resolves true or false.
  function appConfirm(message, { title = "Are you sure?", confirmLabel = "Confirm", danger = false } = {}) {
    return new Promise(resolve => {
      let dialog = document.getElementById("app-confirm");
      if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "app-confirm"; dialog.className = "app-confirm"; dialog.setAttribute("aria-labelledby", "app-confirm-title"); document.body.appendChild(dialog); }
      dialog.innerHTML = `<div class="app-confirm-card"><h2 id="app-confirm-title">${esc(title)}</h2><p>${esc(message)}</p><div class="app-confirm-actions"><button type="button" class="button secondary" data-confirm="no">Cancel</button><button type="button" class="button ${danger ? "danger" : "primary"}" data-confirm="yes">${esc(confirmLabel)}</button></div></div>`;
      let settled = false;
      const finish = value => { if (settled) return; settled = true; try { dialog.close(); } catch (_) {} dialog.removeAttribute("open"); resolve(value); };
      dialog.onclose = () => finish(false); dialog.oncancel = () => finish(false);
      dialog.onclick = event => { const choice = event.target.closest("[data-confirm]"); if (choice) finish(choice.dataset.confirm === "yes"); else if (event.target === dialog) finish(false); };
      try { dialog.showModal(); } catch (_) { dialog.setAttribute("open", ""); }
      dialog.querySelector('[data-confirm="yes"]')?.focus();
    });
  }
  function showPopup(dialog, { silent = false } = {}) {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      try { dialog.showModal(); if (!silent) pushDialogEntry(); return; } catch (_) {}
    }
    dialog.setAttribute("open", "");
    dialog.setAttribute("aria-modal", "true");
    dialog.dataset.popupFallback = "true";
    document.body.dataset.popupFallback = "true";
  }
  function closePopup(dialog, { preserveHistory = false, afterPop } = {}) {
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      try {
        const wasOpen = dialog.open;
        dialog.close();
        if (wasOpen && !closingFromPop) {
          if (preserveHistory) dialogEntries = Math.max(0, dialogEntries - 1);
          else popDialogEntry(afterPop);
        }
        return;
      } catch (_) {}
    }
    dialog.removeAttribute("open");
    dialog.removeAttribute("aria-modal");
    delete dialog.dataset.popupFallback;
    if (!document.querySelector("dialog[data-popup-fallback][open]")) delete document.body.dataset.popupFallback;
  }

  function profileCoverAspect() {
    const width = document.querySelector(".app-shell")?.getBoundingClientRect().width || window.innerWidth || 390;
    const safeArea = document.createElement("div"); safeArea.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:0;height:env(safe-area-inset-top);"; document.body.append(safeArea);
    const safeTop = safeArea.getBoundingClientRect().height || 0; safeArea.remove();
    const heroHeight = (window.matchMedia?.("(min-width: 620px)").matches ? 300 : 244) + safeTop;
    return Number((width / heroHeight).toFixed(4));
  }
  async function openProfileCrop({ kind, src, onApply }) {
    if (!src) return;
    let cropSrc = src;
    if (/^https?:\/\//i.test(src)) {
      try {
        const nativeImage = await window.Capacitor?.Plugins?.BackupFolder?.downloadImage?.({ url: src, maxDimension: 1000 });
        if (nativeImage?.base64Content) cropSrc = `data:${nativeImage.mimeType || "image/webp"};base64,${nativeImage.base64Content}`;
        else {
          const response = await fetch(src, { credentials: "omit" });
          if (response.ok) cropSrc = URL.createObjectURL(await response.blob());
        }
      } catch (_) {}
    }
    const cover = kind === "cover", aspect = cover ? profileCoverAspect() : 1;
    const outputWidth = cover ? 900 : 512, outputHeight = cover ? Math.round(outputWidth / aspect) : 512;
    const dialog = document.createElement("dialog");
    dialog.className = `choice-dialog profile-crop-dialog${cover ? " is-cover" : " is-avatar"}`;
    dialog.setAttribute("aria-label", cover ? "Adjust profile background" : "Adjust profile photo");
    dialog.innerHTML = `<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">EDIT PROFILE</p><h2>${cover ? "Adjust background" : "Adjust profile photo"}</h2></div><button type="button" class="choice-dialog-close" data-crop-cancel aria-label="Cancel">×</button></header><p class="profile-crop-hint">Drag to reposition and use the slider to zoom. The frame matches how it appears in SavePoint.</p><div class="profile-crop-viewport" style="--profile-crop-aspect:${aspect}"><img alt="Image being cropped"><div class="profile-crop-frame${cover ? " is-cover" : " is-avatar"}" aria-hidden="true"></div></div><label class="profile-crop-zoom"><span>Zoom</span><input type="range" min="1" max="3" step="0.01" value="1" aria-label="Zoom image"><output>1.0×</output></label><footer class="choice-dialog-actions"><button type="button" class="button secondary" data-crop-cancel>Cancel</button><button type="button" class="button primary" data-crop-apply>Use image</button></footer>`;
    document.body.append(dialog);
    const image = dialog.querySelector(".profile-crop-viewport img"), viewport = dialog.querySelector(".profile-crop-viewport"), zoom = dialog.querySelector("input[type=range]"), output = dialog.querySelector("output");
    let scale = 1, x = 0, y = 0, baseWidth = 0, baseHeight = 0, drag = null, disposed = false;
    const clamp = () => {
      const bounds = viewport.getBoundingClientRect(), width = baseWidth * scale, height = baseHeight * scale;
      x = Math.max(-Math.max(0, (width - bounds.width) / 2), Math.min(Math.max(0, (width - bounds.width) / 2), x));
      y = Math.max(-Math.max(0, (height - bounds.height) / 2), Math.min(Math.max(0, (height - bounds.height) / 2), y));
    };
    const update = () => { clamp(); image.style.width = `${baseWidth * scale}px`; image.style.height = `${baseHeight * scale}px`; image.style.transform = `translate(calc(-50% + ${x}px),calc(-50% + ${y}px))`; output.value = `${scale.toFixed(1)}×`; output.textContent = output.value; };
    const dispose = () => { if (disposed) return; disposed = true; if (cropSrc.startsWith("blob:")) URL.revokeObjectURL(cropSrc); };
    image.onload = () => { const bounds = viewport.getBoundingClientRect(), fit = Math.max(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight); baseWidth = image.naturalWidth * fit; baseHeight = image.naturalHeight * fit; update(); };
    image.onerror = () => { toast("Could not read that image."); closePopup(dialog); dialog.remove(); dispose(); };
    image.src = cropSrc;
    zoom.addEventListener("input", () => { scale = Number(zoom.value) || 1; update(); });
    viewport.addEventListener("pointerdown", event => { drag = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: x, oy: y }; viewport.setPointerCapture?.(event.pointerId); });
    viewport.addEventListener("pointermove", event => { if (!drag || drag.id !== event.pointerId) return; x = drag.ox + event.clientX - drag.x; y = drag.oy + event.clientY - drag.y; update(); });
    const stopDrag = event => { if (drag?.id === event.pointerId) drag = null; };
    viewport.addEventListener("pointerup", stopDrag); viewport.addEventListener("pointercancel", stopDrag);
    dialog.addEventListener("click", event => {
      if (event.target === dialog || event.target.closest("[data-crop-cancel]")) { closePopup(dialog); dialog.remove(); dispose(); return; }
      if (!event.target.closest("[data-crop-apply]")) return;
      const bounds = viewport.getBoundingClientRect(), renderedWidth = baseWidth * scale, renderedHeight = baseHeight * scale;
      const left = (bounds.width - renderedWidth) / 2 + x, top = (bounds.height - renderedHeight) / 2 + y;
      const sourceX = Math.max(0, -left * image.naturalWidth / renderedWidth), sourceY = Math.max(0, -top * image.naturalHeight / renderedHeight);
      const sourceWidth = Math.min(image.naturalWidth - sourceX, bounds.width * image.naturalWidth / renderedWidth), sourceHeight = Math.min(image.naturalHeight - sourceY, bounds.height * image.naturalHeight / renderedHeight);
      const canvas = document.createElement("canvas"); canvas.width = outputWidth; canvas.height = outputHeight;
      try {
        canvas.getContext("2d").drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);
        const result = canvas.toDataURL("image/webp", .86);
        dialog.dataset.removeAfterClose = "true";
        closePopup(dialog, { afterPop: () => { dialog.remove(); dispose(); onApply(result); } });
      } catch (_) {
        const positionX = Math.max(0, Math.min(100, sourceX / Math.max(1, image.naturalWidth - sourceWidth) * 100));
        const positionY = Math.max(0, Math.min(100, sourceY / Math.max(1, image.naturalHeight - sourceHeight) * 100));
        dialog.dataset.removeAfterClose = "true";
        closePopup(dialog, { afterPop: () => { dialog.remove(); dispose(); onApply({ image: src, crop: { positionX: Number(positionX.toFixed(2)), positionY: Number(positionY.toFixed(2)), zoom: Number(scale.toFixed(3)) } }); } });
      }
    });
    dialog.addEventListener("cancel", event => { event.preventDefault(); closePopup(dialog); dialog.remove(); dispose(); });
    dialog.addEventListener("close", () => { if (dialog.dataset.removeAfterClose === "true") dialog.remove(); dispose(); });
    showPopup(dialog);
  }

  // O(1) game lookup. Tie the index to the current array and mutation revision
  // so repeated absent IDs (for example stale sync rows) do not each rebuild
  // the complete library map. Rebuild after an in-place insert/remove/reorder
  // through the revision increment in persist().
  let itemIndex = new Map(), itemIndexItems = null, itemIndexRevision = -1, itemIndexLength = -1;
  function itemById(id) {
    const key = String(id);
    if (itemIndexItems !== items || itemIndexRevision !== localMutationRevision || itemIndexLength !== items.length) {
      itemIndex = new Map(items.map((row, index) => [String(row.id), index]));
      itemIndexItems = items; itemIndexRevision = localMutationRevision; itemIndexLength = items.length;
    }
    let at = itemIndex.get(key);
    if (at !== undefined && String(items[at]?.id) !== key) {
      itemIndexRevision = -1;
      itemIndex = new Map(items.map((row, index) => [String(row.id), index]));
      itemIndexItems = items; itemIndexRevision = localMutationRevision; itemIndexLength = items.length;
      at = itemIndex.get(key);
    }
    return at === undefined ? undefined : items[at];
  }
  // Saving is scoped so a change only touches what changed:
  //   persist()                    whole library (imports, resets, anything unspecified)
  //   persist({ ids: [id, ...] })  only those games (add / edit / status / progress / rating / sync)
  //   persist({ removed: [id] })   delete those games
  //   persist({ meta: true })      preferences and history only
  // Bursts are coalesced into one write ~250ms after the last change.
  let persistTimer = 0, persistWaiters = [], persistFull = false, persistUrgent = false;
  let selectMode = false, lastAutoBackup = 0, suppressHoldClick = ""; const selectedIds = new Set();
  let favoritePickerMode = false;
  const persistIds = new Set(), persistRemoved = new Set();
  const achievementAwardsKey = `${storageKey}_achievement_ranks_v1`;
  let achievementAwardsReady = false, achievementAwardQueue = [], achievementAwardVisible = false;
  function currentAchievementUnlocks() {
    return window.SplitAppAchievements?.unlocks?.(items)?.map(row => row.id) || [];
  }
  function initializeAchievementAwards() {
    if (achievementAwardsReady) return;
    window.SplitAppAchievements?.stamp?.(items);
    try {
      const current = currentAchievementUnlocks(), previous = JSON.parse(localStorage.getItem(achievementAwardsKey) || "null");
      localStorage.setItem(achievementAwardsKey, JSON.stringify([...new Set([...(Array.isArray(previous) ? previous : []), ...current])]));
      achievementAwardsReady = true;
    } catch (_) { achievementAwardsReady = true; }
  }
  function showNextAchievementAward() {
    if (achievementAwardVisible || !achievementAwardQueue.length) return;
    const award = achievementAwardQueue.shift(), dialog = document.createElement("div");
    dialog.className = "achievement-award-backdrop"; dialog.setAttribute("role", "dialog"); dialog.setAttribute("aria-modal", "true"); dialog.setAttribute("aria-label", "Achievement earned");
    dialog.innerHTML = `<article class="achievement-award-card"><button type="button" class="achievement-award-close" aria-label="Close">×</button><span class="achievement-award-spark" aria-hidden="true">✦</span><img src="${esc(award.asset)}" alt="" width="112" height="112"><p>ACHIEVEMENT UNLOCKED</p><h2>${esc(award.name)}</h2><strong>${esc(award.title)}</strong><span class="achievement-award-xp">+${award.xp} XP</span><a href="#achievements/${encodeURIComponent(award.badgeId)}">View badge</a></article>`;
    document.body.append(dialog); achievementAwardVisible = true;
    const close = () => { dialog.remove(); achievementAwardVisible = false; setTimeout(showNextAchievementAward, 220); };
    dialog.querySelector(".achievement-award-close").addEventListener("click", close);
    dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
    dialog.querySelector("a").addEventListener("click", close);
    window.setTimeout(() => { if (dialog.isConnected) close(); }, 6500);
    dialog.querySelector(".achievement-award-close").focus();
  }
  function detectAchievementAwards() {
    if (!achievementAwardsReady || !window.SplitAppAchievements?.unlocks) return;
    const currentRows = window.SplitAppAchievements.unlocks(items), current = new Set(currentRows.map(row => row.id));
    let seen = [];
    try { const parsed = JSON.parse(localStorage.getItem(achievementAwardsKey) || "[]"); if (Array.isArray(parsed)) seen = parsed; } catch (_) {}
    const seenSet = new Set(seen), newlyEarned = currentRows.filter(row => !seenSet.has(row.id));
    try { localStorage.setItem(achievementAwardsKey, JSON.stringify([...new Set([...seen, ...current])])); } catch (_) {}
    window.SplitAppAchievements.stamp?.(items);
    newlyEarned.sort((x, y) => y.xp - x.xp).slice(0, 3).forEach(row => achievementAwardQueue.push(row));
    showNextAchievementAward();
  }
  function persist(scope) {
    detectAchievementAwards();
    window.SplitAppCompanion?.changed();
    localMutationRevision += 1;
    if (scope && typeof scope === "object") {
      (scope.ids || []).forEach(id => persistIds.add(String(id)));
      (scope.removed || []).forEach(id => {
        persistRemoved.add(String(id));
        Promise.resolve(window.SplitAppRustDataCore?.removeDetail?.(id)).catch(() => {});
      });
      // Preference-only saves ({meta}) write the selected folder immediately: the folder is the source of truth on
      // relaunch, so waiting out Folder Sync Delay would let a force-stop revert the edit.
      if (scope.urgent || scope.meta) persistUrgent = true;
    } else persistFull = true;
    const promise = new Promise(resolve => persistWaiters.push(resolve));
    clearTimeout(persistTimer);
    persistTimer = setTimeout(flushPersist, 250);
    return promise;
  }
  function flushPersist() {
    clearTimeout(persistTimer); persistTimer = 0;
    const waiters = persistWaiters; persistWaiters = [];
    if (!waiters.length) return;
    const scope = { ...(persistFull ? { full: true } : { ids: [...persistIds], removed: [...persistRemoved] }), urgent: persistUrgent };
    persistFull = false; persistUrgent = false; persistIds.clear(); persistRemoved.clear();
    const changedItems = scope.ids?.length ? scope.ids.map(itemById).filter(Boolean) : undefined;
    const write = window.SplitAppBackend?.save({ items, history, preferences: prefs, changedItems }, scope);
    const finish = () => waiters.forEach(resolve => resolve());
    if (write?.catch) write.catch(error => { recordLog("error", `App data save failed: ${error.message || error}`); }).then(finish);
    else finish();
  }
  function recordLog(level, message) {
    try {
      const key = `${storageKey}_log`;
      const entries = JSON.parse(localStorage.getItem(key) || "[]");
      const entry = { level, message: String(message), at: new Date().toISOString() };
      entries.unshift(entry);
      localStorage.setItem(key, JSON.stringify(entries.slice(0, 200)));
      window.SplitAppBackend?.appendLog?.("logcat", entry);
    } catch (_) {}
  }
  async function runWithConcurrency(values, requestedWorkers, task) {
    const queue = [...values];
    const memory = Number(navigator.deviceMemory) || 4, cores = Number(navigator.hardwareConcurrency) || 4, connection = navigator.connection || {};
    let deviceLimit = Math.max(1, Math.floor(cores / 2));
    if (memory <= 2) deviceLimit = Math.min(deviceLimit, 1); else if (memory <= 4) deviceLimit = Math.min(deviceLimit, 2);
    if (connection.saveData || /^(slow-2g|2g)$/.test(connection.effectiveType || "")) deviceLimit = 1; else if (connection.effectiveType === "3g") deviceLimit = Math.min(deviceLimit, 2);
    if (nativeAndroid) deviceLimit = Math.min(deviceLimit, memory <= 2 || cores <= 2 ? 1 : memory <= 4 || cores <= 4 ? 2 : 3);
    const workers = Math.max(1, Math.min(10, deviceLimit, Number(requestedWorkers) || 4, queue.length || 1));
    await Promise.all(Array.from({ length: workers }, async () => {
      while (queue.length) await task(queue.shift());
    }));
  }
  function toast(message) {
    // Background notices (backup, sync finished) must not hide an Undo that is still on screen.
    if (/^(Backup saved|Exporting|Metadata sync finished|Sync finished|Syncing |Saved details)/.test(message) && document.querySelector("#toast.has-action.show")) return;
    const node = $("#toast"); node.classList.remove("has-action"); node.textContent = message; node.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove("show"), 2300);
  }
  // The boot screen runs before the library loads, so the chosen opening animation is mirrored to its own localStorage key.
  // The choice lives in its own localStorage entry (the boot screen reads it too). Restores of the library/preferences from the backup folder
  // can bring back an older copy of `prefs`, so the entry - not prefs - is the source of truth and prefs follow it.
  const SPLASH_KEY = "savepoint_splash_style", SPLASH_IDS = ["a", "b", "c", "d"];
  function syncSplashStyle() {
    let saved = "";
    try { saved = localStorage.getItem(SPLASH_KEY) || ""; } catch (_) {}
    if (SPLASH_IDS.includes(saved)) prefs.splashStyle = saved;
    else { try { localStorage.setItem(SPLASH_KEY, SPLASH_IDS.includes(prefs.splashStyle) ? prefs.splashStyle : "a"); } catch (_) {} prefs.splashStyle = SPLASH_IDS.includes(prefs.splashStyle) ? prefs.splashStyle : "a"; }
  }
  const SPLASH_LAYOUT_KEY = "savepoint_splash_layout";
  function splashLayout(style = prefs.splashStyle) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(SPLASH_LAYOUT_KEY) || "{}") || {}; } catch (_) {}
    return { size: Math.min(130, Math.max(50, Number(saved.size) || 100)), name: typeof saved.name === "boolean" ? saved.name : style === "a" };
  }
  // Bridge used by the opening-animation page (pages/splash-studio.js).
  window.SplashHost = {
    layout: () => splashLayout(),
    style: () => prefs.splashStyle || "a",
    layoutSaved: () => { try { return typeof JSON.parse(localStorage.getItem(SPLASH_LAYOUT_KEY) || "{}").name === "boolean"; } catch (_) { return false; } },
    toast: message => toast(message),
    save({ id, size, name }) {
      if (SPLASH_IDS.includes(id)) { try { localStorage.setItem(SPLASH_KEY, id); } catch (_) {} setPreference("splashStyle", id); }
      if (size === undefined) { toast("Opening screen saved."); return; }
      try { localStorage.setItem(SPLASH_LAYOUT_KEY, JSON.stringify({ size, name })); } catch (_) {}
      setPreference("splashSize", size); setPreference("splashName", name);
      toast("Opening screen saved.");
    }
  };
  function applyPreferences() {
    syncSplashStyle();
    syncStatusOptions();
    // Runs after every restore of saved preferences (which can bring back the old 30 s default): move it to 5 s once.
    if (!prefs.folderSyncDelayShortened || Number(prefs.folderSyncDelay) === 30 && !prefs.folderSyncDelayMoved) { if (Number(prefs.folderSyncDelay) === 30) prefs.folderSyncDelay = 5; prefs.folderSyncDelayShortened = true; prefs.folderSyncDelayMoved = true; setTimeout(() => persist({ meta: true }), 0); }
    document.body.dataset.page = page;
    const selectedTheme = prefs.theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "amoled" : "light") : prefs.theme;
    const palette = themePalettes[selectedTheme] || themePalettes.dark;
    document.body.dataset.theme = palette.mode;
    document.body.dataset.palette = themePalettes[selectedTheme] ? selectedTheme : "dark";
    const root = document.documentElement;
    root.style.setProperty("--page-background", palette.background);
    document.body.style.color = palette.text;
    // Text-safe versions of the accent and status colors for this theme's surfaces (nudged lighter on dark themes, darker on light ones until they read clearly).
    const toRgb = hex => { const m = String(hex).replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i) || String(hex).replace("#", "").match(/^([0-9a-f])([0-9a-f])([0-9a-f])$/i)?.slice(1).map(x => x + x).reduce((acc, x, i) => (acc[i + 1] = x, acc), []); return m ? [1, 2, 3].map(i => parseInt(m[i], 16)) : [99, 102, 241]; };
    const relLum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
    const contrast = (a, b) => { const [hi, lo] = [relLum(a), relLum(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };
    const readable = hex => {
      let color = toRgb(hex); const surfaces = [palette.surface, palette.surface2, palette.shell].map(toRgb), target = palette.mode === "dark" ? [255, 255, 255] : [0, 0, 0];
      for (let step = 0; step <= 20 && Math.min(...surfaces.map(surface => contrast(color, surface))) < 4.5; step++) color = color.map((v, i) => Math.round(v + (target[i] - v) * .12));
      return `rgb(${color.join(",")})`;
    };
    const chosenAccent = prefs.mainColor || "#6355f8";
    const effectiveAccent = chosenAccent; // the chosen accent is used as-is on every theme (icons and tabs stay bright, like ScreenMark)
    const accentRgb = toRgb(chosenAccent);
    const accentForeground = contrast([255, 255, 255], accentRgb) >= contrast([17, 24, 39], accentRgb) ? "#fff" : "#111827";
    document.body.style.setProperty("--accent-foreground", accentForeground);
    document.body.style.setProperty("--accent-text", readable(prefs.mainColor || "#6355f8"));
    document.body.style.setProperty("--warn-text", readable("#d97706"));
    document.body.style.setProperty("--danger-text", readable("#dc3545"));
    document.body.style.setProperty("--ok-text", readable("#16a34a"));
    document.body.style.setProperty("--info-text", readable("#0ea5e9"));
    document.body.style.setProperty("--legacy-bg", palette.shell);
    document.body.style.setProperty("--legacy-card", palette.surface);
    document.body.style.setProperty("--legacy-text", palette.text);
    document.body.style.setProperty("--legacy-secondary", palette.muted);
    document.body.style.setProperty("--surface", palette.surface);
    document.body.style.setProperty("--surface-2", palette.surface2);
    document.body.style.setProperty("--line", palette.line);
    document.body.style.setProperty("--muted", palette.muted);
    document.body.style.setProperty("--accent-soft", `color-mix(in srgb, ${prefs.mainColor || "#6355f8"} ${palette.mode === "light" ? "12%" : "20%"}, ${palette.surface})`);
    document.body.dataset.reducedMotion = String(Boolean(prefs.reduceMotion));
    // Three tiers: "low" (data saver, <=2 GB or <=2 cores), "mid" (any Android WebView), "high"
    // (Android with >=6 GB and >=6 cores, or desktop). Low and mid trim blur/shadows/stagger.
    const cores = Number(navigator.hardwareConcurrency) || 4, memory = Number(navigator.deviceMemory) || 4;
    const weak = Boolean(navigator.connection?.saveData) || memory <= 2 || cores <= 2;
    const strongAndroid = nativeAndroid && memory >= 6 && cores >= 6;
    // Every Android WebView gets the lighter effects: on fast 90/120 Hz phones the entrance animations and
    // layered blur were what made scrolling feel worse than on older devices.
    const lowEnd = weak || nativeAndroid;
    root.dataset.perf = weak ? "low" : lowEnd ? "mid" : "high";
    root.dataset.lowend = String(lowEnd);
    root.dataset.nativeAndroid = String(nativeAndroid);
    document.body.dataset.corners = prefs.cardCorners;
    document.body.dataset.density = prefs.dashboardDensity;
    try { document.body.dataset.discoverView = localStorage.getItem(`${config.key}_discover_view`) === "list" ? "list" : "grid"; } catch (_) { document.body.dataset.discoverView = "grid"; }
    document.body.dataset.dashboardView = prefs.dashboardView;
    document.body.dataset.oneHanded = prefs.oneHandedMode || "off";
    document.body.dataset.tabletColumns = String(prefs.tabletTwoColumn !== false);
    document.body.dataset.barStyle = prefs.bottomBarStyle;
    document.body.dataset.barCorners = "sharp";
    document.body.dataset.barLabels = prefs.bottomBarLabels;
    document.body.dataset.sidebar = prefs.showSidebar ? "shown" : "hidden";
    document.documentElement.dataset.bloom = prefs.bloomEffect === true ? "true" : "false";
    document.documentElement.dataset.showScrollbars = prefs.showScrollbars === true ? "true" : "false";
    window.Capacitor?.Plugins?.ScrollbarControl?.setEnabled?.({ enabled: prefs.showScrollbars === true }).catch(() => {});
    document.body.dataset.barLayout = prefs.bottomBarLayout;
    document.body.dataset.iconStyle = prefs.iconStyle === "inline" ? "inline" : "tiles";
    window.SplitAppDates?.setFormat(prefs.dateFormat); window.SplitAppBackend?.setImageStorage?.(prefs.imageStorage); window.SplitAppBackend?.setArtworkFormat?.(prefs.artworkFormat); window.SplitAppBackend?.setArtworkMaxEdge?.(prefs.artworkMaxEdge);
    $("#bottom-bar").dataset.bg = prefs.bottomBarBackground;
    document.body.dataset.barBackground = prefs.bottomBarBackground;
    document.body.style.setProperty("--accent", effectiveAccent);
    // ScreenMark page system tokens (styles/demo-pages.css) follow the chosen accent.
    { const accent = effectiveAccent;
      document.body.style.setProperty("--legacy-accent", accent);
      document.body.style.setProperty("--d-gold", accent);
      document.body.style.setProperty("--d-gold-fg", accentForeground);
      document.body.style.setProperty("--d-gold-soft", `color-mix(in srgb, ${accent} ${palette.mode === "light" ? "12%" : "20%"}, ${palette.surface})`);
      document.body.style.setProperty("--d-gold-border", `color-mix(in srgb, ${accent} 32%, transparent)`);
      document.body.style.background = palette.background; }
    const barTransparency = Math.max(0, Math.min(100, Number(prefs.bottomBarTransparency)));
    document.documentElement.style.setProperty("--bar-alpha", `${barTransparency}%`);
    document.documentElement.style.setProperty("--bar-glass-alpha", `${barTransparency * 0.55}%`);
    document.documentElement.style.setProperty("--text-size", prefs.textSize === "large" ? "18px" : prefs.textSize === "small" ? "14px" : "16px");
    document.documentElement.style.setProperty("--item-art-width", prefs.thumbnailSize === "small" ? "48px" : prefs.thumbnailSize === "large" ? "72px" : "58px");
    document.documentElement.style.setProperty("--item-art-height", prefs.thumbnailSize === "small" ? "58px" : prefs.thumbnailSize === "large" ? "88px" : "72px");
    document.documentElement.style.setProperty("--discover-art-height", prefs.thumbnailSize === "small" ? "110px" : prefs.thumbnailSize === "large" ? "190px" : "150px");
    const speedMs = prefs.reduceMotion || prefs.animationSpeed === "off" ? 0 : prefs.animationSpeed === "fast" ? 100 : prefs.animationSpeed === "slow" ? 320 : prefs.animationSpeed === "custom" ? Math.round(180 * Math.max(25, Math.min(300, Number(prefs.animationCustom) || 100)) / 100) : 180;
    document.documentElement.style.setProperty("--speed", `${document.documentElement.dataset.lowend === "true" && prefs.animationSpeed !== "custom" ? Math.min(speedMs, 120) : speedMs}ms`);
    const easing = { smooth: ["cubic-bezier(.2,.7,.2,1)", "cubic-bezier(.32,.72,0,1)"], spring: ["cubic-bezier(.32,.72,0,1)", "cubic-bezier(.32,.72,0,1)"], bouncy: ["cubic-bezier(.34,1.56,.64,1)", "cubic-bezier(.34,1.56,.64,1)"], linear: ["linear", "linear"] }[prefs.animationEasing] || ["cubic-bezier(.2,.7,.2,1)", "cubic-bezier(.32,.72,0,1)"];
    document.documentElement.style.setProperty("--ease-out", easing[0]); document.documentElement.style.setProperty("--ease-spring", easing[1]);
    Object.entries({ pageAnim: prefs.pageTransition || "slide", tabAnim: prefs.tabAnimation || "slide", cardAnim: prefs.cardEntrance || "rise", stagger: prefs.animationStagger !== false, sheetAnim: prefs.sheetAnimation || "slide", press: prefs.pressEffect || "shrink", hoverLift: prefs.hoverLift === true, navBounce: prefs.navBounce !== false, progressAnim: prefs.progressAnimation !== false, shimmer: prefs.skeletonShimmer !== false }).forEach(([key, value]) => { document.body.dataset[key] = String(value); });
    const fontFamily = fontFamilies[prefs.font] || fontFamilies.inter;
    root.style.setProperty("--font-family", fontFamily);
    root.style.setProperty("--font-heading", fontFamily);
    $("#app-kicker").textContent = config.name.toUpperCase();
    document.title = `${config.name} · ${page === "settings" && settingsGroup ? settingsGroup : titles[page]}`;
    renderSidebar();
    renderBottomBar();
    $$(".nav-button").forEach(button => {
      button.classList.toggle("active", button.dataset.page === navKeyFor());
      const icon = $(".nav-icon", button);
      if (icon) {
        const selectedIcon = prefs.navIcons[button.dataset.page] || "circle";
        icon.innerHTML = button.dataset.page === "dashboard" && selectedIcon === "controller"
          ? '<img src="icons/controller.svg" alt="">'
          : `<i data-lucide="${safeLucideName(selectedIcon)}"></i>`;
      }
    });
    window.lucide?.createIcons({ root: $("#bottom-bar"), attrs: { "aria-hidden": "true" } });
  }
  function renderBottomBar() {
    const bar = $("#bottom-bar");
    if (!bar) return;
    const byKey = new Map([...navItems, steamNavItem].map(item => [item.key, item]));
    // Steam sits fixed in the third place, just before the last button (Profile).
    const barOrder = prefs.navBar.order.filter(key => key !== "steam" && prefs.navBar.visible[key] !== false);
    if (prefs.showSteamTab) barOrder.splice(Math.max(0, barOrder.length - 1), 0, "steam");
    const markup = barOrder.map(key => {
      const item = byKey.get(key); if (!item) return "";
      const icon = prefs.navIcons[key] || item.icon;
      const iconMarkup = key === "dashboard" && icon === "controller" ? '<img src="icons/controller.svg" alt="">' : `<i data-lucide="${safeLucideName(icon)}"></i>`;
      const current = navKeyFor() === item.key;
      return `<button data-page="${item.key}" class="nav-button${current ? " active" : ""}" aria-current="${current ? "page" : "false"}" aria-label="${esc(item.label)}"><span class="nav-icon" aria-hidden="true">${iconMarkup}</span><span>${esc(item.label)}</span></button>`;
    }).join("");
    // Rewriting identical markup makes the icons flash; the highlight is updated by syncPageNavigation.
    if (markup !== bar.lastMarkup) { bar.innerHTML = markup; bar.lastMarkup = markup; }
  }
  function renderSidebar() {
    const sidebar = $("#sidebar-nav");
    if (!sidebar) return;
    sidebar.innerHTML = [...navItems.slice(0, -1), ...(prefs.showSteamTab ? [steamNavItem] : []), ...navItems.slice(-1)].map(item => {
      const icon = prefs.navIcons[item.key] || item.icon;
      const iconMarkup = item.key === "dashboard" && icon === "controller" ? '<img src="icons/controller.svg" alt="">' : `<i data-lucide="${safeLucideName(icon)}"></i>`;
      return `<button type="button" class="sidebar-nav-button${navKeyFor() === item.key ? " active" : ""}" data-sidebar-page="${item.key}" aria-current="${navKeyFor() === item.key ? "page" : "false"}"><span class="sidebar-nav-icon" aria-hidden="true">${iconMarkup}</span><span>${esc(item.label)}</span></button>`;
    }).join("");
    window.lucide?.createIcons({ root: sidebar, attrs: { "aria-hidden": "true" } });
  }
  function syncPageNavigation() {
    document.body.dataset.page = page;
    document.title = `${config.name} · ${page === "settings" && settingsGroup ? settingsGroup : titles[page]}`;
    $$("#bottom-bar .nav-button").forEach(button => {
      const current = button.dataset.page === navKeyFor();
      button.classList.toggle("active", current);
      button.setAttribute("aria-current", current ? "page" : "false");
    });
    $$("#sidebar-nav .sidebar-nav-button").forEach(button => {
      const active = button.dataset.sidebarPage === navKeyFor();
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", String(active ? "page" : "false"));
    });
  }
  // Scroll position per page, so Back returns to the spot you left (e.g. the Metadata row in the middle of Settings).
  const scrollMemory = new Map();
  const sessionUiKey = `${config.key}_session_ui_v1`;
  const scrollKey = () => page === "settings" ? `settings/${settingsGroup || ""}` : page === "details" ? `details/${detailItemId || ""}` : page;
  const rememberScroll = () => scrollMemory.set(scrollKey(), window.scrollY);
  try { window.history.scrollRestoration = "manual"; } catch (_) {}
  const restoreScroll = () => {
    if (page === "achievements") { window.scrollTo({ top: 0, behavior: "auto" }); return; }
    const top = scrollMemory.get(scrollKey()) || 0;
    // A windowed grid was drawn for the top of the page while this restore was pending; redraw it for the restored position right away,
    // instead of waiting for a scroll event that can arrive before the grid is ready (which left the list blank until the next scroll or tap).
    // After the move the tiles near the screen are different ones, so their already-held posters are painted again right away.
    const refreshGrids = (force = true) => { try { virtualGrids.forEach(entry => { updateVirtualGrid(entry, force); observeDeferredImages(entry.grid); }); } catch (_) {} };
    window.scrollTo({ top, behavior: "auto" }); if (top) refreshGrids();
    if (top) requestAnimationFrame(() => { window.scrollTo({ top, behavior: "auto" }); refreshGrids(false); });
  };
  let lastVisibleScrollHash = location.hash || "#games", lastVisibleScrollY = Math.max(0, Math.round(window.scrollY || 0)), sessionUiWriteAt = 0;
  function saveSessionUi() {
    const hash = location.hash || "#games";
    let scrollY = Math.max(0, Math.round(window.scrollY || 0));
    if (document.hidden && scrollY === 0 && lastVisibleScrollHash === hash) scrollY = lastVisibleScrollY;
    try { localStorage.setItem(sessionUiKey, JSON.stringify({ hash, scrollY, at: Date.now() })); } catch (_) {}
  }
  window.addEventListener("scroll", () => {
    if (!document.hidden) {
      const hash = location.hash || "#games", nextY = Math.max(0, Math.round(window.scrollY || 0));
      if (hash !== lastVisibleScrollHash || nextY > 0 || lastVisibleScrollY === 0) { lastVisibleScrollHash = hash; lastVisibleScrollY = nextY; }
      if (Date.now() - sessionUiWriteAt > 250) { saveSessionUi(); sessionUiWriteAt = Date.now(); }
    }
  }, { passive: true });
  window.addEventListener("pagehide", saveSessionUi);
  // One press effect for every control: it dips while held and springs back on release. It animates the independent
  // "scale" property, which runs on the compositor and leaves whatever transform an element already has alone.
  // The dip waits a moment, so starting a scroll on a card or row does not make it flinch.
  const pressable = "button, [role=button], a.button, a.demo-poster-open, summary, .item-card, .watchlist-card, .profile-poster, .discover-catalog-card, .profile-stat-card, .stats-reference-table-row, .stats-overview-tile, .stats-destination, .steam-card, .mix-row";
  let pressed = null;
  const dip = state => { state.animation = state.element.animate([{ scale: 1 }, { scale: state.depth }], { duration: 90, easing: "ease-out", fill: "forwards" }); };
  function releasePress(event) {
    if (!pressed) return;
    const state = pressed;
    pressed = null;
    clearTimeout(state.timer);
    // A tap shorter than the delay still answers; a scroll (pointercancel) stays still.
    if (!state.animation && event?.type !== "pointerup") return;
    const from = state.animation ? state.depth : 1 - (1 - state.depth) * .7;
    state.animation?.cancel();
    state.element.animate([{ scale: from }, { scale: 1 }], { duration: 260, easing: "cubic-bezier(.3,1.5,.5,1)" });
  }
  document.addEventListener("pointerdown", event => {
    releasePress();
    const style = prefs.pressEffect || "shrink";
    if (style === "none" || prefs.reduceMotion || prefs.animationSpeed === "off" || event.button > 0) return;
    const element = event.target.closest?.(pressable);
    if (!element?.animate || element.disabled) return;
    // Wide rows move less than small buttons, so both read as the same amount of travel.
    const travel = element.offsetWidth > 240 ? .025 : .06;
    pressed = { element, depth: 1 - (style === "soft" ? travel / 2.5 : travel), animation: null };
    const state = pressed;
    state.timer = setTimeout(() => dip(state), 60);
  }, { passive: true });
  ["pointerup", "pointercancel", "dragstart"].forEach(type => document.addEventListener(type, releasePress, { passive: true }));
  // Marks artwork as arrived so its placeholder tint is dropped (load and error do not bubble).
  ["load", "error"].forEach(type => document.addEventListener(type, event => { const image = event.target;
    if (image?.tagName !== "IMG") return;
    image.dataset.loaded = "true";
    // A wide picture standing in for missing portrait art is shown whole rather than cropped to a sliver.
    image.dataset.shape = image.naturalWidth > image.naturalHeight * 1.15 ? "wide" : "tall";
    // Discover posters fill the rest of the frame with a blurred copy of the wide picture.
    const frame = image.closest(".discover-catalog-poster");
    if (!frame) return;
    frame.toggleAttribute("data-wide", image.dataset.shape === "wide");
    if (image.dataset.shape === "wide") frame.style.setProperty("--wide-art", `url("${image.currentSrc || image.src}")`);
  }, true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveSessionUi(); else { lastVisibleScrollHash = location.hash || "#games"; lastVisibleScrollY = Math.max(0, Math.round(window.scrollY || 0)); } });
  function goto(next, updateHistory = true, back = false) {
    // Leaving a settings sub-page: forget where it was scrolled so opening it again starts at the top.
    if (back && page === "settings" && settingsGroup) scrollMemory.delete(scrollKey());
    if (!back) rememberScroll();
    const previousPage = page;
    if (next === "search" || next === "dashboard") next = "library";
    if (next === "explore") next = "discover";
    const [nextPath, nextQuery = ""] = String(next).split("?");
    const [nextPage, nextSection] = nextPath.split("/");
    const returningToDiscover = previousPage === "details" && nextPage === "discover" && detailReturnPage.startsWith("discover");
    if (page === "details" && nextPage !== "details") detailStack = [];
    if (page === "details" && nextPage !== "details") { detailRequest++; detailLoading = false; }
    page = nextPage in titles ? nextPage : "games";
    if (previousPage === "details" && page !== "details" && !libraryLoading) {
      setTimeout(() => {
        const continueWarmup = () => page !== "details";
        Promise.resolve(window.SplitAppBackend?.cacheLibraryImages?.(items, { shouldContinue: continueWarmup })).catch(() => {})
          .then(() => window.SplitAppBackend?.cacheLibraryImages?.(items, { shouldContinue: continueWarmup }).catch(() => {}));
      }, 2500);
    }
    achievementId = page === "achievements" ? nextSection || "" : "";
    if (page !== "statistics") statsView = "overall";
    statsSubpage = page === "statistics" && statsSections.includes(nextSection) ? normalizeStatsSection(nextSection) : "";
    if (page !== "discover" && page !== "mix" && !(page === "details" && detailReturnPage === "discover") && !returningToDiscover) { discoverSource = ""; discoverQuery = ""; exploreQuery = ""; discoverSubmitted = ""; discoverRequestId++; discoverCache = null; }
    if (page === "discover" || page === "mix") discoverQuery = exploreQuery;
    if (page !== "add") { addMetadataQuery = ""; addMetadataRequestId++; entryDraftId = null; }
    if (page !== "settings") settingsGroup = null;
    if (page === "library") {
      const status = new URLSearchParams(nextQuery).get("status") || "";
      if (libraryRouteStatuses.has(status)) libraryState.status = status;
      else if (!back) libraryState.status = "all";
      if (!back) libraryState.pickedStatus = false;
      libraryState.favorites = false;
    }
    if (updateHistory) historyPush();
    document.body.dataset.navDir = back ? "back" : "forward";
    render(); syncPageNavigation();
    if (back) restoreScroll(); else window.scrollTo({ top: 0, behavior: "auto" });
    if (previousPage !== page && ["discover", "mix"].includes(previousPage) && ["discover", "mix"].includes(page) && exploreQuery.trim()) {
      if (page === "discover") submitDiscover(); else runMixSearch();
    }
  }
  function historyPush(replace = false) {
    const route = currentHistoryRoute();
    const url = new URL(location.href);
    url.search = "";
    if (page === "dashboard" && libraryQuery) url.searchParams.set("q", libraryQuery);
    url.hash = route;
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (`${location.pathname}${location.search}${location.hash}` !== nextUrl) {
      try { window.history[replace ? "replaceState" : "pushState"]({ page, settingsGroup }, "", nextUrl); } catch (_) {}
    }
  }
  function currentHistoryRoute() {
    return page === "details" && detailItemId && !detailPreview ? `details?id=${encodeURIComponent(detailItemId)}`
      : page === "achievements" && achievementId ? `achievements/${encodeURIComponent(achievementId)}`
      : page === "settings" && settingsGroup ? `settings/${settingsGroup}${settingsParam ? `?id=${encodeURIComponent(settingsParam)}` : ""}`
      : page === "discover" && discoverSource ? `discover?source=${encodeURIComponent(discoverSource)}`
      : page === "statistics" && statsSubpage ? `statistics/${statsSubpage}`
      : page === "library" && libraryRouteStatuses.has(libraryState.status) ? `library?status=${encodeURIComponent(libraryState.status)}` : page;
  }
  function historyReplace() {
    const url = new URL(location.href);
    url.search = "";
    if (page === "dashboard" && libraryQuery) url.searchParams.set("q", libraryQuery);
    url.hash = currentHistoryRoute();
    try { window.history.replaceState({ page, settingsGroup }, "", `${url.pathname}${url.search}${url.hash}`); } catch (_) {}
  }
  function navigateBackTo(route) {
    const [path, query = ""] = String(route || "dashboard").replace(/^#/, "").split("?");
    if (page === "settings" && settingsGroup) scrollMemory.delete(scrollKey()); else rememberScroll(); // before the target page/group replaces the current one
    if (path.split("/")[0] === "settings") {
      const section = path.split("/")[1] || "";
      settingsGroup = section === "manage-backups" ? "backups" : section || null;
      settingsParam = new URLSearchParams(query).get("id") || "";
    }
    goto(path || "dashboard", false, true);
    historyReplace();
  }
  function currentPageBackRoute() {
    const control = $("#page-content [data-back], #page-content .detail-page-heading [data-go], #page-content .profile-list-header > [data-go], #page-content .settings-page-heading .settings-back[href]");
    if (!control || getComputedStyle(control).display === "none") return "";
    if (control.dataset.go) return control.dataset.go;
    return new URL(control.getAttribute("href") || "#dashboard", location.href).hash;
  }

  // Cheap size estimate (sampled) instead of serialising the whole library on every Settings render.
  let libraryBytesCache = { key: "", value: 0 };
  function estimateLibraryBytes() {
    const key = `${localMutationRevision}|${items.length}`;
    if (libraryBytesCache.key === key) return libraryBytesCache.value;
    const step = Math.max(1, Math.floor(items.length / 40));
    let sampled = 0, bytes = 0;
    for (let index = 0; index < items.length; index += step) { bytes += JSON.stringify(items[index]).length; sampled++; }
    const value = Math.round((sampled ? bytes / sampled * items.length : 0) + JSON.stringify(history).length + JSON.stringify(prefs).length);
    libraryBytesCache = { key, value };
    return value;
  }
  function pageContext() {
    syncSplashStyle();
    let logEntries = [], changeLog = [];
    const onLogPage = page === "settings" && (settingsGroup === "logcat" || settingsGroup === "history");
    if (onLogPage) loadFullLog(settingsGroup);
    try { const savedChanges = JSON.parse(localStorage.getItem(changeKey) || "[]"); if (Array.isArray(savedChanges)) changeLog = savedChanges; } catch (_) {}
    try { const savedLogs = JSON.parse(localStorage.getItem(`${storageKey}_log`) || "[]"); if (Array.isArray(savedLogs)) logEntries = normalizeLogRows(savedLogs); } catch (_) {}
    // The saved file may be older (or empty) next to what this device holds locally, e.g. on a phone that stays open for days: show both.
    if (fullLogs.logcat && settingsGroup === "logcat") logEntries = mergeLogLists(fullLogs.logcat, logEntries);
    if (fullLogs.history && settingsGroup === "history") changeLog = mergeLogLists(fullLogs.history, changeLog);
    const libraryStatus = page === "library" ? new URLSearchParams(location.hash.split("?")[1] || "").get("status") || "" : "";
    return { thumbJob: page === "thumbnails" ? thumbJobView() : null, steamPage: Object.assign(steamPageState, { rows: page === "steam" ? steamRows() : null }), packBackfill: packBackfillView(), artScan: artScanView(), artworkStatusMarkup, setup: setupState, statsView, gamesTab, gamesView, libraryState, libraryStatus, libraryLoading, selectMode, favoritePickerMode, statusOptions, protectedStatuses: PROTECTED_STATUSES, libraryStatusGroups, achievementId, logQuery, logFrom, logTo, changeLog, settingsOrigin, exportOptions, itemCount: items.length, statsLimits, storagePersistence, libraryBytes: page === "settings" ? estimateLibraryBytes() : 0, dataRevision: localMutationRevision, dashboardRendered: dashboardRenderedCounts(), syncJob, syncCounts, syncShown, reviewShown, syncBackHref, reviewItems: page === "sync" ? items.filter(item => item.matchReview?.length).map(item => ({ ...item, matchReview: item.matchReview.map(flag => ({ ...flag, name: window.SplitAppSources?.list?.().find(source => source.key === flag.key)?.name || flag.key })) })) : [], config, prefs, items, history, logEntries, activeCategory, libraryQuery, discoverQuery, addMetadataQuery, mixQuery: exploreQuery, importState, nativeAndroid, dashboardPageSize, statsRange, statsSubpage, statsActivityDate, settingsGroup, settingsParam, settingsFrom, discoverSource, dashboardStatusFilter, dashboardPlatformFilter, matchesPlatform, detailItemId, detailPreview, detailStackSize: detailStack.length, detailTab, detailEditMode, editingItem: itemById(entryDraftId) || null, addReturnPage, navItems, metadataSourceFilter, performanceBenchmark, performanceBenchmarkSelection,
      detailData, detailError, detailLoading, detailReturnPage, detailRestorePending, trashRows: page === "settings" && settingsGroup === "trash" ? readTrash() : [], category, labelCategory, defaultStatus, esc, safeLucideName, isLocalImageUrlAvailable: localImageUrlAvailable };
  }
  function dashboardSortedItems(context = pageContext()) {
    const cacheKey = [localMutationRevision, libraryQuery, activeCategory, dashboardPlatformFilter, prefs.dashboardSort, prefs.favoritesOnly].join("|");
    if (dashboardSortedItemsCache?.key !== cacheKey) {
      const library = window.SplitAppLibrary.create(context);
      dashboardSortedItemsCache = { key: cacheKey, items: library.dashboardItems(null, libraryQuery).filter(item => matchesPlatform(item)) };
    }
    return dashboardSortedItemsCache.items;
  }
  // Update one rendered card in place. A full render() would reset every lazy-loaded
  // group to its first batch and jump the scroll position while metadata syncs.
  function patchDashboardCard(itemId) {
    const node = document.querySelector(`#page-content [data-item="${CSS.escape(String(itemId))}"]`);
    const item = itemById(String(itemId));
    if (!node || !item) return;
    const template = document.createElement("template");
    template.innerHTML = window.SplitAppLibrary.create(pageContext()).card(item).trim();
    const fresh = template.content.firstElementChild;
    if (!fresh) return;
    node.replaceWith(fresh);
    observeDeferredImages(fresh);
    window.lucide?.createIcons({ root: fresh, attrs: { "aria-hidden": "true" } });
  }
  // Remember how many cards each group has loaded so any full render() restores
  // them instead of collapsing back to the first batch.
  let dashboardRenderedState = { sig: "", counts: {} };
  const dashboardSignature = () => [prefs.favoritesOnly, libraryQuery, activeCategory, dashboardPlatformFilter, dashboardStatusFilter, prefs.dashboardSort, prefs.dashboardGroupBy, prefs.dashboardView].join("|");
  function dashboardRenderedCounts() {
    if (dashboardRenderedState.sig !== dashboardSignature()) dashboardRenderedState = { sig: dashboardSignature(), counts: {} };
    return dashboardRenderedState.counts;
  }
  // Long lists: cards far above/below the viewport are emptied (keeping their exact height
  // so nothing shifts) and rebuilt just before they scroll back into view. DOM size and
  // memory therefore stay flat however many games have been scrolled through.
  const TRIM_MIN_CARDS = 160, TRIM_DISTANCE = 3.5;
  let trimQueued = false, trimObserver = null;
  function hydrateTrimmedCard(node) {
    if (!node.isConnected || !node.dataset.trimmed) return;
    const item = itemById(String(node.dataset.item));
    if (!item) return;
    const template = document.createElement("template");
    template.innerHTML = window.SplitAppLibrary.create(pageContext()).card(item).trim();
    const fresh = template.content.firstElementChild;
    if (!fresh) return;
    trimObserver?.unobserve(node);
    node.replaceWith(fresh);
    observeDeferredImages(fresh);
    window.lucide?.createIcons({ root: fresh, attrs: { "aria-hidden": "true" } });
  }
  function trimFarCards() {
    trimQueued = false;
    if (page !== "dashboard") return;
    const limit = window.innerHeight * TRIM_DISTANCE;
    $$("[data-dashboard-items]").forEach(list => {
      if (list.children.length < TRIM_MIN_CARDS) return;
      for (const card of list.children) {
        if (card.dataset.trimmed || !card.classList.contains("dashboard-card")) continue;
        const rect = card.getBoundingClientRect();
        if (rect.bottom > -limit && rect.top < window.innerHeight + limit) continue;
        card.style.height = `${rect.height}px`;
        card.dataset.trimmed = "1";
        card.replaceChildren();
        if (!trimObserver && window.IntersectionObserver) {
          trimObserver = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) hydrateTrimmedCard(entry.target); }), { rootMargin: `${Math.round(window.innerHeight * 2)}px 0px` });
        }
        trimObserver?.observe(card);
      }
    });
  }
  window.addEventListener("scroll", () => {
    if (trimQueued || page !== "dashboard") return;
    trimQueued = true;
    setTimeout(() => requestAnimationFrame(trimFarCards), 400);
  }, { passive: true });
  function dashboardGroupItems(groupKey) {
    const groupBy = prefs.dashboardGroupBy || "status";
    const sortedItems = dashboardSortedItems();
    if (groupBy === "status") return sortedItems.filter(item => item.status === groupKey);
    let games = sortedItems;
    if (dashboardStatusFilter !== "all") games = games.filter(item => item.status === dashboardStatusFilter);
    if (groupBy === "category") return games.filter(item => String(item.category || "other") === groupKey);
    if (groupBy === "release") return games.filter(item => String(item.year || "Unknown release date") === groupKey);
    return games;
  }
  function loadDashboardMore(button) {
    const status = button.dataset.dashboardLoadMore;
    const offset = Number(button.dataset.offset) || 0;
    const games = button._dashboardItems || [];
    const batch = games.slice(offset, offset + dashboardPageSize);
    const target = $(`[data-dashboard-items="${CSS.escape(status)}"]`, button.closest("[data-dashboard-status-group]"));
    if (!target || !batch.length) { button.remove(); return; }
    const library = window.SplitAppLibrary.create(pageContext());
    target.insertAdjacentHTML("beforeend", batch.map(library.card).join(""));
    const addedCards = [...target.children].slice(-batch.length);
    addedCards.forEach((card, index) => {
      if (prefs.reduceMotion || nativeAndroid) return;
      card.classList.add("dashboard-card-enter");
      card.style.setProperty("--dashboard-enter-order", String(Math.min(index, 7)));
      const clearEntrance = () => {
        card.classList.remove("dashboard-card-enter");
        card.style.removeProperty("--dashboard-enter-order");
      };
      card.addEventListener("animationend", clearEntrance, { once: true });
      setTimeout(clearEntrance, 900);
    });
    addedCards.forEach(card => observeDeferredImages(card));
    const nextOffset = offset + batch.length;
    target.dataset.renderedCount = String(nextOffset);
    dashboardRenderedCounts()[status] = nextOffset;
    button.dataset.offset = String(nextOffset);
    const remaining = Math.max(0, games.length - nextOffset);
    if (!remaining) {
      dashboardLazyObserver?.unobserve(button);
      button.remove();
      return;
    }
    button.textContent = `Load more · ${remaining} remaining`;
    button.setAttribute("aria-label", `Load more ${status} games; ${remaining} remaining`);
  }
  function observeDashboardLoaders() {
    dashboardLazyObserver?.disconnect();
    dashboardLazyObserver = null;
    if (page !== "dashboard") return;
    const loaders = $$("[data-dashboard-load-more]");
    if (!loaders.length) return;
    loaders.forEach(button => { button._dashboardItems = dashboardGroupItems(button.dataset.dashboardLoadMore); });
    if (!window.IntersectionObserver) return;
    dashboardLazyObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const button = entry.target;
      if (dashboardLoadPending) return;
      dashboardLazyObserver.unobserve(button);
      dashboardLoadPending = true;
      requestAnimationFrame(() => {
        loadDashboardMore(button);
        dashboardLoadPending = false;
        if (button.isConnected && button.dataset.offset < button._dashboardItems.length) dashboardLazyObserver.observe(button);
      });
    }), { rootMargin: "0px 0px 1500px 0px" });
    loaders.forEach(button => dashboardLazyObserver.observe(button));
  }
  function deferredImageSource(image) {
    return image?.dataset.lazySrc || image?.dataset.onlineFallback || "";
  }
  function setDeferredImageSource(image, source) {
    if (!image?.isConnected) return;
    if ((image.dataset.localOnly === "true" || !navigator.onLine) && /^https?:\/\//i.test(String(source || ""))) source = "";
    if (nativeAndroid && image.closest(".dashboard-card") && source) image.dataset.dashboardCacheSrc = source;
    delete image.dataset.localItemId;
    delete image.dataset.lazySrc;
    if (source) {
      image.addEventListener("load", () => { image.hidden = false; if (image.nextElementSibling) image.nextElementSibling.hidden = true; }, { once: true });
      image.hidden = false;
      image.src = source;
    }
    else { image.hidden = true; if (image.nextElementSibling) image.nextElementSibling.hidden = false; }
  }
  // Device artwork cache (IndexedDB blobs). Order for every cover: cache -> online (instant, HTTP-cached)
  // -> saved-folder files. The slow Android folder (SAF) is only used to fill the cache in the
  // background, never in front of what the user is looking at.
  const thumbUrlCache = new Map(); // "key|sig" -> blob: URL
  const thumbKeyIndex = new Map(); // item key -> cache key currently held
  const staleThumbGenerations = new Set();
  const thumbKeyOf = (item, landscape) => `${item.id}:${landscape ? "l" : "p"}`;
  // A cover the user picked has its own identity, so the library poster saved for the previous cover is never reused for it.
  const thumbSigOf = item => item.customCover ? `u:${artUrlHash(String(item.customCover))}` : String(item.localImageFingerprint || item.thumbnailPath || "");
  const imageUrlIsLive = url => [...document.images].some(image => image.currentSrc === url || image.src === url);
  function localImageUrlAvailable(url) {
    if (!/^blob:/i.test(String(url || ""))) return true;
    return [...thumbUrlCache.values()].includes(String(url)) || Boolean(window.SplitAppBackend?.isImageObjectUrlAvailable?.(url));
  }
  // Bounded session cache: past the limit, the oldest poster URLs that are not on screen are released (the poster blob stays in
  // the database and is re-read in a moment if it scrolls back), so memory stays flat however far you scroll.
  function trimThumbCache() {
    // Session cache size follows Settings → Memory (poster images kept ready); the saved thumbnail cache has its own limit in Storage.
    const { max: maximum, keep } = ({ auto: { max: 900, keep: 600 }, low: { max: 400, keep: 250 }, minimum: { max: 150, keep: 100 }, off: { max: 1500, keep: 1000 } }[prefs.libraryMemory] || { max: 900, keep: 600 });
    const live = new Set([...document.images].map(image => image.currentSrc || image.src));
    for (const cacheKey of staleThumbGenerations) {
      const url = thumbUrlCache.get(cacheKey), key = cacheKey.slice(0, cacheKey.lastIndexOf("|"));
      if (!url || thumbKeyIndex.get(key) === cacheKey) { staleThumbGenerations.delete(cacheKey); continue; }
      if (live.has(url)) continue;
      URL.revokeObjectURL(url); thumbUrlCache.delete(cacheKey); staleThumbGenerations.delete(cacheKey);
    }
    if (thumbUrlCache.size <= maximum) return;
    for (const [cacheKey, url] of thumbUrlCache) {
      if (thumbUrlCache.size <= keep) break;
      if (live.has(url)) continue;
      URL.revokeObjectURL(url); thumbUrlCache.delete(cacheKey); staleThumbGenerations.delete(cacheKey);
      const key = cacheKey.slice(0, cacheKey.lastIndexOf("|"));
      if (thumbKeyIndex.get(key) === cacheKey) thumbKeyIndex.delete(key);
    }
  }
  function rememberThumbUrl(key, sig, url) {
    const cacheKey = `${key}|${sig}`;
    const existing = thumbUrlCache.get(cacheKey);
    if (existing) { URL.revokeObjectURL(url); return existing; }
    const previous = thumbKeyIndex.get(key);
    if (previous && previous !== cacheKey) {
      const old = thumbUrlCache.get(previous);
      if (old && imageUrlIsLive(old)) staleThumbGenerations.add(previous);
      else if (old) { URL.revokeObjectURL(old); thumbUrlCache.delete(previous); staleThumbGenerations.delete(previous); }
    }
    thumbUrlCache.set(cacheKey, url); thumbKeyIndex.set(key, cacheKey);
    trimThumbCache();
    return url;
  }
  window.addEventListener("pagehide", () => { for (const url of thumbUrlCache.values()) URL.revokeObjectURL(url); thumbUrlCache.clear(); thumbKeyIndex.clear(); staleThumbGenerations.clear(); });
  async function cachedThumbUrls(entries) {
    const found = new Map();
    const need = [];
    entries.forEach(([key, sig]) => { const url = thumbUrlCache.get(`${key}|${sig}`); if (url) found.set(key, url); else need.push([key, sig]); });
    if (need.length && window.SplitAppIDB?.getThumbs) {
      try {
        const sigByKey = new Map(need);
        // Each new blob link blocks for a few milliseconds, so yield between small groups.
        let made = 0;
        for (const [key, blob] of await window.SplitAppIDB.getThumbs(need)) {
          if (made && made % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
          made++;
          found.set(key, rememberThumbUrl(key, sigByKey.get(key), URL.createObjectURL(blob)));
        }
      } catch (_) {}
    }
    return found;
  }
  // fetch() decodes data: URLs natively (off the JS thread); the old atob loop blocked the UI for every cover.
  // Grid posters are shown at about 130 css px, so the stored grid copy is shrunk to a 420 px long edge (WebP). That makes each
  // poster several times smaller to read from the database and decode, which is what keeps big grids smooth. The detail page
  // keeps using the full artwork.
  const THUMB_EDGE = 420;
  async function shrinkThumbBlob(blob) {
    try {
      if (!blob || blob.size < 24000 || typeof createImageBitmap !== "function") return blob;
      const bitmap = await createImageBitmap(blob);
      const scale = Math.min(1, THUMB_EDGE / Math.max(bitmap.width, bitmap.height));
      if (scale >= 1) { bitmap.close?.(); return blob; }
      const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
      let out = null;
      if (typeof OffscreenCanvas === "function") {
        const canvas = new OffscreenCanvas(width, height); canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
        out = await canvas.convertToBlob({ type: "image/webp", quality: 0.82 });
      } else {
        const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
        out = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
      }
      bitmap.close?.();
      return out && out.size && out.size < blob.size ? out : blob;
    } catch (_) { return blob; }
  }
  async function dataUrlToBlob(dataUrl) {
    if (/^blob:/i.test(dataUrl || "")) { try { return await shrinkThumbBlob(await (await fetch(dataUrl)).blob()); } catch (_) { return null; } }
    if (!/^data:[^;,]+;base64,/i.test(dataUrl || "")) return null;
    try { return await shrinkThumbBlob(await (await fetch(dataUrl)).blob()); } catch (_) { return null; }
  }
  // A poster found by the slow path is saved to the thumbnail cache once, so the next draw is a fast cache hit instead of another lookup.
  const thumbSaveRequested = new Set();
  function saveThumbOnce(item, source) {
    const key = `${thumbKeyOf(item, false)}|${thumbSigOf(item)}`;
    if (thumbSaveRequested.has(key)) return;
    thumbSaveRequested.add(key);
    cacheThumbFromItem(item, source).catch(() => thumbSaveRequested.delete(key));
  }
  async function cacheThumbFromItem(item, source) {
    const blob = await dataUrlToBlob(source);
    if (!blob) return;
    // Hold it in the session cache right away so the next draw of this poster is instant, then save it for the next launch.
    try { rememberThumbUrl(thumbKeyOf(item, false), thumbSigOf(item), URL.createObjectURL(blob)); } catch (_) {}
    if (window.SplitAppIDB?.putThumbs) { try { await window.SplitAppIDB.putThumbs([[thumbKeyOf(item, false), thumbSigOf(item), blob]]); } catch (_) {} }
  }
  // Background: copy covers from the saved folder into the cache a few at a time (portrait only).
  let thumbFillRunning = false;
  // ---- Artwork folder check: read-only scan of the selected folder (Settings -> Storage -> Artwork folder). Lists folders only. ----------
  const artScanKey = `${storageKey}_art_scan_v1`;
  const artScan = { running: false, stop: false, progress: null };
  const artScanSaved = () => { try { return JSON.parse(localStorage.getItem(artScanKey) || "null"); } catch (_) { return null; } };
  const artScanAvailable = () => Boolean(nativeAndroid && window.SplitAppBackend?.inspectArtworkFiles);
  const artScanMb = bytes => `${(Number(bytes || 0) / 1048576).toFixed(1)} MB`;
  const artDuration = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
  // Markup for one status block (headline, progress bar, note, detail rows) on the Artwork settings page. Painted live while a job runs.
  function artworkStatusMarkup(view) {
    if (!view) return "";
    const percent = view.percent == null ? null : Math.max(0, Math.min(100, Math.round(view.percent)));
    const bar = percent == null ? "" : `<div class="art-progress${view.running ? " running" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>`;
    const rows = (view.rows || []).map(([label, value]) => `<div class="storage-breakdown-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("");
    return `<div class="art-status-head"><strong>${esc(view.headline || "")}</strong>${percent == null ? "" : `<span>${percent}%</span>`}</div>${bar}<p class="storage-note">${esc(view.text || "")}</p>${rows}`;
  }
  function artScanView() {
    if (!artScanAvailable()) return { available: false, headline: "Not available", text: !nativeAndroid ? "Checking the artwork folder is available in the Android app." : "Choose a storage folder in Settings → Backups first." };
    const saved = artScanSaved(), p = artScan.progress;
    let headline = "Not checked yet", text = "Counts items with a pack, with picture files only and with neither, and how much space they use. It only lists the folder; nothing is written or deleted.";
    let rows = [], percent = null;
    if (artScan.running) {
      headline = "Checking the artwork folder";
      percent = p && p.total ? p.done / p.total * 100 : 0;
      text = p ? `${p.done} of ${p.total} folders checked.` : "Listing the storage folder…";
      if (p && p.total) rows = [["Folders checked", `${p.done} of ${p.total}`], ["Elapsed", artDuration(Date.now() - artScan.startedAt)]];
    } else if (saved) {
      headline = "Last check"; percent = 100;
      text = `Checked ${new Date(saved.checkedAt).toLocaleString()}.`;
      const titleOf = id => items.find(item => String(item.id) === String(id))?.title || id;
      rows = [["Items with a pack", saved.withPack], ["Items with picture files only", saved.legacyOnly], ["Items with only a poster thumbnail", saved.thumbOnly || 0], ["Items with no artwork files", saved.neither], ["Artwork in the folder", artScanMb(saved.bytes)], ["In packs", artScanMb(saved.packBytes)], ["In picture files", artScanMb(saved.legacyBytes)], ["Poster thumbnails", artScanMb(saved.thumbBytes)]];
      Object.entries(saved.byCategory || {}).forEach(([key, row]) => rows.push([`${key}: ${row.titles} items, ${row.withPack} with a pack`, artScanMb(row.bytes)]));
      (saved.largest || []).forEach(row => rows.push([`Largest: ${titleOf(row.id)}${row.pack ? " (pack)" : ` (${row.images} pictures)`}`, artScanMb(row.bytes)]));
    }
    return { available: true, running: artScan.running, headline, percent, text, rows };
  }
  function paintArtScan() {
    const view = artScanView();
    const box = document.getElementById("art-scan-status");
    if (box) box.innerHTML = artworkStatusMarkup(view);
    const label = document.querySelector('[data-storage-action="art-folder-scan"] strong');
    if (label) label.textContent = view.running ? "Stop checking" : "Check artwork folder";
  }
  async function runArtScan() {
    if (artScan.running || !artScanAvailable()) return;
    artScan.running = true; artScan.stop = false; artScan.progress = null; artScan.startedAt = Date.now(); paintArtScan();
    let result = null;
    try { result = await window.SplitAppBackend.inspectArtworkFiles({ shouldStop: () => artScan.stop, onProgress: progress => { artScan.progress = progress; paintArtScan(); } }); }
    catch (error) { recordLog("warning", `Artwork folder check failed: ${error?.message || error}`); }
    const stopped = artScan.stop;
    artScan.running = false; artScan.stop = false;
    if (result && !result.unavailable && !stopped) { try { localStorage.setItem(artScanKey, JSON.stringify(result)); } catch (_) {} }
    if (page === "settings") render(); else paintArtScan();
    toast(stopped ? "Stopped checking the artwork folder." : result?.unavailable ? "Choose a storage folder first." : "Artwork folder checked.");
  }
  // ---- Artwork packs: build art.pack for existing game folders (manual button in Settings -> Storage, and once automatically) ----------
  // Additive only: legacy image files are never deleted, complete packs are skipped, and it pauses while the app is hidden, the user is scrolling or tapping, or a metadata sync is running.
  const packBackfillKey = `${storageKey}_art_pack_backfill_v1`;
  const packBackfill = { running: false, stop: false, auto: false, progress: null, lastInputAt: 0, autoTries: 0 };
  ["scroll", "touchstart", "pointerdown", "wheel"].forEach(type => window.addEventListener(type, () => { packBackfill.lastInputAt = Date.now(); }, { passive: true, capture: true }));
  const packBackfillSaved = () => { try { return JSON.parse(localStorage.getItem(packBackfillKey) || "null"); } catch (_) { return null; } };
  const packBackfillAvailable = () => Boolean(nativeAndroid && window.SplitAppBackend?.backfillArtPacks && prefs.imageStorage !== "online" && prefs.artworkFormat !== "images");
  function packBackfillRows(s, total) {
    const rows = [["Checked", `${s.checked || 0} of ${total || s.total || s.checked || 0}`], ["Packs built", s.migrated || 0], ["Already complete", s.alreadyPacked || 0]];
    if (s.skippedSmall != null) rows.push(["Skipped (one picture)", s.skippedSmall]);
    rows.push(["No artwork files", s.noArtwork || 0], ["Folder not found", s.noFolder || 0], ["Failed", s.failed || 0]);
    return rows;
  }
  function packBackfillView() {
    if (!packBackfillAvailable()) {
      const reason = !nativeAndroid ? "Artwork packs are built in the Android app." : prefs.imageStorage === "online" ? "Artwork is set to online only, so there is nothing to pack. Change image storage first." : prefs.artworkFormat === "images" ? "Artwork files is set to Images only. Choose Images and packs or Packs only below." : "Not available on this device.";
      return { available: false, headline: "Not available", text: reason };
    }
    const saved = packBackfillSaved(), p = packBackfill.progress;
    let headline, text, rows = [], percent = null;
    if (packBackfill.running) {
      const total = p?.total || items.length, checked = p?.checked || 0, elapsed = Date.now() - packBackfill.startedAt;
      headline = packBackfill.auto ? "Building packs (started automatically)" : "Building packs";
      percent = total ? checked / total * 100 : 0;
      text = p?.indexing ? "Reading the storage folder (the first step is slow on a large library)…" : p?.working && p.current ? `Working on “${p.current}”…` : p ? "Working…" : "Starting…";
      if (p) { rows = packBackfillRows(p, total); if (p.current) rows.push(["Current", p.current]); }
      rows.push(["Elapsed", artDuration(elapsed)]);
      if (checked >= 3 && total > checked) rows.push(["Time left (estimate)", artDuration(elapsed / checked * (total - checked))]);
    } else if (saved?.summary) {
      const total = saved.total || saved.summary.total || saved.summary.checked;
      headline = saved.done ? "Finished" : "Stopped"; percent = saved.done ? 100 : (total ? saved.summary.checked / total * 100 : null);
      text = saved.done ? `Finished ${new Date(saved.at).toLocaleString()}.` : `Stopped at ${saved.summary.checked} of ${total}. Running it again skips packs that are already complete.`;
      rows = packBackfillRows(saved.summary, total);
      if (saved.duration) rows.push(["Took", artDuration(saved.duration)]);
    } else {
      headline = "Not run yet"; text = "Packs group each item's pictures into one file in your storage folder so it opens faster; your image files are not changed or deleted.";
    }
    return { available: true, running: packBackfill.running, headline, percent, text, rows };
  }
  function paintPackBackfill() {
    const view = packBackfillView();
    const box = document.getElementById("pack-backfill-status");
    if (box) box.innerHTML = artworkStatusMarkup(view);
    const label = document.querySelector('[data-storage-action="art-pack-backfill"] strong');
    if (label) label.textContent = view.running ? "Stop building packs" : "Build artwork packs";
  }
  async function runPackBackfill({ auto = false } = {}) {
    if (packBackfill.running || !packBackfillAvailable() || !items.length) return;
    packBackfill.running = true; packBackfill.stop = false; packBackfill.auto = auto; packBackfill.startedAt = Date.now(); packBackfill.progress = { checked: 0, total: items.length, migrated: 0, failed: 0 };
    paintPackBackfill();
    let summary = null;
    try {
      summary = await window.SplitAppBackend.backfillArtPacks(items.slice(), {
        shouldStop: () => packBackfill.stop,
        beforeEach: async () => {
          // Wait for quiet: visible app, no recent scrolling or tapping, no metadata sync in flight.
          while (!packBackfill.stop && (document.hidden || (auto && Date.now() - packBackfill.lastInputAt < 2500) || (auto && syncJob && !syncJob.finished && !syncJob.paused))) await new Promise(resolve => setTimeout(resolve, 1000));
        },
        onProgress: progress => { packBackfill.progress = { ...progress }; paintPackBackfill(); }
      });
    } catch (error) { recordLog("warning", `Artwork pack build failed: ${error?.message || error}`); }
    const stopped = packBackfill.stop;
    packBackfill.running = false; packBackfill.stop = false;
    if (summary && !summary.unavailable) {
      try { localStorage.setItem(packBackfillKey, JSON.stringify({ done: !stopped && summary.checked >= items.length - 1, format: prefs.artworkFormat, at: Date.now(), total: items.length, duration: Date.now() - packBackfill.startedAt, summary })); } catch (_) {}
      recordLog("info", `Artwork packs ${stopped ? "stopped" : "finished"}: ${summary.migrated} built, ${summary.alreadyPacked} already complete, ${summary.failed} failed.`);
    }
    paintPackBackfill();
    if (!auto) toast(stopped ? "Stopped building artwork packs." : "Artwork packs are up to date.");
  }
  // Once, in the background, after start-up; retried a few times if the app is busy. A finished run is remembered and never repeats on its own.
  function scheduleAutoPackBackfill(delayMs = 60000) {
    setTimeout(() => {
      if (!packBackfillAvailable() || (packBackfillSaved()?.done && packBackfillSaved()?.format === prefs.artworkFormat) || packBackfill.running) return;
      if (packBackfill.autoTries++ >= 6) return;
      if (document.hidden || (syncJob && !syncJob.finished && !syncJob.paused) || Date.now() - packBackfill.lastInputAt < 5000) { scheduleAutoPackBackfill(5 * 60000); return; }
      runPackBackfill({ auto: true }).catch(() => {});
    }, delayMs);
  }
  const thumbFillTried = new Set();
  // Hold every saved poster's URL in memory (a few dozen at a time, between idle moments), so drawing the list, scrolling to a far
  // row or coming back from a title paints from memory instead of waiting on one database read per poster.
  async function primeThumbUrls() {
    // Never prime more than the memory setting keeps, or the cache would trim straight after loading them.
    const keep = ({ auto: 600, low: 250, minimum: 100, off: 1000 }[prefs.libraryMemory] || 600);
    const wanted = items.map(item => [thumbKeyOf(item, false), thumbSigOf(item)]).filter(([key, sig]) => !thumbUrlCache.has(`${key}|${sig}`)).slice(0, Math.max(0, keep - thumbUrlCache.size));
    for (let offset = 0; offset < wanted.length; offset += 40) {
      // Database reads do not block the page, so only a macrotask break is needed between batches.
      await new Promise(resolve => setTimeout(resolve, 0));
      try { await cachedThumbUrls(wanted.slice(offset, offset + 40)); } catch (_) {}
    }
  }
  // Thumbnails page: rebuilds every list poster with live progress (started from the profile menu).
  const thumbJob = { running: false, stop: false, paused: false, phase: "idle", message: "", startedAt: 0, finishedAt: 0, posters: { total: 0, done: 0, downloaded: 0, failed: 0, missing: 0 }, sources: { total: 0, done: 0, failed: 0, achievements: 0 }, media: { total: 0, done: 0, images: 0 }, achievements: { total: 0, done: 0 }, packs: { total: 0, done: 0, built: 0 }, folder: { total: 0, done: 0, failed: 0 }, current: "", log: [] };
  let thumbJobTimer = 0;
  function thumbJobPaint() {
    if (page !== "thumbnails" || thumbJobTimer || document.hidden) return;
    thumbJobTimer = setTimeout(() => { thumbJobTimer = 0; if (page === "thumbnails") render(); }, 400);
  }
  async function thumbJobGate() { while (thumbJob.paused && !thumbJob.stop) await new Promise(resolve => setTimeout(resolve, 400)); }
  function thumbJobLog(text) { thumbJob.log.unshift(`${new Date().toLocaleTimeString()} ${text}`); thumbJob.log.length = Math.min(thumbJob.log.length, 40); }
  function thumbJobView() { return { ...thumbJob, posters: { ...thumbJob.posters }, sources: { ...thumbJob.sources }, media: { ...thumbJob.media }, achievements: { ...thumbJob.achievements }, packs: { ...thumbJob.packs }, folder: { ...thumbJob.folder }, log: [...thumbJob.log], online: navigator.onLine, available: nativeAndroid && Boolean(window.SplitAppIDB?.putThumbs) }; }
  async function runThumbJob() {
    if (thumbJob.running) return;
    if (!nativeAndroid || !window.SplitAppIDB?.putThumbs) { thumbJob.message = "Thumbnail refresh needs the Android app."; thumbJobPaint(); return; }
    Object.assign(thumbJob, { running: true, stop: false, paused: false, phase: "posters", message: "", startedAt: Date.now(), finishedAt: 0, current: "", log: [], posters: { total: 0, done: 0, downloaded: 0, failed: 0, missing: 0 }, sources: { total: 0, done: 0, failed: 0, achievements: 0 }, media: { total: 0, done: 0, images: 0 }, achievements: { total: 0, done: 0 }, packs: { total: 0, done: 0, built: 0 }, folder: { total: 0, done: 0, failed: 0 } });
    thumbJobLog("Started."); thumbJobPaint();
    try {
      thumbFillTried.clear();
      while (thumbFillRunning) await new Promise(resolve => setTimeout(resolve, 1000));
      thumbJob.current = "Reading saved pictures from the folder"; thumbJobPaint();
      await fillThumbCache();
      const have = new Set(((await window.SplitAppIDB.listThumbKeys()) || []).map(row => row[0]));
      thumbJob.posters.total = items.length; thumbJob.posters.done = items.filter(item => have.has(thumbKeyOf(item, false))).length;
      const posterUrl = item => String(item.customCover || item.image || item.cachedDetails?.portraitImage || "");
      const todo = items.filter(item => !have.has(thumbKeyOf(item, false)) && /^https:\/\//i.test(posterUrl(item)));
      let index = 0;
      if (todo.length && navigator.onLine && window.SplitAppBackend?.makeThumbnail) {
        const worker = async () => {
          while (index < todo.length) {
            await thumbJobGate(); if (thumbJob.stop) break;
            const item = todo[index++];
            thumbJob.current = item.title || "";
            try {
              const image = await window.SplitAppBackend.makeThumbnail(posterUrl(item), 342);
              const blob = image?.base64Content ? await dataUrlToBlob(`data:${image.mimeType || "image/webp"};base64,${image.base64Content}`) : null;
              if (!blob) throw new Error("no image");
              await window.SplitAppIDB.putThumbs([[thumbKeyOf(item, false), thumbSigOf(item), blob]]);
              thumbJob.posters.done += 1; thumbJob.posters.downloaded += 1;
            } catch (_) { thumbJob.posters.failed += 1; thumbJobLog(`No poster: ${item.title || item.id}`); }
            thumbJobPaint();
          }
        };
        await Promise.all([worker(), worker(), worker()]);
      } else if (todo.length) thumbJobLog("Offline: titles without a saved picture were skipped.");
      thumbJob.posters.missing = Math.max(0, thumbJob.posters.total - thumbJob.posters.done);
      thumbJobLog(`Posters: ${thumbJob.posters.done} of ${thumbJob.posters.total} ready.`);
      // Linked sources: games whose saved details lack the screenshot / achievement sections (or never had a linked-source check) are fetched
      // once through every linked source, so RAWG's screenshots and achievements, HowLongToBeat and the others are all kept on the device.
      const games = items.filter(item => item.category === "game");
      const hasSection = (details, pattern) => (details?.sections || []).some(section => pattern.test(String(section?.title || "")) && (section.items || []).length);
      const stored = new Map();
      const storedDetails = async item => { if (!stored.has(item.id)) { let row = item.cachedDetails || null; if (!row) { try { row = await window.SplitAppIDB.getDetails?.(item.id); } catch (_) {} } stored.set(item.id, row || null); } return stored.get(item.id); };
      if (!thumbJob.stop && navigator.onLine && prefs.metadataMode !== "offline" && window.SplitAppDetails?.load) {
        thumbJob.phase = "sources"; thumbJob.current = "Checking saved details"; thumbJobPaint();
        const need = [];
        for (const item of games) {
          if (!item.metadataSource || !item.providerId) continue;
          const row = await storedDetails(item);
          const hasMedia = hasSection(row, /screenshot|gallery|media/i), hasAch = hasSection(row, /achievement/i);
          if (hasAch) thumbJob.sources.achievements += 1;
          if (!row || !hasMedia || (!hasAch && !item.thumbSourcesAt)) need.push(item);
        }
        thumbJob.sources.total = games.filter(item => item.metadataSource && item.providerId).length;
        thumbJob.sources.done = thumbJob.sources.total - need.length;
        let next = 0;
        const sourceWorker = async () => {
          while (next < need.length) {
            await thumbJobGate(); if (thumbJob.stop) break;
            const item = need[next++]; thumbJob.current = item.title || "";
            try {
              const settings = detailSettings({ forceRefresh: true });
              const loaded = item.metadataSource === "mix" ? await window.SplitAppMix.load(item, { ...settings, background: true }) : await window.SplitAppDetails.load(item, settings);
              if (!loaded) throw new Error("no details");
              const tracking = { status: item.status, goal: item.goal, progress: item.progress, completionTarget: item.completionTarget, completionTargetHours: item.completionTargetHours };
              item.cachedDetails = loaded; rememberHydratedDetails(item, loaded);
              item.metadataFetchedAt = loaded?.fetchedAt || loaded?.facts?.fetchedAt || Date.now();
              persistDetailListFacts(item, loaded);
              if (item.metadataSource === "mix") { item.mixSources = loaded.mixSources || item.mixSources; item.mixSourceKeys = loaded.facts?.sources || item.mixSourceKeys || []; }
              item.facts = mergeFacts(item.facts, loaded.facts);
              item.description = loaded.description || item.description;
              Object.assign(item, tracking);
              applyDefaultGoal(item); ensureCoverGallery(item);
              item.thumbSourcesAt = Date.now(); item.updatedAt = Date.now();
              stored.set(item.id, loaded);
              if (hasSection(loaded, /achievement/i)) thumbJob.sources.achievements += 1;
              await persist({ ids: [item.id] });
              thumbJob.sources.done += 1;
            } catch (error) { item.thumbSourcesAt = Date.now(); thumbJob.sources.failed += 1; thumbJobLog(`Sources failed: ${item.title || item.id}`); }
            thumbJobPaint();
          }
        };
        await Promise.all([sourceWorker(), sourceWorker()]);
        thumbJobLog(`Sources: ${thumbJob.sources.done} of ${thumbJob.sources.total} games have their linked-source details; ${thumbJob.sources.achievements} with achievements.`);
      } else if (!thumbJob.stop) thumbJobLog("Offline: linked sources were skipped.");
      // Media: screenshots, backdrops and achievement icons of every game are saved to the device cache from the details above.
      if (!thumbJob.stop && window.SplitAppBackend?.cacheItemImages) {
        thumbJob.phase = "media"; thumbJob.current = ""; thumbJobPaint();
        const withDetails = [];
        for (const item of games) { const row = await storedDetails(item); if (row) withDetails.push({ item, row }); }
        thumbJob.media.total = withDetails.length;
        thumbJob.achievements.total = withDetails.filter(entry => hasSection(entry.row, /achievement/i)).length;
        let at = 0;
        const mediaWorker = async () => {
          while (at < withDetails.length) {
            await thumbJobGate(); if (thumbJob.stop) break;
            const { item, row } = withDetails[at++]; thumbJob.current = item.title || "";
            try {
              const cached = await window.SplitAppBackend.cacheItemImages({ ...item, cachedDetails: row }, prefs.imageCacheMaxEntries);
              thumbJob.media.images += Number(cached) || 0;
              if (hasSection(row, /achievement/i)) thumbJob.achievements.done += 1;
            } catch (_) {}
            thumbJob.media.done += 1; thumbJobPaint();
          }
        };
        await Promise.all([mediaWorker(), mediaWorker()]);
        thumbJobLog(`Media: ${thumbJob.media.done} games cached, ${thumbJob.media.images} pictures saved; achievements for ${thumbJob.achievements.done} games.`);
      }
      // Folder: each game's cached pictures are written into its title folder as one art pack (plus the poster file), from the device cache only.
      if (!thumbJob.stop && window.SplitAppBackend?.saveItemArtworkToFolder && nativeFolderStorage) {
        thumbJob.phase = "folder"; thumbJob.current = ""; thumbJobPaint();
        const targets = [];
        for (const item of games) { if (item.artSavedAt) continue; const row = await storedDetails(item); if (row) targets.push({ item, row }); }
        thumbJob.folder.total = targets.length;
        let saved = 0;
        for (const { item, row } of targets) {
          await thumbJobGate(); if (thumbJob.stop) break;
          thumbJob.current = item.title || ""; thumbJobPaint();
          try {
            const copy = { ...item, cachedDetails: row };
            await window.SplitAppBackend.saveItemArtworkToFolder(copy);
            Object.assign(item, { localImageFiles: copy.localImageFiles, thumbnailPath: copy.thumbnailPath, thumbnailMime: copy.thumbnailMime, localImageFingerprint: copy.localImageFingerprint, artSavedAt: Date.now() });
            thumbJob.folder.done += 1; saved += 1;
            if (saved % 25 === 0) await persist({ ids: targets.filter(entry => entry.item.artSavedAt).map(entry => entry.item.id) });
          } catch (_) { thumbJob.folder.failed += 1; thumbJobLog(`Folder save failed: ${item.title || item.id}`); }
          thumbJobPaint();
        }
        try { await persist({ ids: targets.filter(entry => entry.item.artSavedAt).map(entry => entry.item.id) }); } catch (_) {}
        thumbJobLog(`Folder: ${thumbJob.folder.done} of ${thumbJob.folder.total} games saved, ${thumbJob.folder.failed} failed.`);
      }
      await thumbJobGate();
      if (!thumbJob.stop && packBackfillAvailable()) {
        thumbJob.phase = "packs"; thumbJob.current = ""; thumbJobPaint();
        const poll = setInterval(() => { const progress = packBackfill.progress || {}; thumbJob.packs = { total: progress.total || 0, done: progress.checked || 0, built: progress.migrated || 0 }; if (thumbJob.stop) packBackfill.stop = true; thumbJobPaint(); }, 1000);
        try { while (packBackfill.running) await new Promise(resolve => setTimeout(resolve, 2000)); await runPackBackfill(); } finally { clearInterval(poll); }
        thumbJobLog(`Packs: ${thumbJob.packs.built} built or updated.`);
      }
      thumbJob.phase = thumbJob.stop ? "stopped" : "done";
      thumbJob.message = thumbJob.stop ? "Stopped." : "Finished.";
    } catch (error) { thumbJob.phase = "failed"; thumbJob.message = "Could not finish."; thumbJobLog(`Failed: ${error?.message || error}`); }
    finally { thumbJob.running = false; thumbJob.current = ""; thumbJob.finishedAt = Date.now(); thumbJobPaint(); render(); }
  }
  async function fillThumbCache() {
    if (thumbFillRunning || !nativeAndroid || !window.SplitAppIDB?.listThumbKeys) return;
    const hydrate = window.SplitAppBackend?.hydrateThumbnails;
    if (typeof hydrate !== "function") return;
    thumbFillRunning = true;
    try {
      const have = new Map(await window.SplitAppIDB.listThumbKeys());
      await primeThumbUrls();
      // Every title without a saved poster, not only those whose record already carries a folder thumbnail path: many library
      // records have none, and those posters were otherwise looked up again on every draw.
      const missing = items.filter(item => !item.customCover && have.get(thumbKeyOf(item, false)) !== thumbSigOf(item) && !thumbFillTried.has(String(item.id)));
      for (let offset = 0; offset < missing.length; offset += 12) {
        // Background work: wait while the app is hidden and for idle moments, so taps and scrolling always win.
        while (document.hidden) await new Promise(resolve => setTimeout(resolve, 3000));
        await yieldToUser();
        const batch = missing.slice(offset, offset + 12), entries = [], needFolder = [];
        for (const original of batch) {
          thumbFillTried.add(String(original.id));
          let blob = null;
          try {
            const order = window.SplitAppPages.profileArt?.artList?.(original, false) || [];
            const saved = await window.SplitAppBackend?.cachedItemArt?.(original, order);
            if (saved) blob = await dataUrlToBlob(saved);
          } catch (_) {}
          if (blob) entries.push([thumbKeyOf(original, false), thumbSigOf(original), blob]); else needFolder.push(original);
        }
        if (needFolder.length) {
          const clones = needFolder.map(item => ({ ...item, localPortraitData: "", localThumbnailData: "", localLandscapeData: "", backdrop: "", cachedDetails: undefined, localImageFiles: undefined }));
          try { await hydrate(clones, undefined, { background: true }); } catch (_) {}
          for (let index = 0; index < clones.length; index++) {
            const blob = await dataUrlToBlob(clones[index].localPortraitData || clones[index].localThumbnailData);
            if (blob) entries.push([thumbKeyOf(needFolder[index], false), thumbSigOf(needFolder[index]), blob]);
          }
        }
        if (entries.length) { try { await window.SplitAppIDB.putThumbs(entries); } catch (_) {} }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    } finally { thumbFillRunning = false; }
  }
  // Offline (or dead link) recovery for list artwork: swap in the saved IndexedDB copy of the best available picture.
  window.SplitAppPages = window.SplitAppPages || {};
  window.SplitAppPages.recoverArt = async image => {
    const item = itemById(String(image.dataset.artItem || ""));
    if (!item || !image.isConnected) return false;
    const landscape = image.dataset.artMode === "landscape";
    // The poster already saved in the thumbnail cache beats reading the folder or the image store again.
    if (!landscape) {
      const key = thumbKeyOf(item, false);
      try {
        const saved = (await cachedThumbUrls([[key, thumbSigOf(item)]])).get(key);
        if (saved && image.isConnected) { image.src = saved; image.style.display = ""; return true; }
      } catch (_) {}
    }
    const folderCopy = () => (landscape ? item.localLandscapeData : "") || item.localPortraitData || item.localThumbnailData || "";
    // Folder-backed library: the game's own folder holds its thumbnail and saved pictures, so read those first.
    if (item.thumbnailPath || item.localImageFiles?.length) {
      let local = folderCopy();
      if (!local) { try { await window.SplitAppBackend?.hydrateThumbnails?.([item]); } catch (_) {} local = folderCopy(); }
      if (local && image.isConnected) { image.src = local; image.style.display = ""; if (!landscape) saveThumbOnce(item, local); return true; }
    }
    const order = window.SplitAppPages.profileArt?.artList?.(item, landscape) || [];
    const url = await window.SplitAppBackend?.cachedItemArt?.(item, order);
    if (!url || !image.isConnected) return false;
    image.src = url; image.style.display = "";
    if (!landscape) saveThumbOnce(item, url);
    return true;
  };
  // ---- Artwork pipeline (Games / Library / Profile lists) ----------------------------------------------------------
  // The windowed grids redraw their tiles while you scroll. Every poster goes through one shared path: the in-memory URL cache first, then the
  // saved IndexedDB thumbnail, and only then the network, through a small concurrency-limited queue (newest rows first). A downloaded poster is
  // shrunk, kept for the session and saved, so scrolling back (or going offline) never refetches or breaks pictures that already loaded.
  const artQueue = window.SplitAppArtPipeline?.createQueue({ concurrency: nativeAndroid ? 4 : 6 });
  const artWaiters = new Map(); // cache key|sig -> images waiting for it
  const artUrlHash = text => { let hash = 0x811c9dc5; for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193); return (hash >>> 0).toString(16); };
  function applyArtwork(cacheId, url) {
    const waiting = artWaiters.get(cacheId); artWaiters.delete(cacheId);
    waiting?.forEach(image => { if (image.isConnected && !image.hasAttribute("src")) setDeferredImageSource(image, url); });
  }
  async function fetchArtworkBlob(url) {
    const controller = typeof AbortController === "function" ? new AbortController() : null, timer = controller ? setTimeout(() => controller.abort(), 12000) : 0;
    try {
      const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!response.ok) throw new Error(`Image request failed (${response.status})`);
      const blob = await response.blob();
      return blob.type && !/^image\//i.test(blob.type) ? null : await shrinkThumbBlob(blob);
    } finally { if (timer) clearTimeout(timer); }
  }
  function queueArtworkLoad(image) {
    const url = deferredImageSource(image), item = itemById(String(image.dataset.artItem || ""));
    if (!artQueue || !item || !/^https?:/i.test(url)) { setDeferredImageSource(image, url); return; }
    const key = thumbKeyOf(item, image.dataset.artMode === "landscape"), sig = `u:${artUrlHash(url)}`, cacheId = `${key}|${sig}`;
    const landscapeArt = image.dataset.artMode === "landscape", localSig = thumbSigOf(item);
    const warm = thumbUrlCache.get(cacheId) || (landscapeArt ? "" : thumbUrlCache.get(`${key}|${localSig}`));
    if (warm) { setDeferredImageSource(image, warm); return; }
    if (!artWaiters.has(cacheId)) artWaiters.set(cacheId, new Set());
    artWaiters.get(cacheId).add(image);
    artQueue.add(cacheId, async () => {
      // The poster saved for this title: under this link's identity, or the library copy's (what the background fill stores).
      const saved = (await cachedThumbUrls([[key, sig]])).get(key) || (landscapeArt ? undefined : (await cachedThumbUrls([[key, localSig]])).get(key));
      if (saved) { applyArtwork(cacheId, saved); return; }
      // Android can report itself online while cellular data is disabled or the
      // connected Wi-Fi has no internet. For folder-backed library art, try the
      // local copy before starting a request that may hang until its timeout.
      if (nativeAndroid && (item.thumbnailPath || item.localImageFiles?.length)) {
        const recovered = await window.SplitAppPages?.recoverArt?.(image).catch?.(() => false);
        if (recovered) { applyArtwork(cacheId, image.currentSrc || image.src); return; }
      }
      if (navigator.onLine === false) { applyArtwork(cacheId, url); return; } // let the normal error path recover a saved copy
      let blob = null;
      try { blob = await fetchArtworkBlob(url); } catch (_) {}
      if (!blob) { applyArtwork(cacheId, url); return; } // blocked or failed: fall back to the browser loading it directly
      const shown = rememberThumbUrl(key, sig, URL.createObjectURL(blob));
      applyArtwork(cacheId, shown);
      if (window.SplitAppIDB?.putThumbs && prefs.imageStorage !== "online") {
        try {
          await window.SplitAppIDB.putThumbs([[key, sig, blob]]);
        } catch (_) {}
      }
    }, () => { const waiting = artWaiters.get(cacheId); return !waiting || ![...waiting].some(el => el.isConnected); });
  }
  async function drainDeferredLocalImages() {
    if (deferredImageDrain) return deferredImageDrain;
    deferredImageDrain = (async () => {
      const hydrate = window.SplitAppBackend?.hydrateThumbnails;
      while (deferredLocalImageQueue.length) {
        const batch = deferredLocalImageQueue.splice(0, 24);
        const modeOf = record => record.images.values().next().value?.dataset.localImageMode === "landscape";
        const cached = await cachedThumbUrls(batch.filter(record => !modeOf(record)).map(record => [thumbKeyOf(record.item, false), thumbSigOf(record.item)]));
        const slow = [];
        for (const record of batch) {
          const landscape = modeOf(record);
          const hit = !landscape && cached.get(thumbKeyOf(record.item, false));
          if (hit) { record.images.forEach(image => setDeferredImageSource(image, hit)); }
          else if (/^https?:/i.test(record.fallback || "") && navigator.onLine && !nativeAndroid) {
            // Not cached yet (always the case for the wide artwork of the grid views): show the online image
            // straight away instead of waiting on the slow folder.
            record.images.forEach(image => setDeferredImageSource(image, record.fallback));
          } else { slow.push(record); continue; }
          if (!hit && /^https?:/i.test(record.fallback || "") && navigator.onLine) {
            // Leave the folder-backed title eligible for local hydration on a later render if connectivity drops.
            deferredLocalImageRequests.delete(record.id);
            continue;
          }
          timelineLocalThumbnailChecked.add(record.id);
          deferredLocalImageRequests.delete(record.id);
        }
        if (!slow.length) continue;
        // A restored library may have no sender-specific folder paths, while
        // its artwork is already in our own IndexedDB image store. Resolve
        // those copies before asking the folder plugin or falling back online.
        const unresolved = [];
        for (const record of slow) {
          const landscape = modeOf(record);
          const order = window.SplitAppPages.profileArt?.artList?.(record.item, landscape) || [];
          let cached = "";
          try { cached = await window.SplitAppBackend?.cachedItemArt?.(record.item, order) || ""; } catch (_) {}
          if (cached) {
            record.images.forEach(image => setDeferredImageSource(image, cached));
            if (!landscape) saveThumbOnce(record.item, cached);
            timelineLocalThumbnailChecked.add(record.id);
            deferredLocalImageRequests.delete(record.id);
          } else unresolved.push(record);
        }
        if (!unresolved.length) continue;
        try { if (typeof hydrate === "function") await hydrate(unresolved.map(record => record.item)); }
        catch (error) { recordLog("warning", `Could not load saved artwork: ${error?.message || error}`); }
        for (const record of unresolved) {
          timelineLocalThumbnailChecked.add(record.id);
          record.images.forEach(image => {
            const localOnly = image.dataset.localOnly === "true";
            const source = image.dataset.localImageMode === "landscape"
              ? record.item.localLandscapeData || (!localOnly ? record.item.backdrop || record.item.cachedDetails?.landscapeImage || record.item.cachedDetails?.backgroundImage : "") || record.item.localPortraitData || record.item.localThumbnailData || (localOnly ? "" : record.fallback)
              : record.item.localPortraitData || record.item.localThumbnailData || (localOnly ? "" : record.fallback);
            setDeferredImageSource(image, source);
          });
          const portrait = record.item.localPortraitData || record.item.localThumbnailData;
          if (portrait) saveThumbOnce(record.item, portrait);
          deferredLocalImageRequests.delete(record.id);
        }
      }
    })().finally(() => { deferredImageDrain = null; });
    return deferredImageDrain;
  }
  function activateDeferredImage(image) {
    if (!image?.isConnected || image.hasAttribute("src")) return;
    const id = String(image.dataset.localItemId || "");
    const item = id && itemById(id);
    if (!item) { if (!id && image.dataset.artItem && /^https?:/i.test(deferredImageSource(image))) { queueArtworkLoad(image); return; } setDeferredImageSource(image, deferredImageSource(image)); return; }
    // A poster already held in memory is shown at once. This must come before the "already checked" shortcut below, which would
    // otherwise send a re-rendered tile (back from Details, scrolling back) to its slow online/folder fallback instead.
    if (image.dataset.localImageMode !== "landscape") {
      const warmThumb = thumbUrlCache.get(`${thumbKeyOf(item, false)}|${thumbSigOf(item)}`);
      if (warmThumb) { setDeferredImageSource(image, warmThumb); return; }
    }
    const existing = deferredLocalImageRequests.get(id);
    if (existing) { existing.images.add(image); return; }
    const landscape = image.dataset.localImageMode === "landscape";
    const hasLocalFile = Boolean(item.thumbnailPath || item.localImageFiles?.length);
    if (hasLocalFile && !image.dataset.folderFallbackBound) {
      image.dataset.folderFallbackBound = "true";
      image.addEventListener("error", async () => {
        if (image.dataset.folderFallbackTried || !image.isConnected) return;
        image.dataset.folderFallbackTried = "true";
        try {
          await window.SplitAppBackend?.hydrateThumbnails?.([item]);
          const local = image.dataset.localImageMode === "landscape"
            ? item.localLandscapeData || item.localPortraitData || item.localThumbnailData
            : item.localPortraitData || item.localThumbnailData;
          if (local && image.isConnected) setDeferredImageSource(image, local);
        } catch (_) {}
      });
    }
    const inlineArt = window.SplitAppPages.profileArt?.artList?.(item, landscape)?.find(value => /^data:image\//i.test(value)) || "";
    const usableFolderImage = value => Boolean(value) && (!/^blob:/i.test(String(value)) || Boolean(window.SplitAppBackend?.isImageObjectUrlAvailable?.(value)));
    const localImage = landscape
      ? (usableFolderImage(item.localLandscapeData) ? item.localLandscapeData : "") || inlineArt
      : (usableFolderImage(item.localPortraitData) ? item.localPortraitData : "") || (usableFolderImage(item.localThumbnailData) ? item.localThumbnailData : "") || inlineArt;
    if (localImage || timelineLocalThumbnailChecked.has(id)) {
      timelineLocalThumbnailChecked.add(id);
      if (image.dataset.localOnly === "true" && !localImage) {
        Promise.resolve(window.SplitAppPages?.recoverArt?.(image)).then(recovered => { if (!recovered && image.isConnected) setDeferredImageSource(image, ""); }).catch(() => { if (image.isConnected) setDeferredImageSource(image, ""); });
        return;
      }
      setDeferredImageSource(image, localImage || deferredImageSource(image));
      return;
    }
    if (!landscape) {
      const warm = thumbUrlCache.get(`${thumbKeyOf(item, false)}|${thumbSigOf(item)}`);
      if (warm) { setDeferredImageSource(image, warm); return; }
    }
    if (image.dataset.localOnly === "true") {
      Promise.resolve(window.SplitAppPages?.recoverArt?.(image)).then(recovered => { if (!recovered && image.isConnected) setDeferredImageSource(image, ""); }).catch(() => { if (image.isConnected) setDeferredImageSource(image, ""); });
      return;
    }
    const record = { id, item, fallback: deferredImageSource(image), images: new Set([image]) };
    deferredLocalImageRequests.set(id, record);
    deferredLocalImageQueue.push(record);
    if (!deferredImageFlushTimer) deferredImageFlushTimer = setTimeout(() => {
      deferredImageFlushTimer = 0;
      drainDeferredLocalImages();
    }, 0);
  }
  // Poster shimmer / progress bars: a poster is "loaded" when its picture loads or fails, or after a short safety limit.
  let posterLoadingBound = false;
  function trackPosterLoading(root) {
    if (!posterLoadingBound) {
      posterLoadingBound = true;
      const handler = event => { if (event.target?.tagName === "IMG") event.target.closest?.(".profile-collection-grid .profile-poster")?.classList.add("is-loaded"); };
      document.addEventListener("load", handler, true); document.addEventListener("error", handler, true);
    }
    const posters = [...root.querySelectorAll(".profile-collection-grid .profile-poster")];
    posters.forEach(poster => {
      const img = poster.querySelector("img");
      if (!img || (img.complete && img.naturalWidth > 0) || (img.hidden && !img.hasAttribute("data-deferred-image") && !img.getAttribute("src"))) requestAnimationFrame(() => poster.classList.add("is-loaded"));
    });
    setTimeout(() => posters.forEach(poster => { if (poster.isConnected) poster.classList.add("is-loaded"); }), 1500);
  }
  // ---- Windowed grids (My games) -----------------------------------------------------------------------------------
  // Only rows near the screen are drawn; padding keeps the full height so scrolling and restore behave normally.
  let virtualGrids = [], virtualScrollBound = false, virtualFrame = 0, virtualTimer = 0;
  function virtualMetrics(grid) {
    const style = getComputedStyle(grid), tracks = style.gridTemplateColumns.split(" ").map(parseFloat).filter(value => value > 0);
    const columns = Math.max(1, tracks.length), width = tracks[0] || 0, gap = parseFloat(style.rowGap) || 0;
    const fixed = Number(grid.dataset.virtualRow) || 0;
    const tile = fixed || width * 1.5;
    return { columns, tile, row: tile + gap };
  }
  function updateVirtualGrid(entry, force = false, hintTop = null) {
    const { grid, source } = entry;
    if (!grid.isConnected) return false;
    const metrics = virtualMetrics(grid);
    if (!(metrics.row > 0)) return false;
    const total = source.count, rows = Math.ceil(total / metrics.columns);
    // On Back the page is rebuilt at the top and only then scrolled to where it was left; the remembered position lets the first draw
    // already target the right rows instead of drawing the top and redrawing.
    const gridRect = grid.getBoundingClientRect();
    const top = hintTop != null ? Math.max(0, hintTop - (gridRect.top + window.scrollY)) : -gridRect.top, viewport = window.innerHeight || document.documentElement.clientHeight || 800;
    const buffer = viewport * 2.5;
    const first = Math.max(0, Math.min(rows, Math.floor((top - buffer) / metrics.row)));
    const last = Math.max(first, Math.min(rows, Math.ceil((top + viewport + buffer) / metrics.row)));
    const needFirst = Math.max(0, Math.floor(top / metrics.row)), needLast = Math.min(rows, Math.ceil((top + viewport) / metrics.row));
    // Rebuild while the visible rows are still a screenful away from the edge of the drawn window (not after they have run past it), so a fast flick never reaches empty space.
    const lead = Math.max(2, Math.ceil(viewport / metrics.row));
    if (!force && entry.start !== undefined && entry.columns === metrics.columns && entry.row === metrics.row && (needFirst - lead >= entry.start || entry.start === 0) && (needLast + lead <= entry.end || entry.end >= rows)) return false;
    const start = Math.max(0, first - 2), end = Math.min(rows, last + 2);
    entry.start = start; entry.end = end; entry.columns = metrics.columns; entry.row = metrics.row;
    grid.style.gridAutoRows = `${metrics.tile}px`;
    grid.style.paddingTop = `${start * metrics.row}px`;
    grid.style.paddingBottom = `${Math.max(0, (rows - end) * metrics.row)}px`;
    const from = start * metrics.columns, to = Math.min(total, end * metrics.columns);
    // Tiles already drawn are kept (a flick or a re-mount must not recreate every <img>, which blanks and reloads the posters);
    // only tiles that enter the window are built, and only tiles that leave it are removed.
    const nodeKey = node => node?.querySelector?.("[data-id]")?.getAttribute("data-id") || node?.getAttribute?.("data-id") || "";
    const available = new Map([...grid.children].map(node => [nodeKey(node), node]));
    const created = [];
    for (let index = from; index < to; index++) {
      const key = String(source.key?.(index) ?? index);
      let node = available.get(key);
      available.delete(key);
      if (!node) {
        const template = document.createElement("template");
        template.innerHTML = source.tile(index);
        node = template.content.firstElementChild;
        if (!node) continue;
        created.push(node);
      }
      const current = grid.children[index - from];
      if (current !== node) grid.insertBefore(node, current || null);
    }
    available.forEach(node => { node.querySelectorAll?.("img[data-deferred-image]").forEach(image => deferredImageObserver?.unobserve(image)); node.remove(); });
    window.lucide?.createIcons({ root: grid, attrs: { "aria-hidden": "true" } });
    observeDeferredImages(created);
    trackPosterLoading(grid.parentElement || grid);
    prioritizeVisibleGridImages(grid);
    return true;
  }
  // The first posters on screen load eagerly and with high priority; everything else keeps lazy loading.
  function prioritizeVisibleGridImages(grid) {
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    [...grid.querySelectorAll("img")]
      .map(image => ({ image, rect: (image.closest(".profile-poster, .library-row, .item-card") || image).getBoundingClientRect() }))
      .filter(({ rect }) => rect.bottom >= -120 && rect.top < viewportHeight + 240)
      .slice(0, 12)
      .forEach(({ image }, index) => { image.loading = "eager"; if (index < 6 && "fetchPriority" in image) image.fetchPriority = "high"; });
  }
  function scheduleVirtualUpdate() {
    if (virtualFrame || virtualTimer) return;
    const run = () => { cancelAnimationFrame(virtualFrame); clearTimeout(virtualTimer); virtualFrame = 0; virtualTimer = 0; virtualGrids.forEach(entry => updateVirtualGrid(entry)); };
    virtualFrame = requestAnimationFrame(run); virtualTimer = setTimeout(run, 100);
  }
  function mountVirtualGrids(root) {
    virtualGrids = [...(root?.querySelectorAll?.("[data-virtual-grid]") || [])].map(grid => ({ grid, source: window.SplitAppPages.virtualGrid?.(grid.dataset.virtualGrid) })).filter(entry => entry.source);
    if (!virtualScrollBound) {
      virtualScrollBound = true;
      window.addEventListener("scroll", scheduleVirtualUpdate, { passive: true });
      window.addEventListener("resize", () => { virtualGrids.forEach(entry => { entry.start = undefined; }); scheduleVirtualUpdate(); }, { passive: true });
    }
    const hint = document.body.dataset.navDir === "back" && !window.scrollY ? (scrollMemory.get(scrollKey()) || null) : null;
    virtualGrids.forEach(entry => updateVirtualGrid(entry, true, hint));
  }
  // A picture this title already has in memory (the session thumbnail cache, or the folder copy the library record holds), if any.
  // Library tiles identify their title either by local item id or by art item id (the shared artwork pipeline below).
  function immediateImageSource(image) {
    const id = image.dataset.localItemId || image.dataset.artItem, item = id && itemById(String(id));
    if (!item) return "";
    const usable = value => Boolean(value) && (!/^blob:/i.test(String(value)) || Boolean(window.SplitAppBackend?.isImageObjectUrlAvailable?.(value)));
    const landscape = (image.dataset.localImageMode || image.dataset.artMode) === "landscape";
    if (landscape) return usable(item.localLandscapeData) ? item.localLandscapeData : "";
    const remote = String(image.dataset.lazySrc || "");
    if (/^data:/i.test(remote)) return "";
    const key = thumbKeyOf(item, false);
    const warm = thumbUrlCache.get(`${key}|${thumbSigOf(item)}`) || (/^https?:/i.test(remote) ? thumbUrlCache.get(`${key}|u:${artUrlHash(remote)}`) : "");
    if (warm) return warm;
    return image.dataset.localItemId ? (usable(item.localPortraitData) ? item.localPortraitData : usable(item.localThumbnailData) ? item.localThumbnailData : "") : "";
  }
  // One database read for every poster near the screen that has a saved library thumbnail, instead of one queued lookup per poster.
  let bulkThumbPending = [], bulkThumbTimer = 0;
  function applySavedThumbsInBulk(images) {
    bulkThumbPending.push(...images);
    if (bulkThumbTimer) return;
    bulkThumbTimer = setTimeout(async () => {
      bulkThumbTimer = 0;
      const batch = bulkThumbPending; bulkThumbPending = [];
      const viewport = window.innerHeight || document.documentElement.clientHeight || 800;
      const wanted = [];
      for (const image of batch) {
        if (!image.isConnected || image.hasAttribute("src")) continue;
        const id = image.dataset.localItemId || image.dataset.artItem, item = id && itemById(String(id));
        if (!item || (image.dataset.localImageMode || image.dataset.artMode) === "landscape" || /^data:/i.test(String(image.dataset.lazySrc || ""))) continue;
        const rect = image.getBoundingClientRect();
        if (rect.bottom < -viewport * 0.5 || rect.top > viewport * 1.5) continue;
        wanted.push({ image, key: thumbKeyOf(item, false), sig: thumbSigOf(item) });
      }
      if (!wanted.length) return;
      let found;
      try { found = await cachedThumbUrls(wanted.map(({ key, sig }) => [key, sig])); } catch (_) { return; }
      wanted.forEach(({ image, key }) => { const url = found.get(key); if (url && image.isConnected && !image.hasAttribute("src")) { image.decoding = "sync"; setDeferredImageSource(image, url); } });
    }, 0);
  }
  // Takes one root or a list of them. A list is measured in one pass; one call per tile would force a layout for each tile.
  function observeDeferredImages(root = document) {
    const images = [root].flat().flatMap(node => [...(node?.querySelectorAll?.("img[data-deferred-image]") || [])]).filter(image => !image.hasAttribute("src"));
    if (!images.length) return;
    if (!window.IntersectionObserver) { images.forEach(activateDeferredImage); return; }
    if (!deferredImageObserver) {
      deferredImageObserver = new IntersectionObserver(entries => entries.forEach(entry => {
        const image = entry.target;
        if (!entry.isIntersecting) {
          if (nativeAndroid && image.closest(".dashboard-card") && image.hasAttribute("src") && image.dataset.dashboardCacheSrc) {
            image.dataset.lazySrc = image.dataset.dashboardCacheSrc;
            image.removeAttribute("src");
          }
          return;
        }
        if (!nativeAndroid) deferredImageObserver.unobserve(image);
        activateDeferredImage(image);
      }), { rootMargin: nativeAndroid ? "900px 0px" : "700px 0px" });
    }
    const later = [];
    // Read every position first and write afterwards, so the loop does not force a layout for each picture.
    const boxes = new Map(images.map(image => [image, image.getBoundingClientRect()]));
    images.forEach(image => {
      // Posters whose thumbnail is already in memory are painted synchronously, so a re-rendered or scrolled-back tile never flashes empty.
      // Only tiles near the screen start loading now; the ones in the drawn buffer wait for the observer, so the visible posters are not
      // competing with dozens of off-screen decodes.
      const box = boxes.get(image), viewportHeight = window.innerHeight || document.documentElement.clientHeight || 800;
      const near = box.bottom > -700 && box.top < viewportHeight + 700;
      const ready = near ? immediateImageSource(image) : "";
      if (ready) { if (box.bottom > -50 && box.top < viewportHeight + 50) image.decoding = "sync"; setDeferredImageSource(image, ready); return; }
      if (near) later.push(image);
      deferredImageObserver.observe(image);
    });
    if (later.length) applySavedThumbsInBulk(later);
  }
  async function requestTimelineImage(sourceUrl) {
    try {
      const response = await fetch(sourceUrl, { mode: "cors", credentials: "omit" });
      if (response.ok) return response;
      return null;
    } catch (_) {}
    const capacitor = window.Capacitor;
    const nativeHttp = window.CapacitorHttp || capacitor?.Plugins?.CapacitorHttp || capacitor?.Plugins?.Http;
    if (!nativeHttp?.request || !capacitor?.isNativePlatform?.()) return null;
    try {
      const response = await nativeHttp.request({ url: sourceUrl, method: "GET", headers: { Accept: "image/*" }, responseType: "blob", connectTimeout: 15000, readTimeout: 20000 });
      if (Number(response?.status || 0) >= 400 || typeof response?.data !== "string") return null;
      const headers = response.headers || {};
      const contentType = Object.entries(headers).find(([key]) => key.toLowerCase() === "content-type")?.[1] || "image/jpeg";
      if (!String(contentType).toLowerCase().startsWith("image/")) return null;
      const encoded = response.data.replace(/^data:[^,]*;base64,/i, "");
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      return new Response(new Blob([bytes], { type: contentType }), { status: 200, headers: { "Content-Type": contentType } });
    } catch (_) { return null; }
  }
  // A re-render that would produce exactly the HTML already on screen (startup restores, metadata/artwork updates...) is skipped:
  // swapping the grid recreates every poster <img>, which blanks and reloads all thumbnails (the visible "blink").
  const STABLE_RENDER_PAGES = new Set(["dashboard", "library", "games", "profile", "favorites"]);
  let lastPageHtml = "", lastPageHtmlRoute = "";
  let routeEnterTimer = 0;
  // The Games tab that is not showing, built ahead while the app is idle. Any full render makes it stale.
  const gamesPanels = new Map();
  let gamesPrebuild = 0;
  function prebuildGamesTab() {
    clearTimeout(gamesPrebuild);
    gamesPrebuild = setTimeout(() => {
      if (page !== "games" || libraryLoading) return;
      const other = gamesTab === "ongoing" ? "upcoming" : "ongoing";
      const template = document.createElement("template");
      template.innerHTML = window.SplitAppPages.games({ ...pageContext(), gamesTab: other }).trim();
      const node = template.content.firstElementChild;
      if (!node) return;
      window.lucide?.createIcons({ root: node, attrs: { "aria-hidden": "true" } });
      node.style.display = "none";
      $("#page-content").appendChild(node);
      gamesPanels.set(other, node);
    }, 400);
  }
  function render() {
    gamesPanels.clear();
    if (page === "games") prebuildGamesTab();
    document.body.dataset.page = page;
    paintTransferFab();
    { const fab = document.getElementById("sync-fab"); if (fab) fab.hidden = !syncJob || syncJob.fabHidden || page === "sync" || page === "add"; }
    $("#page-title").textContent = titles[page];
    const topbarActions = $("#topbar-actions");
    if (topbarActions) topbarActions.hidden = page !== "dashboard";
    { const back = $("#topbar-back"); if (back) { back.hidden = page !== "dashboard" && page !== "achievements"; if (page === "achievements") { back.href = achievementId ? "#achievements" : "#profile"; back.setAttribute("aria-label", achievementId ? "Back to achievements" : "Back to profile"); } else { back.href = "#profile"; back.setAttribute("aria-label", "Back to profile"); } if (!back.hidden) window.lucide?.createIcons({ root: back, attrs: { "aria-hidden": "true" } }); } }
    if (page === "dashboard") {
      const filterButton = topbarActions?.querySelector("[data-open-collection-filter]");
      const filterBadge = $("#collection-filter-badge");
      const hasActiveFilter = dashboardStatusFilter !== "all" || dashboardPlatformFilter !== "all" || Boolean(libraryQuery)
        || prefs.dashboardSort !== "alphabetical-asc"
        || prefs.dashboardView !== "list"
        || (prefs.dashboardGroupBy || "status") !== "status";
      filterButton?.classList.toggle("has-active-filter", hasActiveFilter);
      filterButton?.setAttribute("aria-label", hasActiveFilter ? "Filter and sort games; custom filters are active" : "Filter and sort games");
      if (filterBadge) filterBadge.hidden = !hasActiveFilter;
    }
    const content = $("#page-content");
    deferredImageObserver?.disconnect();
    if (page !== "settings") lastOutsidePage = page;
    if (page === "details") setTimeout(ensureSteamPrice, 0); else steamSavedChecked.clear();
    if (page === "settings" && renderedSettingsGroup === undefined) settingsOrigin = lastOutsidePage || "";
    if (page === "settings") { if (settingsGroup !== renderedSettingsGroup) { settingsFrom = renderedSettingsGroup || ""; renderedSettingsGroup = settingsGroup; } } else renderedSettingsGroup = undefined;
    const route = page === "settings" ? `settings/${settingsGroup || "index"}` : page === "statistics" && statsSubpage ? `statistics/${statsSubpage}` : page === "library" && libraryRouteStatuses.has(new URLSearchParams(location.hash.split("?")[1] || "").get("status")) ? `library/${libraryState.status}` : page;
    const preservePageState = route === renderedRoute;
    const previousControls = preservePageState ? [...content.querySelectorAll("input, textarea, select")].map(element => ({
      id: element.id,
      name: element.name,
      type: element.type,
      value: element.value,
      checked: "checked" in element ? element.checked : undefined,
      start: typeof element.selectionStart === "number" ? element.selectionStart : null,
      end: typeof element.selectionEnd === "number" ? element.selectionEnd : null
    })) : [];
    const activeControlIndex = preservePageState ? [...content.querySelectorAll("input, textarea, select")].indexOf(document.activeElement) : -1;
    const openPageDialogs = preservePageState ? [...content.querySelectorAll("dialog[open]")].map(dialog => dialog.id).filter(Boolean) : [];
    if (route !== renderedRoute) {
      content.classList.remove("page-route-enter");
      // Drop the outgoing page first, so the reflow below does not restyle a page that is about to be thrown away.
      content.querySelectorAll("[data-video-src]").forEach(card => card._hls?.destroy());
      content.replaceChildren();
      if (!prefs.reduceMotion && prefs.animationSpeed !== "off") {
        void content.offsetWidth;
        content.classList.add("page-route-enter");
        // Drop the class once the entrance is over, so later re-renders of this page do not replay it.
        clearTimeout(routeEnterTimer);
        routeEnterTimer = setTimeout(() => content.classList.remove("page-route-enter"), 900);
      }
      if (renderedRoute !== null) inAppNav = true;
      // The Sync page's Back returns to wherever it was opened from (Home via the floating button, Settings → Metadata Sync, a game…).
      if (route === "sync" && renderedRoute && renderedRoute !== "sync") syncBackHref = renderedRoute === "settings/index" ? "#settings" : renderedRoute === "details" ? `#details?id=${encodeURIComponent(detailItemId || "")}` : `#${renderedRoute}`;
      renderedRoute = route;
    }
    if (favoritesNeedSetup()) { setupState.mode = "favorites"; setupFromFavorites = true; setupStarted = false; page = "setup"; historyPush(true); }
    const context = pageContext();
    if (page === "dashboard") context.dashboardSortedItems = dashboardSortedItems(context);
    const keepScrollY = preservePageState && (page === "dashboard" || page === "sync") ? window.scrollY : null;
    const nextHtml = window.SplitAppSkeleton?.forLoading(page, libraryLoading && !items.length) || window.SplitAppPages[page](context);
    if (preservePageState && STABLE_RENDER_PAGES.has(page) && lastPageHtmlRoute === route && nextHtml === lastPageHtml && content.firstElementChild && !content.querySelector("[data-virtual-grid]")) {
      observeDeferredImages(content); // the observer was disconnected above; pending posters keep loading
      return;
    }
    lastPageHtml = STABLE_RENDER_PAGES.has(page) ? nextHtml : ""; lastPageHtmlRoute = STABLE_RENDER_PAGES.has(page) ? route : "";
    // Stop trailer streams before their cards are thrown away, or they keep downloading.
    content.querySelectorAll("[data-video-src]").forEach(card => card._hls?.destroy());
    content.innerHTML = nextHtml;
    if (page === "setup" && !setupStarted) beginSetup(); else if (page !== "setup") setupStarted = false;
    if (selectMode) { if (page !== "dashboard" && page !== "library") exitSelectMode(); else applySelectionUI(); }
    if (keepScrollY) window.scrollTo({ top: keepScrollY, behavior: "auto" });
    if (topbarActions) window.lucide?.createIcons({ root: topbarActions, attrs: { "aria-hidden": "true" } });
    if (page === "discover" && discoverCache && discoverCache.source === discoverSource && discoverCache.query === discoverQuery) paintDiscoverResults(discoverCache.results, discoverSource);
    else if (page === "discover" && discoverQuery.trim() && discoverQuery === discoverSubmitted) { if (!discoverInFlight || discoverInFlight !== `${discoverSource}|${discoverQuery}|${config.categories[0].key}`) discover(); }
    else if (page === "discover") loadDiscoverSuggestions();
    if (page === "mix") paintMixResults();
    if (page === "steam") loadSteamPage();
    if (page === "statistics") { const chart = $(".stats-activity-chart-month"); if (chart) chart.scrollLeft = chart.scrollWidth; }
    if (preservePageState) {
      const controls = [...content.querySelectorAll("input, textarea, select")];
      previousControls.forEach((saved, index) => {
        const target = saved.id ? document.getElementById(saved.id) : saved.name ? controls.find(element => element.name === saved.name && element.type === saved.type && (saved.type !== "radio" || element.value === saved.value)) : controls[index];
        if (!target || target.type === "file") return;
        const stateBound = target.matches("[data-pref], #global-search, #library-search");
        if (target.type !== "radio" && target.type !== "checkbox" && (!stateBound || target.value === saved.value)) target.value = saved.value;
        if (saved.checked !== undefined && !target.matches("[data-pref], [data-detail-status], #dashboard-filter-form *")) target.checked = saved.checked;
        if (saved.start !== null && typeof target.setSelectionRange === "function") {
          try { target.setSelectionRange(saved.start, saved.end); } catch (_) {}
        }
      });
      openPageDialogs.forEach(id => {
        const dialog = document.getElementById(id);
        if (dialog && !dialog.open) showPopup(dialog, { silent: true });
      });
      if (activeControlIndex >= 0) {
        const activeControl = controls[activeControlIndex];
        if (activeControl?.matches("[data-settings-index-search], [data-settings-search], #explore-source-search")) activeControl.dispatchEvent(new Event("input", { bubbles: true }));
        activeControl?.focus({ preventScroll: true });
      }
    }
    window.lucide?.createIcons({ root: content, attrs: { "aria-hidden": "true" } });
    observeDeferredImages(content);
    mountVirtualGrids(content);
    if (page === "favorites" || page === "library") trackPosterLoading(content);
    setupScrollRows(content);
    observeDashboardLoaders();
    content.querySelector("[data-clear-collection-search]")?.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      libraryQuery = "";
      clearTimeout(searchRenderTimer);
      const search = $("#global-search");
      if (search) search.value = "";
      event.currentTarget.hidden = true;
      refreshSearchResults("dashboard", "#collection-results");
      search?.focus();
    });
    content.querySelector("[data-clear-library-search]")?.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      libraryQuery = "";
      window.SplitAppPages.resetSearchWindow?.();
      clearTimeout(searchRenderTimer);
      const search = $("#library-search");
      if (search) search.value = "";
      event.currentTarget.hidden = true;
      refreshSearchResults("search", "#search-results");
      search?.focus();
    });
    content.querySelector("#item-form")?.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.defaultPrevented || event.target.matches("textarea, #add-metadata-query")) return;
      event.preventDefault();
      saveAddForm(event.currentTarget);
    });
    content.querySelectorAll("[data-cancel-add]").forEach(button => button.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); entryDraftId = null; goto(addReturnPage); }));
    content.querySelectorAll("[data-save-item]").forEach(saveButton => saveButton.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); saveAddForm($("#item-form")); }));
    content.querySelector("[data-discover-submit]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); submitDiscover(); });
    content.querySelector("#discover-query")?.addEventListener("keydown", event => {
      // Android soft keyboards can report Enter as keyCode 13 with an "Unidentified" key.
      if (event.key !== "Enter" && event.keyCode !== 13) return;
      event.preventDefault(); event.stopPropagation();
      submitDiscover();
    });
    content.querySelector("#discover-query")?.addEventListener("search", event => { event.stopPropagation(); submitDiscover(); });
    content.querySelector("#discover-query")?.addEventListener("input", event => {
      discoverQuery = exploreQuery = event.target.value;
      const clearButton = content.querySelector("[data-clear-discover]");
      if (clearButton) clearButton.hidden = !discoverQuery;
    });
    content.querySelector("[data-clear-discover]")?.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      discoverQuery = exploreQuery = ""; discoverSubmitted = ""; discoverRequestId++; discoverCache = null;
      const input = content.querySelector("#discover-query");
      if (input) { input.value = ""; input.focus(); }
      const clearButton = content.querySelector("[data-clear-discover]");
      if (clearButton) clearButton.hidden = true;
      discover();
    });
    content.querySelector("[data-open-discover-consent]")?.addEventListener("click", event => { event.preventDefault(); showPopup($("#discover-consent-dialog")); });
    content.querySelectorAll("[data-close-discover-consent]").forEach(button => button.addEventListener("click", () => closePopup($("#discover-consent-dialog"))));
    content.querySelector("[data-review-hltb-consent]")?.addEventListener("click", async event => {
      event.preventDefault();
      closePopup($("#discover-consent-dialog"));
      const consent = window.Capacitor?.Plugins?.ProviderConsent;
      try {
        if (consent?.reviewHowLongToBeat) await consent.reviewHowLongToBeat();
        else window.open("https://howlongtobeat.com/", "_blank", "noopener,noreferrer");
        window.SplitAppDiscovery?.clearSourceCooldown?.("howlongtobeat");
        if (page === "discover" && discoverSource === "howlongtobeat") { toast("Session saved. Searching again…"); submitDiscover(); }
      } catch (error) { toast(error?.message || "Could not open HowLongToBeat."); }
    });
    content.querySelector("#detail-edit-form")?.addEventListener("submit", saveDetailEdit);
    content.querySelectorAll(".detail-page [data-action]").forEach(button => button.addEventListener("click", async event => {
      const action = button.dataset.action;
      if (!["edit", "progress", "refresh-details", "delete-detail", "cancel-detail-edit", "save-detail-item", "open-saved-entry"].includes(action)) return;
      event.preventDefault(); event.stopPropagation();
      if (action === "edit") { detailEditMode = true; render(); }
      else if (action === "progress") updateProgress(button.dataset.id);
      else if (action === "refresh-details") loadDetails({ force: true });
      else if (action === "delete-detail") requestDeleteDetails(button.dataset.id);
      else if (action === "open-saved-entry") openDetails(button.dataset.id);
      else if (action === "cancel-detail-edit") { detailEditMode = false; render(); }
      else if (action === "save-detail-item") {
        const preview = detailPreview;
        detailRequest++; // Discard any in-flight provider preview load before switching to the saved entry.
        const saved = await addDiscoverResult(preview, "Details");
        if (saved) {
          detailPreview = null; detailItemId = saved.id; detailData = saved.cachedDetails || null; detailError = ""; detailLoading = true;
          goto("details");
          const pending = mixEnrichmentByItem.get(String(saved.id));
          if (pending && navigator.onLine && prefs.metadataMode !== "offline") pending.then(loaded => {
            if (page === "details" && String(detailItemId) === String(saved.id)) { detailData = loaded || saved.cachedDetails || null; detailLoading = false; render(); }
          });
          else loadDetails();
        }
      }
    }));
    content.querySelector("[data-detail-save]")?.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      const form = content.querySelector("#detail-edit-form");
      if (form?.reportValidity()) form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    content.querySelector("[data-detail-delete-confirm]")?.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      const id = event.currentTarget.dataset.detailDeleteId || $("#detail-delete-dialog")?.dataset.itemId || detailItemId;
      const dialog = $("#detail-delete-dialog");
      if (dialog) { dialog.dataset.removeAfterClose = "true"; closePopup(dialog, { afterPop: () => deleteFromDetails(id) }); }
      else deleteFromDetails(id);
    });
    content.querySelector("[data-detail-delete-cancel]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); closePopup($("#detail-delete-dialog")); });
    content.querySelectorAll("[data-add-image-picker]").forEach(button => button.addEventListener("click", () => {
      const picker = button.dataset.addImagePicker === "camera" ? $("#add-camera-picker") : $("#add-gallery-picker");
      picker?.click();
    }));
    [$("#add-gallery-picker"), $("#add-camera-picker")].filter(Boolean).forEach(picker => picker.addEventListener("change", () => readAddImage(picker.files?.[0])));
    content.querySelector("[data-add-metadata-search]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); searchAddMetadata(); });
    content.querySelector("#add-metadata-query")?.addEventListener("input", event => { addMetadataQuery = event.target.value; });
    content.querySelector("#add-metadata-query")?.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); searchAddMetadata(); } });
    content.querySelector("#add-metadata-results")?.addEventListener("click", event => {
      const button = event.target.closest("[data-add-metadata-index]");
      if (button) selectAddMetadata(button.dataset.addMetadataIndex);
    });
    if (page === "settings" && settingsGroup === "backups") refreshBackupFolderStatus();
    if (page === "settings" && settingsGroup === "storage-details") refreshStorageDetails();
    content.querySelectorAll("[data-open-details]").forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        openDetails(button.dataset.id);
      });
    });
    content.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); if (button.classList.contains("detail-back")) navigateBackTo(button.dataset.go); else goto(button.dataset.go); }));
    content.querySelectorAll("[data-entry-status]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      const form = button.closest("form");
      if (form?.elements.status) form.elements.status.value = button.dataset.entryStatus;
      button.parentElement?.querySelectorAll("[data-entry-status]").forEach(option => {
        const selected = option === button; option.classList.toggle("active", selected); option.setAttribute("aria-pressed", String(selected));
      });
    }));
    content.querySelectorAll("[data-nav-icon-pick]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      const key = button.dataset.navIconPick, icon = button.dataset.icon;
      prefs.navIcons[key] = icon === "controller" && key === "dashboard" ? "controller" : safeLucideName(icon, prefs.navIcons[key]);
      // Re-rendering rebuilds every carousel; remember each one's scroll so the user can keep browsing.
      const saved = [...content.querySelectorAll(".icon-picker-carousel")].map(el => el.scrollLeft), top = window.scrollY;
      persist({ meta: true }); applyPreferences(); render();
      requestAnimationFrame(() => { $$(".icon-picker-carousel").forEach((el, i) => { el.style.scrollSnapType = "none"; el.scrollLeft = saved[i] || 0; requestAnimationFrame(() => { el.style.scrollSnapType = ""; }); }); window.scrollTo(0, top); });
    }));
    content.querySelectorAll("[data-nav-icon-select]").forEach(select => select.addEventListener("change", event => {
      event.stopPropagation();
      const key = select.dataset.navIconSelect;
      prefs.navIcons[key] = key === "dashboard" && select.value === "controller" ? "controller" : safeLucideName(select.value, prefs.navIcons[key]);
      persist({ meta: true }); applyPreferences(); render();
    }));
    content.querySelector("[data-close-dashboard-filter]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); closePopup($("#dashboard-filter-dialog")); });
    const dashboardFilterDialog = content.querySelector("#dashboard-filter-dialog");
    dashboardFilterDialog?.addEventListener("click", event => {
      // Native dialog backdrops dispatch clicks to the dialog element itself.
      if (event.target === dashboardFilterDialog) closePopup(dashboardFilterDialog);
    });
    content.querySelector("[data-reset-dashboard-filter]")?.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      clearDashboardFilters();
    });
    const dashboardFilterForm = content.querySelector("#dashboard-filter-form");
    const applyDashboardFilter = () => {
      if (!dashboardFilterForm) return;
      dashboardStatusFilter = dashboardFilterForm?.elements.status.value || "all";
      prefs.dashboardStatusFilter = dashboardStatusFilter;
      prefs.dashboardLastStatus = dashboardStatusFilter;
      dashboardPlatformFilter = dashboardFilterForm?.elements.platform.value || "all";
      prefs.dashboardPlatformFilter = dashboardPlatformFilter;
      prefs.dashboardView = dashboardFilterForm?.elements.view?.value || prefs.dashboardView;
      prefs.dashboardSort = dashboardFilterForm.elements.sort?.value || prefs.dashboardSort;
      prefs.theme = dashboardFilterForm.elements.theme?.value || prefs.theme;
      prefs.dashboardGroupBy = dashboardFilterForm.elements.groupBy?.value || prefs.dashboardGroupBy;
      persist({ meta: true }); applyPreferences(); closePopup($("#dashboard-filter-dialog")); render();
    };
    dashboardFilterForm?.addEventListener("submit", event => { event.preventDefault(); event.stopPropagation(); applyDashboardFilter(); });
    dashboardFilterForm?.querySelector('[type="submit"]')?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); applyDashboardFilter(); });
    content.querySelectorAll("[data-dashboard-view]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation(); setPreference("dashboardView", button.dataset.dashboardView);
    }));
    content.querySelectorAll("[data-dashboard-sort]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation(); setPreference("dashboardSort", button.dataset.dashboardSort);
    }));
    content.querySelectorAll("[data-source-filter]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      metadataSourceFilter = button.dataset.sourceFilter;
      content.querySelectorAll("[data-source-filter]").forEach(filter => {
        const selected = filter === button;
        filter.classList.toggle("active", selected);
        filter.setAttribute("aria-pressed", String(selected));
      });
      content.querySelectorAll("[data-source-row]").forEach(row => {
        const enabled = row.dataset.sourceEnabledState === "true";
        row.hidden = metadataSourceFilter === "enabled" ? !enabled : metadataSourceFilter === "disabled" ? enabled : false;
      });
    }));
    content.querySelectorAll("[data-backup-folder-action]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      if (button.dataset.backupFolderAction === "choose") chooseBackupDatabaseFolder();
      else if (button.dataset.backupFolderAction === "repair") repairSavedFolderImages(button);
      else refreshBackupFolderStatus();
    }));
    content.querySelectorAll("[data-storage-action]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      runStorageAction(button.dataset.storageAction).catch(error => toast(error.message || "Storage action failed."));
    }));
    content.querySelectorAll("[data-log-action]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      if (button.dataset.logAction === "clear-changes") { clearLogKind("history").then(() => { render(); toast("History cleared."); }); return; }
      if (button.dataset.logAction === "clear") { clearLogKind("logcat").then(() => { render(); toast("Logs cleared."); }); }
    }));
    content.querySelectorAll("[data-setting-action]").forEach(button => button.addEventListener("click", event => {
      if (button.type === "file") return; // let the file picker open
      event.preventDefault(); event.stopPropagation();
      const key = button.dataset.settingAction;
      if (key.startsWith("syncRun")) runSyncAction(key);
      else if (key === "resetDashboard") resetDashboard();
      else if (key === "resetAnimations") resetAnimations();
      else if (key === "previewAnimations") previewAnimations();
      else if (key === "resetAppearance") resetAppearance();
      else if (key === "export") goto("export");
      else if (key.startsWith("clear-")) {
        clearAppCaches(key === "clear-images" ? "images" : key === "clear-metadata" ? "metadata" : "temporary")
          .then(() => toast(key === "clear-images" ? "Image cache cleared." : key === "clear-metadata" ? "Metadata cache cleared." : "Temporary cache cleared."))
          .catch(error => toast(error.message || "Could not clear the cache."));
      }
    }));
    content.querySelectorAll("[data-setting-picker]").forEach(button => button.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); openSettingPicker(button); }));
    content.querySelector("[data-category-colors-picker]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); openCategoryColorsPicker(); });
    content.querySelectorAll("[data-detail-image-src]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation(); showDetailImage($$('[data-detail-image-src]', content).indexOf(button));
    }));
    const imageDialog = content.querySelector("#detail-image-modal");
    imageDialog?.addEventListener("cancel", event => { event.preventDefault(); closeDetailImage(); });
    imageDialog?.addEventListener("keydown", event => {
      if (event.key === "ArrowRight") { event.preventDefault(); showDetailImage(detailImagePosition + 1); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); showDetailImage(detailImagePosition - 1); }
    });
    imageDialog?.addEventListener("click", event => {
      if (event.target === imageDialog) closeDetailImage();
    });
    let imageTouchStart = null;
    imageDialog?.addEventListener("touchstart", event => {
      if (event.touches.length !== 1 || event.target.closest("button")) { imageTouchStart = null; return; }
      imageTouchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    imageDialog?.addEventListener("touchend", event => {
      if (!imageTouchStart || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - imageTouchStart.x;
      const dy = event.changedTouches[0].clientY - imageTouchStart.y;
      imageTouchStart = null;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      showDetailImage(detailImagePosition + (dx < 0 ? 1 : -1));
    }, { passive: true });
    imageDialog?.addEventListener("touchcancel", () => { imageTouchStart = null; }, { passive: true });
    content.querySelector("[data-detail-image-close]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); closeDetailImage(); });
    content.querySelector("[data-detail-image-download]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); downloadDetailImage(); });
    content.querySelector("[data-detail-image-copy]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); copyDetailImage(); });
    content.querySelector("[data-detail-image-share]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); shareDetailImage(); });
    content.querySelector("[data-detail-image-prev]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); showDetailImage(detailImagePosition - 1); });
    content.querySelector("[data-detail-image-next]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); showDetailImage(detailImagePosition + 1); });
  }
  // Share images mirror the Home list: cover, title, developer · genres, rating and status.
  function shareEntry(item) {
    const fieldValue = (pattern, factKey) => item.facts?.[factKey] || item.cachedDetails?.fields?.find(field => pattern.test(String(field.label || "")))?.value || "";
    const show = value => Array.isArray(value) ? value.map(show).filter(Boolean).slice(0, 2).join(", ") : value && typeof value === "object" ? show(value.name || value.title || value.label || value.value) : String(value || "").trim();
    const dev = show(item.facts?.developers || item.cachedDetails?.developers || item.cachedDetails?.developer || fieldValue(/^(developer|developers|studio|studios)$/i, "developers"));
    const genre = show(item.facts?.genres || item.cachedDetails?.genres || item.cachedDetails?.genre || fieldValue(/^(genre|genres)$/i, "genres"));
    const progress = Math.max(0, Number(item.progress) || 0), goal = Math.max(0, Number(item.goal) || 0, Number(item.completionTargetHours) || 0);
    const unit = /^hours?$/i.test(String(category(item.category)?.unit || "")) ? " h" : "";
    const tags = item.facts?.tags || item.cachedDetails?.tags || [];
    const tagList = [...new Set([...(String(genre).split(/,\s*/)), ...(Array.isArray(tags) ? tags : []).map(t => typeof t === "string" ? t : t?.name)].map(v => String(v || "").trim()).filter(Boolean))].slice(0, 5);
    return { id: item.id, tagsText: tagList.join(" · "), title: item.title, subtitle: [dev, genre].filter(Boolean).join(" · "), status: item.status, rating: Number(item.rating) ? `★ ${item.rating}/${prefs.ratingFormat === "10-point" ? 10 : 5}` : "", progressText: progress || goal ? `${progress}${goal ? ` / ${goal}` : ""}${unit}` : "", percent: goal ? Math.min(100, Math.round(progress / goal * 100)) : null };
  }
  const shareCacheGet = async (key, sig) => { const hit = await window.SplitAppIDB?.getThumbs?.([[key, sig]]); return hit?.[0]?.[1] || null; };
  const shareCachePut = (key, sig, blob) => window.SplitAppIDB?.putThumbs?.([[key, sig, blob]]).catch(() => {});
  // Same-origin sources only (local data, device cache, or a fetched blob) so the canvas can be exported.
  async function shareImageFor(entry) {
    const item = itemById(String(entry.id)); if (!item) return null;
    const load = url => new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = url; });
    const tryLocal = async source => { if (!source) return null; return load(source); };
    // Same order the Home card uses, so the share image shows the cover you see in the list.
    let img = item.customCover ? null : await tryLocal(item.localPortraitData || item.localThumbnailData || item.localImageData?.image || item.localImageData?.["cachedDetails.portraitImage"]);
    if (img) return img;
    if (!item.customCover) { try { const hit = (await cachedThumbUrls([[thumbKeyOf(item, false), thumbSigOf(item)]])).get(thumbKeyOf(item, false)); if (hit) { img = await load(hit); if (img) return img; } } catch (_) {} }
    const remotes = [...new Set([item.customCover, item.cachedDetails?.portraitImage, item.image, item.cachedDetails?.image].filter(url => /^https?:/i.test(url || "")))];
    for (const remote of remotes) {
      // A plain <img> can't be exported from a canvas without CORS, so read the bytes first.
      let blob = null;
      try { const r = await fetch(remote, { mode: "cors", credentials: "omit" }); if (r.ok) blob = await r.blob(); } catch (_) {}
      if (!blob) { const response = await requestTimelineImage(remote); if (response) blob = await response.blob(); }
      if (!blob) continue;
      const url = URL.createObjectURL(blob); img = await load(url); setTimeout(() => URL.revokeObjectURL(url), 30000);
      if (img) {
        try { const c = document.createElement("canvas"), k = Math.min(1, 240 / img.width); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); cacheThumbFromItem(item, c.toDataURL("image/jpeg", .8)); } catch (_) {}
        return img;
      }
    }
    // Covers saved in the device folder only exist as files until hydrated.
    if ((item.thumbnailPath || item.localImageFiles?.length) && window.SplitAppBackend?.hydrateThumbnails) {
      try { const clone = { ...item, localPortraitData: "", localThumbnailData: "" }; await window.SplitAppBackend.hydrateThumbnails([clone]); img = await tryLocal(clone.localPortraitData || clone.localThumbnailData); if (img) return img; } catch (_) {}
    }
    return null;
  }
  // Loads any image so a canvas can use it (fetch first: a plain <img> from another origin would taint the canvas).
  async function shareLoadUrl(url, maxWidth = 0) {
    const load = src => new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; });
    if (!/^https?:/i.test(url || "")) return load(url);
    let blob = null;
    try { const r = await fetch(url, { mode: "cors", credentials: "omit" }); if (r.ok) blob = await r.blob(); } catch (_) {}
    if (!blob) { const response = await requestTimelineImage(url); if (response) blob = await response.blob(); }
    if (!blob) return null;
    if (maxWidth && window.createImageBitmap) { try { return await createImageBitmap(blob, { resizeWidth: maxWidth, resizeQuality: "medium" }); } catch (_) {} }
    const objectUrl = URL.createObjectURL(blob); const img = await load(objectUrl); setTimeout(() => URL.revokeObjectURL(objectUrl), 30000); return img;
  }
  // Sideways chip rows: fade the edge that still has content and bring the selected chip into view.
  function setupScrollRows(root) {
    root.querySelectorAll(".entry-status-options, .detail-status-pills, .collection-status-pills").forEach(row => {
      const update = () => {
        row.classList.toggle("can-scroll-right", row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
        row.classList.toggle("can-scroll-left", row.scrollLeft > 4);
      };
      row.addEventListener("scroll", update, { passive: true });
      const active = row.querySelector(".active, [aria-pressed=true]");
      if (active) row.scrollLeft = Math.max(0, active.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft - (row.clientWidth - active.offsetWidth) / 2);
      update();
    });
  }
  function refreshSearchResults(pageKey, targetSelector) {
    const current = $(targetSelector);
    const renderer = window.SplitAppPages[pageKey];
    if (!current || !renderer) return;
    const template = document.createElement("template");
    template.innerHTML = renderer(pageContext());
    const fresh = template.content.querySelector(targetSelector);
    if (!fresh) return;
    current.replaceChildren(...fresh.childNodes);
    if (pageKey === "dashboard") observeDashboardLoaders();
    window.lucide?.createIcons({ root: current, attrs: { "aria-hidden": "true" } });
    observeDeferredImages(current);
  }
  async function refreshStorageDetails() {
    const target = $("#storage-cache-breakdown");
    if (!target) return;
    const prefix = `splitapp_${config.key}`;
    const snapshotKey = `${prefix}_storage_snapshot_v1`;
    try { const snap = JSON.parse(localStorage.getItem(snapshotKey) || "null"); if (snap?.html) { target.innerHTML = snap.html; const node = $("#storage-total"); if (node && snap.total) node.textContent = snap.total; } } catch (_) {}
    try {
      await storagePersistenceReady;
      const health = $("#storage-health");
      const estimate = await window.SplitAppIDB?.estimateStorage?.();
      if (health) {
        const used = Number(estimate?.usage), quota = Number(estimate?.quota);
        const formatHealth = bytes => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
        health.dataset.persistence = storagePersistence;
        health.innerHTML = `<div class="storage-breakdown-row"><span>Persistent storage</span><strong>${storagePersistence === "granted" ? "Granted" : storagePersistence === "not granted" ? "Not granted" : "Unavailable"}</strong></div><div class="storage-breakdown-row"><span>Origin storage used / quota</span><strong>${Number.isFinite(used) && Number.isFinite(quota) ? `${formatHealth(used)} / ${formatHealth(quota)}` : "Unavailable"}</strong></div><p class="storage-muted">A selected folder remains the portable recovery copy. Browser storage estimates and persistence grants are controlled by the device WebView.</p>`;
      }
      const names = (await window.caches?.keys?.() || []).filter(name => name.startsWith(prefix));
      const totals = { metadata: 0, images: 0, other: 0 };
      // Per-cache sizes are remembered with a cheap signature (entry count + first/last URL), so an unchanged
      // cache costs one keys() call. Changed caches are measured in small slices that yield to the UI and stop
      // as soon as the page is left, so this never competes with scrolling or navigation.
      const sizesKey = `${prefix}_cache_sizes_v1`;
      let known = {}; try { known = JSON.parse(localStorage.getItem(sizesKey) || "{}") || {}; } catch (_) {}
      const next = {};
      const alive = () => Boolean($("#storage-cache-breakdown")?.isConnected) && page === "settings";
      for (const name of names) {
        if (!alive()) return;
        const bucket = name.includes("image") ? "images" : name.includes("metadata") ? "metadata" : "other";
        const cache = await window.caches.open(name);
        const requests = await cache.keys();
        const sig = `${requests.length}|${requests[0]?.url || ""}|${requests[requests.length - 1]?.url || ""}`;
        if (known[name]?.sig === sig) { next[name] = known[name]; totals[bucket] += known[name].bytes; continue; }
        let bytes = 0;
        for (let offset = 0; offset < requests.length; offset += 16) {
          if (!alive()) return;
          const sizes = await Promise.all(requests.slice(offset, offset + 16).map(async request => {
            const response = await cache.match(request);
            return Number(response?.headers.get("content-length")) || (response ? (await response.blob()).size : 0);
          }));
          bytes += sizes.reduce((sum, size) => sum + size, 0);
          await yieldToUser();
        }
        next[name] = { sig, bytes }; totals[bucket] += bytes;
      }
      try { localStorage.setItem(sizesKey, JSON.stringify(next)); } catch (_) {}
      if (!$("#storage-cache-breakdown")) return;
      const format = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
      const libraryBytes = estimateLibraryBytes();
      const total = libraryBytes + totals.metadata + totals.images + totals.other;
      const totalNode = $("#storage-total"); if (totalNode) totalNode.textContent = format(total);
      target.innerHTML = `<div class="storage-breakdown-row"><span>Metadata responses</span><strong>${format(totals.metadata)}</strong></div><div class="storage-breakdown-row"><span>Images and artwork</span><strong>${format(totals.images)}</strong></div>${totals.other ? `<div class="storage-breakdown-row"><span>Other app cache</span><strong>${format(totals.other)}</strong></div>` : ""}`;
      try { localStorage.setItem(snapshotKey, JSON.stringify({ html: target.innerHTML, total: format(total) })); } catch (_) {}
    } catch (_) {
      if (target.isConnected) target.innerHTML = '<div class="storage-breakdown-row"><span>Cache usage</span><strong>Not available in this browser</strong></div>';
    }
  }
  async function refreshBackupFolderStatus() {
    const status = $("#backup-folder-status");
    if (!status || !window.SplitAppBackend?.inspectFolder) return;
    const checkButton = $("[data-backup-folder-action=check]");
    const chooseButton = $("[data-backup-folder-action=choose]");
    const folderAvailable = Boolean(window.SplitAppBackend.isNativeFolderStorageAvailable?.());
    if (checkButton) checkButton.disabled = true;
    if (chooseButton) chooseButton.disabled = true;
    status.dataset.state = "checking";
    const show = (message, state) => {
      if (!status.isConnected) return;
      status.dataset.state = state;
      const label = status.querySelector(".backup-folder-location") || status;
      label.textContent = message;
    };
    // Show the last known result straight away; the (slow, queued) storage check only refreshes it.
    const statusCacheKey = `${config.key}_folder_status_v1`;
    let cachedStatus = null;
    try { cachedStatus = JSON.parse(localStorage.getItem(statusCacheKey) || "null"); } catch (_) {}
    if (cachedStatus?.message) { show(cachedStatus.message, cachedStatus.state); if (checkButton) checkButton.disabled = !folderAvailable; if (chooseButton) chooseButton.disabled = !folderAvailable; }
    else show("Checking folder access and database…", "checking");
    try {
      const result = await window.SplitAppBackend.inspectFolder();
      if (!status.isConnected) return;
      if (result.unsupported) show("Folder storage is available in the Android app.", "unsupported");
      else if (!result.configured) show("No database folder selected. Choose a folder to enable shared storage.", "empty");
      else if (!result.valid) show("Folder access is unavailable. Choose the folder again.", "invalid");
      else if (result.databaseExists) show("Database found. This folder is ready and synced.", "ready");
      else show("Folder is available. SavePoint will create its database here.", "empty");
      try { if (result.configured && result.valid) localStorage.setItem(statusCacheKey, JSON.stringify({ message: status.querySelector(".backup-folder-location")?.textContent || status.textContent, state: status.dataset.state })); else localStorage.removeItem(statusCacheKey); } catch (_) {}
    } catch (error) {
      show(`Could not check folder: ${error.message || error}`, "error");
    } finally {
      if (checkButton?.isConnected) checkButton.disabled = !folderAvailable;
      if (chooseButton?.isConnected) chooseButton.disabled = !folderAvailable;
    }
  }
  function applySelectedFolderData(selected) {
    items = Array.isArray(selected.items) ? selected.items.filter(item => config.categories.some(category => category.key === item.category)) : [];
    history = Array.isArray(selected.history) ? selected.history : [];
    selected = { ...selected, preferences: window.SplitAppBackend?.keepSecrets?.(selected.preferences, prefs) ?? selected.preferences };
    if (selected.loadedFromFolder) {
      Object.keys(prefs).forEach(key => delete prefs[key]);
      Object.assign(prefs, JSON.parse(JSON.stringify(prefsDefaults)));
    }
    if (selected.preferences && typeof selected.preferences === "object") Object.assign(prefs, selected.preferences);
    normalizeDashboardView();
    refreshSourceRegistry();
    normalizeNavigationPrefs();
  }
  async function chooseBackupDatabaseFolder() {
    const button = $("[data-backup-folder-action=choose]");
    const checkButton = $("[data-backup-folder-action=check]");
    const folderAvailable = Boolean(window.SplitAppBackend?.isNativeFolderStorageAvailable?.());
    const status = $("#backup-folder-status");
    if (button) button.disabled = true;
    if (checkButton) checkButton.disabled = true;
    const buttonLabel = button?.querySelector("span");
    if (buttonLabel) buttonLabel.textContent = "Opening picker…";
    if (status) {
      status.dataset.state = "checking";
      const label = status.querySelector(".backup-folder-location") || status;
      label.textContent = "Choose a folder in the Android picker…";
    }
    try {
      const selected = await window.SplitAppBackend.chooseFolder({ items, history, preferences: prefs });
      applySelectedFolderData(selected);
      await window.SplitAppBackend.save({ items, history, preferences: prefs });
      localMutationRevision += 1;
      applyPreferences(); render();
      toast(selected.loadedFromFolder ? "Database loaded from the selected folder." : "Database folder selected and current data saved.");
    } catch (error) {
      if (status?.isConnected) {
        status.dataset.state = "error";
        const label = status.querySelector(".backup-folder-location") || status;
        label.textContent = error.message || "Could not select a database folder.";
      }
      toast(error.message || "Could not select a database folder.");
    } finally {
      if (button?.isConnected) {
        button.disabled = !folderAvailable;
        if (buttonLabel?.isConnected) buttonLabel.textContent = "Choose folder";
      }
      if (checkButton?.isConnected) checkButton.disabled = !folderAvailable;
    }
  }
  async function repairSavedFolderImages(button) {
    const label = button?.querySelector("span");
    if (button) button.disabled = true;
    if (label) label.textContent = "Repairing…";
    try {
      const result = await window.SplitAppBackend.repairFolderArtwork(items, done => {
        if (label?.isConnected) label.textContent = `Repairing ${done}/${items.length}…`;
      });
      await window.SplitAppBackend.flushFolderWrites?.();
      if (label?.isConnected) label.textContent = "Repair saved images";
      toast(`Checked ${result.repaired} game folders. Saved artwork links are repaired.`);
    } catch (error) {
      toast(error.message || "Could not repair saved images.");
    } finally {
      if (button?.isConnected) button.disabled = false;
      if (label?.isConnected) label.textContent = "Repair saved images";
    }
  }
  async function clearAppCaches(kind) {
    if (kind === "metadata" || kind === "temporary") { await window.SplitAppRustDataCore?.clear?.(); rustDetailWarmIds.clear(); }
    if (window.caches) {
      const prefix = `splitapp_${config.key}`;
      const names = (await caches.keys()).filter(name => name.startsWith(prefix) && (kind === "temporary" || name.includes(kind === "images" ? "image" : "metadata")));
      await Promise.all(names.map(name => caches.delete(name)));
    }
    if (kind === "images" || kind === "temporary") {
      await window.SplitAppIDB?.clearThumbs?.();
      await window.SplitAppIDB?.clearImages?.();
      for (const url of thumbUrlCache.values()) URL.revokeObjectURL(url);
      thumbUrlCache.clear(); thumbKeyIndex.clear(); staleThumbGenerations.clear();
    }
  }
  // Clearing also removes the folders in the selected storage folder, so write a copy first under
  // its own name, where no later backup overwrites it.
  async function safetyCopy(reason) {
    if (!nativeAndroid || !window.SplitAppBackend?.exportLibrary || !items.length) return true;
    const saved = await exportList({ silent: true, label: `before-${reason}-${Date.now()}` });
    if (saved) return true;
    return appConfirm("A safety backup could not be saved, so these games could not be recovered. Delete anyway?", { title: "No backup", confirmLabel: "Delete anyway", danger: true });
  }
  async function runStorageAction(action) {
    if (action === "art-pack-backfill") {
      if (packBackfill.running) { packBackfill.stop = true; paintPackBackfill(); return; }
      runPackBackfill({ auto: false }).catch(() => {}); return;
    }
    if (action === "art-folder-scan") { if (artScan.running) { artScan.stop = true; paintArtScan(); } else runArtScan().catch(() => {}); return; }
    if (action === "metadata" || action === "images" || action === "temporary") {
      await clearAppCaches(action); render(); toast(action === "images" ? "Image cache cleared." : action === "metadata" ? "Metadata cache cleared." : "Temporary cache cleared."); return;
    }
    if (action === "clear-logcat" || action === "clear-history") {
      const label = action === "clear-logcat" ? "logcat" : "library history";
      if (!(await appConfirm(`Delete the whole ${label}, including older entries saved in your storage folder?`, { title: `Clear ${label}`, confirmLabel: "Clear", danger: true }))) return;
      await clearLogKind(action === "clear-logcat" ? "logcat" : "history"); render(); toast(`${label[0].toUpperCase()}${label.slice(1)} cleared.`); return;
    }
    if (action === "clear-data") {
      if (!(await appConfirm("Clear all tracked games and activity history from this device and from the selected storage folder?", { title: "Clear tracked data", confirmLabel: "Clear", danger: true }))) return;
      if (!(await safetyCopy("clear"))) return;
      logChange("cleared", `Cleared all tracked data (${items.length} games)`, items.map(item => item.id)); items = []; history = []; persist(); render(); toast("Tracked data cleared."); return;
    }
    if (action === "factory-reset") {
      if (!(await appConfirm("Factory reset SavePoint? This removes your library, settings, and app cache from this device, and its folders from the selected storage folder.", { title: "Factory reset", confirmLabel: "Reset", danger: true }))) return;
      if (!(await safetyCopy("reset"))) return;
      await clearAppCaches("temporary");
      localStorage.removeItem(`${storageKey}_log`);
      try { await window.Capacitor?.Plugins?.EncryptedStore?.clearState?.(); } catch (_) {}
      items = []; history = [];
      Object.keys(prefs).forEach(key => delete prefs[key]);
      Object.assign(prefs, JSON.parse(JSON.stringify(prefsDefaults)));
      prefs.navIcons = { ...prefsDefaults.navIcons };
      prefs.navBar = { order: [...prefsDefaults.navBar.order], visible: { ...prefsDefaults.navBar.visible } };
      prefs.categoryColors = {}; prefs.apiKeys = {}; prefs.sourceOptions = {};
      refreshSourceRegistry();
      persist(); applyPreferences(); render(); toast("SavePoint has been reset.");
    }
  }
  function moveInOrder(order, key, direction, targetKey = null) {
    const from = order.indexOf(key);
    if (from < 0) return order;
    if (targetKey) {
      const to = order.indexOf(targetKey);
      if (to < 0 || to === from) return order;
      order.splice(from, 1); order.splice(to, 0, key); return order;
    }
    const to = from + (direction === "up" ? -1 : 1);
    if (to >= 0 && to < order.length) { order.splice(from, 1); order.splice(to, 0, key); }
    return order;
  }

  function openItem(item = null) {
    if (page !== "add") addReturnPage = page;
    entryDraftId = item?.id || null;
    addMetadataQuery = item?.title || "";
    addMetadataRequestId++;
    goto("add");
    updateProgressLabel(item?.category || config.categories[0]?.key);
    setTimeout(() => $("#item-form")?.elements.title.focus(), 50);
  }
  // Uploaded covers are saved inside the library database, so keep them small.
  async function shrinkCover(source) {
    try {
      const picture = new Image(); picture.src = source; await picture.decode();
      const scale = Math.min(1, 900 / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      const smaller = canvas.toDataURL("image/webp", 0.85);
      return smaller.length < source.length ? smaller : source;
    } catch (_) { return source; }
  }
  function readAddImage(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const image = await shrinkCover(String(reader.result || ""));
      const field = $("#item-form")?.elements.image;
      const preview = $("[data-add-image-preview]");
      if (field) field.value = image;
      if (preview) { preview.src = image; preview.hidden = false; }
      const placeholder = $("[data-add-image-placeholder]"); if (placeholder) placeholder.hidden = true;
    };
    reader.readAsDataURL(file);
  }
  async function searchAddMetadata() {
    addMetadataQuery = $("#add-metadata-query")?.value ?? addMetadataQuery;
    const query = addMetadataQuery.trim();
    const requestId = ++addMetadataRequestId;
    const message = $("#add-metadata-message"), box = $("#add-metadata-results");
    if (!query) { message.textContent = "Enter a game title to search."; return; }
    if (prefs.metadataMode === "offline" || !navigator.onLine) { message.textContent = prefs.metadataMode === "offline" ? "Online metadata is disabled in Settings." : "Reconnect to search metadata sources."; return; }
    message.textContent = "Searching enabled sources…"; box.innerHTML = ""; box.hidden = false;
    try {
      const results = await discoverSearch(query, config.categories[0].key);
      if (requestId !== addMetadataRequestId || page !== "add") return;
      const currentBox = $("#add-metadata-results"), currentMessage = $("#add-metadata-message");
      if (!currentBox || !currentMessage) return;
      currentBox._results = results;
      currentBox.innerHTML = results.slice(0, 16).map((result, index) => `<article class="add-metadata-result"><span class="add-metadata-art">${result.image ? `<img data-deferred-image data-lazy-src="${esc(result.image)}" alt="" loading="lazy" decoding="async" fetchpriority="low" data-onerror="show-next">` : ""}<i data-lucide="gamepad-2" aria-hidden="true"${result.image ? " hidden" : ""}></i></span><div><strong>${esc(result.title)}</strong><small>${esc(result.source)}${result.year ? ` · ${esc(result.year)}` : ""}${result.subtitle ? ` · ${esc(result.subtitle)}` : ""}</small><p>${esc(result.description || "")}</p></div><button class="button secondary small" type="button" data-add-metadata-index="${index}">Use</button></article>`).join("");
      window.lucide?.createIcons({ root: currentBox, attrs: { "aria-hidden": "true" } });
      observeDeferredImages(currentBox);
      currentMessage.textContent = results.length
        ? results.length + " results found." + (results.warnings?.length ? " " + results.warnings.length + " source(s) did not respond: " + results.warnings.join("; ") : "")
        : "No results found.";
    } catch (error) {
      if (requestId !== addMetadataRequestId || page !== "add") return;
      const currentMessage = $("#add-metadata-message");
      if (currentMessage) currentMessage.textContent = `Could not search metadata: ${error.message || "Please try again."}`;
    }
  }
  async function selectAddMetadata(index) {
    const box = $("#add-metadata-results"), result = box?._results?.[Number(index)], form = $("#item-form");
    if (!result || !form) return;
    form.elements.title.value = result.title || form.elements.title.value;
    form.elements.metadataSource.value = result.source || "";
    form.elements.providerId.value = result.providerId || "";
    form.elements.url.value = result.url || "";
    form.elements.year.value = result.year || "";
    form.elements.description.value = result.description || "";
    const hasLocalImage = /^data:image\//i.test(form.elements.image.value);
    if (!hasLocalImage && result.image) form.elements.image.value = result.image;
    const preview = $("[data-add-image-preview]");
    if (preview && result.image && !hasLocalImage) { preview.src = result.image; preview.hidden = false; const placeholder = $("[data-add-image-placeholder]"); if (placeholder) placeholder.hidden = true; }
    const message = $("#add-metadata-message");
    // The match is applied: collapse the result list (searching again reopens it).
    box.innerHTML = ""; box._results = null; box.hidden = true;
    const queryInput = $("#add-metadata-query"); if (queryInput) queryInput.value = result.title || queryInput.value;
    message.textContent = `Selected ${result.source} · ${result.title}. Loading available details…`;
    if (!result.providerId || !window.SplitAppDetails?.load) { message.textContent = `Selected ${result.source} · ${result.title}`; return; }
    try {
      const details = await window.SplitAppDetails.load({ ...result, category: config.categories[0].key, metadataSource: result.source }, detailSettings());
      if (!$("#item-form") || $("#item-form") !== form) return;
      if (!form.elements.description.value.trim() && details.description) form.elements.description.value = details.description;
      form.elements.year.value = details.year || form.elements.year.value;
      form.elements.url.value = details.url || result.url || form.elements.url.value;
      const detailImage = details.portraitImage || details.image || "";
      if (!hasLocalImage && detailImage) {
        form.elements.image.value = detailImage;
        if (preview) { preview.src = detailImage; preview.hidden = false; }
      }
      message.textContent = `Selected ${result.source} · ${result.title}; details loaded.`;
    } catch (_) {
      message.textContent = `Selected ${result.source} · ${result.title}; basic match details are ready.`;
    }
  }
  function updateProgressLabel(key) {
    const cat = category(key); const label = $("#progress-label");
    label.hidden = false; label.firstChild.textContent = cat?.progressLabel || (cat?.unit ? `Progress (${cat.unit})` : "Progress");
    const goalLabel = $("#goal-label"); goalLabel.hidden = false; goalLabel.firstChild.textContent = cat?.unit ? `Goal (${cat.unit})` : "Goal";
    $("#item-form").elements.progress.step = String(prefs.progressIncrement || 1);
  }
  // Switching between 5 stars and 10 points rescales saved ratings so a 4/5 becomes 8/10 (and back) instead of
  // being read on the new scale. 10 -> 5 keeps the exact score so switching back restores it.
  function convertRatingScale(from, to) {
    if (from === to) return [];
    const changed = [];
    for (const item of items) {
      const rating = Number(item.rating) || 0;
      if (!rating) continue;
      if (to === 10) {
        const exact = item.ratingExact;
        item.rating = exact && Math.round(exact / 2) === Math.round(rating) ? exact : Math.min(10, Math.round(rating * 2));
        delete item.ratingExact;
      } else {
        item.ratingExact = rating;
        item.rating = Math.min(5, Math.max(1, Math.round(rating / 2)));
      }
      item.updatedAt = Date.now(); changed.push(item.id);
    }
    return changed;
  }
  async function clearAllRatings() {
    const rated = items.filter(item => Number(item.rating) > 0);
    if (!rated.length) { toast("No ratings to clear."); return; }
    if (!(await appConfirm(`Remove the rating from ${rated.length} ${rated.length === 1 ? "game" : "games"}? This cannot be undone.`, { title: "Clear all ratings", confirmLabel: "Clear ratings", danger: true }))) return;
    if (prefs.backupBeforeDestructive) exportList({ silent: true });
    rated.forEach(item => { item.rating = 0; delete item.ratingExact; item.updatedAt = Date.now(); });
    persist({ ids: rated.map(item => item.id) }); render(); toast("All ratings cleared.");
  }
  function updateRatingOptions(chosen = "") {
    const select = $("#item-form")?.elements.rating;
    if (!select) return;
    const max = prefs.ratingFormat === "10-point" ? 10 : 5;
    const current = chosen || select.value;
    select.innerHTML = `<option value="">No rating</option>${Array.from({ length: max }, (_, index) => `<option value="${index + 1}">${index + 1}</option>`).join("")}`;
    if (current) select.value = String(current);
  }
  function syncEditedCompletionTarget(entry, previous) {
    if (entry.status !== "Completed" || previous?.status !== "Completed" || entry.goal === Number(previous.goal)) return;
    entry.completionTargetHours = entry.goal;
    entry.progress = Math.max(Number(entry.progress) || 0, entry.goal);
    const selected = completionChoices(entry).find(option => option.hours === entry.goal);
    if (selected) entry.completionTarget = selected.key;
    else delete entry.completionTarget;
  }
  async function saveItem(event) {
    const form = event.currentTarget; const data = new FormData(form); const id = data.get("id");
    const old = itemById(id); const key = data.get("category") || old?.category || config.categories[0]?.key;
    const image = String(data.get("image") || "");
    const entry = { ...old, id: id || crypto.randomUUID(), title: String(data.get("title")).trim(), category: key, status: data.get("status") || defaultStatus(key), progress: Math.max(0, Number(data.get("progress")) || 0), rating: Number(data.get("rating")) || 0, goal: Math.max(0, Number(data.get("goal")) || 0), image, uploadedCover: image.startsWith("data:image/"), ...(image.startsWith("data:image/") ? { localThumbnailData: image } : {}), description: String(data.get("description") || "").trim(), metadataSource: String(data.get("metadataSource") || ""), providerId: String(data.get("providerId") || ""), url: String(data.get("url") || ""), year: String(data.get("year") || ""), createdAt: old?.createdAt || Date.now(), updatedAt: Date.now() };
    const franchise = String(data.get("franchise") || "").trim();
    if (franchise === String(entry.facts?.franchise || "")) delete entry.franchise; else entry.franchise = franchise;
    if (!entry.title) return;
    if (entry.status === "Completed" && old?.status !== "Completed") {
      const target = await chooseCompletionTarget(entry);
      if (completionChoices(entry).length > 1 && !target) return;
      if (target) { entry.completionTarget = target.key; entry.completionTargetHours = target.hours; entry.goal = target.hours; entry.progress = target.hours; }
      else if (entry.goal > 0) { entry.completionTargetHours = entry.goal; entry.progress = Math.max(entry.progress, entry.goal); }
    }
    syncEditedCompletionTarget(entry, old);
    if (old) items[items.indexOf(old)] = entry; else { items.unshift(entry); logChange("added", `Added ${entry.title}`, []); }
    if (entry.status !== "Backlog" && entry.status !== old?.status) history.unshift({ itemId: entry.id, title: entry.title, action: entry.status, status: entry.status, at: Date.now() });
    await persist({ ids: [entry.id] }); entryDraftId = null; goto(addReturnPage); toast(old ? "Entry updated." : "Added to your library.");
    if (!old && key === "game" && !startSyncJob([entry])) enrichLibraryEntryWithMix(entry, { ...entry, source: entry.metadataSource }, "Add Game");
  }
  async function saveAddForm(form) {
    if (!form?.isConnected || !form.reportValidity() || form.dataset.saving) return;
    form.dataset.saving = "1"; // a second tap while saving would add the game twice
    try { await saveItem({ currentTarget: form }); } finally { delete form.dataset.saving; }
  }
  async function updateProgress(id) {
    const item = itemById(id); if (!item) return;
    const step = Number(prefs.progressIncrement) > 0 ? Number(prefs.progressIncrement) : 1; item.progress = Math.round(((Number(item.progress) || 0) + step) * 1000) / 1000; item.updatedAt = Date.now();
    const previousStatus = item.status;
    if (item.goal && item.progress >= item.goal && prefs.automaticCompletion === "automatic") item.status = "Completed";
    if (item.goal && item.progress >= item.goal && prefs.automaticCompletion === "ask" && await appConfirm(`Mark “${item.title}” completed?`, { title: "Completed?", confirmLabel: "Mark completed" })) item.status = "Completed";
    if (item.status !== previousStatus && ["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(item.status)) history.unshift({ itemId: item.id, title: item.title, action: item.status, status: item.status, at: Date.now() });
    await persist({ ids: [item.id] }); render(); toast("Progress updated.");
  }
  function finishDeletingItem(id, returnPage) {
    const exists = id != null && items.some(entry => String(entry.id) === String(id));
    const removedEntry = exists ? items.find(entry => String(entry.id) === String(id)) : null;
    const removedIndex = removedEntry ? items.indexOf(removedEntry) : -1, removedCopy = removedEntry ? cloneJson(removedEntry) : null;
    if (exists) { backupBeforeBulk(); const trash = readTrash(); trash.unshift({ item: removedCopy, index: removedIndex, deletedAt: Date.now() }); if (!writeTrash(trash)) { toast("Recently deleted is full, so nothing was deleted. Empty it in Settings and try again."); return; } logChange("removed", `Deleted ${removedEntry?.title || "a game"}`, [id]); }
    if (exists) items = items.filter(entry => String(entry.id) !== String(id));
    if (exists && syncJob) { syncJob.queue = syncJob.queue.filter(entry => String(entry.id) !== String(id)); syncJob.entries = syncJob.entries.filter(entry => String(entry.id) !== String(id)); rebuildSyncIndex(syncJob); }
    const requestedPage = returnPage === "details" ? detailReturnPage : returnPage;
    const destination = requestedPage && requestedPage !== "details" && requestedPage in titles ? requestedPage : "dashboard";
    entryDraftId = null;
    detailItemId = null; detailPreview = null; detailData = null; detailError = ""; detailLoading = false; detailEditMode = false; detailRequest++;
    detailReturnPage = "games";
    if (exists) persist();
    goto(destination);
    if (exists && removedCopy) toastUndo("Entry deleted.", () => { logChange("restored", `Undo: restored ${removedCopy.title}`, [removedCopy.id]); items.splice(Math.min(removedIndex, items.length), 0, removedCopy); persist({ ids: [removedCopy.id] }); render(); toast("Restored."); });
    else toast(exists ? "Entry deleted." : "This entry was already removed.");
  }
  function redirectHomeIfDetailMissing() {
    if (page !== "details" || !detailItemId || detailPreview || items.some(entry => String(entry.id) === String(detailItemId))) return false;
    detailItemId = null; detailData = null; detailError = ""; detailLoading = false; detailEditMode = false; detailRequest++;
    goto("dashboard");
    return true;
  }
  async function deleteItem(id) {
    const item = itemById(id); if (!item) return;
    if (!(await appConfirm(`Delete “${item.title}” from your library?`, { title: "Delete title", confirmLabel: "Delete", danger: true }))) return;
    finishDeletingItem(id, addReturnPage);
  }
  // ⋮ → Edit entry opens the game's details page in edit mode (same as its Edit button).
  function openEdit(id) { if (itemById(id)) openDetails(id, true); }
  async function saveDetailEdit(event) {
    event.preventDefault();
    const item = itemById(detailItemId);
    if (!item) return;
    const data = new FormData(event.currentTarget);
    const oldStatus = item.status;
    const draft = { ...item, title: String(data.get("title") || "").trim(), status: String(data.get("status") || item.status), progress: Math.max(0, Number(data.get("progress")) || 0), goal: Math.max(0, Number(data.get("goal")) || 0) };
    if (draft.status === "Completed" && oldStatus !== "Completed") {
      const target = await chooseCompletionTarget(draft);
      if (completionChoices(draft).length > 1 && !target) return;
      if (target) { draft.completionTarget = target.key; draft.completionTargetHours = target.hours; draft.goal = target.hours; draft.progress = target.hours; }
      else if (draft.goal > 0) { draft.completionTargetHours = draft.goal; draft.progress = Math.max(draft.progress, draft.goal); }
    }
    syncEditedCompletionTarget(draft, item);
    Object.assign(item, draft, { updatedAt: Date.now() });
    if (oldStatus !== item.status && ["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(item.status)) history.unshift({ itemId: item.id, title: item.title, action: item.status, status: item.status, at: Date.now() });
    detailEditMode = false;
    await persist({ ids: [item.id] }); render(); toast("Entry updated.");
  }

  function submitDiscover() {
    const input = $("#discover-query");
    if (input) discoverQuery = input.value;
    // Enter fires keydown and "search" together on some keyboards; run the request once.
    if (discoverQuery === discoverSubmitted && Date.now() - discoverSubmittedAt < 500) return;
    discoverSubmitted = discoverQuery; discoverSubmittedAt = Date.now();
    discover();
  }
  function setDiscoverEmptyState(title, description = "", retryLabel = "") {
    const empty = $("#discover-empty");
    if (!empty) return;
    const isOffline = title === "You’re offline" || title === "Online discovery is off";
    empty.innerHTML = `<i data-lucide="${isOffline ? "wifi-off" : "search"}" aria-hidden="true"></i><p>${esc(title)}</p>${description ? `<small>${esc(description)}</small>` : ""}${retryLabel ? `<button type="button" class="button secondary small" data-discover-retry>${esc(retryLabel)}</button>` : ""}${isOffline ? '<button type="button" class="button primary small" data-discover-focus-search>Search games</button>' : ""}`;
    window.lucide?.createIcons({ root: empty, attrs: { "aria-hidden": "true" } });
  }
  function focusDiscoverSearch() {
    const input = $("#discover-query");
    if (!input) return;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: "center", behavior: prefs.reduceMotion ? "auto" : "smooth" });
  }
  function discoverCardArtwork(image) {
    const hasImage = Boolean(image);
    return `<div class="discover-card-art">${hasImage ? `<img data-deferred-image data-lazy-src="${esc(image)}" alt="" loading="lazy" decoding="async" fetchpriority="low" data-onerror="show-next">` : ""}<span class="discover-art-fallback" aria-hidden="true"${hasImage ? " hidden" : ""}><i data-lucide="gamepad-2"></i></span></div>`;
  }
  const normalizeLibraryTitle = value => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  let libraryMatchIndex = null;
  function getLibraryMatchIndex() {
    if (libraryMatchIndex?.revision === localMutationRevision && libraryMatchIndex.items === items && libraryMatchIndex.length === items.length) return libraryMatchIndex;
    const bySourceId = new Map(), byTitle = new Map();
    const addFirst = (map, key, item) => { if (key && !map.has(key)) map.set(key, item); };
    const addTitle = (key, item) => {
      if (!key) return;
      let rows = byTitle.get(key); if (!rows) byTitle.set(key, rows = []);
      if (!rows.includes(item)) rows.push(item);
    };
    for (const item of items) {
      for (const key of Array.isArray(item.originKeys) ? item.originKeys : []) {
        if (String(key).startsWith("id:")) addFirst(bySourceId, String(key), item);
        else if (String(key).startsWith("t:")) addTitle(String(key).slice(2), item);
      }
      const source = item.metadataSource || item.source;
      if (item.providerId && source) addFirst(bySourceId, `id:${source}:${item.providerId}`, item);
      if (item.sourceIds && typeof item.sourceIds === "object") {
        for (const [key, id] of Object.entries(item.sourceIds)) if (id != null) addFirst(bySourceId, `id:${key}:${id}`, item);
      }
      addTitle(normalizeLibraryTitle(item.title), item);
    }
    libraryMatchIndex = { revision: localMutationRevision, items, length: items.length, bySourceId, byTitle };
    return libraryMatchIndex;
  }
  // Keys that identify the catalog entry a game was added from. Enrichment can later rename the game or change
  // its year, so matching on the live title alone would show "+ Add" again for a game that is already saved.
  function libraryOriginKeys(result) {
    const keys = [];
    const source = result?.source || result?.metadataSource, id = result?.providerId;
    if (source && id) keys.push(`id:${source}:${id}`);
    const title = normalizeLibraryTitle(result?.title);
    if (title) keys.push(`t:${title}`);
    return keys;
  }
  function findLibraryMatch(result) {
    if (!result?.title) return null;
    const keys = libraryOriginKeys(result);
    const sourceKey = keys.find(key => key.startsWith("id:"));
    const index = getLibraryMatchIndex();
    if (sourceKey) { const byId = index.bySourceId.get(sourceKey); if (byId) return byId; }
    const yearOf = value => String(value || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
    const title = normalizeLibraryTitle(result.title);
    const matches = (index.byTitle.get(title) || []).filter(item => !result.category || item.category === result.category);
    const year = yearOf(result.year);
    if (year) return matches.find(item => yearOf(item.year) === year) || (matches.length === 1 && !yearOf(matches[0].year) ? matches[0] : null) || matches.find(item => (item.originKeys || []).includes(`t:${title}`) && item.originYear === year) || null;
    return matches.length === 1 ? matches[0] : null;
  }
  function discoverAddButton(result, index) {
    const saved = Boolean(findLibraryMatch(result));
    return `<button class="button ${saved ? "secondary" : "primary"} small" data-discover-row-add="${index}"${saved ? " disabled aria-label=\"Already in your library\"" : ` data-discover-add="${index}"`}>${saved ? "✓ In library" : "+ Add"}</button>`;
  }
  const discoverCatalogCard = (result, index) => window.SplitAppDiscoverCards.card(result, index, { category: config.categories[0].key, saved: Boolean(findLibraryMatch(result)) });
  function updateDiscoverLibraryActions() {
    const box = $("#discover-results"); if (!box) return;
    const results = box._results || [];
    // ScreenMark-style round add buttons: a check once the game is in the library.
    $$(".discover-catalog-add", box).forEach(button => {
      const result = (box._results || [])[Number(button.dataset.discoverAdd)], saved = result && findLibraryMatch(result);
      if (!saved || button.classList.contains("is-saved")) return;
      button.classList.add("is-saved"); button.disabled = true; button.setAttribute("aria-label", "Already in library"); button.innerHTML = '<span aria-hidden="true">✓</span>';
    });
    $$("[data-discover-row-add]", box).forEach(button => {
      const result = results[Number(button.dataset.discoverRowAdd)], saved = result && findLibraryMatch(result);
      button.disabled = Boolean(saved);
      button.classList.toggle("primary", !saved);
      button.classList.toggle("secondary", Boolean(saved));
      button.textContent = saved ? "✓ In library" : "+ Add";
      button.setAttribute("aria-label", saved ? "Already in your library" : `Add ${result?.title || "game"} to your library`);
      if (saved) button.removeAttribute("data-discover-add");
      else button.dataset.discoverAdd = button.dataset.discoverRowAdd;
    });
  }
  function setDiscoverStatusState(state) {
    const banner = $("#discover-message")?.closest(".discover-status-banner");
    if (banner) banner.dataset.state = state;
  }
  function paintDiscoverResults(results, sourceKey) {
    const key = config.categories[0].key;
    const sourceName = window.SplitAppSources.list().find(source => source.key === sourceKey)?.name;
    const currentMessage = $("#discover-message"), box = $("#discover-results"), empty = $("#discover-empty");
    if (!currentMessage || !box || !empty) return false;
    box.setAttribute("aria-busy", "false");
    const warnings = results.warnings || [];
    const pendingWarning = warnings.find(warning => /source\(s\) still responding/i.test(warning));
    const pendingCount = Number(/^(\d+)/.exec(pendingWarning || "")?.[1]) || 0;
    const failedCount = warnings.length - Number(Boolean(pendingWarning));
    const timeoutText = pendingCount ? "; " + pendingCount + " sources timed out" : "";
    const failureText = failedCount ? "; " + failedCount + (failedCount === 1 ? " source" : " sources") + " failed" : "";
    const partialMessage = warnings.length ? " Showing available matches" + timeoutText + failureText + "." : ".";
    currentMessage.textContent = results.length
      ? results.length + " results found" + (sourceName ? " from " + sourceName : "") + partialMessage
      : "No results found" + (sourceName ? " from " + sourceName : "") + ".";
    setDiscoverStatusState(warnings.length ? "warning" : results.length ? "success" : "neutral");
    const visible = results.slice(0, 48);
    // Same layout as ScreenMark: one results grid for a single source, one shelf per source when searching all of them.
    const sourceOf = row => row.source || row.metadataSource || "";
    const shelves = sourceKey ? [] : window.SplitAppSources.list().map(source => ({ key: source.key, name: source.name, items: visible.filter(row => sourceOf(row) === source.key) })).filter(shelf => shelf.items.length);
    box.innerHTML = sourceKey
      ? `<section class="discover-all-results"><header><h2>${esc(sourceName || sourceKey)}</h2><span>${visible.length} results</span></header><div class="discover-all-results-grid">${visible.map((row, index) => discoverCatalogCard(row, index)).join("")}</div></section>`
      : shelves.length > 1 ? `<div class="discover-catalog-sections discover-search-sections">${shelves.map(shelf => `<section class="discover-catalog-section discover-source-section"><header><h2>${esc(shelf.name)}</h2><a href="#discover?source=${encodeURIComponent(shelf.key)}" aria-label="View all ${esc(shelf.name)} results">View all <i data-lucide="arrow-up-right" aria-hidden="true"></i></a></header><div class="discover-catalog-grid">${shelf.items.slice(0, 8).map(row => discoverCatalogCard(row, visible.indexOf(row))).join("")}</div></section>`).join("")}</div>`
      : `<div class="discover-all-results-grid">${visible.map((row, index) => discoverCatalogCard(row, index)).join("")}</div>`;
    window.lucide?.createIcons({ root: box, attrs: { "aria-hidden": "true" } });
    empty.hidden = results.length > 0;
    if (!results.length) setDiscoverEmptyState(
      discoverQuery.trim() ? "No games found" : "Search games",
      discoverQuery.trim() ? "Try another title or search a different source." : "Search your connected catalogs to find a game."
    );
    box._results = visible;
    updateDiscoverLibraryActions();
    observeDeferredImages(box);
    return true;
  }
  const discoverSuggestionsStorageKey = `${config.key}_discover_suggestions_v1`;
  let suggestionsCache = null, suggestionsRequest = 0, suggestionsPendingKey = "", suggestionsAbortController = null;
  const discoverArtUrls = new Map();
  const discoverArtInflight = new Set();
  function discoverArtKey(url) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < url.length; index++) hash = Math.imul(hash ^ url.charCodeAt(index), 0x01000193);
    return `discover:${(hash >>> 0).toString(16)}`;
  }
  function rememberDiscoverArt(url, blob) {
    const key = discoverArtKey(url);
    if (discoverArtUrls.has(key)) { URL.revokeObjectURL(discoverArtUrls.get(key)); discoverArtUrls.delete(key); }
    discoverArtUrls.set(key, URL.createObjectURL(blob));
    while (discoverArtUrls.size > 256) { const [oldKey, oldUrl] = discoverArtUrls.entries().next().value; URL.revokeObjectURL(oldUrl); discoverArtUrls.delete(oldKey); }
    return discoverArtUrls.get(key);
  }
  async function discoverShelfArt(sections, allowNetwork) {
    const urls = [...new Set((sections || []).flatMap(section => (section.items || []).flatMap(row => [row.image, row.backdrop])).filter(url => /^https:\/\//i.test(String(url || ""))))].slice(0, 96);
    let hits = new Map();
    try { hits = new Map(await window.SplitAppIDB?.getDiscoverArt?.(urls.map(url => [discoverArtKey(url), url])) || []); } catch (_) {}
    const resolved = new Map();
    for (const url of urls) { const blob = hits.get(discoverArtKey(url)); if (blob) resolved.set(url, rememberDiscoverArt(url, blob)); }
    if (allowNetwork && window.SplitAppIDB?.putDiscoverArt) void (async () => {
      const missing = urls.filter(url => !resolved.has(url) && !discoverArtInflight.has(url));
      for (let offset = 0; offset < missing.length; offset += 4) {
        const batch = missing.slice(offset, offset + 4);
        batch.forEach(url => discoverArtInflight.add(url));
        const entries = await Promise.all(batch.map(async url => {
          try {
            const imageUrl = window.SplitAppDiscovery?.imageUrl?.(url) || url;
            let blob = null;
            const response = await fetch(imageUrl, { credentials: "omit", mode: "cors" }).catch(() => null);
            if (response?.ok && /^image\//i.test(response.headers.get("content-type") || "")) blob = await response.blob();
            if (!blob && nativeAndroid) {
              const nativeHttp = window.CapacitorHttp || window.Capacitor?.Plugins?.CapacitorHttp || window.Capacitor?.Plugins?.Http;
              const nativeResponse = await nativeHttp?.request?.({ url: imageUrl, method: "GET", headers: { Accept: "image/*" }, responseType: "blob", connectTimeout: 15000, readTimeout: 20000 });
              const encoded = typeof nativeResponse?.data === "string" ? nativeResponse.data.replace(/^data:[^,]*;base64,/i, "") : "";
              const contentType = Object.entries(nativeResponse?.headers || {}).find(([key]) => key.toLowerCase() === "content-type")?.[1]?.split(";")[0] || "image/jpeg";
              if (Number(nativeResponse?.status) >= 200 && Number(nativeResponse?.status) < 300 && /^image\/[a-z0-9.+-]+$/i.test(contentType) && encoded && encoded.length <= 3 * 1024 * 1024) {
                const binary = atob(encoded), bytes = new Uint8Array(binary.length);
                for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
                blob = new Blob([bytes], { type: contentType });
              }
            }
            if (!blob || !blob.size || blob.size > 2 * 1024 * 1024) return null;
            resolved.set(url, rememberDiscoverArt(url, blob));
            return [discoverArtKey(url), url, blob];
          } catch (_) { return null; }
          finally { discoverArtInflight.delete(url); }
        }));
        const writes = entries.filter(Boolean);
        if (writes.length) try { await window.SplitAppIDB.putDiscoverArt(writes); } catch (_) {}
      }
    })();
    return (sections || []).map(section => ({ ...section, items: (section.items || []).map(row => ({ ...row, image: resolved.get(row.image) || row.image, backdrop: resolved.get(row.backdrop) || row.backdrop })) }));
  }
  async function readDiscoverSuggestions(key, source, category) {
    const storageKey = `discover-shelf-v1:${key}`;
    try {
      const stored = await window.SplitAppIDB?.getMetaValue?.(storageKey);
      if (stored && Array.isArray(stored.sections) && Number(stored.fetchedAt)) {
        const current = stored.version === 1 ? stored : stored.version == null ? { ...stored, version: 1 } : null;
        if (current) {
          if (current !== stored) {
            if (typeof window.SplitAppIDB?.setMetaValue !== "function") return stored;
            try { await window.SplitAppIDB.setMetaValue(storageKey, current); } catch (_) { return stored; }
          }
          try { const legacy = JSON.parse(localStorage.getItem(discoverSuggestionsStorageKey) || "null"); if (legacy?.key?.startsWith(`${source}|${category}|`) && Array.isArray(legacy.sections)) localStorage.removeItem(discoverSuggestionsStorageKey); } catch (_) {}
          return current;
        }
      }
    } catch (_) {}
    try {
      const legacy = JSON.parse(localStorage.getItem(discoverSuggestionsStorageKey) || "null");
      const legacyFetchedAt = Date.parse(String(legacy?.day || ""));
      if (legacy?.key?.startsWith(`${source}|${category}|`) && Array.isArray(legacy.sections) && Number.isFinite(legacyFetchedAt)
          && typeof window.SplitAppIDB?.setMetaValue === "function") {
        const migrated = { version: 1, fetchedAt: legacyFetchedAt, sections: legacy.sections };
        await window.SplitAppIDB.setMetaValue(storageKey, migrated);
        localStorage.removeItem(discoverSuggestionsStorageKey);
        return migrated;
      }
    } catch (_) {}
    return null;
  }
  function cachedDiscoverSections(record, { forceRefresh = false, offline = false, now = Date.now() } = {}) {
    if (!record || !Array.isArray(record.sections) || !record.sections.length) return null;
    const fetchedAt = Number(record.fetchedAt) || 0;
    // Shelves saved while a source was failing are tried again after ten minutes, not a day.
    const fresh = fetchedAt > 0 && Math.max(0, now - fetchedAt) < 24 * 60 * 60 * 1000 && (!record.partial || now - fetchedAt < 10 * 60 * 1000);
    return !forceRefresh && (fresh || offline) ? record.sections : null;
  }
  async function loadDiscoverSuggestions(forceRefresh = false) {
    const sourceKey = discoverSource, category = config.categories[0].key;
    const box = $("#discover-results"), empty = $("#discover-empty"), message = $("#discover-message");
    if (!box) return;
    const enabledState = (window.SplitAppSources?.available?.(category, prefs) || []).map(source => source.key).sort().join(",");
    const keyState = Object.keys(prefs.apiKeys || {}).filter(key => String(prefs.apiKeys[key] || "").trim()).sort().join(",");
    // "art2": suggestions saved before portrait art was added are fetched again.
    const cacheKey = `${sourceKey}|${category}|${keyState}|${enabledState}|art2`;
    const cachedRecord = suggestionsCache?.key === cacheKey ? suggestionsCache.record : await readDiscoverSuggestions(cacheKey, sourceKey, category);
    const offline = prefs.metadataMode === "offline" || !navigator.onLine;
    let sections = cachedDiscoverSections(cachedRecord, { forceRefresh, offline });
    if (cachedRecord) suggestionsCache = { key: cacheKey, record: cachedRecord };
    if (!sections && !offline && suggestionsPendingKey === cacheKey) {
      box.setAttribute("aria-busy", "true");
      if (empty) empty.hidden = true;
      if (!box.querySelector(".discover-catalog-loading")) box.innerHTML = window.SplitAppDiscoverCards.loading({ sections: [["Popular", 3], ["Trending", 3]] });
      return;
    }
    suggestionsAbortController?.abort();
    const requestId = ++suggestionsRequest;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    suggestionsAbortController = controller;
    if (!sections && offline) {
      suggestionsPendingKey = "";
      if (suggestionsAbortController === controller) suggestionsAbortController = null;
      box.innerHTML = "";
      box.setAttribute("aria-busy", "false");
      if (empty) empty.hidden = false;
      if (prefs.metadataMode === "offline") {
        setDiscoverEmptyState("Online discovery is off", "Your saved games are still available in your library. Enable a source to browse suggestions, or search when you’re ready.");
        if (message) message.textContent = "Online metadata is disabled in Settings.";
        setDiscoverStatusState("warning");
      } else {
        setDiscoverEmptyState("You’re offline", "Your saved games are still available in your library. Reconnect to browse suggestions, or search your connected catalogs later.", "Retry when online");
        if (message) message.textContent = "No saved suggestions are available offline.";
        setDiscoverStatusState("warning");
      }
      return;
    }
    if (!sections) {
      suggestionsPendingKey = cacheKey;
      box.setAttribute("aria-busy", "true");
      box.innerHTML = window.SplitAppDiscoverCards.loading({ sections: [["Popular", 3], ["Trending", 3]] });
      let suggestionsTimeout;
      if (message && navigator.onLine) { message.textContent = "Loading suggestions. You can still search above."; setDiscoverStatusState("neutral"); }
      try {
        sections = await Promise.race([
          window.SplitAppDiscovery.trending(category, { ...detailSettings({ forceRefresh }), ...(controller ? { signal: controller.signal } : {}) }, sourceKey),
          new Promise((_, reject) => { suggestionsTimeout = setTimeout(() => reject(new Error("Suggestions took too long to load.")), 25000); })
        ]);
      }
      catch (error) {
        if (suggestionsPendingKey === cacheKey) suggestionsPendingKey = "";
        if (suggestionsAbortController === controller) suggestionsAbortController = null;
        if (requestId !== suggestionsRequest || page !== "discover") return;
        controller?.abort();
        box.setAttribute("aria-busy", "false");
        box.innerHTML = ""; if (empty) empty.hidden = false;
        const offline = !navigator.onLine || error?.name === "TypeError" || /network|fetch|offline/i.test(String(error?.message || ""));
        setDiscoverEmptyState(offline ? "You’re offline" : "Suggestions unavailable", offline ? "Your saved games are still available in your library. Reconnect to browse suggestions, or search your connected catalogs later." : "Search for a game instead, or try again later.", offline ? "Retry when online" : "Try suggestions again");
        if (message && navigator.onLine) { message.textContent = "Could not load suggestions. Search for a game above."; setDiscoverStatusState("warning"); }
        return;
      } finally { clearTimeout(suggestionsTimeout); }
      if (suggestionsPendingKey === cacheKey) suggestionsPendingKey = "";
      // An empty answer is not worth storing over shelves that already work.
      if (!sections?.length && cachedRecord?.sections?.length) sections = cachedRecord.sections;
      else if (sections?.length) {
        const partial = Boolean(sections.warnings?.length);
        // Keep the saved shelves of a source that did not answer this time.
        if (partial && cachedRecord?.sections) {
          const loaded = new Set(sections.map(section => section.title)), warnings = sections.warnings;
          sections = [...sections, ...cachedRecord.sections.filter(section => !loaded.has(section.title))];
          sections.warnings = warnings;
        }
        const record = { version: 1, fetchedAt: Date.now(), sections };
        if (partial) record.partial = true;
        suggestionsCache = { key: cacheKey, record };
        try { await window.SplitAppIDB?.setMetaValue?.(`discover-shelf-v1:${cacheKey}`, record); } catch (_) {}
      }
    }
    if (suggestionsAbortController === controller) suggestionsAbortController = null;
    if (requestId !== suggestionsRequest || page !== "discover" || (discoverQuery.trim() && discoverQuery === discoverSubmitted)) return;
    if (empty) empty.hidden = true;
    if (message && offline && cachedRecord) { message.textContent = `Showing saved suggestions from ${new Date(cachedRecord.fetchedAt).toLocaleDateString()}.`; setDiscoverStatusState("neutral"); }
    // Fixed shelf order; shelves from other sources follow in their original order.
    const shelfOrder = ["Popular on HowLongToBeat", "Latest on Xbox Game Pass", "On sale", "New on Steam", "Top sellers on Steam", "Popular free-to-play", "Coming soon"];
    const orderedSections = (sections || []).map((section, index) => ({ section, index, rank: shelfOrder.indexOf(section.title) })).sort((a, b) => (a.rank < 0 ? 99 : a.rank) - (b.rank < 0 ? 99 : b.rank) || a.index - b.index).map(row => row.section);
    orderedSections.warnings = sections?.warnings;
    const displaySections = await discoverShelfArt(orderedSections, !offline);
    const flat = [];
    const html = displaySections.length ? `<div class="discover-catalog-sections">${displaySections.map(section => `<section class="discover-catalog-section"><h2>${esc(section.title)}</h2><div class="discover-catalog-grid">${section.items.map(result => {
      const index = flat.push(result) - 1;
      return discoverCatalogCard(result, index);
    }).join("")}</div></section>`).join("")}</div>` : "";
    box.setAttribute("aria-busy", "false");
    box.innerHTML = html || ""; box._results = flat;
    updateDiscoverLibraryActions();
    window.lucide?.createIcons({ root: box, attrs: { "aria-hidden": "true" } });
    observeDeferredImages(box);
    if (empty) empty.hidden = flat.length > 0;
    if (!flat.length) setDiscoverEmptyState("No suggestions available", "Search for a game above or check your enabled sources.");
    if (message && flat.length) message.textContent = !navigator.onLine || prefs.metadataMode === "offline"
      ? "Showing saved suggestions; online requests are off."
      : sections.warnings?.length
        ? "Some sources did not respond. Showing available suggestions."
        : "";
    setDiscoverStatusState(sections.warnings?.length ? "warning" : !navigator.onLine || prefs.metadataMode === "offline" ? "neutral" : "success");
  }
  async function discover({ forceRefresh = false } = {}) {
    const query = String(discoverQuery || "").trim(); const key = config.categories[0].key;
    discoverAbortController?.abort(); discoverAbortController = null;
    discoverInFlight = "";
    if (query) { suggestionsAbortController?.abort(); suggestionsAbortController = null; suggestionsPendingKey = ""; suggestionsRequest++; }
    const requestId = ++discoverRequestId; const sourceKey = discoverSource;
    const message = $("#discover-message");
    if (query) discoverInFlight = `${sourceKey}|${query}|${key}`;
    if (!query) { message.textContent = ""; loadDiscoverSuggestions(); return; }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    discoverAbortController = controller;
    const initialBox = $("#discover-results"), initialEmpty = $("#discover-empty");
    if (initialBox?.isConnected) initialBox.innerHTML = "";
    if (initialBox?.isConnected) initialBox.setAttribute("aria-busy", "false");
    if (initialEmpty?.isConnected) initialEmpty.hidden = false;
    if (prefs.metadataMode === "offline") {
      if (discoverAbortController === controller) discoverAbortController = null;
      discoverInFlight = "";
      message.textContent = "Online metadata is disabled in Settings.";
      setDiscoverStatusState("warning");
      setDiscoverEmptyState("Online discovery is off", "Enable metadata sources in Settings to search games.");
      return;
    }
    if (!navigator.onLine) {
      if (discoverAbortController === controller) discoverAbortController = null;
      discoverInFlight = "";
      message.textContent = "You are offline. Reconnect and try again.";
      setDiscoverStatusState("warning");
      setDiscoverEmptyState("You’re offline", "Reconnect to search connected catalogs.");
      return;
    }
    if (initialEmpty?.isConnected) initialEmpty.hidden = true;
    if (initialBox?.isConnected) {
      initialBox.setAttribute("aria-busy", "true");
      // Placeholders with the same shape as the results: a single source gets one grid, all sources one shelf per source.
      const sourceList = window.SplitAppSources.list(), searchSourceName = sourceKey ? sourceList.find(row => row.key === sourceKey)?.name || sourceKey : "";
      const shelfNames = window.SplitAppSources.available(key, prefs).slice(0, 3).map(row => row.name);
      initialBox.innerHTML = window.SplitAppDiscoverCards.loading(searchSourceName ? { searchSource: searchSourceName } : { searchShelves: shelfNames.length ? shelfNames : ["Results"] });
    }
    if (message?.isConnected) { message.textContent = "Searching connected sources…"; setDiscoverStatusState("neutral"); }
    try {
      const results = sourceKey ? await exploreSourceSearch(query, sourceKey, { forceRefresh, signal: controller?.signal }) : await discoverSearch(query, key, { forceRefresh, signal: controller?.signal });
      if (requestId !== discoverRequestId || page !== "discover" || discoverSource !== sourceKey) return;
      const sourceName = window.SplitAppSources.list().find(source => source.key === sourceKey)?.name;
      if (!paintDiscoverResults(results, sourceKey)) return;
      discoverCache = { source: sourceKey, query, category: key, results }; discoverInFlight = "";
    } catch (error) {
      if (requestId === discoverRequestId) discoverInFlight = "";
      if (requestId !== discoverRequestId || page !== "discover" || discoverSource !== sourceKey) return;
      if (error?.name === "AbortError") return;
      if (initialBox?.isConnected) { initialBox.setAttribute("aria-busy", "false"); initialBox.innerHTML = ""; } // drop the loading placeholders
      const sourceName = window.SplitAppSources.list().find(source => source.key === sourceKey)?.name;
      const status = Number(error?.status) || Number(/\b(\d{3})\b/.exec(error?.message || "")?.[1]);
      const providerMessage = sourceKey === "rawg" && status === 401
        ? "RAWG rejected the API key (HTTP 401). Check or replace it in Settings → Metadata Sources."
        : sourceKey === "igdb" && status === 401
          ? "IGDB rejected the access token (HTTP 401). Replace the Twitch token in Settings → Metadata Sources → IGDB options."
          : sourceKey === "igdb" && status === 403
            ? "IGDB denied the request (HTTP 403). Check that the Twitch Client ID and token belong to the same app."
        : sourceKey === "rawg" && status === 403
          ? "RAWG denied the request (HTTP 403). Check that the key is active, then try again."
          : sourceKey === "rawg" && status === 429
            ? "RAWG’s request limit was reached (HTTP 429). Wait a bit, then try again."
            : status === 403
              ? `${sourceName || "The metadata source"} denied this request (HTTP 403). If the provider showed a consent prompt, review it there and retry; otherwise try another source or try again later.`
              : sourceKey === "rawg" && status === 522
                ? "RAWG is temporarily unreachable (Cloudflare 522). Try again in a little while."
                : error?.message || "Please try again.";
      const currentMessage = $("#discover-message"); if (currentMessage) currentMessage.textContent = `Could not search${sourceName ? ` ${sourceName}` : " sources"}: ${providerMessage}`;
      setDiscoverStatusState("warning");
      const empty = $("#discover-empty"); if (empty) empty.hidden = false;
      setDiscoverEmptyState("Search couldn’t finish", "Check your connection or source settings, then try again.", "Try search again");
      const consentLink = $("#discover-consent-link");
      if (consentLink && sourceKey === "howlongtobeat" && status === 403) {
        consentLink.hidden = false;
        // Give the user an immediate, explicit path to review the provider's
        // consent prompt after a 403. SavePoint never accepts terms for them.
        showPopup($("#discover-consent-dialog"));
      }
      recordLog("warning", `Discover search failed${sourceName ? ` for ${sourceName}` : ""}: ${providerMessage}`);
    } finally {
      if (discoverAbortController === controller) discoverAbortController = null;
    }
  }
  async function discoverSearch(query, key, { forceRefresh = false, signal } = {}) {
    if (!window.SplitAppDiscovery) throw new Error("This app's discovery backend did not load.");
    return window.SplitAppDiscovery.search(query, key, {
      metadataSources: prefs.metadataSources, metadataSourceOrder: prefs.metadataSourceOrder, apiKeys: prefs.apiKeys, sourceOptions: prefs.sourceOptions,
      offlineFallback: prefs.offlineFallback, metadataRefreshInterval: prefs.metadataRefreshInterval, forceRefresh, ...(signal ? { signal } : {})
    });
  }
  async function exploreSourceSearch(query, sourceKey, { forceRefresh = false, signal } = {}) {
    if (!window.SplitAppDiscovery?.searchSource) throw new Error("The metadata search service did not load.");
    return window.SplitAppDiscovery.searchSource(query, config.categories[0].key, {
      metadataSources: prefs.metadataSources, metadataSourceOrder: prefs.metadataSourceOrder, apiKeys: prefs.apiKeys, sourceOptions: prefs.sourceOptions,
      offlineFallback: prefs.offlineFallback, metadataRefreshInterval: prefs.metadataRefreshInterval, forceRefresh, ...(signal ? { signal } : {})
    }, sourceKey);
  }
  function syncBackupSchedule() {
    const plugin = window.Capacitor?.Plugins?.BackupScheduler;
    if (!plugin) return;
    if (prefs.backgroundBackups && prefs.backupSchedule === "daily") plugin.schedule?.({ retention: Number(prefs.backupRetention) || 10 }).catch(() => toast("Could not schedule encrypted backups."));
    else plugin.cancel?.().catch(() => {});
  }
  function applyMixIdentity(item, result) {
    if (!item || !result || (result.source !== "mix" && result.metadataSource !== "mix")) return item;
    const asList = value => Array.isArray(value) ? value : [];
    const sourceKeys = [
      ...asList(item.mixSourceKeys), ...asList(item.facts?.sources),
      ...asList(result.mixSourceKeys), ...asList(result.facts?.sources), ...asList(result.cachedDetails?.facts?.sources)
    ];
    const sourceLabels = [...asList(item.mixSources), ...asList(result.mixSources), ...asList(result.cachedDetails?.mixSources)];
    const knownSourceName = key => window.SplitAppSources.list().find(source => source.key === key)?.name || key;
    if (item.metadataSource && item.metadataSource !== "mix" && item.providerId) item.mixPrimary = { key: item.metadataSource, providerId: item.providerId };
    item.source = item.metadataSource = "mix";
    item.providerId = result.providerId || result.key || item.providerId || "";
    item.mixSourceKeys = [...new Set(sourceKeys.filter(Boolean))];
    item.mixSources = [...new Set([...sourceLabels, ...item.mixSourceKeys.map(knownSourceName)].filter(Boolean))];
    item.facts = { ...(item.facts || {}), source: "mix", sources: item.mixSourceKeys };
    if (result.cachedDetails) item.cachedDetails = result.cachedDetails;
    return item;
  }
  async function addDiscoverResult(result, origin = "Discover") {
    if (!result) return null;
    let item = findLibraryMatch(result);
    const wasSaved = Boolean(item);
    if (!item) {
      item = { ...result, originKeys: libraryOriginKeys(result), originYear: String(result.year || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "", metadataSource: result.source || result.metadataSource || "", id: crypto.randomUUID(), status: prefs.defaultStatus || defaultStatus(result.category), progress: 0, rating: 0, createdAt: Date.now(), updatedAt: Date.now() };
      applyMixIdentity(item, result);
      items.unshift(item); logChange("added", `Added ${item.title}`, []);
      if (["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(item.status)) history.unshift({ itemId: item.id, title: item.title, action: item.status, status: item.status, at: Date.now() });
    }
    item.updatedAt = Date.now();
    await persist({ ids: [item.id] });
    updateDiscoverLibraryActions();
    if (page === "mix") paintMixResults();
    toast(wasSaved ? "Refreshing this library entry from enabled sources…" : `Added to your library. Fetching details from enabled sources…`);
    // Shown on the Sync page like any other background sync; falls back to a direct fetch when sync is unavailable (offline, no sources).
    if (!startSyncJob([item])) enrichLibraryEntryWithMix(item, result, origin);
    return item;
  }
  // ---- Quick setup wizard: trending tiles come from Steam + SteamDB, the search box queries HowLongToBeat ----
  // Empty favorites page: always show the quick-setup style picker until at least one favorite is chosen ("Later" only leaves the page).
  const favoritesNeedSetup = () => page === "favorites" && !libraryLoading && items.length > 0 && !items.some(item => item.favorite);
  const setupDone = () => { try { return localStorage.getItem(SETUP_DONE_KEY) === "1"; } catch (_) { return true; } };
  const markSetupDone = () => { try { localStorage.setItem(SETUP_DONE_KEY, "1"); } catch (_) {} };
  function openSetupIfFresh() {
    if (items.length || setupDone() || page === "setup") return false;
    setupStarted = false; page = "setup"; historyPush(true); return true;
  }
  function beginSetup() {
    setupStarted = true; setupState.step = 0; setupState.query = ""; if (!setupFromFavorites) setupState.mode = ""; setupFromFavorites = false; setupState.picks.forEach(map => map.clear());
    setupState.selected = setupState.picks[0]; loadSetupRows();
  }
  async function loadSetupRows() {
    const request = ++setupRequest, query = setupState.query.trim(), category = config.categories[0].key;
    setupState.selected = setupState.picks[setupState.step];
    const setGrid = () => { const grid = $("#setup-grid"); if (grid && page === "setup") { grid.innerHTML = window.SplitAppSetup.grid(setupState, esc); window.lucide?.createIcons?.({ root: grid, attrs: { "aria-hidden": "true" } }); } };
    setupState.error = "";
    if (setupState.mode) {
      // Favorites picker: list what is already in the library; search filters all of your games (no network).
      const needle = query.toLocaleLowerCase();
      setupState.rows = items.filter(item => !item.favorite && (!needle || String(item.title || "").toLocaleLowerCase().includes(needle)))
        .sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")))
        .map(item => ({ source: "local", providerId: String(item.id), localId: String(item.id), title: item.title, year: item.year, image: item.customCover || item.localThumbnailData || item.localPortraitData || item.image || "" }));
      setupState.loading = false; setGrid(); return;
    }
    const withLibraryStatus = rows => {
      const libraryKeys = new Set(items.flatMap(item => {
        const keys = [];
        for (const [source, providerId] of Object.entries(item.sourceIds || {})) if (providerId != null && providerId !== "") keys.push(`${source}:${providerId}`);
        for (const key of libraryOriginKeys(item)) keys.push(key);
        return keys;
      }));
      return (rows || []).slice(0, 60).map(row => ({ ...row, inLibrary: libraryKeys.has(`${row.source}:${row.providerId}`) || Boolean(findLibraryMatch(row)) }));
    };
    if (!query && setupTrending.rows) { setupState.rows = withLibraryStatus(setupTrending.rows); setupState.loading = false; setGrid(); return; }
    if (prefs.metadataMode === "offline" || !navigator.onLine) { setupState.rows = []; setupState.loading = false; setupState.error = "Quick setup needs an internet connection."; setGrid(); return; }
    if (query) setupState.rows = [];
    setupState.loading = true; setGrid();
    setupAbort?.abort(); setupAbort = query && typeof AbortController === "function" ? new AbortController() : null;
    const settings = { ...detailSettings(), metadataSources: { ...(prefs.metadataSources || {}), steamdb: true, howlongtobeat: true }, bypassSourceHealth: true, ...(setupAbort ? { signal: setupAbort.signal } : {}) };
    try {
      let rows;
      if (query) {
        const resultsBySource = new Map(), errors = [];
        const publishPartial = () => {
          if (request !== setupRequest) return;
          const partial = window.SplitAppSetup.mergeSearchResults(resultsBySource);
          if (!partial.length) return;
          setupState.rows = withLibraryStatus(partial);
          setGrid();
        };
        await Promise.all(["howlongtobeat"].map(async sourceKey => {
          try {
            const cacheKey = `${sourceKey}|${query.toLowerCase()}`;
            const found = setupSearchCache.get(cacheKey) || await window.SplitAppDiscovery.searchSource(query, category, settings, sourceKey);
            if (found?.length) setupSearchCache.set(cacheKey, found);
            if (request !== setupRequest) return;
            resultsBySource.set(sourceKey, found || []);
            publishPartial();
          } catch (error) { if (request === setupRequest) errors.push(error); }
        }));
        if (request !== setupRequest) return;
        rows = window.SplitAppSetup.mergeSearchResults(resultsBySource);
        if (!rows.length && errors.length) throw errors[0];
      } else {
        if (!setupTrending.promise) setupTrending.promise = window.SplitAppDiscovery.trending(category, settings, "steamdb").then(sections => {
          const seen = new Set();
          const trendingRows = (sections || []).flatMap(section => section.items || []).filter(row => { const key = String(row.title || "").toLowerCase(); return key && row.image && !seen.has(key) && seen.add(key); }).slice(0, 60);
          if (trendingRows.length) setupTrending.rows = trendingRows;
          return trendingRows;
        }).finally(() => { setupTrending.promise = null; });
        rows = await setupTrending.promise;
      }
      if (request !== setupRequest) return;
      setupState.rows = withLibraryStatus(rows);
    } catch (error) {
      if (request !== setupRequest) return;
      setupState.rows = []; setupState.error = "Could not load games. Check your connection and try again.";
    }
    setupState.loading = false; setGrid();
  }
  async function applySetupPicks() {
    const created = [], touched = [];
    window.SplitAppSetup.stepsFor(setupState).forEach((step, index) => {
      setupState.picks[index].forEach(result => {
        if (step.status === "favorite") {
          const own = itemById(result.localId);
          if (own && !own.favorite) { own.favorite = true; own.updatedAt = Date.now(); touched.push(own.id); }
          return;
        }
        let item = findLibraryMatch(result);
        if (item) {
          const status = window.SplitAppSetup.resolveStatus(item.status, step.status);
          const previousStatus = item.status, previousGoal = Number(item.goal) || 0, previousProgress = Number(item.progress) || 0, previousTarget = item.completionTarget, previousTargetHours = Number(item.completionTargetHours) || 0, previousAutoGoal = Number(item.goalAutoValue) || 0;
          if (status === "Completed") applyQuickSetupCompletion(item); else item.status = status;
          if (previousStatus !== item.status) history.unshift({ itemId: item.id, title: item.title, action: item.status, status: item.status, at: Date.now() });
          if (previousStatus !== item.status || previousGoal !== (Number(item.goal) || 0) || previousProgress !== (Number(item.progress) || 0) || previousTarget !== item.completionTarget || previousTargetHours !== (Number(item.completionTargetHours) || 0) || previousAutoGoal !== (Number(item.goalAutoValue) || 0)) { item.updatedAt = Date.now(); touched.push(item.id); }
          return;
        }
        item = { ...result, originKeys: libraryOriginKeys(result), originYear: String(result.year || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "", metadataSource: result.source || result.metadataSource || "", id: crypto.randomUUID(), status: step.status, progress: 0, rating: 0, createdAt: Date.now(), updatedAt: Date.now() };
        if (item.status === "Completed") applyQuickSetupCompletion(item);
        applyMixIdentity(item, result);
        items.unshift(item); created.push(item);
        history.unshift({ itemId: item.id, title: item.title, action: step.status, status: step.status, at: Date.now() });
      });
    });
    if (created.length) logChange("added", `Quick setup added ${created.length} ${created.length === 1 ? "game" : "games"}`, created.map(item => item.id));
    if (created.length || touched.length) await persist({ ids: [...created.map(item => item.id), ...touched] });
    if (created.length && !startSyncJob(created)) created.forEach(item => enrichLibraryEntryWithMix(item, item, "Quick setup"));
    return created.length;
  }
  function applyQuickSetupCompletion(item) {
    if (!item) return;
    item.status = "Completed";
    // Remember the Quick setup preference even when the source has not returned
    // playtime estimates yet; applyDefaultGoal fills it when details arrive.
    item.completionTarget = "extrasHours";
    item.quickSetupPending = true; // cleared once the Main story + extras hours have been applied
    const target = completionChoices(item).find(option => option.key === "extrasHours") || completionChoices(item)[0];
    if (target) {
      item.completionTargetHours = target.hours;
      item.goal = target.hours;
      item.goalAutoValue = target.hours;
      item.progress = Math.max(Number(item.progress) || 0, target.hours);
      if (target.key === "extrasHours") delete item.quickSetupPending;
    } else if (Number(item.goal) > 0) {
      item.completionTargetHours = Number(item.goal);
      item.goalAutoValue = Number(item.goal);
      item.progress = Math.max(Number(item.progress) || 0, Number(item.goal));
    } else item.quickSetupCompleted = true;
  }
  async function finishSetup(save = true) {
    // A delayed search can otherwise finish after “Later” leaves the wizard and
    // leave stale loading state behind when Quick Setup is opened again.
    clearTimeout(setupSearchTimer); setupSearchTimer = 0; setupRequest++; setupState.loading = false;
    const mode = setupState.mode;
    const added = save ? await applySetupPicks() : 0;
    setupStarted = false;
    if (mode) {
      setupState.mode = "";
      const destination = save && setupState.picks[0].size ? "favorites" : "profile";
      if (destination === "favorites") toast(`Added ${setupState.picks[0].size} ${setupState.picks[0].size === 1 ? "favorite" : "favorites"}.`);
      // The picker temporarily replaces the Favorites route with Setup. Replace
      // that temporary entry on exit so Back returns to the page that opened it.
      goto(destination, false); historyPush(true);
      return;
    }
    markSetupDone();
    if (added) toast(`Added ${added} ${added === 1 ? "game" : "games"} to your library.`);
    goto(added > 8 ? "sync" : "games");
  }
  document.addEventListener("click", event => {
    if (page !== "setup") return;
    const toggle = event.target.closest?.("[data-setup-toggle]");
    if (toggle) {
      const row = setupState.rows[Number(toggle.dataset.setupToggle)]; if (!row) return;
      const key = `${row.source}:${row.providerId}`, picks = setupState.picks[setupState.step];
      if (toggle.dataset.setupLocked === "true") return;
      const on = !picks.has(key); if (on) picks.set(key, row); else picks.delete(key);
      toggle.classList.toggle("selected", on); toggle.setAttribute("aria-pressed", String(on));
      const next = $("[data-setup-next]"); if (next) next.textContent = window.SplitAppSetup.footerLabel(setupState);
      return;
    }
    if (event.target.closest?.("[data-setup-next]")) {
      if (setupState.step >= window.SplitAppSetup.stepsFor(setupState).length - 1) { finishSetup(true); return; }
      setupState.step++; setupState.query = ""; render(); loadSetupRows(); window.scrollTo({ top: 0 }); return;
    }
    if (event.target.closest?.("[data-setup-back]")) { if (setupState.step > 0) { setupState.step--; setupState.query = ""; render(); loadSetupRows(); window.scrollTo({ top: 0 }); } return; }
    if (event.target.closest?.("[data-setup-skip]")) finishSetup(false);
  });
  document.addEventListener("input", event => {
    if (!event.target.matches?.("[data-setup-search]")) return;
    setupState.query = event.target.value; clearTimeout(setupSearchTimer);
    setupSearchTimer = setTimeout(loadSetupRows, 450);
  });
  document.addEventListener("keydown", event => {
    if (page !== "setup" || !event.target.matches?.("[data-setup-search]") || (event.key !== "Enter" && event.keyCode !== 13)) return;
    event.preventDefault(); clearTimeout(setupSearchTimer); loadSetupRows();
  });
  // Keep the best value per fact across providers (a later source never blanks out earlier data).
  function mergeFacts(previous = {}, next = {}) {
    const merged = { ...previous };
    for (const [key, value] of Object.entries(next || {})) {
      const empty = value === "" || value == null || value === 0 || (Array.isArray(value) && !value.length);
      if (!empty || merged[key] == null) merged[key] = value;
    }
    return merged;
  }
  function persistDetailListFacts(item, details) {
    const fields = new Map((Array.isArray(details?.fields) ? details.fields : []).map(field => [String(field?.label || "").trim().toLowerCase(), field?.value]));
    const facts = {
      developers: details?.facts?.developers || details?.developers || details?.developer || fields.get("developer") || fields.get("developers") || fields.get("studio") || fields.get("studios"),
      genres: details?.facts?.genres || details?.genres || details?.genre || fields.get("genre") || fields.get("genres"),
      tags: details?.facts?.tags || details?.tags,
      platforms: details?.facts?.platforms || details?.platforms || fields.get("platform") || fields.get("platforms")
    };
    item.facts = mergeFacts(item.facts, Object.fromEntries(Object.entries(facts).filter(([, value]) => value != null && value !== "" && (!Array.isArray(value) || value.length))));
    const galleryImages = (details?.sections || []).filter(section => section?.kind === "gallery").flatMap(section => (section.items || []).map(entry => entry?.image || entry?.url).filter(url => typeof url === "string" && /^https?:\/\//i.test(url)));
    if (galleryImages.length) item.detailGalleryUrls = [...new Set([...(item.detailGalleryUrls || []), ...galleryImages])];
    if (item.facts && item.facts.fetchedAt == null) item.facts.fetchedAt = Number(details?.fetchedAt || details?.facts?.fetchedAt) || item.metadataFetchedAt || Date.now();
    item.detailsStore = true;
  }
  function applyEnrichedDetails(current, loaded, mixed) {
    if (!current || !loaded) return;
    if (mixed) {
      applyMixIdentity(current, loaded);
      current.mixSourceKeys = [...new Set(loaded.facts?.sources || [])];
      current.mixSources = [...new Set(loaded.mixSources || current.mixSourceKeys.map(key => window.SplitAppSources.list().find(source => source.key === key)?.name || key))];
    }
    // Per-game index of source -> provider id; only ever grows, so later syncs fetch by id and a flaky source can't drop out.
    if (loaded.sourceIds) current.sourceIds = { ...(current.sourceIds || {}), ...loaded.sourceIds };
    // What each source matched (name shown in Fix match), sources that have no such game (not searched again every refresh), and matches to double-check.
    if (loaded.sourceMeta) current.sourceMeta = { ...(current.sourceMeta || {}), ...loaded.sourceMeta };
    if (loaded.noMatchSources || loaded.sourceMeta) {
      const noMatch = { ...(current.mixNoMatch || {}) };
      Object.keys(loaded.sourceMeta || {}).forEach(key => delete noMatch[key]);
      (loaded.noMatchSources || []).forEach(key => { noMatch[key] = noMatch[key] || Date.now(); });
      current.mixNoMatch = noMatch;
    }
    if (loaded.reviewFlags) {
      const flags = loaded.reviewFlags.filter(flag => String((current.matchOk || {})[flag.key] ?? "") !== String(flag.providerId));
      if (flags.length) current.matchReview = flags.map(({ key, title }) => ({ key, title })); else delete current.matchReview;
    }
    if (mixed) current.mixSourceKeys = [...new Set([...(current.mixSourceKeys || []), ...(loaded.facts?.sources || [])])];
    current.cachedDetails = loaded;
    current.metadataFetchedAt = loaded?.fetchedAt || loaded?.facts?.fetchedAt || Date.now();
    // After Fix match / Unlink the old match's facts (hours, price, genres) must not linger next to the new game's.
    current.facts = current.relinkFresh ? { ...(loaded.facts || {}) } : mergeFacts(current.facts, loaded.facts);
    persistDetailListFacts(current, loaded);
    delete current.relinkFresh;
    current.description = loaded.description || current.description;
    current.year = loaded.year || current.year;
    current.url = loaded.url || current.url;
    current.image = current.customCover || (/^data:/.test(current.localThumbnailData || "") ? current.localThumbnailData : "") || loaded.portraitImage || loaded.image || current.image;
    current.backdrop = loaded.landscapeImage || loaded.backgroundImage || current.backdrop;
    applyDefaultGoal(current); ensureCoverGallery(current);
    current.updatedAt = Date.now();
    if (navigator.onLine && prefs.imageStorage !== "online") {
      const cacheImages = () => window.SplitAppBackend?.cacheItemImages?.(current, prefs.imageCacheMaxEntries).catch(() => {});
      if (window.requestIdleCallback) window.requestIdleCallback(cacheImages, { timeout: 1200 }); else setTimeout(cacheImages, 0);
    }
  }
  function enrichLibraryEntryWithMix(item, sourceResult = {}, origin = "Library", options = {}) {
    if (!item?.id || item.category !== "game" || !window.SplitAppMix?.load) return Promise.resolve(null);
    if (mixEnrichmentByItem.has(String(item.id))) return mixEnrichmentByItem.get(String(item.id));
    const itemId = String(item.id);
    const task = (async () => {
      const saved = itemById(itemId);
      if (!saved) return null;
      let loaded = null, mixed = false;
      try {
        loaded = await window.SplitAppMix.load({ ...saved, ...sourceResult, title: saved.title, category: saved.category }, { ...detailSettings(), background: options.background !== false }, options.quiet ? null : partial => {
          const current = itemById(itemId);
          if (!current) return;
          applyEnrichedDetails(current, partial, true);
          if (page === "details" && String(detailItemId) === itemId) { detailData = partial; render(); }
        });
        mixed = true;
      } catch (mixError) {
        saved.mixError = mixError?.message || "Request failed"; saved.mixTransient = mixError?.transient !== false;
        if (!options.quiet) recordLog("warning", `Mix fetch could not load ${saved.title}: ${mixError?.message || mixError}`);
        const sourceKey = sourceResult.metadataSource || sourceResult.source || saved.metadataSource;
        const providerId = sourceResult.providerId || saved.providerId;
        // A game that already has merged details keeps them when a known source is down; the single-source fallback is only for games with nothing saved.
        if (!saved.cachedDetails && sourceKey && sourceKey !== "mix" && providerId && window.SplitAppDetailController?.load) {
          try { loaded = await window.SplitAppDetailController.load({ ...saved, ...sourceResult, metadataSource: sourceKey, providerId, title: saved.title, category: saved.category }, detailSettings()); }
          catch (error) { if (!options.quiet) recordLog("warning", `Could not load source details for ${saved.title}: ${error?.message || error}`); }
        }
      }
      const current = itemById(itemId);
      if (current && !loaded) current.mixFailedAt = Date.now();
      if (!current || !loaded) return null;
      applyEnrichedDetails(current, loaded, mixed);
      // Remember when and against which sources this game was last checked, so a later refresh can skip it.
      current.mixCheckedAt = Date.now(); current.mixCheckedSources = loaded.checkedSources || enabledGameSourceKeys(); delete current.mixFailedAt; delete current.mixError; delete current.mixTransient;
      if (options.persist !== false) await persist({ ids: [itemId] });
      if (options.loadImages !== false) {
        try {
          const localImages = await window.SplitAppBackend?.loadItemImages?.(current);
          if (localImages && Object.keys(localImages).length) current.localImageData = localImages;
        } catch (error) { if (!options.quiet) recordLog("warning", `Could not load local images for ${current.title}: ${error?.message || error}`); }
      }
      if (page === "details" && String(detailItemId) === itemId) { detailData = loaded; detailLoading = false; render(); }
      updateDiscoverLibraryActions();
      if (page === "library") patchDashboardCard(itemId);
      else if (page === "discover" || page === "mix") render();
      return loaded;
    })().catch(error => {
      if (!options.quiet) recordLog("error", `Could not save fetched details for ${item.title}: ${error?.message || error}`);
      return null;
    }).finally(() => mixEnrichmentByItem.delete(itemId));
    mixEnrichmentByItem.set(itemId, task);
    return task;
  }
  // ---- Mix fetch (experimental) ----
  const mixChips = keys => (keys || []).map(key => window.SplitAppSources.list().find(source => source.key === key)?.name || key).map(name => `<span class="mix-chip">${esc(name)}</span>`).join("");
  function paintMixResults() {
    const box = $("#mix-results"), message = $("#mix-message"); if (!box) return;
    const rows = mixCache?.results || [];
    box.innerHTML = rows.map((row, index) => { const saved = findLibraryMatch({ ...row, category: config.categories[0].key }); return `<li class="mix-row"><button type="button" class="mix-result-main" data-mix-open="${index}" aria-label="View details for ${esc(row.title)}"><span class="mix-row-art">${row.image ? `<img data-deferred-image data-lazy-src="${esc(row.image)}" alt="" loading="lazy" decoding="async" fetchpriority="low" data-onerror="show-next">` : ""}<i data-lucide="gamepad-2" aria-hidden="true"${row.image ? " hidden" : ""}></i></span><span class="mix-row-copy"><strong>${esc(row.title)}</strong><small>${row.year ? esc(row.year) : "Game"}</small><span class="mix-row-sources">${mixChips(row.sources)}</span></span></button><button type="button" class="button ${saved ? "secondary" : "primary"} small" data-mix-add="${index}" aria-label="${saved ? "Already in your library" : `Add ${esc(row.title)} to library`}"${saved ? " disabled" : ""}><i data-lucide="${saved ? "check" : "plus"}" aria-hidden="true"></i><span>${saved ? "In library" : "Add"}</span></button></li>`; }).join("");
    window.lucide?.createIcons({ root: box, attrs: { "aria-hidden": "true" } });
    observeDeferredImages(box);
    if (message && mixCache && !message.textContent) message.textContent = rows.length ? `${rows.length} games · open one to merge details from all sources.` : "No games found.";
  }
  async function runMixSearch() {
    const query = ($("#mix-query")?.value || "").trim(), message = $("#mix-message"), box = $("#mix-results");
    if (!query) { if (message) message.textContent = "Type a title to search."; return; }
    const requestId = ++mixRequest; if (box) box.innerHTML = ""; if (message) message.textContent = "Searching all enabled sources…";
    try {
      const results = await window.SplitAppMix.search(query, detailSettings());
      if (requestId !== mixRequest || page !== "mix") return;
      mixCache = { query, results }; if (message) message.textContent = ""; paintMixResults();
    } catch (error) { if (requestId === mixRequest && message) message.textContent = error?.message || "Search failed."; }
  }
  const mixItem = row => ({ title: row.title, category: config.categories[0].key, source: "mix", metadataSource: "mix", providerId: row.key, mixSourceKeys: [...(row.sources || [])], mixSources: (row.sources || []).map(key => window.SplitAppSources.list().find(source => source.key === key)?.name || key), image: row.image || "", year: row.year || "", description: "", url: "" });
  function openMixDetails(row) {
    detailTab = "";
    detailReturnPage = "mix"; detailPreview = mixItem(row); detailEditMode = false; detailItemId = null; detailData = null; detailError = "";
    goto("details"); loadDetails();
  }
  async function addMixResult(row) {
    if (!row) return;
    const candidate = mixItem(row);
    return addDiscoverResult(candidate, "Mix fetch");
  }
  // Looks up play time (HowLongToBeat in the Android app, then RAWG) for games whose saved source has no hours.
  async function findMissingHours(button) {
    if (factsRunning) return; factsRunning = true; button.disabled = true;
    const hasHours = item => Number(item.facts?.mainHours) || Number(item.facts?.averageHours);
    const pending = items.filter(item => !hasHours(item));
    const status = document.querySelector("[data-hours-status]");
    const rowFor = item => document.querySelector(`[data-hours-row="${CSS.escape(String(item.id))}"]`);
    let found = 0, completed = 0; const notFound = [];
    await runWithConcurrency(pending, prefs.metadataWorkers, async item => {
      button.textContent = `Looking up ${Math.min(pending.length, completed + 1)} of ${pending.length}…`;
      const row = rowFor(item); row?.classList.add("is-looking");
      if (status) { status.hidden = false; status.textContent = `Looking up “${item.title}” (${Math.min(pending.length, completed + 1)} of ${pending.length})…`; }
      try {
        const hours = await window.SplitAppMix.hours(item.title, detailSettings());
        if (hours) { item.facts = mergeFacts(item.facts, hours); delete item.hoursCheckedAt; item.updatedAt = Date.now(); found += 1; row?.classList.add("is-found"); }
        else { item.hoursCheckedAt = Date.now(); notFound.push(item.title); row?.classList.add("is-missing"); }
      } catch (error) { notFound.push(item.title); row?.classList.add("is-missing"); recordLog("warning", `Play-time lookup failed for ${item.title}: ${error?.message || error}`); }
      row?.classList.remove("is-looking");
      completed += 1;
    });
    if (found || notFound.length) await persist();
    factsRunning = false; render();
    toast(found ? `Found play times for ${found} of ${pending.length} games${notFound.length ? `. Nothing for ${notFound.slice(0, 3).join(", ")}${notFound.length > 3 ? ` and ${notFound.length - 3} more` : ""}.` : "."}` : "No play times found. Enable HowLongToBeat (Android) or add a RAWG key.");
  }
  // Saves provider details (play time, price, team, requirements, images) for games that never opened their details page.
  let factsRunning = false;
  async function fetchMissingFacts(button) {
    if (factsRunning) return; factsRunning = true; button.disabled = true;
    const pending = items.filter(item => item.metadataSource && item.providerId && !item.facts?.fetchedAt);
    let done = 0, completed = 0;
    await runWithConcurrency(pending, prefs.metadataWorkers, async item => {
      button.textContent = `Fetching ${Math.min(pending.length, completed + 1)} of ${pending.length}…`;
      try {
        const loaded = await window.SplitAppDetails.load(item, detailSettings());
        item.cachedDetails = loaded; item.facts = mergeFacts(item.facts, loaded.facts);
        item.description = loaded.description || item.description; item.year = loaded.year || item.year;
        item.image = item.customCover || loaded.portraitImage || loaded.image || item.image;
        item.backdrop = loaded.landscapeImage || loaded.backgroundImage || item.backdrop;
        item.updatedAt = Date.now();
        done += 1;
      } catch (error) { recordLog("warning", `Could not fetch details for ${item.title}: ${error?.message || error}`); }
      completed += 1;
    });
    if (done) await persist();
    factsRunning = false; render(); toast(`Saved details for ${done} of ${pending.length} games.`);
  }
  function readCustomSourceForm() {
    const form = $("#custom-source-form"); if (!form) return null;
    const get = name => String(form.elements[name]?.value || "").trim();
    const group = prefix => Object.fromEntries([...form.elements].filter(el => el.name?.startsWith(prefix)).map(el => [el.name.slice(prefix.length), String(el.value || "").trim()]).filter(([, value]) => value));
    return { id: get("sourceId") || crypto.randomUUID().slice(0, 8), name: get("name"), searchUrl: get("searchUrl"), apiKey: get("apiKey"), apiKeyHeader: get("apiKeyHeader"), resultsPath: get("resultsPath"), imageTemplate: get("imageTemplate"), suggestionsUrl: get("suggestionsUrl"), detailUrl: get("detailUrl"), detailRoot: get("detailRoot"), map: group("map."), detailMap: group("dmap.") };
  }
  function validateCustomSource(config) {
    if (!config?.name) return "Give the source a name.";
    if (!/^https?:\/\//i.test(config.searchUrl)) return "The search URL must start with http:// or https://.";
    if (!/\{query\}/.test(config.searchUrl)) return "The search URL needs {query} where the search text goes.";
    if (!config.map.title) return "Say which field holds the game title.";
    return "";
  }
  async function testMetadataSource(sourceKey, button) {
    const source = window.SplitAppSources.list().find(row => row.key === sourceKey);
    const output = $(`[data-source-test-output="${CSS.escape(sourceKey)}"]`);
    if (!source || !output) return;
    const key = prefs.apiKeys?.[sourceKey]?.trim();
    if (source.keyRequired && !key) { output.textContent = "Add the required API key before testing this source."; output.dataset.state = "error"; $(`[data-source-api-key="${CSS.escape(sourceKey)}"]`)?.focus(); return; }
    const query = ({ freetogame: "Overwatch" })[sourceKey] || "Hades", label = button.textContent;
    button.disabled = true; button.textContent = "Testing…";
    output.textContent = `Searching ${source.name}…`; output.dataset.state = "";
    try {
      const metadataSources = { ...prefs.metadataSources, [sourceKey]: true };
      const results = await window.SplitAppDiscovery.searchSource(query, config.categories[0].key, { ...detailSettings({ forceRefresh: true }), metadataSources, bypassSourceHealth: true }, sourceKey);
      output.dataset.state = "ok";
      output.textContent = results.length ? `Connection successful. Found ${results.length} ${results.length === 1 ? "match" : "matches"} for \u201c${query}\u201d.` : `The source responded successfully, but returned no matches for \u201c${query}\u201d.`;
    } catch (error) {
      output.dataset.state = "error";
      output.textContent = `Test failed: ${error?.message || error}`;
    } finally { button.disabled = false; button.textContent = label; }
  }
  async function testCustomSourceForm() {
    const output = $("#custom-source-test-output"), config = readCustomSourceForm(), problem = validateCustomSource(config);
    if (problem) { output.textContent = problem; output.dataset.state = "error"; return; }
    output.textContent = "Testing…"; output.dataset.state = "";
    try {
      const results = await window.SplitAppDiscovery.testCustomSource(config, "zelda", detailSettings({ forceRefresh: true }));
      output.dataset.state = results.length ? "ok" : "error";
      output.innerHTML = results.length ? `<strong>${results.length} result${results.length === 1 ? "" : "s"} found</strong>${results.slice(0, 4).map(row => `<div class="cs-test-row">${row.image ? `<img src="${esc(row.image)}" alt="" data-onerror="hide">` : ""}<span>${esc(row.title)}<small>${esc(row.subtitle || row.year || "")}</small></span></div>`).join("")}` : "The request worked but no results matched. Check the results path and the title field.";
    } catch (error) { output.dataset.state = "error"; output.textContent = `Failed: ${error?.message || error}`; }
  }
  function saveCustomSource(event) {
    event.preventDefault();
    const config = readCustomSourceForm(), problem = validateCustomSource(config);
    if (problem) { const output = $("#custom-source-test-output"); output.textContent = problem; output.dataset.state = "error"; return; }
    const list = [...(prefs.customSources || [])], index = list.findIndex(row => row.id === config.id);
    if (index >= 0) list[index] = config; else list.push(config);
    prefs.customSources = list; refreshSourceRegistry();
    prefs.metadataSources[`custom:${config.id}`] = prefs.metadataSources[`custom:${config.id}`] !== false;
    persist(); settingsParam = ""; settingsGroup = "metadata-sources"; goto("settings", false); window.history.replaceState({ page, settingsGroup }, "", "#settings/metadata-sources"); toast(index >= 0 ? "Custom source updated." : "Custom source added.");
  }
  async function deleteCustomSource() {
    const id = $("#custom-source-form")?.elements.sourceId.value; if (!id || !(await appConfirm("Delete this custom source?", { title: "Delete source", confirmLabel: "Delete", danger: true }))) return;
    prefs.customSources = (prefs.customSources || []).filter(row => row.id !== id);
    delete prefs.metadataSources[`custom:${id}`]; refreshSourceRegistry();
    persist(); settingsParam = ""; settingsGroup = "metadata-sources"; goto("settings", false); window.history.replaceState({ page, settingsGroup }, "", "#settings/metadata-sources"); toast("Custom source deleted.");
  }
  const syncSourceOn = key => prefs[`syncSrc_${key}`] !== false;
  function detailSettings({ forceRefresh = false } = {}) { return { syncTimeout: prefs.syncTimeout, syncRetries: prefs.syncRetries, syncRetryDelay: prefs.syncRetryDelay, syncMaxSources: prefs.syncMaxSources, syncOnly: (window.SplitAppSources?.available?.("game", prefs) || []).map(source => source.key).filter(syncSourceOn), metadataSources: prefs.metadataSources, apiKeys: prefs.apiKeys, sourceOptions: prefs.sourceOptions, offlineFallback: prefs.offlineFallback, metadataRefreshInterval: prefs.metadataRefreshInterval, forceRefresh }; }
  // Real Steam store prices in the selected currency (Steam's own regional price, not a converted USD one).
  // Currencies Steam does not sell in (e.g. DKK, CZK, PKR) simply keep using the conversion rate.
  const steamPriceRegions = { USD: "us", EUR: "de", GBP: "gb", INR: "in", JPY: "jp", CAD: "ca", AUD: "au", NZD: "nz", CHF: "ch", CNY: "cn", HKD: "hk", SGD: "sg", KRW: "kr", BRL: "br", MXN: "mx", TRY: "tr", RUB: "ru", UAH: "ua", PLN: "pl", SEK: "se", NOK: "no", ZAR: "za", AED: "ae", SAR: "sa", THB: "th", IDR: "id", PHP: "ph", VND: "vn", MYR: "my" };
  const steamPriceStore = new Map(), steamPriceTried = new Set(), STEAM_PRICE_TTL = 12 * 60 * 60 * 1000;
  const steamPriceKey = (appId, code) => `${appId}|${code}`;
  const steamPriceSaved = () => { try { return JSON.parse(localStorage.getItem(`${storageKey}_steam_prices`) || "{}") || {}; } catch (_) { return {}; } };
  // The Steam app id comes from the game's own SteamDB match, a SteamDB link inside a Mix game, or the Buy-on-Steam link.
  const steamAppIdOf = (item, details) => {
    const own = String(item?.metadataSource === "steamdb" ? item.providerId || "" : "").replace(/^app:/, "");
    const linked = String(item?.sourceIds?.steamdb || "").replace(/^app:/, "");
    const fromUrl = String(details?.purchase?.url || item?.cachedDetails?.purchase?.url || "").match(/store\.steampowered\.com\/app\/(\d+)/)?.[1] || "";
    return [own, linked, fromUrl].find(value => /^\d+$/.test(value)) || "";
  };
  window.SplitAppSteamPrice = {
    appIdOf: steamAppIdOf,
    get(appId, code) {
      const key = steamPriceKey(appId, code); let row = steamPriceStore.get(key);
      if (!row) { row = steamPriceSaved()[key]; if (row) steamPriceStore.set(key, row); }
      return row && Date.now() - row.at < STEAM_PRICE_TTL ? row.text : "";
    }
  };
  // Saved games re-check their price once each time they are opened while online, and keep the new price.
  const steamSavedChecked = new Set();
  function saveSteamPriceOnItem(item, row, code) {
    const price = row.text, value = Number(row.value) || 0;
    const details = item.cachedDetails;
    if (details && !details.compact) {
      if (details.purchase) details.purchase = { ...details.purchase, price };
      if (Array.isArray(details.fields)) details.fields = details.fields.map(field => /^price$/i.test(String(field?.label || "")) ? { ...field, value: price } : field);
      details.facts = { ...(details.facts || {}), price, priceValue: value, priceCurrency: code };
    }
    item.facts = { ...(item.facts || {}), price, priceValue: value, priceCurrency: code };
    item.priceCheckedAt = Date.now();
    persist({ ids: [item.id] }).then(() => { if (details && !details.compact && prefs.detailCacheMode !== "javascript") scheduleRustDetailRefill(item, details); }).catch(() => {});
  }
  // Experimental Steam sales and charts page (Settings → Tracking). Uses Steam's own public store and chart services,
  // because steamdb.info itself blocks app requests; each list links out to the matching SteamDB page.
  const steamAssetUrl = (row, kind) => { const a = row?.assets; return a?.asset_url_format && a[kind] ? `https://shared.akamai.steamstatic.com/store_item_assets/${a.asset_url_format.replace("${FILENAME}", a[kind])}` : ""; };
  const steamDefaultFilters = () => ({ currency: "", type: "all", systems: [], maxPrice: "", minReviews: "", maxReviews: "", minRating: 0, minDiscount: 50, from: "", to: "", upcomingOnly: false, minPlayers: "" });
  const steamPageState = { tab: "sales", chart: "live", chartSort: "rank", upView: "calendar", month: "", saleSort: "popular", query: "", perPage: 25, pageNo: 0, filters: steamDefaultFilters(), filtersOpen: false, sets: {}, chartAt: {}, rows: null, live: null, daily: null, names: {}, images: {}, loading: false, error: "", at: 0, currency: "", currencies: Object.keys(steamPriceRegions) };
  const steamCode = () => steamPageState.filters.currency || window.SplitAppCurrency?.target?.(prefs) || "USD";
  function steamSetKey() {
    const state = steamPageState, f = state.filters, code = steamCode();
    if (state.tab === "charts") return "";
    const base = `${code}|${f.type}`;
    return state.tab === "upcoming" ? `up|${base}` : `sales|${base}|${f.minDiscount}`;
  }
  function steamRows() { return steamPageState.sets[steamSetKey()]?.rows || null; }
  const steamNormRow = (item, order) => {
    const b = item.best_purchase_option || {}, final = Number(b.final_price_in_cents), p = item.platforms || {}, c = item.categories || {};
    return { id: item.appid || item.id, name: item.name, image: steamAssetUrl(item, "small_capsule"), date: Number(item.release?.steam_release_date) || 0, percent: Number(b.discount_pct || b.bundle_discount_pct) || 0, original: Number(b.original_price_in_cents || b.price_before_bundle_discount) || (Number.isFinite(final) ? final : 0), final: Number.isFinite(final) ? final : 0, priceText: b.formatted_final_price || "", origText: b.formatted_original_price || b.formatted_price_before_bundle_discount || "", free: !!item.is_free, score: Number(item.reviews?.summary_filtered?.percent_positive) || 0, reviews: Number(item.reviews?.summary_filtered?.review_count) || 0, cats: [...(c.supported_player_categoryids || []), ...(c.feature_categoryids || []), ...(c.controller_categoryids || [])], sys: { windows: !!p.windows, mac: !!p.mac, linux: !!p.linux }, ends: Number(b.active_discounts?.[0]?.discount_end_date) || 0, order };
  };
  async function loadSteamPage(force = false) {
    const state = steamPageState;
    if (page !== "steam" || state.loading) return;
    const code = steamCode(), region = steamPriceRegions[code] || "us", f = state.filters;
    const key = state.tab === "charts" ? state.chart : steamSetKey();
    const have = state.tab === "charts" ? state[key] : state.sets[key]?.rows;
    const stamp = state.tab === "charts" ? state.chartAt[key] || 0 : state.sets[key]?.at || 0;
    const STEAM_TTL = 24 * 60 * 60 * 1000;
    if (have && !force && Date.now() - stamp < STEAM_TTL) return;
    // Sales, upcoming and charts are kept for a day on the device; a restart or pull-to-refresh decides whether to fetch again.
    if (!have && !force) {
      try {
        const stored = await window.SplitAppIDB?.getMetaValue?.(`steam-page-v1:${key}`);
        if (stored && Array.isArray(stored.rows) && Date.now() - Number(stored.at) < STEAM_TTL) {
          if (state.tab === "charts") { Object.assign(state.names, stored.names || {}); Object.assign(state.images, stored.images || {}); state[key] = stored.rows; state.chartAt[key] = state.at = stored.at; }
          else state.sets[key] = { rows: stored.rows, at: stored.at };
          if (page === "steam") render();
          return;
        }
      } catch (_) {}
    }
    if (!force && state.error && Date.now() - state.at < 30000) return; // a failed load is not retried on every redraw
    if (!navigator.onLine || prefs.metadataMode === "offline") { if (!have && !state.error) { state.error = "Go online to load Steam data."; render(); } return; }
    state.loading = true; state.error = ""; render();
    const settings = detailSettings({ forceRefresh: force }), request = url => window.SplitAppDiscovery.requestJson(url, settings);
    const types = { game: { include_games: true }, dlc: { include_dlc: true }, software: { include_software: true } }[f.type] || { include_games: true, include_dlc: true, include_software: true };
    const query = async (extra, start = 0) => {
      const filters = { type_filters: types, ...extra };
      const input = encodeURIComponent(JSON.stringify({ query: { start, count: 1000, sort: 12, filters }, context: { language: "english", country_code: region.toUpperCase() }, data_request: { include_release: true, include_reviews: true, include_assets: true, include_platforms: true } }));
      const data = await request(`https://api.steampowered.com/IStoreQueryService/Query/v1/?input_json=${input}`);
      return { items: data?.response?.store_items || [], total: Number(data?.response?.metadata?.total_matching_records) || 0 };
    };
    try {
      if (state.tab === "charts") {
        const endpoint = key === "live" ? "GetGamesByConcurrentPlayers" : "GetMostPlayedGames";
        const data = await request(`https://api.steampowered.com/ISteamChartsService/${endpoint}/v1/`);
        const ranks = (data?.response?.ranks || []).slice(0, 100);
        const missing = ranks.map(row => row.appid).filter(id => !state.names[id]);
        if (missing.length) {
          const input = encodeURIComponent(JSON.stringify({ ids: missing.map(appid => ({ appid })), context: { language: "english", country_code: "US" }, data_request: { include_assets: true } }));
          const named = await request(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${input}`);
          (named?.response?.store_items || []).forEach(row => { if (row?.appid && row.name) { state.names[row.appid] = row.name; state.images[row.appid] = steamAssetUrl(row, "small_capsule"); } });
        }
        state[key] = ranks.map(row => ({ id: row.appid, rank: row.rank, name: state.names[row.appid] || `App ${row.appid}`, image: state.images[row.appid] || "", now: Number(row.concurrent_in_game) || 0, peak: Number(row.peak_in_game) || 0, last: Number(row.last_week_rank) || 0 }));
        state.chartAt[key] = state.at = Date.now();
        try { await window.SplitAppIDB?.setMetaValue?.(`steam-page-v1:${key}`, { at: state.at, rows: state[key], names: state.names, images: state.images }); } catch (_) {}
      } else {
        let rows = [];
        if (state.tab === "sales") {
          const first = await query({ price_filters: { min_discount_percent: Math.max(1, Number(f.minDiscount) || 1) } });
          let items = first.items;
          if (first.total > 1000) items = items.concat((await query({ price_filters: { min_discount_percent: Math.max(1, Number(f.minDiscount) || 1) } }, 1000)).items);
          rows = items.map(steamNormRow).filter(row => row.id && row.name && row.percent > 0);
        } else {
          const [soon, recent] = await Promise.all([query({ coming_soon_only: true }), query({ released_only: true })]);
          const seen = new Set(), monthAgo = Date.now() / 1000 - 31 * 86400;
          [...soon.items, ...recent.items].forEach((item, order) => { const row = steamNormRow(item, order); if (row.id && row.name && row.date >= monthAgo && !seen.has(row.id)) { seen.add(row.id); rows.push(row); } });
        }
        state.sets[key] = { rows, at: Date.now() };
        try { await window.SplitAppIDB?.setMetaValue?.(`steam-page-v1:${key}`, { at: state.sets[key].at, rows }); } catch (_) {}
      }
    } catch (error) { state.error = error?.message || "Could not load Steam data."; state.at = Date.now(); }
    finally { state.loading = false; if (page === "steam") render(); }
  }
  // One request can price many games (Steam allows several ids when only price_overview is asked for).
  async function fetchSteamPrices(appIds, wanted) {
    const code = steamPriceRegions[wanted] ? wanted : "USD", region = steamPriceRegions[code], found = new Map();
    for (let index = 0; index < appIds.length; index += 20) {
      const batch = appIds.slice(index, index + 20);
      try {
        const data = await window.SplitAppDiscovery.requestJson(`https://store.steampowered.com/api/appdetails?appids=${batch.map(encodeURIComponent).join(",")}&filters=price_overview&cc=${region}`, { ...detailSettings({ forceRefresh: true }) });
        batch.forEach(id => { const price = data?.[id]?.data?.price_overview; if (price && price.currency === code && price.final_formatted) found.set(id, { text: String(price.final_formatted), value: Number(price.final) / 100, code }); });
      } catch (_) {}
    }
    return found;
  }
  let allPricesRunning = false;
  // Settings → Sync → "Sync all prices now": refresh the Steam price of every saved game that has a Steam match.
  async function syncAllPrices() {
    if (allPricesRunning) { toast("Prices are already updating."); return true; }
    if (prefs.metadataMode === "offline" || !navigator.onLine) { toast("Go online to update prices."); return true; }
    const wanted = window.SplitAppCurrency?.target?.(prefs) || "USD";
    const linked = items.filter(item => item.category === "game").map(item => ({ item, appId: steamAppIdOf(item, item.cachedDetails) })).filter(row => row.appId);
    if (!linked.length) { toast("No games with a Steam match to price."); return true; }
    allPricesRunning = true; toast(`Updating prices for ${linked.length} ${linked.length === 1 ? "game" : "games"}…`);
    try {
      const prices = await fetchSteamPrices([...new Set(linked.map(row => row.appId))], wanted);
      let updated = 0;
      for (const { item, appId } of linked) { const row = prices.get(appId); if (!row) continue; saveSteamPriceOnItem(item, row, row.code); updated++; }
      toast(updated ? `Updated ${updated} ${updated === 1 ? "price" : "prices"}.` : "No prices could be updated right now.");
      render();
    } finally { allPricesRunning = false; }
    return true;
  }
  async function ensureSteamPrice() {
    if (page !== "details" || !navigator.onLine || prefs.metadataMode === "offline") return;
    const saved = !detailPreview && itemById(detailItemId);
    const item = detailPreview || saved;
    const appId = item ? steamAppIdOf(item, detailData) : "";
    if (!item || !appId) return;
    const wanted = window.SplitAppCurrency?.target?.(prefs) || "USD";
    const code = steamPriceRegions[wanted] ? wanted : "USD", region = steamPriceRegions[code];
    const key = steamPriceKey(appId, wanted);
    if (saved) { if (steamSavedChecked.has(item.id + "|" + wanted)) return; steamSavedChecked.add(item.id + "|" + wanted); }
    else if (window.SplitAppSteamPrice.get(appId, wanted) || steamPriceTried.has(key)) return;
    steamPriceTried.add(key);
    try {
      const data = await window.SplitAppDiscovery.requestJson(`https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&filters=price_overview&cc=${region}`, { ...detailSettings({ forceRefresh: true }) });
      const price = data?.[appId]?.data?.price_overview;
      // Only trust it when Steam really answered in the requested currency.
      if (!price || price.currency !== code || !price.final_formatted) return;
      const row = { text: String(price.final_formatted), value: Number(price.final) / 100, at: Date.now() };
      if (code === wanted) {
        steamPriceStore.set(key, row);
        try { const store = steamPriceSaved(); store[key] = row; localStorage.setItem(`${storageKey}_steam_prices`, JSON.stringify(store)); } catch (_) {}
      }
      if (saved && itemById(item.id) === item) saveSteamPriceOnItem(item, row, code);
      if (page === "details" && (detailPreview || itemById(detailItemId)) === item) render();
    } catch (_) {}
  }
  function detailCacheIsFresh(item) {
    const stamp = Number(item?.metadataFetchedAt || item?.cachedDetails?.fetchedAt || item?.cachedDetails?.facts?.fetchedAt || item?.facts?.fetchedAt) || 0;
    if (!stamp) return false;
    // Games saved before trailers existed have no Trailers section: refresh them once (when online) so the playback links are added.
    if (item?.category === "game" && ["steamdb", "mix"].includes(item.metadataSource) && !item.trailersTriedAt && !(item.cachedDetails?.sections || []).some(section => section?.kind === "videos")) return false;
    // Same for Steam's portrait capsules.
    if (item?.category === "game" && item.metadataSource === "steamdb" && !item.steamCoversTriedAt && !(item.cachedDetails?.sections || []).some(section => section?.title === "Covers")) return false;
    if (item?.metadataSource === "rawg" && (item.cachedDetails?.sections || []).some(section => /^achievements/i.test(section?.title || "") && !section.paged)) return false; // older saves only kept 8 achievements
    const maxAge = { daily: 86400000, weekly: 604800000, monthly: 2592000000, never: Infinity }[prefs.metadataRefreshInterval] ?? 604800000;
    return Date.now() - stamp < maxAge;
  }
  // Trailers are only shown while online: re-render the open game when the connection changes (coming back online also fetches missing ones).
  window.addEventListener("offline", () => { if (page === "details") render(); });
  window.addEventListener("online", () => { if (page === "details") { render(); loadDetails(); } });
  async function runPerformanceBenchmark() {
    if (performanceBenchmark.running) return;
    const started = performance.now(), selection = { ...performanceBenchmarkSelection, pages: [...performanceBenchmarkSelection.pages], modes: [...performanceBenchmarkSelection.modes], operations: [...performanceBenchmarkSelection.operations] };
    const wants = operation => selection.operations.includes(operation);
    const update = phase => { performanceBenchmark = { ...performanceBenchmark, running: true, phase, error: "" }; render(); };
    const result = { schemaVersion: 13, at: Date.now(), device: { platform: window.Capacitor?.getPlatform?.() || "web", cores: Number(navigator.hardwareConcurrency) || null, memoryGiB: Number(navigator.deviceMemory) || null, userAgent: navigator.userAgent }, libraryItems: items.length, modes: selection.modes, operations: selection.operations, passes: selection.passes, singleRecords: selection.singleRecords, transport: selection.transport, warmupPasses: 1, diagnostics: selection.diagnostics, storageSemantics: { javascript: "durable IndexedDB", rust: "volatile native memory cache", combined: "Rust read-through cache with durable IndexedDB fallback" }, pages: [], caches: {}, rustAvailable: false, cleanupEntries: 0 };
    let tempIds = [], tempIdbIds = [], records = [], rustItems = [];
    const cacheParity = { javascript: false, rust: false, combined: false };
    try {
      update("Reading saved details…");
      // Sample detail records in small batches rather than crossing one huge
      // JS bridge with the whole library's serialized show/game details.
      const cacheOperations = selection.operations.some(value => value !== "pages");
      const candidates = (cacheOperations || (wants("pages") && selection.pages.includes("game-details")))
        ? Array.from({ length: Math.min(items.length, selection.records) }, (_, index) => items[Math.round(index * (items.length - 1) / Math.max(1, Math.min(items.length, selection.records) - 1))])
        : [], detailsRows = [];
      for (let offset = 0; offset < candidates.length; offset += 32) {
        const batch = candidates.slice(offset, offset + 32), rows = await window.SplitAppIDB?.getDetailsBatch?.(batch.map(item => item.id)) || [];
        rows.forEach((details, index) => { if (details) detailsRows.push({ item: batch[index], details }); });
        if (offset + 32 < candidates.length) await new Promise(resolve => setTimeout(resolve, 0));
      }
      records = detailsRows.filter(row => !row.details.compact && Array.isArray(row.details.sections));
      result.detailSample = { requested: candidates.length, found: detailsRows.length, fullRecords: records.length };
      if (selection.diagnostics) {
        const encoder = new TextEncoder(), sizes = records.map(row => encoder.encode(JSON.stringify(row.details)).byteLength).sort((a, b) => a - b);
        const percentile = fraction => sizes.length ? sizes[Math.min(sizes.length - 1, Math.ceil(sizes.length * fraction) - 1)] : null;
        result.detailSizeDistribution = { sampleKind: "full saved detail records selected across the current library; sample only, not a census", records: sizes.length, minBytes: sizes[0] ?? null, p50Bytes: percentile(0.5), p90Bytes: percentile(0.9), p95Bytes: percentile(0.95), maxBytes: sizes.at(-1) ?? null, totalBytes: sizes.reduce((sum, value) => sum + value, 0), over64KiB: sizes.filter(value => value > 64 * 1024).length, over4MiB: sizes.filter(value => value > 4 * 1024 * 1024).length, withinNativeEntryCap: sizes.filter(value => value <= 4 * 1024 * 1024).length };
      }
      const detailSample = records[0] || null;
      const renderKeys = wants("pages") ? selection.pages.filter(key => key !== "artwork") : [];
      for (const key of renderKeys) {
        const rendererKey = key === "library" ? "games" : key === "game-details" ? "details" : key;
        const pageRenderer = window.SplitAppPages?.[rendererKey];
        if (typeof pageRenderer !== "function") { result.pages.push({ key, label: key, error: "Page module unavailable", passes: 0, htmlBytes: 0 }); continue; }
        const context = { ...pageContext() };
        if (key === "dashboard") { context.dashboardSortedItems = dashboardSortedItems(context); }
        if (key === "library") { context.libraryState = { ...context.libraryState, view: "list" }; }
        if (key === "games") { context.gamesTab = "ongoing"; context.gamesView = "list"; }
        const samples = [], domSamples = []; let htmlBytes = 0, nodeCount = 0, error = "";
        const mount = document.createElement("div");
        mount.setAttribute("aria-hidden", "true"); mount.inert = true;
        mount.style.cssText = `position:fixed;left:-100000px;top:0;width:${Math.max(320, Math.min(window.innerWidth || 720, 960))}px;visibility:hidden;pointer-events:none;contain:layout style paint;overflow:hidden`;
        document.body.appendChild(mount);
        const renderPage = () => key === "game-details" && detailSample
          ? pageRenderer({ ...context, detailPreview: null, detailItemId: String(detailSample.item.id), detailData: detailSample.details, detailLoading: false, detailError: "", detailEditMode: false, detailReturnPage: "games" })
          : pageRenderer(context);
        try { const warm = renderPage(); mount.innerHTML = warm; mount.firstElementChild?.getBoundingClientRect(); mount.replaceChildren(); } catch (_) {}
        for (let pass = 0; pass < selection.passes; pass++) {
          try {
            const before = performance.now(), html = renderPage();
            if (typeof html !== "string" || !html.length) throw new Error("Page produced no markup");
            samples.push(performance.now() - before); htmlBytes = Math.max(htmlBytes, new TextEncoder().encode(html).byteLength);
            const mountStart = performance.now(); mount.innerHTML = html;
            const root = mount.firstElementChild;
            if (root) { root.getBoundingClientRect(); void root.scrollHeight; }
            domSamples.push(performance.now() - mountStart); nodeCount = Math.max(nodeCount, mount.querySelectorAll("*").length);
            mount.replaceChildren();
          } catch (caught) { error = String(caught?.message || caught); break; }
        }
        const sorted = samples.sort((a, b) => a - b);
        domSamples.sort((a, b) => a - b);
        mount.remove();
        result.pages.push({ key, label: ({ dashboard: "Dashboard", library: "Games list", games: "Ongoing games", "game-details": "Game details", statistics: "Statistics", profile: "Profile", achievements: "Achievements" })[key] || key, medianMs: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, minMs: sorted.length ? sorted[0] : null, p95Ms: sorted.length ? sorted[Math.ceil(sorted.length * 0.95) - 1] : null, maxMs: sorted.at(-1) || null, passMs: [...samples], domMedianMs: domSamples.length ? domSamples[Math.floor(domSamples.length / 2)] : null, domP95Ms: domSamples.length ? domSamples[Math.ceil(domSamples.length * 0.95) - 1] : null, domMaxMs: domSamples.at(-1) || null, domPassMs: [...domSamples], nodeCount, htmlBytes, passes: samples.length, error });
        update(`Measured ${key} page…`); await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (wants("pages") && selection.pages.includes("artwork")) {
        const entries = items.slice(0, 120).flatMap(item => window.SplitAppBackend?.artworkCacheEntries?.(item) || []).slice(0, 240);
        const thumbLookups = entries.map(row => [row.key, row.cacheSignature || row.signature]);
        const elapsed = [], hitCounts = [], readArtwork = window.SplitAppIDB?.getImages;
        if (thumbLookups.length && readArtwork) await readArtwork.call(window.SplitAppIDB, thumbLookups);
        for (let pass = 0; pass < selection.passes; pass++) {
          const before = performance.now(), hits = readArtwork ? await readArtwork.call(window.SplitAppIDB, thumbLookups) : [];
          elapsed.push(performance.now() - before); hitCounts.push(hits.length);
        }
        elapsed.sort((a, b) => a - b);
        result.pages.push({ key: "artwork", label: "Saved artwork cache", medianMs: elapsed[Math.floor(elapsed.length / 2)] || 0, minMs: elapsed[0] || 0, p95Ms: [...elapsed].sort((a, b) => a - b)[Math.ceil(elapsed.length * 0.95) - 1] || 0, maxMs: elapsed.at(-1) || 0, passMs: [...elapsed], entryCount: entries.length, cacheHits: hitCounts.at(-1) || 0, passes: elapsed.length, error: readArtwork ? "" : "IndexedDB artwork store unavailable" });
      }

      if (selection.modes.length && cacheOperations && records.length) {
        const native = window.SplitAppRustDataCore, stats = await native?.stats?.() || { available: false };
        result.nativeCacheStats = stats;
        result.rustAvailable = Boolean(stats.available);
        const availableBytes = Math.max(0, Number(stats.budgetBytes) - Number(stats.usedBytes)), availableEntries = Math.max(0, Math.min(256, 256 - Number(stats.entries)));
        const needsNative = stats.available && selection.modes.some(mode => mode !== "javascript");
        const sampleBudgetBytes = Math.min(8 * 1024 * 1024, needsNative ? availableBytes : 8 * 1024 * 1024);
        const encoder = new TextEncoder(), bounded = []; let totalBytes = 0;
        for (const row of records) {
          const json = JSON.stringify(row.details), bytes = encoder.encode(json).length;
          if (bytes > 4 * 1024 * 1024 || bounded.length >= 256 || totalBytes + bytes > sampleBudgetBytes || (needsNative && bounded.length >= availableEntries)) continue;
          bounded.push({ ...row, json, bytes }); totalBytes += bytes;
        }
        const rows = bounded, keys = rows.map((row, index) => `__savepoint_bench__${Date.now()}_${index}_${row.item.id}`), idbKeys = keys.map(key => `${key}_idb`);
        const canonicalValue = value => Array.isArray(value) ? value.map(canonicalValue) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalValue(value[key])])) : value;
        const expectedDetails = rows.map(row => JSON.stringify(canonicalValue(row.details)));
        const matchesDetails = values => values.length === expectedDetails.length && values.every((value, index) => JSON.stringify(canonicalValue(value)) === expectedDetails[index]);
        tempIds = [...keys, ...idbKeys]; tempIdbIds = idbKeys;
        if (selection.modes.includes("javascript") || selection.modes.includes("combined")) {
          const writePassMs = [], singleWritePassMs = [];
          let before;
          if (wants("batch-write") || wants("batch-read") || wants("single-read"))
          await window.SplitAppIDB.putDetailsBatch(idbKeys.map((id, index) => ({ id, value: rows[index].details })));
          if (wants("batch-write")) {
          for (let pass = 0; pass < selection.passes; pass++) {
            update(`Writing IndexedDB (pass ${pass + 1} of ${selection.passes})…`);
            before = performance.now();
            await window.SplitAppIDB.putDetailsBatch(idbKeys.map((id, index) => ({ id, value: rows[index].details })));
            writePassMs.push(performance.now() - before);
          }
          const writeMs = [...writePassMs].sort((a, b) => a - b)[Math.floor(writePassMs.length / 2)] || 0;
          }
          if (wants("single-write")) {
          if (idbKeys.length) await window.SplitAppIDB.putDetailsBatch([{ id: idbKeys[0], value: rows[0].details }]);
          for (let index = 0; index < Math.min(idbKeys.length, selection.singleRecords); index++) {
            before = performance.now();
            await window.SplitAppIDB.putDetailsBatch([{ id: idbKeys[index], value: rows[index].details }]);
            singleWritePassMs.push(performance.now() - before);
          }
          }
          const readPassMs = [], singleReadPassMs = [];
          if (wants("batch-read") || wants("single-read")) {
          const warmBatch = await window.SplitAppIDB.getDetailsBatch(idbKeys);
          if (!matchesDetails(warmBatch)) throw new Error("IndexedDB warm-up returned detail records that differ from the saved source.");
          }
          if (wants("single-read") && idbKeys.length) {
            const warmSingle = await window.SplitAppIDB.getDetails(idbKeys[0]);
            if (JSON.stringify(canonicalValue(warmSingle)) !== expectedDetails[0]) throw new Error("IndexedDB single-title warm-up did not match the saved source.");
          }
          if (idbKeys.length) {
            cacheParity.javascript = true;
          }
          if (wants("batch-read") || wants("single-read"))
          for (let pass = 0; pass < selection.passes; pass++) {
            if (wants("batch-read")) {
              before = performance.now();
              const values = await window.SplitAppIDB.getDetailsBatch(idbKeys);
              readPassMs.push(performance.now() - before);
              if (values.length !== rows.length || values.some(value => !value?.sections)) throw new Error("IndexedDB cache parity check failed");
            }
            if (wants("single-read")) for (const id of idbKeys.slice(0, selection.singleRecords)) {
              before = performance.now(); const value = await window.SplitAppIDB.getDetails(id);
              singleReadPassMs.push(performance.now() - before);
              if (!value?.sections) throw new Error("IndexedDB single-title read parity check failed");
            }
          }
          if (selection.modes.includes("javascript")) result.caches.javascript = { writeMs: writePassMs.length ? [...writePassMs].sort((a, b) => a - b)[Math.floor(writePassMs.length / 2)] : null, writePassMs, singleWritePassMs, singleWriteMedianMs: singleWritePassMs.length ? [...singleWritePassMs].sort((a, b) => a - b)[Math.floor(singleWritePassMs.length / 2)] : null, readPassMs, readMedianMs: readPassMs.length ? [...readPassMs].sort((a, b) => a - b)[Math.floor(readPassMs.length / 2)] : null, singleReadPassMs, singleReadMedianMs: singleReadPassMs.length ? [...singleReadPassMs].sort((a, b) => a - b)[Math.floor(singleReadPassMs.length / 2)] : null, records: rows.length, bytes: totalBytes };
        }
        if (stats.available && (selection.modes.includes("rust") || selection.modes.includes("combined")) && rows.length) {
          rustItems = rows.map((row, index) => ({ ...row.item, id: keys[index], metadataFetchedAt: row.item.metadataFetchedAt || row.details.fetchedAt || row.details.facts?.fetchedAt, cachedDetails: row.details }));
          if (selection.modes.includes("rust")) {
            const writePassMs = [], singleWritePassMs = [], writeTimingPassMs = [];
            let before;
            if (wants("batch-write") || wants("batch-read") || wants("single-read")) {
              const warmWrite = await native.putDetailsBatch(rustItems.map((item, index) => ({ item, details: rows[index].details })), undefined, undefined, selection.transport);
              if (warmWrite.length !== rustItems.length || warmWrite.some(value => !value)) throw new Error("Rust warm-up did not cache every benchmark record");
            }
            if (wants("batch-write")) {
            for (let pass = 0; pass < selection.passes; pass++) {
              update(`Writing Rust cache (pass ${pass + 1} of ${selection.passes})…`);
              before = performance.now();
              let timing;
              const put = await native.putDetailsBatch(rustItems.map((item, index) => ({ item, details: rows[index].details })), undefined, value => { timing = value; }, selection.transport);
              if (put.length !== rustItems.length || put.some(value => !value)) throw new Error("Rust failed to cache every benchmark record");
              writePassMs.push(performance.now() - before);
              if (timing) writeTimingPassMs.push(timing);
            }
            }
            const writeMs = writePassMs.length ? [...writePassMs].sort((a, b) => a - b)[Math.floor(writePassMs.length / 2)] : null;
            if (wants("single-write")) {
            if (rustItems.length) await native.putDetails(rustItems[0], rows[0].details, selection.transport);
            for (let index = 0; index < Math.min(rustItems.length, selection.singleRecords); index++) {
              before = performance.now();
              if (!await native.putDetails(rustItems[index], rows[index].details, selection.transport)) throw new Error("Rust single-title write parity check failed");
              singleWritePassMs.push(performance.now() - before);
            }
            }
            const readPassMs = [], singleReadPassMs = [], readTimingPassMs = [];
            if (wants("batch-read") || wants("single-read")) {
            const warmBatch = await native.getDetailsBatch(rustItems, undefined, undefined, selection.transport);
            if (!matchesDetails(warmBatch)) throw new Error("Rust warm-up returned detail records that differ from the saved source.");
            }
            if (wants("single-read") && rustItems.length) {
            if (rustItems.length) {
              const warmSingle = await native.getDetails(rustItems[0], selection.transport);
              if (JSON.stringify(canonicalValue(warmSingle)) !== expectedDetails[0]) throw new Error("Rust single-title warm-up did not match the saved source.");
            }
            }
            cacheParity.rust = true;
            if (wants("batch-read") || wants("single-read"))
            for (let pass = 0; pass < selection.passes; pass++) {
              if (wants("batch-read")) { before = performance.now(); let timing; const values = await native.getDetailsBatch(rustItems, undefined, value => { timing = value; }, selection.transport); readPassMs.push(performance.now() - before); if (timing) readTimingPassMs.push(timing); if (values.some(value => !value?.sections)) throw new Error("Rust cache parity check failed"); }
              if (wants("single-read")) for (const item of rustItems.slice(0, selection.singleRecords)) { before = performance.now(); const value = await native.getDetails(item, selection.transport); singleReadPassMs.push(performance.now() - before); if (!value?.sections) throw new Error("Rust single-title read parity check failed"); }
            }
            result.caches.rust = { writeMs, writePassMs, writeTimingPassMs, singleWritePassMs, singleWriteMedianMs: singleWritePassMs.length ? [...singleWritePassMs].sort((a, b) => a - b)[Math.floor(singleWritePassMs.length / 2)] : null, readPassMs, readMedianMs: readPassMs.length ? [...readPassMs].sort((a, b) => a - b)[Math.floor(readPassMs.length / 2)] : null, readTimingPassMs, singleReadPassMs, singleReadMedianMs: singleReadPassMs.length ? [...singleReadPassMs].sort((a, b) => a - b)[Math.floor(singleReadPassMs.length / 2)] : null, records: rows.length, bytes: totalBytes };
            await native.removeDetailsBatch(keys);
          }
          if (selection.modes.includes("combined") && (wants("batch-read") || wants("single-read"))) {
            // Benchmark title rows intentionally omit JavaScript details to model a process-cold open.
            const combinedItems = rows.map((row, index) => ({ ...row.item, id: idbKeys[index], metadataFetchedAt: row.item.metadataFetchedAt || row.details.fetchedAt || row.details.facts?.fetchedAt }));
            const readCombinedBatch = async items => {
              let timing = null;
              const values = await native.getDetailsBatch(items, undefined, value => { timing = value; }, selection.transport), missing = [];
              values.forEach((value, index) => { if (!value) missing.push(index); });
              const refillRows = [];
              if (missing.length) {
                const stored = await window.SplitAppIDB.getDetailsBatch(missing.map(index => items[index].id));
                missing.forEach((index, offset) => {
                  values[index] = stored[offset] || null;
                  if (stored[offset]) refillRows.push({ item: items[index], details: stored[offset] });
                });
              }
              return { values, refillRows, timing };
            };
            const coldStart = performance.now();
            let coldValues, refillRows = [], coldReadTiming = null;
            if (wants("batch-read")) {
              const cold = await readCombinedBatch(combinedItems);
              coldValues = cold.values; refillRows = cold.refillRows; coldReadTiming = cold.timing;
            } else {
              const item = combinedItems[0], nativeValue = item ? await native.getDetails(item, selection.transport) : null;
              const stored = !nativeValue && item ? await window.SplitAppIDB.getDetails(item.id) : null;
              coldValues = combinedItems.map((_, index) => index === 0 ? nativeValue || stored : null);
              if (stored) refillRows.push({ item, details: stored });
            }
            const coldReadThroughMs = performance.now() - coldStart;
            if (wants("batch-read") ? !matchesDetails(coldValues) : JSON.stringify(canonicalValue(coldValues[0])) !== expectedDetails[0]) throw new Error("Combined cold read-through returned details that differ from the saved source.");
            cacheParity.combined = true;
            const refillStart = performance.now();
            const refillWriteTimingPassMs = [];
            if (refillRows.length) await native.putDetailsBatch(refillRows, undefined, value => refillWriteTimingPassMs.push(value), selection.transport);
            const refillWriteMs = performance.now() - refillStart;
            const readPassMs = [], readTimingPassMs = [], singleReadPassMs = [];
            for (let pass = 0; pass < selection.passes; pass++) {
              if (wants("batch-read")) {
                const before = performance.now(), batch = await readCombinedBatch(combinedItems);
                readPassMs.push(performance.now() - before);
                if (batch.timing) readTimingPassMs.push(batch.timing);
                if (batch.values.some(value => !value?.sections)) throw new Error("Combined warm read parity check failed");
                if (batch.refillRows.length) await native.putDetailsBatch(batch.refillRows, undefined, undefined, selection.transport);
              }
              if (wants("single-read")) for (const item of combinedItems.slice(0, selection.singleRecords)) { const before = performance.now(); const value = await native.getDetails(item, selection.transport) || await window.SplitAppIDB.getDetails(item.id); singleReadPassMs.push(performance.now() - before); if (!value?.sections) throw new Error("Combined single-title read parity check failed"); }
            }
            result.caches.combined = { coldReadThroughMs, refillWriteMs, writeTimingPassMs: refillWriteTimingPassMs, coldReadTiming, readPassMs: wants("batch-read") ? readPassMs : [], readMedianMs: readPassMs.length ? [...readPassMs].sort((a, b) => a - b)[Math.floor(readPassMs.length / 2)] : null, readTimingPassMs, singleReadPassMs, singleReadMedianMs: singleReadPassMs.length ? [...singleReadPassMs].sort((a, b) => a - b)[Math.floor(singleReadPassMs.length / 2)] : null, records: rows.length, bytes: totalBytes };
          }
        }
      }
      result.validation = { method: "canonical full-record JSON equality on selected cache warm-ups and combined cold read-through", cachePaths: Object.fromEntries(selection.modes.filter(mode => cacheOperations).map(mode => [mode, cacheParity[mode]])) };
      result.nativeCacheStats = await window.SplitAppRustDataCore?.stats?.() || { available: false };
      result.transportUsage = window.SplitAppRustDataCore?.getDiagnostics?.() || { lastRead: "unavailable" };
      result.requestedTransport = selection.transport;
      try { const battery = await navigator.getBattery?.(); result.powerState = battery ? { available: true, charging: Boolean(battery.charging), level: Number(battery.level) } : { available: false }; } catch (_) { result.powerState = { available: false }; }
      const summarizePasses = values => { const sorted = (values || []).map(Number).filter(Number.isFinite).sort((a, b) => a - b); return sorted.length ? { p50: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.ceil(sorted.length * 0.95) - 1], max: sorted.at(-1), passes: sorted } : null; };
      result.passSummaries = Object.fromEntries(Object.entries(result.caches).map(([mode, row]) => [mode, Object.fromEntries(["writePassMs", "singleWritePassMs", "readPassMs", "singleReadPassMs"].map(key => [key, summarizePasses(row[key])]).filter(([, value]) => value))]));
      const priorRun = performanceBenchmark.result;
      result.baselineComparison = priorRun?.device?.userAgent === result.device.userAgent && priorRun?.device?.platform === result.device.platform && priorRun?.device?.cores === result.device.cores ? { at: priorRun.at, sameDevice: true, metrics: Object.fromEntries(Object.entries(result.passSummaries).map(([mode, fields]) => [mode, Object.fromEntries(Object.entries(fields).map(([field, current]) => { const previous = priorRun.passSummaries?.[mode]?.[field]; return [field, previous?.p50 > 0 ? { p50ChangePercent: (current.p50 - previous.p50) / previous.p50 * 100, flag: Math.abs((current.p50 - previous.p50) / previous.p50) >= 0.1 } : null]; }).filter(([, value]) => value))])) } : { sameDevice: false, metrics: {} };
      result.productionFlow = result.caches.combined ? { warmReadPasses: result.caches.combined.singleReadPassMs || [], coldScenario: "Rust cache miss → IndexedDB detail read → Rust refill", coldReadThroughMs: result.caches.combined.coldReadThroughMs, refillMs: result.caches.combined.refillWriteMs } : null;
      result.detailReadDiagnostics = { reads: detailReadDiagnostics.reads.slice(), bypasses: { ...detailReadDiagnostics.bypasses }, ringLimit: detailReadDiagnostics.limit };
      result.memory = await window.SplitAppRustDataCore?.memoryStats?.() || null;
      result.durationMs = performance.now() - started;
      performanceBenchmark = { running: false, phase: "", result, error: "", tab: "results" };
      localStorage.setItem(performanceBenchmarkKey, JSON.stringify(result)); render(); toast("Device benchmark complete.");
    } catch (error) {
      performanceBenchmark = { ...performanceBenchmark, running: false, phase: "", error: String(error?.message || error) }; render();
    } finally {
      if (tempIds.length) {
        try { result.cleanupEntries = await window.SplitAppRustDataCore?.removeDetailsBatch?.(tempIds) || 0; } catch (_) {}
        if (!result.cleanupEntries) for (const id of tempIds) try { if (await window.SplitAppRustDataCore?.removeDetail?.(id)) result.cleanupEntries++; } catch (_) {}
      }
      if (tempIdbIds.length) {
        try { result.cleanupEntries += await window.SplitAppIDB?.removeDetailsBatch?.(tempIdbIds) || 0; } catch (_) {}
      }
      if (result.durationMs) {
        performanceBenchmark = { running: false, phase: "", result, error: "" };
        try { localStorage.setItem(performanceBenchmarkKey, JSON.stringify(result)); } catch (_) {}
        render();
      }
    }
  }

  const rustDetailWarmIds = new Set();
  const hydratedDetails = new Map(); // Full JS detail objects, oldest opened first.
  const hydratedDetailKeep = () => prefs.detailCacheMode === "rust" ? 0 : ({ auto: 2, low: 1, minimum: 0, off: 6 }[prefs.libraryMemory] ?? 2);
  function releaseHydratedDetails() {
    if (prefs.detailCacheMode === "javascript") return;
    const keep = hydratedDetailKeep();
    for (const [id, details] of [...hydratedDetails]) {
      if (hydratedDetails.size <= keep) break;
      if (page === "details" && String(detailItemId) === id) continue;
      const item = itemById(id);
      if (item?.cachedDetails === details) item.cachedDetails = undefined;
      hydratedDetails.delete(id);
    }
  }
  function rememberHydratedDetails(item, details = item?.cachedDetails) {
    if (!item || !details || prefs.detailCacheMode === "javascript") return;
    const id = String(item.id);
    hydratedDetails.delete(id); hydratedDetails.set(id, details);
    releaseHydratedDetails();
  }
  function indexExistingHydratedDetails() {
    for (const item of items) if (item?.cachedDetails && !item.cachedDetails.compact) {
      const id = String(item.id);
      hydratedDetails.delete(id); hydratedDetails.set(id, item.cachedDetails);
    }
    releaseHydratedDetails();
  }
  async function getWarmRustDetails(item) {
    const id = String(item?.id ?? "");
    if (!id) { recordDetailBypass("invalid-id"); return null; }
    if (prefs.detailCacheMode === "javascript") { recordDetailBypass("rust-mode-off"); return null; }
    if (!rustDetailWarmIds.has(id)) { recordDetailBypass("not-warm"); return null; }
    const started = performance.now();
    const value = await window.SplitAppRustDataCore?.getDetails?.(item);
    recordDetailRead(value ? "rust" : "rust-miss", item, started, value, Boolean(window.SplitAppRustDataCore?.revisionOf?.(item, item?.cachedDetails)));
    if (!value) rustDetailWarmIds.delete(id);
    return value;
  }
  async function cacheRustDetails(item, details = item?.cachedDetails) {
    const id = String(item?.id ?? "");
    if (!id || !details || prefs.detailCacheMode === "javascript") return false;
    const cached = await window.SplitAppRustDataCore?.putDetails?.(item, details);
    if (cached) {
      if (rustDetailWarmIds.size >= 256 && !rustDetailWarmIds.has(id)) rustDetailWarmIds.delete(rustDetailWarmIds.values().next().value);
      rustDetailWarmIds.delete(id); rustDetailWarmIds.add(id);
    } else rustDetailWarmIds.delete(id);
    return Boolean(cached);
  }
  function scheduleRustDetailRefill(item, details) {
    const write = () => cacheRustDetails(item, details).catch(() => {});
    if (page === "details" && String(detailItemId) === String(item?.id ?? "") && typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(write));
    else if (typeof requestIdleCallback === "function") requestIdleCallback(write, { timeout: 1000 });
    else setTimeout(write, 0);
  }
  async function loadDetails({ force = false } = {}) {
    const isPreview = Boolean(detailPreview);
    const item = detailPreview || itemById(detailItemId);
    const requestId = ++detailRequest; detailError = "";
    if (!item) { detailLoading = false; render(); return; }
    if (!isPreview && item.cachedDetails) recordDetailRead("javascript", item, performance.now(), item.cachedDetails, Boolean(window.SplitAppRustDataCore?.revisionOf?.(item, item.cachedDetails)));
    if (!isPreview && !item.cachedDetails) {
      try {
        const revisionPresent = Boolean(window.SplitAppRustDataCore?.revisionOf?.(item, item?.cachedDetails));
        if (!revisionPresent) recordDetailBypass("no-revision");
        if (!window.SplitAppRustDataCore?.getDetails) recordDetailBypass("transport-unavailable");
        let cached = await getWarmRustDetails(item);
        if (!cached) {
          const idbStarted = performance.now();
          cached = await window.SplitAppIDB?.getDetails?.(item.id);
          recordDetailRead("indexeddb", item, idbStarted, cached, revisionPresent);
          if (cached && !cached.compact && prefs.detailCacheMode !== "javascript") scheduleRustDetailRefill(item, cached);
        }
        if (requestId !== detailRequest || page !== "details") return;
        if (cached) {
          item.cachedDetails = cached;
          rememberHydratedDetails(item, cached);
          item.metadataFetchedAt = item.metadataFetchedAt || cached.fetchedAt || cached.facts?.fetchedAt || Date.now();
          persistDetailListFacts(item, cached);
          item.facts = mergeFacts(item.facts, cached.facts);
          item.description = cached.description || item.description;
          item.image = item.customCover || cached.portraitImage || cached.image || item.image;
          item.backdrop = cached.landscapeImage || cached.backgroundImage || item.backdrop;
          persist({ ids: [item.id] });
        }
      } catch (_) {}
    }
    detailData = item.cachedDetails || null;
    const hasCachedDetails = Boolean(item.cachedDetails);
    detailLoading = !hasCachedDetails;
    render();
    // Artwork restoration can touch several folder files. Let the cached page paint
    // first so local file reads never delay opening an otherwise ready game.
    if (!isPreview && window.SplitAppBackend?.loadItemImages) {
      window.SplitAppBackend.loadItemImages(item).then(localImageData => {
        if (requestId === detailRequest && page === "details" && Object.keys(localImageData || {}).length) { item.localImageData = localImageData; render(); }
      }).catch(() => {});
    }
    if (!item.metadataSource || !item.providerId) { detailLoading = false; render(); return; }
    const singleSource = !isPreview && item.category === "game" && item.metadataSource !== "mix" && hasCachedDetails && Boolean(window.SplitAppMix?.load);
    const mixDue = singleSource && Date.now() - (Number(item.mixTriedAt) || 0) > 6 * 3600000;
    const mixOnly = !force && hasCachedDetails && detailCacheIsFresh(item) && mixDue;
    if (!force && hasCachedDetails && detailCacheIsFresh(item) && !mixDue) { detailLoading = false; return; }
    if (prefs.metadataMode === "offline" || !navigator.onLine) { detailLoading = false; render(); return; }
    // Stale cached content stays visible while this refresh runs in the background.
    detailLoading = !hasCachedDetails;
    if (detailLoading) render();
    try {
      const settings = detailSettings({ forceRefresh: force });
      const requestKey = isPreview ? `preview:${item.metadataSource}:${item.providerId}` : String(item.id);
      let refresh = detailRefreshByItem.get(requestKey);
      if (!refresh) {
        refresh = (async () => {
          let loaded, upgradedToMix = false;
          // A stale single-source game checks all enabled catalogs. Multiple matches
          // upgrade it to Mix; otherwise its original provider remains authoritative.
          // Only when something is already on screen: with nothing cached, waiting for every catalog would keep the page loading.
          if (singleSource) {
            try {
              // Something is already on screen, so slow catalogs (HowLongToBeat) get the long grace period.
              const combined = await window.SplitAppMix.load(item, { ...settings, background: true });
              if ((combined?.facts?.sources || []).length > 1) { loaded = combined; upgradedToMix = true; }
            } catch (_) { /* Keep the saved provider as a fallback if cross-source lookup fails. */ }
            item.mixTriedAt = Date.now();
          }
          if (!loaded) loaded = mixOnly ? item.cachedDetails : await window.SplitAppDetails.load(item, settings);
          return { loaded, upgradedToMix };
        })();
        detailRefreshByItem.set(requestKey, refresh);
      }
      let refreshed;
      try { refreshed = await refresh; }
      finally { if (detailRefreshByItem.get(requestKey) === refresh) detailRefreshByItem.delete(requestKey); }
      const { loaded, upgradedToMix } = refreshed;
      if (requestId === detailRequest) {
        detailData = loaded;
        if (!isPreview) {
          const tracking = {
            status: item.status,
            goal: item.goal,
            progress: item.progress,
            completionTarget: item.completionTarget,
            completionTargetHours: item.completionTargetHours
          };
          if (upgradedToMix) applyMixIdentity(item, loaded);
          item.cachedDetails = loaded; item.trailersTriedAt = item.steamCoversTriedAt = Date.now();
        rememberHydratedDetails(item, loaded);
          item.metadataFetchedAt = loaded?.fetchedAt || loaded?.facts?.fetchedAt || Date.now();
          persistDetailListFacts(item, loaded);
          if (item.metadataSource === "mix") {
            item.mixSources = loaded.mixSources || item.mixSources;
            item.mixSourceKeys = loaded.facts?.sources || item.mixSourceKeys || [];
          }
          item.facts = mergeFacts(item.facts, loaded.facts);
          item.description = loaded.description || item.description;
          item.year = loaded.year || item.year;
          item.image = item.customCover || loaded.portraitImage || loaded.image || item.image;
          item.backdrop = loaded.landscapeImage || loaded.backgroundImage || item.backdrop;
          Object.assign(item, tracking);
          applyDefaultGoal(item); ensureCoverGallery(item);
          item.updatedAt = Date.now();
          persist({ ids: [item.id] }).then(() => { if (prefs.detailCacheMode !== "javascript") scheduleRustDetailRefill(item, loaded); }).catch(error => recordLog("warning", `Could not save cached details for ${item.title}: ${error?.message || error}`));
          window.SplitAppBackend?.loadItemImages?.(item).then(localImageData => {
            if (requestId === detailRequest && page === "details" && Object.keys(localImageData || {}).length) { item.localImageData = localImageData; render(); }
          }).catch(() => {});
        }
      }
    }
    catch (error) { if (requestId === detailRequest) { detailError = hasCachedDetails ? "" : error?.message || "Could not load source details."; recordLog(hasCachedDetails ? "warning" : "error", `${item.metadataSource} detail request failed: ${error?.message || error}`); } }
    finally { if (requestId === detailRequest) { detailLoading = false; render(); } }
  }
  function toggleEpisodeWatched(itemId, episodeId, episodeTitle) {
    const item = itemById(itemId); if (!item) return;
    const watched = new Set((item.watchedEpisodeIds || []).map(String));
    const id = String(episodeId);
    const previousStatus = item.status;
    if (watched.has(id)) watched.delete(id); else watched.add(id);
    item.watchedEpisodeIds = [...watched];
    item.goal = Number(item.goal) || Number(detailData?.goal) || watched.size;
    item.progress = watched.size;
    if (item.goal && item.progress >= item.goal && prefs.automaticCompletion === "automatic") item.status = "Completed";
    item.updatedAt = Date.now();
    if (item.status !== previousStatus && ["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(item.status)) history.unshift({ itemId: item.id, title: item.title, action: item.status, status: item.status, at: Date.now() });
    persist({ ids: [item.id] }); render(); toast(watched.has(id) ? "Episode marked watched." : "Episode marked unwatched.");
  }
  function deleteFromDetails(id) {
    // Deleting from a detail view always returns to the Home library.
    finishDeletingItem(id, "dashboard");
  }
  function requestDeleteDetails(id) {
    const dialog = $("#detail-delete-dialog");
    if (!dialog) return;
    if (!dialog._returnToParent) dialog._returnToParent = dialog.parentElement;
    if (!dialog.dataset.portalCloseBound) {
      dialog.dataset.portalCloseBound = "true";
      dialog.addEventListener("close", () => {
        if (dialog.open) return;
        const parent = dialog._returnToParent; dialog._returnToParent = null;
        if (dialog.dataset.removeAfterClose === "true" || !parent?.isConnected) { dialog.remove(); return; }
        parent.append(dialog);
      });
    }
    const confirmButton = dialog?.querySelector("[data-detail-delete-confirm]");
    if (dialog) dialog.dataset.itemId = String(id ?? "");
    if (confirmButton) confirmButton.dataset.detailDeleteId = String(id ?? "");
    if (!items.some(entry => String(entry.id) === String(id))) { closePopup(dialog); deleteFromDetails(id); return; }
    document.body.append(dialog);
    showPopup(dialog);
  }
  function completionChoices(item) {
    const facts = { ...(item?.cachedDetails?.facts || {}), ...(item?.facts || {}) };
    return [["mainHours", "Main story"], ["extrasHours", "Main story + extras"], ["completionistHours", "Completionist"]]
      .map(([key, label]) => ({ key, label, hours: Number(facts[key]) || 0 })).filter(option => option.hours > 0);
  }
  function chooseCompletionTarget(item) {
    const options = completionChoices(item);
    if (options.length < 2) return Promise.resolve(options[0] || null);
    return new Promise(resolve => {
      let dialog = $("#completion-target-dialog");
      if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "completion-target-dialog"; dialog.className = "choice-dialog completion-target-dialog"; document.body.appendChild(dialog); }
      let settled = false;
      const finish = option => { if (settled) return; settled = true; dialog.removeEventListener("click", onClick); dialog.removeEventListener("close", onClose); closePopup(dialog); resolve(option); };
      const onClose = () => finish(null);
      const onClick = event => { const choice = event.target.closest("[data-completion-target]"); if (choice) finish(options[Number(choice.dataset.completionTarget)] || null); else if (event.target === dialog || event.target.closest("[data-completion-cancel]")) finish(null); };
      dialog.innerHTML = `<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">PLAYTIME GOAL</p><h2>How did you finish ${esc(item.title)}?</h2></div></header><p class="completion-target-help">Choose the playtime target to use for your goal and statistics.</p><div class="completion-target-options">${options.map((option, index) => `<button type="button" class="completion-target-option" data-completion-target="${index}"><span><strong>${esc(option.label)}</strong><small>${option.hours} hours</small></span><i data-lucide="chevron-right" aria-hidden="true"></i></button>`).join("")}</div><footer class="choice-dialog-actions"><button type="button" class="button secondary" data-completion-cancel>Cancel</button></footer>`;
      dialog.addEventListener("click", onClick); dialog.addEventListener("close", onClose);
      window.lucide?.createIcons({ root: dialog, attrs: { "aria-hidden": "true" } });
      showPopup(dialog);
    });
  }
  async function setItemStatus(item, status) {
    if (!item || (item.status === status && status !== "Completed")) return false;
    let selectedTarget = null;
    if (status === "Completed") {
      selectedTarget = await chooseCompletionTarget(item);
      if (completionChoices(item).length > 1 && !selectedTarget) return false;
      if (selectedTarget) {
        item.completionTarget = selectedTarget.key;
        item.completionTargetHours = selectedTarget.hours;
        item.goal = selectedTarget.hours;
        item.progress = selectedTarget.hours;
      } else if (Number(item.goal) > 0) {
        item.completionTargetHours = Number(item.goal);
        item.progress = Math.max(Number(item.progress) || 0, Number(item.goal));
      }
    }
    const changed = item.status !== status;
    item.status = status; item.updatedAt = Date.now();
    if (status === "Backlog") { item.progress = 0; delete item.lastProgressAt; }
    if (changed && ["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(status)) history.unshift({ itemId: item.id, title: item.title, action: status, status, at: Date.now() });
    await persist({ ids: [item.id] });
    return true;
  }
  function toggleFavorite(id) {
    const item = itemById(String(id)); if (!item) return;
    item.favorite = !item.favorite; item.updatedAt = Date.now();
    persist({ ids: [item.id] }); render();
    toast(item.favorite ? "Added to favorites." : "Removed from favorites.");
  }
  function openItemActions(id) {
    const item = itemById(String(id)); if (!item) return;
    const statusIcons = { Playing: "gamepad-2", Upcoming: "calendar-clock", Backlog: "bookmark", "On Hold": "pause-circle", Dropped: "circle-minus", Completed: "check-circle" };
    const statusColors = { Playing: "accent", Upcoming: "accent", Backlog: "neutral", "On Hold": "warning", Dropped: "danger", Completed: "success" };
    const availableStatuses = [...new Set(category(item.category)?.statuses || ["Backlog", "Playing", "On Hold", "Dropped", "Completed", "Upcoming"])]
      .filter(status => status !== item.status);
    const statusActions = availableStatuses.map(status => `<button type="button" class="${statusColors[status] || "neutral"}" data-sheet-action="${esc(status)}"><i data-lucide="${statusIcons[status] || "circle"}"></i>Mark as ${esc(status)}</button>`).join("");
    let dialog = $("#item-action-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog"); dialog.id = "item-action-dialog"; dialog.className = "ios-action-sheet";
      document.body.appendChild(dialog);
      dialog.addEventListener("click", async event => {
        if (event.target === dialog) { closePopup(dialog); return; }
        const button = event.target.closest("[data-sheet-action]"); if (!button) return;
        const target = itemById(String(dialog.dataset.itemId));
        if (!target) return;
        const action = button.dataset.sheetAction;
        if (action === "details") {
          closePopup(dialog, { preserveHistory: true });
          openDetails(target.id);
          return;
        }
        // Editing navigates to another page; keep the sheet's history entry so closing it cannot undo that navigation.
        closePopup(dialog, { preserveHistory: action === "edit" });
        if (action === "edit") openEdit(target.id);
        else if (action === "favorite") toggleFavorite(target.id);
        else if (action === "remove") {
          if (!(await appConfirm(`Remove “${target.title}” from your collection?`, { title: "Remove title", confirmLabel: "Remove", danger: true }))) return;
          removeItemsWithUndo([target], `Removed “${target.title}”.`);
        } else if (action !== "cancel") { if (await setItemStatus(target, action)) { render(); toast(`Marked as ${action}.`); } }
      });
    }
    dialog.dataset.itemId = id;
    dialog.innerHTML = `<div class="ios-action-group"><p>${esc(item.title)}</p><button type="button" data-sheet-action="edit"><i data-lucide="pencil"></i>Edit entry</button><button type="button" data-sheet-action="details"><i data-lucide="info"></i>View Full Details</button><button type="button" class="${item.favorite ? "favorite-on" : ""}" data-sheet-action="favorite"><i data-lucide="heart"></i>${item.favorite ? "Remove from favorites" : "Add to favorites"}</button>${statusActions}<button type="button" data-sheet-action="remove" class="danger"><i data-lucide="recycle"></i>Remove from Collection</button></div><button type="button" class="ios-action-cancel" data-sheet-action="cancel">Cancel</button>`;
    window.lucide?.createIcons({ root: dialog, attrs: { "aria-hidden": "true" } });
    showPopup(dialog);
  }
  const detailSnapshot = () => ({ detailPreview, detailItemId, detailData, detailError, detailLoading, detailEditMode, detailReturnPage, detailTab, scroll: window.scrollY });
  function detailBack() {
    const previous = detailStack.pop();
    if (!previous) return;
    detailRequest++; detailLoading = false;
    detailPreview = previous.detailPreview; detailItemId = previous.detailItemId; detailData = previous.detailData; detailError = previous.detailError; detailEditMode = previous.detailEditMode; detailReturnPage = previous.detailReturnPage; detailTab = previous.detailTab || "";
    render(); window.scrollTo({ top: previous.scroll || 0, behavior: "instant" }); historyPush(true);
    if (!detailData && (detailPreview || detailItemId)) loadDetails();
  }
  function openDetails(id, edit = false) {
    const nextId = String(id);
    if (page === "details" && (String(detailItemId || "") !== nextId || detailPreview)) {
      detailStack.push(detailSnapshot());
      if (detailStack.length > 10) detailStack.shift();
    } else if (page !== "details") detailStack = [];
    detailTab = ""; detailReturnPage = page === "details" ? detailReturnPage : currentHistoryRoute(); detailPreview = null; detailEditMode = edit; detailItemId = nextId; detailData = null; detailError = ""; goto("details"); loadDetails();
  }
  function openDiscoverDetails(result) { if (!result) return; detailStack = []; detailTab = ""; detailReturnPage = currentHistoryRoute(); detailPreview = { ...result, metadataSource: result.source }; detailEditMode = false; detailItemId = null; detailData = null; detailError = ""; goto("details"); loadDetails(); }
  function showDetailImage(position) {
    const dialog = $("#detail-image-modal");
    const triggers = $$("#page-content [data-detail-image-src]");
    if (!dialog || !triggers.length) return;
    const wasOpen = dialog.open;
    const previousPosition = detailImagePosition;
    detailImagePosition = ((position % triggers.length) + triggers.length) % triggers.length;
    const trigger = triggers[detailImagePosition];
    const image = $("[data-detail-modal-img]", dialog);
    if (!image || !trigger) return;
    if (!wasOpen) detailImageOpener = trigger;
    const requestId = Number(dialog.dataset.imageRequest || 0) + 1;
    dialog.dataset.imageRequest = String(requestId);
    const status = $("[data-detail-image-status]", dialog);
    const label = trigger.dataset.detailImageLabel || "Game image";
    image.classList.remove("is-loaded", "is-switching");
    image.classList.toggle("is-switching", wasOpen);
    if (wasOpen) window.setTimeout(() => image.classList.remove("is-switching"), 220);
    dialog.dataset.imageDirection = position >= previousPosition ? "next" : "previous";
    image.alt = label;
    if (status) { status.hidden = false; status.textContent = "Loading image…"; }
    image.onload = () => {
      if (Number(dialog.dataset.imageRequest) !== requestId) return;
      image.classList.add("is-loaded");
      if (status) status.hidden = true;
    };
    image.onerror = () => {
      if (Number(dialog.dataset.imageRequest) !== requestId) return;
      image.classList.remove("is-loaded");
      if (status) { status.hidden = false; status.textContent = "This image couldn’t be loaded."; }
    };
    image.src = trigger.dataset.detailImageSrc;
    if (image.complete) {
      if (image.naturalWidth > 0) image.onload?.();
      else image.onerror?.();
    }
    $("[data-detail-modal-caption]", dialog).textContent = label;
    $("[data-detail-image-counter]", dialog).textContent = `${detailImagePosition + 1} / ${triggers.length}`;
    dialog.setAttribute("aria-label", `Image viewer, ${detailImagePosition + 1} of ${triggers.length}`);
    $("[data-detail-image-prev]", dialog).hidden = triggers.length < 2;
    $("[data-detail-image-next]", dialog).hidden = triggers.length < 2;
    const hint = $("[data-detail-image-hint]", dialog);
    if (hint) hint.hidden = triggers.length < 2;
    if (!wasOpen) {
      showPopup(dialog);
      $("[data-detail-image-close]", dialog)?.focus({ preventScroll: true });
    }
  }
  function closeDetailImage() {
    const dialog = $("#detail-image-modal");
    if (!dialog) return;
    const opener = detailImageOpener;
    detailImageOpener = null;
    dialog.classList.remove("is-rotated"); dialog.dataset.rotate = "";
    closePopup(dialog);
    requestAnimationFrame(() => { if (opener?.isConnected) opener.focus({ preventScroll: true }); });
  }
  function currentDetailImage() {
    const trigger = $$("#page-content [data-detail-image-src]")[detailImagePosition];
    const src = trigger?.dataset.detailImageSrc;
    if (!src) { toast("Image is unavailable."); return null; }
    const label = trigger.dataset.detailImageLabel || "SavePoint image";
    const baseName = label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "savepoint-image";
    return { src, label, baseName };
  }
  async function detailImageBlob(src) {
    const response = await fetch(src);
    if (!response.ok) throw new Error("Could not read this image.");
    return response.blob();
  }
  function detailImageFilename(baseName, blob) {
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" })[blob.type] || "jpg";
    return `${baseName}.${ext}`;
  }
  async function downloadDetailImage() {
    const image = currentDetailImage();
    if (!image) return;
    const nativeShare = window.Capacitor?.Plugins?.ShareIntent;
    if (nativeShare?.downloadImage) {
      try {
        const result = await nativeShare.downloadImage({ src: image.src, filename: image.baseName, title: image.label });
        const location = result?.location || "image to Downloads";
        toast(result?.notification ? `Saved ${location}. Download complete notification sent.` : `Saved ${location}. Turn on notifications for download alerts.`);
      }
      catch (error) { toast(error?.message || "Could not save the image."); }
      return;
    }
    try {
      const blob = await detailImageBlob(image.src);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = detailImageFilename(image.baseName, blob); anchor.style.display = "none";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast("Image downloaded.");
    } catch (_) {
      const anchor = document.createElement("a");
      anchor.href = image.src; anchor.download = `${image.baseName}.jpg`; anchor.target = "_blank"; anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      toast("Opened the image so you can save it.");
    }
  }
  async function copyDetailImage() {
    const image = currentDetailImage();
    if (!image) return;
    const nativeShare = window.Capacitor?.Plugins?.ShareIntent;
    if (nativeShare?.copyImage) {
      try { await nativeShare.copyImage({ src: image.src, filename: image.baseName, title: image.label }); toast("Image copied to clipboard."); }
      catch (error) { toast(error?.message || "Could not copy the image."); }
      return;
    }
    try {
      const blob = await detailImageBlob(image.src);
      if (navigator.clipboard?.write && window.ClipboardItem && /^image\/(png|jpeg|webp)$/.test(blob.type)) {
        await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
        toast("Image copied."); return;
      }
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(image.src);
      toast("Image link copied.");
    } catch (_) {
      try { await navigator.clipboard.writeText(image.src); toast("Image link copied."); }
      catch (_) { toast("Could not copy this image on this device."); }
    }
  }
  async function shareDetailImage() {
    const image = currentDetailImage();
    if (!image) return;
    const nativeShare = window.Capacitor?.Plugins?.ShareIntent;
    if (nativeShare?.shareImage) {
      try { await nativeShare.shareImage({ src: image.src, filename: image.baseName, title: image.label }); }
      catch (error) { toast(error?.message || "Could not open Android sharing."); }
      return;
    }
    try {
      const blob = await detailImageBlob(image.src);
      const file = new File([blob], detailImageFilename(image.baseName, blob), { type: blob.type || "image/jpeg" });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ files: [file], title: image.label }); return;
      }
      if (navigator.share) { await navigator.share({ title: image.label, text: image.label, url: image.src }); return; }
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(image.src); toast("Sharing isn’t available here; image link copied."); return; }
      toast("Sharing isn’t available on this device.");
    } catch (error) {
      if (error?.name === "AbortError") return;
      try {
        if (navigator.share) { await navigator.share({ title: image.label, text: image.label, url: image.src }); return; }
        if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(image.src); toast("Image link copied."); return; }
      } catch (fallbackError) { if (fallbackError?.name === "AbortError") return; }
      toast("Could not share this image.");
    }
  }

  async function blobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("Could not prepare the badge image."));
      reader.readAsDataURL(blob);
    });
  }

  async function shareAchievementBadge(id) {
    try {
      const image = await window.SplitAppAchievements.shareImage(items, undefined, id), file = new File([image.blob], image.filename, { type: "image/png" });
      const nativeShare = window.Capacitor?.Plugins?.ShareIntent;
      if (nativeShare?.shareImage) { const src = await blobAsDataUrl(image.blob); await nativeShare.shareImage({ src, filename: image.filename, title: image.title }); return; }
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) { await navigator.share({ files: [file], title: image.title }); return; }
      const url = URL.createObjectURL(image.blob), anchor = document.createElement("a"); anchor.href = url; anchor.download = image.filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); toast("Image saved.");
    } catch (error) { if (error?.name !== "AbortError") toast(error?.message || "Could not share this badge."); }
  }
  async function shareElementImage(element, title) {
    if (!element) { toast("Could not prepare this image."); return; }
    try {
      const rect = element.getBoundingClientRect(), scale = 2, canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(rect.width * scale)); canvas.height = Math.max(1, Math.ceil(rect.height * scale));
      const ctx = canvas.getContext("2d"); ctx.scale(scale, scale);
      ctx.fillStyle = getComputedStyle(element).backgroundColor || getComputedStyle(document.body).backgroundColor || "#fff"; ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.fillStyle = getComputedStyle(element).color || "#111"; ctx.font = `600 16px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
      const lines = [...element.querySelectorAll("h1,h2,strong,p,small,li")].map(node => node.textContent.trim()).filter(Boolean);
      let y = 30;
      for (const line of lines) { const words = line.split(/\s+/); let current = ""; for (const word of words) { const next = current ? `${current} ${word}` : word; if (ctx.measureText(next).width > rect.width - 40 && current) { ctx.fillText(current, 20, y); y += 24; current = word; } else current = next; } if (current && y < rect.height - 12) { ctx.fillText(current, 20, y); y += 26; } }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png")); if (!blob) throw new Error("Image export failed.");
      const filename = `${String(title || "share").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "share"}.png`;
      const nativeShare = window.Capacitor?.Plugins?.ShareIntent;
      if (nativeShare?.shareImage) { const src = URL.createObjectURL(blob); try { await nativeShare.shareImage({ src, filename, title }); } finally { setTimeout(() => URL.revokeObjectURL(src), 60000); } return; }
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) { await navigator.share({ files: [file], title }); return; }
      const url = URL.createObjectURL(blob), anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); toast("Image saved.");
    } catch (error) { if (error?.name !== "AbortError") toast(error?.message || "Could not share this image."); }
  }


  function setPreference(key, value) {
    if (key === "appLock" || key === "releaseReminders") { window.SplitAppCompanion?.toggle(key, value); return; }
    if (key === "currencyRate") {
      const code = window.SplitAppCurrency?.target(prefs) || "USD", rate = Number(value);
      if (code !== "USD" && rate > 0) { prefs.currencyRates = { ...(prefs.currencyRates || {}), [code]: rate }; if (code === "INR") prefs.usdToInrRate = rate; }
      persist({ meta: true }); render();
      return;
    }
    const ratingChange = key === "ratingFormat" && value !== prefs.ratingFormat ? convertRatingScale(prefs.ratingFormat === "10-point" ? 10 : 5, value === "10-point" ? 10 : 5) : null;
    prefs[key] = value;
    // Moving the speed slider selects the custom speed it sets.
    if (key === "animationCustom") { prefs.animationCustom = Number(value) || 100; prefs.animationSpeed = "custom"; setTimeout(render, 0); }
    if (key === "artworkFormat") { packBackfill.autoTries = 0; if (value !== "images") scheduleAutoPackBackfill(10000); }
    if (key === "detailCacheMode") {
      if (value === "javascript") hydratedDetails.clear();
      else indexExistingHydratedDetails();
    }
    if (key === "libraryMemory") {
      trimThumbCache();
      rustDetailWarmIds.clear();
      releaseHydratedDetails();
      Promise.resolve(window.SplitAppRustDataCore?.configure(value)).catch(error => recordLog("warning", `Could not configure the native detail cache: ${error?.message || error}`));
    }
    if (key === "detailCacheMode" && value === "javascript") { rustDetailWarmIds.clear(); Promise.resolve(window.SplitAppRustDataCore?.clear?.()).catch(() => {}); }
    if (ratingChange?.length) persist({ ids: ratingChange });
    if (key === "bottomBarBackground" && value !== "transparent") prefs.bottomBarTransparency = 100;
    persist({ meta: true, urgent: /^profile(Cover|Avatar)/.test(key) }); applyPreferences();
    if (key === "backgroundBackups" || key === "backupSchedule" || key === "backupRetention") syncBackupSchedule();
    if (key === "ratingFormat") updateRatingOptions();
    if (key === "dashboardStatusFilter") {
      dashboardStatusFilter = value || "all";
      if (prefs.dashboardDefaultCategory === "remember") prefs.dashboardLastStatus = dashboardStatusFilter;
    }
    if (key === "dashboardDefaultCategory") {
      dashboardStatusFilter = value === "remember" ? prefs.dashboardLastStatus || "all" : value || "all";
      prefs.dashboardStatusFilter = dashboardStatusFilter;
      persist({ meta: true });
    }
    if (key === "dashboardDefaultPlatform") {
      dashboardPlatformFilter = value || "all";
      prefs.dashboardPlatformFilter = dashboardPlatformFilter;
      persist({ meta: true });
    }
    if (["dashboardGroupBy", "dashboardSort", "showRatings", "showProgress", "showThumbnails", "dashboardDensity", "dashboardView", "dashboardStatusFilter", "dashboardDefaultCategory", "dashboardDefaultPlatform", "dashboardRowActions", "cardCorners", "oneHandedMode", "tabletTwoColumn", "theme", "bottomBarBackground", "ratingFormat", "humanReadableStats", "currencyDisplay", "usdToInrRate"].includes(key)) render();
  }
  function openSettingPicker(trigger) {
    let options = [];
    try { options = JSON.parse(trigger.dataset.pickerOptions || "[]").map(entry => { const [value, ...label] = entry.split("|"); return { value, label: label.join("|") }; }); } catch (_) { return; }
    const key = trigger.dataset.settingPicker;
    const kind = trigger.dataset.pickerKind;
    const dialog = $("#setting-picker-dialog");
    const list = $("[data-setting-picker-list]", dialog);
    const title = $("[data-setting-picker-title]", dialog);
    if (!dialog || !list || !title) return;
    title.textContent = trigger.getAttribute("aria-label")?.split(":")[0] || "Choose an option";
    const themeInfo = {
      light:["Clean white surfaces with indigo accents.","#f8fafc","#4f46e5","#0f172a"], dark:["Neutral charcoal surfaces with violet accents.","#111111","#8b5cf6","#f5f5f7"], grey:["Soft graphite surfaces with slate accents.","#111827","#64748b","#f9fafb"], amoled:["Pure black surfaces with raised charcoal cards.","#000000","#a78bfa","#f8fafc"], flashbang:["Bright white surfaces and bold charcoal details.","#f8fafc","#111827","#0f172a"], "material-you":["Layered charcoal surfaces with purple accents.","#10131d","#8b5cf6","#f8fafc"], ocean:["Midnight blue surfaces with clear aqua accents.","#081b2b","#38bdf8","#e0f2fe"], forest:["Deep evergreen surfaces with fresh mint accents.","#10221b","#4ade80","#ecfdf5"], sunset:["Warm espresso surfaces with golden orange accents.","#261714","#fb923c","#fff7ed"], rose:["Dark plum surfaces with soft rose accents.","#251722","#fb7185","#fff1f2"], lavender:["Smoky violet surfaces with lilac accents.","#211d35","#c4b5fd","#f5f3ff"], nord:["Cool blue-grey surfaces with icy blue accents.","#242d3b","#88c0d0","#eceff4"], sand:["Warm paper surfaces with terracotta accents.","#faf4e8","#c2410c","#29231d"], mint:["Pale green surfaces with deep teal accents.","#effaf5","#0f766e","#12352d"], system:["Match your device appearance setting.","#e2e8f0","#6366f1","#0f172a"]
    };
    const fontInfo = { system:"Uses the font built into your device.", inter:"Clean, neutral, and easy to scan.", outfit:"Rounded geometric lettering with a friendly feel.", serif:"Traditional letterforms with a bookish feel.", monospace:"Even-width characters with a technical feel.", rounded:"Soft, friendly rounded letterforms.", poppins:"Geometric sans serif with a warm feel.", roboto:"Compact, familiar Android-style lettering.", nunito:"Soft shapes with highly readable text.", lato:"Open, balanced letterforms for longer reading.", merriweather:"Serif lettering tuned for comfortable reading.", "jetbrains-mono":"Clear monospaced lettering for detail.", "open-sans":"Open, friendly lettering for everyday reading.", montserrat:"Bold geometric lettering with a modern feel.", oswald:"Tall, condensed lettering for strong headings.", raleway:"Elegant, light geometric lettering.", ubuntu:"Warm, humanist lettering with a distinct character.", "playfair-display":"High-contrast serif lettering for a refined feel.", "fira-sans":"Readable humanist lettering designed for screens.", rubik:"Rounded, clean lettering with a modern shape.", quicksand:"Rounded, light lettering with a relaxed feel.", caveat:"Casual handwritten lettering with a personal feel." };
    const settingPreviewIcons = {
      detailCacheMode: { javascript: "braces", rust: "cpu", combined: "layers-2" },
      artworkFormat: { both: "layers-2", images: "images", packs: "package" },
      artworkMaxEdge: { 500: "image", 800: "scaling", 1000: "maximize", 1280: "expand" },
      textSize: { small: "type", normal: "text", large: "text-cursor-input" },
      animationSpeed: { off: "pause", fast: "zap", normal: "gauge", slow: "turtle", custom: "sliders-horizontal" },
      animationEasing: { smooth: "spline", spring: "activity", bouncy: "repeat", linear: "move-right" },
      pageTransition: { slide: "move-right", fade: "cloud", zoom: "maximize-2", rise: "move-up", flip: "flip-horizontal", lift: "arrow-up", reveal: "chevrons-down", none: "ban" },
      cardEntrance: { rise: "arrow-up-from-line", fade: "cloud", pop: "sparkles", slide: "move-right", none: "ban" },
      sheetAnimation: { slide: "panel-bottom", pop: "maximize-2", fade: "cloud" },
      pressEffect: { shrink: "pointer", soft: "hand", none: "pointer-off" },
      bottomBarBackground: { solid: "square", glass: "panels-top-left", transparent: "panels-top-bottom" },
      bottomBarStyle: { box: "square", "icon-color": "palette", underline: "underline" },
      bottomBarCorners: { round: "panels-top-left", sharp: "square" },
      bottomBarLabels: { "icons-labels": "list", "icons-only": "layout-grid" },
      bottomBarLayout: { spread: "align-horizontal-space-between", center: "align-horizontal-justify-center", left: "align-horizontal-justify-start" },
      dashboardView: { list: "list", "detailed-grid": "layout-dashboard", "compact-grid": "grid-3x3", "large-grid": "square" },
      dashboardDefaultPlatform: { all: "layers-3", pc: "monitor", mac: "laptop", mobile: "smartphone", xbox: "tv", playstation: "gamepad-2", nintendo: "joystick" },
      dashboardDefaultCategory: { remember: "history", all: "layers", Playing: "gamepad-2", Completed: "circle-check", Backlog: "bookmark", Upcoming: "calendar-clock", "On Hold": "pause-circle", Dropped: "circle-minus" },
      dateFormat: { auto: "globe", dmy: "calendar", mdy: "calendar", iso: "calendar-days", long: "calendar-check" },
      iconStyle: { tiles: "layout-grid", inline: "list" },
      imageStorage: { all: "images", posters: "image", online: "cloud-off" },
      cardCorners: { rounded: "circle", soft: "squircle", square: "square" },
      dashboardDensity: { comfortable: "rows-3", compact: "rows-2" },
      dashboardGroupBy: { none: "list", status: "circle-check", category: "folders", release: "calendar-days" },
      dashboardSort: { "updated-desc": "clock-3", "created-desc": "calendar-plus", "progress-desc": "trending-up", "progress-asc": "trending-down", "rating-desc": "star", "release-desc": "calendar-days", "alphabetical-asc": "arrow-down-a-z", "alphabetical-desc": "arrow-up-z-a" },
      ratingFormat: { "5-stars": "star", "10-point": "chart-no-axes-column-increasing" },
      automaticCompletion: { automatic: "refresh-cw", ask: "message-circle-question", manual: "hand" },
      defaultStatus: { Backlog: "archive", Upcoming: "calendar-clock", Playing: "gamepad-2", "On Hold": "circle-pause", Dropped: "circle-x", Completed: "circle-check" },
      progressIncrement: { 1: "signal-low", 5: "signal-medium", 10: "signal-high" },
      backupSchedule: { never: "calendar-x", daily: "calendar-days" },
      backupRetention: { 3: "archive", 5: "archive-restore", 10: "boxes", 20: "warehouse" },
      folderSyncDelay: { 0: "zap", 5: "zap", 30: "timer", 60: "alarm-clock", 300: "hourglass" },
      maximumBackupSize: { 250: "hard-drive-download", 1000: "hard-drive", 5000: "server", 0: "infinity" },
      metadataMode: { online: "globe", offline: "wifi-off" },
      metadataRefreshInterval: { daily: "calendar-check", weekly: "calendar-range", monthly: "calendar-days", never: "calendar-x" },
      metadataRetryLimit: { 1: "rotate-cw", 3: "repeat", 5: "refresh-ccw-dot" },
      offlineFallback: { cached: "database", none: "ban" },
      metadataSyncFrequency: { immediate: "zap", hourly: "clock-3", daily: "calendar-days", manual: "hand" },
      metadataWorkers: { 1: "cpu", 2: "server", 3: "layers", 5: "workflow", 8: "network", 10: "network" },
      syncScope: { needed: "list-checks", missing: "database-zap", all: "refresh-ccw-dot" },
      syncMaxSources: { 0: "infinity", 1: "square", 2: "copy", 3: "layers" },
      syncRequestDelay: { 0: "zap", 250: "timer", 1000: "clock-3", 2000: "hourglass" },
      syncTimeout: { 10: "gauge", 20: "timer", 30: "clock-3", 45: "alarm-clock", 60: "hourglass" },
      syncRetries: { 0: "ban", 1: "rotate-cw", 2: "repeat", 3: "refresh-ccw-dot" },
      syncRetryDelay: { 1: "zap", 3: "timer", 10: "alarm-clock", 30: "hourglass" },
      thumbnailCleanup: { never: "image", daily: "calendar-check", weekly: "calendar-range" },
      thumbnailSize: { small: "image", medium: "images", large: "gallery-horizontal" },
      thumbnailQuality: { low: "battery-low", balanced: "circle-gauge", high: "scan-eye" },
      imageCacheMaxEntries: { 100: "image", 250: "images", 500: "gallery-horizontal", 1000: "album", 0: "infinity" },
      storageWarningLimitMb: { 250: "triangle-alert", 500: "badge-alert", 1000: "siren", 2000: "octagon-alert" },
      backupStorageLimitMb: { 500: "archive", 1000: "archive-restore", 5000: "warehouse", 0: "infinity" },
    };
    list.replaceChildren();
    options.forEach(option => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `setting-picker-option${String(prefs[key]) === option.value ? " active" : ""}`;
      button.setAttribute("aria-pressed", String(String(prefs[key]) === option.value));
      const radio = document.createElement("span"); radio.className = "setting-picker-radio"; radio.setAttribute("aria-hidden", "true");
      let preview;
      let description = "";
      if (kind === "theme") {
        const palette = themeInfo[option.value] || themeInfo.dark;
        preview = document.createElement("span"); preview.className = "setting-theme-preview";
        preview.style.setProperty("--preview-bg", palette[1]); preview.style.setProperty("--preview-accent", palette[2]); preview.style.setProperty("--preview-text", palette[3]);
        preview.innerHTML = '<i></i><span><b></b><b></b></span>';
        description = palette[0];
      } else if (kind === "font") {
        preview = document.createElement("span"); preview.className = "setting-font-preview"; preview.textContent = "Aa";
        preview.style.fontFamily = fontFamilies[option.value] || fontFamilies.inter;
        button.style.fontFamily = fontFamilies[option.value] || fontFamilies.inter;
        description = fontInfo[option.value] || "Preview this typeface throughout the app.";
      } else if (kind === "palette") {
        preview = document.createElement("span"); preview.className = "setting-color-preview"; preview.style.setProperty("--choice-color", option.value);
        description = `Use ${option.label.toLowerCase()} for buttons and highlights.`;
      } else if (key === "bottomBarStyle") {
        preview = document.createElement("span"); preview.className = `setting-nav-style-preview setting-nav-style-${option.value}`;
        preview.innerHTML = `<i data-lucide="${settingPreviewIcons.bottomBarStyle[option.value]}"></i>`;
        description = option.value === "box" ? "Highlight the selected destination with a soft tile." : option.value === "icon-color" ? "Color the selected icon without a tile." : "Underline the selected destination.";
      } else {
        preview = document.createElement("span"); preview.className = "setting-option-preview";
        const icon = settingPreviewIcons[key]?.[option.value];
        if (key === "currencyDisplay") { preview.classList.add("setting-currency-preview"); preview.textContent = window.SplitAppCurrency?.symbol(option.value) || option.value; }
        else if (icon) preview.innerHTML = `<i data-lucide="${icon}" aria-hidden="true"></i>`;
        else preview.textContent = "•";
      }
      const copy = document.createElement("span"); copy.className = "setting-picker-copy";
      const name = document.createElement("strong"); name.textContent = option.label;
      copy.appendChild(name);
      if (description) { const detail = document.createElement("small"); detail.textContent = description; copy.appendChild(detail); }
      button.append(radio, preview, copy);
      button.addEventListener("click", () => { setPreference(key, option.value); render(); closePopup(dialog); });
      list.appendChild(button);
    });
    if (kind === "palette") {
      const custom = document.createElement("label"); custom.className = "setting-custom-color"; custom.innerHTML = `<span><strong>Custom color</strong><small>Choose any accent color.</small></span><input type="color" data-custom-picker value="${esc(prefs[key] || "#6355f8")}" aria-label="Choose a custom accent color">`;
      list.appendChild(custom);
    }
    window.lucide?.createIcons({ root: list, attrs: { "aria-hidden": "true" } });
    showPopup(dialog);
  }
  function openCategoryColorsPicker() {
    const dialog = $("#setting-picker-dialog");
    const list = dialog ? $("[data-setting-picker-list]", dialog) : null;
    const title = $("[data-setting-picker-title]", dialog);
    if (!dialog || !list || !title) return;
    title.textContent = "Category colors";
    const draft = { ...prefs.categoryColors };
    list.replaceChildren();
    const note = document.createElement("p"); note.className = "setting-picker-note"; note.textContent = "Choose an accent color for each library category."; list.appendChild(note);
    config.categories.forEach(category => {
      const row = document.createElement("label"); row.className = "category-color-option";
      const copy = document.createElement("span"); copy.className = "category-color-copy";
      const icon = document.createElement("span"); icon.className = "category-color-icon"; icon.textContent = category.icon || "◦";
      const name = document.createElement("strong"); name.textContent = category.label; copy.append(icon, name);
      const color = document.createElement("input"); color.type = "color"; color.value = draft[category.key] || category.color || prefs.mainColor; color.setAttribute("aria-label", `${category.label} accent color`);
      color.addEventListener("input", () => { draft[category.key] = color.value; });
      row.append(copy, color); list.appendChild(row);
    });
    const save = document.createElement("button"); save.type = "button"; save.className = "setting-picker-save"; save.textContent = "Save colors";
    save.addEventListener("click", () => { prefs.categoryColors = draft; persist({ meta: true }); render(); closePopup(dialog); toast("Category colors updated."); });
    list.appendChild(save);
    showPopup(dialog);
  }
  // Native: stream the library in small chunks to a file the user picks with Android's "Save as" screen
  // (silent: straight into the backup folder, used before destructive actions). Browsers get a normal download.
  let exportRunning = false;
  let exportOptions = { format: "json", ratings: prefs.backupIncludeRatings !== false };
  // Manual exports honor the ratings option. Reviews/notes stay out of every export; safety backups always retain ratings.
  function exportableItems(silent, opts = exportOptions) {
    // Copied now: callers change the records right after starting an automatic backup.
    if (silent) return items.map(item => ({ ...item }));
    return items.map(item => { const copy = { ...item }; delete copy.review; delete copy.reviews; delete copy.notes; if (!opts.ratings && !silent) { delete copy.rating; delete copy.ratingExact; } return copy; });
  }
  const csvCell = value => { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  async function exportNames(format, opts = exportOptions) {
    if (exportRunning) { toast("An export is already running."); return; }
    exportRunning = true;
    try { return await exportNamesBody(format, opts); }
    finally { exportRunning = false; }
  }
  async function exportNamesBody(format, opts = exportOptions) {
    if (!items.length) { toast("Your library is empty."); return; }
    const sorted = [...items].sort((a, b) => String(a.title).localeCompare(String(b.title), undefined, { sensitivity: "base" }));
    const csv = format === "csv", max = prefs.ratingFormat === "10-point" ? 10 : 5;
    const content = csv
      ? ["Title", "Year", "Status", ...(opts.ratings ? ["Rating"] : []), "Source", "SourceID", "ID"].join(",") + "\r\n" + sorted.map(item => [item.title, String(item.year || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "", item.status, ...(opts.ratings ? [Number(item.rating) || ""] : []), item.metadataSource || item.source || "", item.providerId || "", item.id].map(csvCell).join(",")).join("\r\n") + "\r\n"
      : sorted.map(item => { const line = String(item.title).replace(/[\r\n]+/g, " ").trim(); const extras = [opts.ratings && Number(item.rating) ? `${item.rating}/${max}` : ""].filter(Boolean); return extras.length ? `${line} — ${extras.join(" — ")}` : line; }).join("\n") + "\n";
    const fileName = `${config.key}-names-${new Date().toISOString().slice(0, 10)}.${csv ? "csv" : "txt"}`, mimeType = csv ? "text/csv" : "text/plain";
    try {
      if (nativeAndroid && window.SplitAppBackend?.exportTextFile) {
        toast("Choose where to save your list…");
        await window.SplitAppBackend.exportTextFile({ fileName, mimeType, content });
      } else {
        const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` })); link.download = fileName; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
      toast(`Exported ${sorted.length} names.`);
    } catch (error) {
      const message = String(error?.message || error);
      if (!/cancel/i.test(message)) { toast(`Export failed: ${message}`); recordLog("error", `Names export failed: ${message}`); }
    }
  }
  function runExport() { return exportOptions.format === "json" ? exportList() : exportNames(exportOptions.format); }
  async function exportList(options = {}) {
    if (exportRunning) { toast("An export is already running."); return; }
    exportRunning = true;
    try { return await exportListBody(options); }
    catch (error) { const message = String(error?.message || error); if (!/cancel/i.test(message)) { toast(`Export failed: ${message}`); recordLog("error", `Export failed: ${message}`); } }
    finally { exportRunning = false; setTransfer(null); }
  }
  async function exportListBody({ silent = false, password = "", share = false, label = "" } = {}) {
    const backend = window.SplitAppBackend;
    const exportItems = exportableItems(silent);
    const exportState = silent ? { history: history.map(entry => ({ ...entry })), preferences: JSON.parse(JSON.stringify(prefs)) } : { history, preferences: prefs };
    if (password && (!nativeAndroid || !backend?.exportLibrary)) { toast("Password-protected transfer files are currently available in the Android app."); return; }
    if (nativeAndroid && backend?.exportLibrary) {
      let lastToast = 0;
      try {
        if (!silent && !share) toast("Choose where to save your library…");
        const result = await backend.exportLibrary({ items: exportItems, ...exportState }, { mode: silent ? "folder" : share ? "share" : "ask", password, label, onProgress: (done, total, status) => {
          if (status?.notificationsAllowed === false) { toast("Allow notifications to see export progress while SavePoint is in the background."); lastToast = Date.now(); return; }
          setTransfer("export", total ? done / total * 100 : 0, "Exporting backup");
          if (Date.now() - lastToast > 700 && done < total) { lastToast = Date.now(); toast(`Exporting… ${Math.round(done / total * 100)}%`); }
        } });
        toast(share ? "Encrypted transfer ready to share." : password ? `Encrypted transfer saved: ${result.fileName}. Share it from the location you chose.` : silent ? `Backup saved: ${result.fileName}` : `Exported ${exportItems.length} ${exportItems.length === 1 ? "game" : "games"}${!exportOptions.ratings ? " without ratings" : ""}.`);
        return result;
      } catch (error) {
        const message = String(error?.message || error);
        if (!/cancel/i.test(message)) { toast(`Export failed: ${message}`); recordLog("error", `Export failed: ${message}`); }
      }
      return;
    }
    const fileName = `${config.key}-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const saveHandlePromise = typeof window.showSaveFilePicker === "function"
      ? window.showSaveFilePicker({ suggestedName: fileName, types: [{ description: "SavePoint backup", accept: { "application/json": [".json"] } }] })
      : null;
    let saveHandle = null;
    if (saveHandlePromise) {
      try { saveHandle = await saveHandlePromise; }
      catch (error) { if (/cancel/i.test(String(error?.message || error)) || error?.name === "AbortError") return; throw error; }
    }
    const refOf = item => backend?.backupRefOf ? backend.backupRefOf(item) : { id: String(item.id), source: item.metadataSource || "manual", providerId: String(item.providerId || "") };
    let writable = saveHandle ? await saveHandle.createWritable() : null;
    const parts = [];
    const writePart = async value => { if (writable) await writable.write(value); else parts.push(value); };
    await writePart(`{"app":${JSON.stringify(config.name)},"version":2,"exportedAt":${JSON.stringify(new Date().toISOString())},"index":${JSON.stringify(exportItems.map(refOf))},"items":[`);
    for (let index = 0; index < exportItems.length; index++) {
      const item = exportItems[index];
      await writePart((index ? "," : "") + JSON.stringify(backend?.backupItem ? await backend.backupItem(item) : { ...item, backupRef: refOf(item) }));
      if (index % 8 === 7) { toast(`Preparing backup… ${Math.round((index + 1) / exportItems.length * 100)}%`); await new Promise(resolve => setTimeout(resolve, 0)); }
    }
    const profileImages = {};
    for (const [field, key] of [["avatar", "savepoint_profile_avatar"], ["cover", "savepoint_profile_cover"]]) {
      try { const image = localStorage.getItem(key) || ""; if (/^data:image\//i.test(image)) profileImages[field] = image; } catch (_) {}
    }
    await writePart(`],"history":${JSON.stringify(exportState.history)},"preferences":${JSON.stringify(exportState.preferences)},"profileImages":${JSON.stringify(profileImages)}}`);
    if (writable) { await writable.close(); toast("Export ready."); return; }
    let blob = new Blob(parts, { type: "application/json" }), name = fileName;
    if (typeof CompressionStream === "function") { try { blob = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob(); name = `${fileName}.gz`; } catch (_) {} }
    const file = new File([blob], name, { type: blob.type || "application/json" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(file); link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast("Export ready.");
  }
  function importIdentity(item) {
    const title = String(item?.title || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const year = String(item?.year || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
    return `${item?.category || "game"}:${title}:${year}`;
  }
  function restoreTransferImages(item) {
    const copy = { ...item }, images = copy.transferImages;
    delete copy.transferImages;
    // Folder URIs and filenames belong to the sending device. The embedded
    // artwork paths below become self-contained data URLs on the receiving one.
    delete copy.localImageFiles; delete copy.thumbnailPath; delete copy.thumbnailMime; delete copy.localImageFingerprint;
    if (images && typeof images === "object") for (const [key, value] of Object.entries(images)) {
      if (typeof value !== "string" || !/^data:image\//i.test(value)) continue;
    }
    return copy;
  }
  // Runs `worker` over `list` with at most `limit` in flight (order of results is kept).
  async function mapPool(list, limit, worker) {
    const out = new Array(list.length); let next = 0;
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => { for (;;) { const at = next++; if (at >= list.length) return; out[at] = await worker(list[at], at); } }));
    return out;
  }
  async function cacheImportedTransferImages(item) {
    const images = item?.transferImages;
    if (!images || typeof images !== "object") return;
    const thumbs = [], storedImages = [], backend = window.SplitAppBackend;
    const refs = backend?.collectAllImageCandidates?.(item)?.flatMap(candidate => candidate.paths.map(path => {
      const text = JSON.stringify(path); let first = 0x811c9dc5, second = 0x9e3779b9;
      for (let index = 0; index < text.length; index++) { const code = text.charCodeAt(index); first = Math.imul(first ^ code, 0x01000193); second = Math.imul(second ^ (code + index), 0x85ebca6b); }
      const signatureText = candidate.source; let sourceHash = 0x811c9dc5, sourceSecond = 0x9e3779b9;
      for (let index = 0; index < signatureText.length; index++) { const code = signatureText.charCodeAt(index); sourceHash = Math.imul(sourceHash ^ code, 0x01000193); sourceSecond = Math.imul(sourceSecond ^ (code + index), 0x85ebca6b); }
      return { path: path.join("."), key: `${String(item.id)}:image:${text.length}:${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`, sig: `${signatureText.length}:${(sourceHash >>> 0).toString(16)}${(sourceSecond >>> 0).toString(16)}` };
    })) || [];
    const decoded = await mapPool(Object.entries(images).filter(([, dataUrl]) => typeof dataUrl === "string" && /^data:image\//i.test(dataUrl)), 4, async ([path, dataUrl]) => [path, await dataUrlToBlob(dataUrl)]);
    for (const [path, blob] of decoded) {
      if (!blob) continue;
      const imagePath = path.split(".");
      const source = imagePath.reduce((value, part) => value?.[part], item);
      if (path === "image" && /^https?:\/\//i.test(String(source || ""))) thumbs.push([thumbKeyOf(item, false), `u:${artUrlHash(source)}`, blob]);
      if (path === "backdrop" && /^https?:\/\//i.test(String(source || ""))) thumbs.push([thumbKeyOf(item, true), `u:${artUrlHash(source)}`, blob]);
      if (!/^https?:\/\//i.test(String(source || ""))) continue;
      const ref = refs.find(candidate => candidate.path === path);
      if (ref) storedImages.push([ref.key, ref.sig, blob]);
    }
    try { if (thumbs.length) await window.SplitAppIDB?.putThumbs?.(thumbs); } catch (_) {}
    try { if (storedImages.length) await window.SplitAppIDB?.putImages?.(storedImages); } catch (_) {}
  }
  // .txt: one game per line. .csv: first column (or a "Title"/"Name" column) is the title; "Year" and "Status" are optional.
  function parseNamesList(text, isCsv) {
    const statuses = config.categories[0].statuses || [];
    const rows = [];
    if (isCsv) {
      let row = [], cell = "", quoted = false;
      const body = String(text).replace(/^\uFEFF/, "");
      for (let index = 0; index < body.length; index++) {
        const char = body[index];
        if (quoted) { if (char === '"') { if (body[index + 1] === '"') { cell += '"'; index++; } else quoted = false; } else cell += char; }
        else if (char === '"') quoted = true;
        else if (char === ",") { row.push(cell); cell = ""; }
        else if (char === "\n" || char === "\r") { if (char === "\r" && body[index + 1] === "\n") index++; row.push(cell); cell = ""; if (row.some(value => value.trim())) rows.push(row); row = []; }
        else cell += char;
      }
      row.push(cell); if (row.some(value => value.trim())) rows.push(row);
    } else String(text).replace(/^\uFEFF/, "").split(/\r?\n/).forEach(line => { if (line.trim()) rows.push([line]); });
    let titleAt = 0, yearAt = -1, statusAt = -1, ratingAt = -1, sourceAt = -1, sourceIdAt = -1, start = 0;
    const header = (rows[0] || []).map(value => value.trim().toLowerCase());
    if (isCsv && header.some(value => ["title", "name", "game"].includes(value))) {
      titleAt = Math.max(0, header.findIndex(value => ["title", "name", "game"].includes(value)));
      yearAt = header.indexOf("year"); statusAt = header.indexOf("status"); ratingAt = header.indexOf("rating"); sourceAt = header.indexOf("source"); sourceIdAt = header.indexOf("sourceid"); start = 1;
    }
    return { items: rows.slice(start).map(row => {
      const status = statuses.find(name => name.toLowerCase() === String(row[statusAt] || "").trim().toLowerCase());
      return { title: String(row[titleAt] || "").trim(), ...(yearAt >= 0 && row[yearAt] ? { year: String(row[yearAt]).trim() } : {}), ...(status ? { status } : {}), ...(ratingAt >= 0 && Number(row[ratingAt]) > 0 ? { rating: Number(row[ratingAt]) } : {}), ...(sourceAt >= 0 && sourceIdAt >= 0 && String(row[sourceAt] || "").trim() && String(row[sourceAt]).trim() !== "manual" && String(row[sourceIdAt] || "").trim() ? { metadataSource: String(row[sourceAt]).trim(), providerId: String(row[sourceIdAt]).trim() } : {}) };
    }).filter(item => item.title) };
  }
  // A restored game keeps what it was saved with; only a game with no saved details gets fetched again.
  const hasSavedMetadata = item => Boolean(item?.cachedDetails || item?.detailsStore || item?.metadataFetchedAt || item?.fullDetailsAt || item?.facts?.fetchedAt || item?.mixSources?.length || item?.facts?.sources?.length);
  // Games already in the library keep their data, but blanks (rating, favourite, progress, sources…) are filled from the backup.
  const RESTORE_FILL_FIELDS = ["rating", "ratingExact", "favorite", "progress", "goal", "completionTarget", "completionTargetHours", "metadataSource", "providerId", "originKeys", "originYear", "mixSources", "mixSourceKeys", "facts", "cachedDetails", "url", "description", "image", "backdrop", "year", "localThumbnailData", "localPortraitData", "localLandscapeData"];
  const isRestoreValueEmpty = value => value == null || value === "" || value === 0 || value === false || (Array.isArray(value) && !value.length) || (typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length);
  function restorePatch(existing, backup) {
    const patch = {};
    for (const field of RESTORE_FILL_FIELDS) if (isRestoreValueEmpty(existing[field]) && !isRestoreValueEmpty(backup[field])) patch[field] = backup[field];
    return Object.keys(patch).length ? patch : null;
  }
  // Backups may be gzip-compressed (.json.gz): detect by name or magic bytes and inflate with the built-in stream.
  async function readBackupText(file) {
    // Decide by content, not by name: a plain JSON file called .gz, or a gzip file called .json, both open.
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (!file.size) throw new Error("This backup file is empty.");
    if (!(head[0] === 0x1f && head[1] === 0x8b)) return file.text();
    if (typeof DecompressionStream !== "function") throw new Error("This device cannot open compressed backups.");
    try { return await new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
    catch (_) { throw new Error("This compressed backup is damaged or incomplete, so it could not be read."); }
  }
  async function importList(file) {
    if (!file) return;
    importNotify("startExportNotification", { total: 100, done: 0, message: "Reading backup", filename: file.name || "backup" });
    importState = { phase: "reading", fileName: file.name || "Library backup", fileSize: Number(file.size) || 0, incoming: [], fresh: [], skipped: 0, completed: 0, synced: 0, failed: 0, error: "" };
    goto("import-preview");
    try {
      const fileHead = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      const encryptedTransfer = window.SplitAppTransferCrypto?.isEncryptedHeader(fileHead) || /\.sqx$/i.test(file.name || "");
      const transferPassword = encryptedTransfer ? await appPrompt("Enter the password for this encrypted transfer file.", { title: "Unlock transfer", confirmLabel: "Open transfer" }) : "";
      if (encryptedTransfer && transferPassword == null) throw new Error("Import cancelled.");
      // Big JSON backups are read one title at a time from the stream instead of as one giant string; any problem falls back to the whole-file path.
      let streamed = null;
      if ((encryptedTransfer || (/\.(json|gz)$/i.test(file.name || "") && file.size > 2 * 1024 * 1024)) && window.SplitAppBackupStream) {
        try { streamed = await window.SplitAppBackupStream.parseFile(file, { password: transferPassword, onBytes: (done, total) => { const pct = total ? Math.min(100, Math.round(done / total * 100)) : 0; const bar = $("#import-read-bar"), label = $("#import-read-percent"); if (bar) bar.style.width = `${pct}%`; if (label) label.textContent = `${pct}%`; setTransfer("import", pct, "Reading backup"); if (Date.now() - importNotifyAt > 600) { importNotifyAt = Date.now(); importNotify("updateExportNotification", { total: 100, done: pct, message: "Reading backup", filename: file.name || "backup" }); } } }); } catch (error) { if (encryptedTransfer) throw error; streamed = null; }
      }
      const text = streamed ? "" : await readBackupText(file);
      const asList = !streamed && (/\.(txt|csv)$/i.test(file.name || "") || !/^\s*[\[{]/.test(text));
      const data = asList ? parseNamesList(text, /\.csv$/i.test(file.name || "")) : (streamed || JSON.parse(text)); const incoming = Array.isArray(data) ? data : data.items;
      if (!Array.isArray(data) && data.app && data.app !== config.name) throw new Error(`This transfer belongs to ${data.app}, not ${config.name}.`);
      if (!Array.isArray(incoming)) throw new Error("No item list found in this file.");
      const now = Date.now();
      const idMap = new Map();
      const stamp = value => { const n = Number(value) || Date.parse(value) || 0; return n > 0 && n <= now ? n : now; };
      const restoreReady = await window.SplitAppRustDataCore?.sanitizeTransferRecords?.(incoming) || incoming;
      const normalized = restoreReady.filter(item => item && String(item.title || "").trim()).map(item => {
        const id = crypto.randomUUID();
        if (item.id != null) idMap.set(String(item.id), id);
        // Keep the backup's own dates so Timeline and Activity show when things really happened.
        const catKey = config.categories.some(cat => cat.key === item.category) ? item.category : config.categories[0].key;
        const ref = item.backupRef && typeof item.backupRef === "object" ? item.backupRef : null;
        const linked = ref && !item.metadataSource && ref.source && ref.source !== "manual" && ref.providerId ? { metadataSource: ref.source, providerId: ref.providerId } : {};
        const restoredItem = restoreTransferImages(item);
        const { backupRef: _ref, ...plain } = restoredItem;
        if (Object.keys(item.transferImages || {}).length) plain._transferImagesPending = item.transferImages;
        return { ...plain, ...linked, id, category: catKey, status: item.status || prefs.defaultStatus || defaultStatus(catKey), createdAt: stamp(item.createdAt), updatedAt: stamp(item.updatedAt) };
      });
      // A title already in the library with the same source + source id is the same title, whatever its spelling.
      const providerKey = item => item?.metadataSource && item?.providerId ? `p:${item.metadataSource}:${item.category || ""}:${item.providerId}` : "";
      const known = new Set(items.flatMap(item => [importIdentity(item), providerKey(item)].filter(Boolean)));
      const seen = new Set();
      const fresh = normalized.filter(item => {
        const identity = importIdentity(item), linked = providerKey(item);
        if (known.has(identity) || (linked && known.has(linked)) || seen.has(identity) || (linked && seen.has(linked))) return false;
        seen.add(identity); if (linked) seen.add(linked);
        return true;
      });
      // Near-duplicates (edition names, one side missing a year) are held back for the user to confirm.
      const split = splitSimilarImports(fresh);
      fresh.length = 0; fresh.push(...split.kept);
      const freshIdentity = new Set(fresh.map(item => item.id));
      const byIdentity = new Map(items.flatMap(item => [[importIdentity(item), item], ...(providerKey(item) ? [[providerKey(item), item]] : [])]));
      const patches = [];
      const existingFor = item => byIdentity.get(providerKey(item)) || byIdentity.get(importIdentity(item)) || null;
      const matched = normalized.map(item => existingFor(item));
      const patchIndexes = matched.map((existing, index) => existing && !freshIdentity.has(normalized[index].id) ? index : -1).filter(index => index >= 0);
      const patchPosition = new Map(patchIndexes.map((index, at) => [index, at]));
      const nativePatchPlans = await window.SplitAppRustDataCore?.planTransferPatches?.(patchIndexes.map(index => ({ existing: matched[index], incoming: normalized[index] })), ["metadataSource", "providerId", "originKeys", "originYear", "mixSources", "mixSourceKeys", "facts", "cachedDetails", "url", "description", "image", "backdrop", "year"]);
      normalized.forEach((item, index) => {
        const existing = matched[index];
        const patchAt = patchPosition.get(index) ?? -1;
        const patch = existing && !freshIdentity.has(item.id) ? (Array.isArray(nativePatchPlans) ? nativePatchPlans[patchAt] || {} : restorePatch(existing, item) || {}) : null;
        if (patch) for (const field of ["rating", "ratingExact", "favorite", "progress", "goal", "completionTarget", "completionTargetHours", "localThumbnailData", "localPortraitData", "localLandscapeData"]) if (isRestoreValueEmpty(existing[field]) && !isRestoreValueEmpty(item[field])) patch[field] = item[field];
        if (patch && item._transferImagesPending && !existing.localImageData?.image && !existing.localThumbnailData) {
          const image = item._transferImagesPending.image;
          if (image) { patch.localThumbnailData = patch.localPortraitData = image; patch.image = patch.image || image; }
        }
        if (patch && Object.keys(patch).length) patches.push({ id: existing.id, patch, transferImages: item._transferImagesPending || null });
        else if (existing && item._transferImagesPending) patches.push({ id: existing.id, patch: {}, transferImages: item._transferImagesPending });
      });
      // Timeline/Activity read from history: use the backup's history (re-pointed at the new ids), or build it from statuses.
      const freshIds = new Set(fresh.map(item => item.id));
      const fileHistory = Array.isArray(data.history) ? data.history : [];
      let importedHistory = fileHistory.filter(entry => entry && idMap.has(String(entry.itemId)) && freshIds.has(idMap.get(String(entry.itemId)))).map(entry => ({ ...entry, itemId: idMap.get(String(entry.itemId)) }));
      if (!importedHistory.length) importedHistory = fresh.filter(item => ["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(item.status)).map(item => ({ itemId: item.id, title: item.title, action: item.status, status: item.status, at: item.updatedAt }));
      importState = { ...importState, phase: "preview", incoming: normalized, fresh, similar: split.similar, patches, importedHistory, preferences: data.preferences && typeof data.preferences === "object" ? data.preferences : null, profileImages: data.profileImages && typeof data.profileImages === "object" ? data.profileImages : null, skipped: normalized.length - fresh.length - split.similar.length };
      if (!(prefs.restorePreview === false && fresh.length)) setTransfer("import", 100, "Ready to review");
      if (!(prefs.restorePreview === false && fresh.length)) importNotify("finishExportNotification", { success: true, message: `Backup read: ${fresh.length} new ${fresh.length === 1 ? "game" : "games"}. Tap to review and restore.` });
      render();
      if (prefs.restorePreview === false && fresh.length) continueImport().catch(error => { if (importState) { importState.phase = "restore-error"; importState.error = error.message || "Could not finish the restore."; render(); } });
    } catch (error) {
      importState = { ...importState, phase: "error", error: error.message || "Could not import this file." }; setTransfer(null);
      importNotify("finishExportNotification", { success: false, message: error.message || "Could not import this file." });
      render();
    }
  }
  // Floating progress button for a running import/export (like the sync button): reopens the import page, or shows export progress, so a
  // mistaken Back never loses track of a transfer that is still running.
  let transferJob = null;
  function setTransfer(kind, percent = 0, label = "") { transferJob = kind ? { kind, percent: Math.max(0, Math.min(100, Math.round(percent))), label } : null; paintTransferFab(); }
  function paintTransferFab() {
    let node = $("#transfer-fab");
    const show = Boolean(transferJob) && !(transferJob?.kind === "import" && page === "import-preview") && page !== "add";
    if (!node && transferJob) {
      node = document.createElement("button"); node.id = "transfer-fab"; node.type = "button"; node.className = "sync-fab transfer-fab"; node.innerHTML = '<span class="sync-fab-pie"><b></b></span>';
      node.addEventListener("click", openTransferStatus); document.body.appendChild(node);
    }
    if (!node) return;
    node.hidden = !show;
    if (transferJob) {
      node.style.setProperty("--p", transferJob.percent + "%"); node.querySelector("b").textContent = transferJob.percent + "%";
      node.setAttribute("aria-label", `${transferJob.kind === "import" ? "Import" : "Export"} ${transferJob.percent}%. ${transferJob.label}. Open details.`);
      const bar = $("#transfer-dialog-bar"); if (bar) bar.style.width = transferJob.percent + "%";
      const text = $("#transfer-dialog-text"); if (text) text.textContent = `${transferJob.label} · ${transferJob.percent}%`;
    }
  }
  function openTransferStatus() {
    if (!transferJob) return;
    if (transferJob.kind === "import") { goto("import-preview"); return; }
    let dialog = $("#transfer-dialog"); if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "transfer-dialog"; dialog.className = "choice-dialog"; document.body.appendChild(dialog); }
    dialog.innerHTML = '<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">EXPORT</p><h2>Creating your backup</h2></div><button class="choice-dialog-close" type="button" data-transfer-close aria-label="Close">×</button></header><div class="ios-sheet-body"><div class="import-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"><span id="transfer-dialog-bar" style="width:' + transferJob.percent + '%"></span></div><p class="app-info" id="transfer-dialog-text"></p><p class="app-info">Keep SavePoint open until the export finishes. You can close this and keep using the app.</p></div>';
    dialog.onclick = event => { if (event.target === dialog || event.target.closest("[data-transfer-close]")) closePopup(dialog); };
    showPopup(dialog); paintTransferFab();
  }
  // Trailer player: native <video> for mp4/webm, bundled hls.js for Steam's HLS streams (the Android WebView cannot play them natively).
  let hlsLoader = null;
  function loadHlsLibrary() {
    if (window.Hls) return Promise.resolve(window.Hls);
    return hlsLoader || (hlsLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script"); script.src = "vendor/hls.min.js";
      script.onload = () => window.Hls ? resolve(window.Hls) : reject(new Error("hls")); script.onerror = () => reject(new Error("hls load")); document.head.appendChild(script);
    }).catch(error => { hlsLoader = null; throw error; }));
  }
  async function playTrailer(card) {
    if (!card || card.dataset.playing === "1") return;
    const src = card.dataset.videoSrc, type = card.dataset.videoType || "", stage = card.querySelector("[data-video-play]");
    const fail = () => { card.classList.add("is-failed"); const link = card.querySelector(".detail-video-fallback"); if (link) link.hidden = false; };
    if (!navigator.onLine) { toast("You're offline. The trailer link is saved with this game."); fail(); return; }
    card.dataset.playing = "1";
    const video = document.createElement("video"); video.controls = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.autoplay = true;
    const poster = stage?.querySelector("img")?.getAttribute("src"); if (poster) video.poster = poster;
    video.addEventListener("error", () => { card.dataset.playing = ""; fail(); }, { once: true });
    stage?.replaceWith(video);
    try {
      if (/mpegurl/i.test(type)) {
        const Hls = await loadHlsLibrary();
        if (Hls.isSupported()) {
          // Capacitor's HTTP layer drops response.url, so relative playlist entries would resolve against https://localhost/: restore the real URL.
          const BaseLoader = Hls.DefaultConfig.loader;
          class UrlKeepingLoader extends BaseLoader { load(context, config, callbacks) { const ok = callbacks.onSuccess; super.load(context, config, { ...callbacks, onSuccess: (response, stats, ctx, details) => { if (response) response.url = context.url; ok(response, stats, ctx, details); } }); } }
          const hls = new Hls({ enableWorker: false, loader: UrlKeepingLoader }); card._hls = hls;
          hls.on(Hls.Events.ERROR, (_, data) => { if (data?.fatal) { card.dataset.error = `${data.type}:${data.details}`; hls.destroy(); card.dataset.playing = ""; fail(); } });
          hls.loadSource(src); hls.attachMedia(video);
        } else video.src = src;
      } else video.src = src;
      await video.play().catch(() => {});
    } catch (_) { card.dataset.playing = ""; fail(); }
  }
  // Android notification for imports (same channel as exports, import wording). Silently does nothing off-device or without permission.
  let importNotifyAt = 0, importNotifyAsked = false;
  async function importNotify(method, data = {}) {
    const plugin = window.Capacitor?.Plugins?.ShareIntent; if (!plugin?.[method]) return;
    try {
      if (!importNotifyAsked && method === "startExportNotification") { importNotifyAsked = true; await plugin.requestExportNotificationPermission?.(); }
      await plugin[method]({ id: "import", kind: "import", filename: data.filename || "backup", ...data });
    } catch (_) {}
  }
  function updateImportProgress(message = "") {
    if (!importState) return;
    const counter = $("#import-progress-count"), label = $("#import-progress-label"), bar = $("#import-progress-bar"), synced = $("#import-progress-synced");
    const total = importState.total || 0, completed = importState.completed || 0;
    const percent = total ? Math.min(100, Math.round(completed / total * 100)) : importState.phase === "complete" ? 100 : 0;
    if (importState.phase !== "preview") setTransfer("import", percent, message || "Restoring games");
    if (counter) counter.textContent = `${Math.min(completed, total)} / ${total}`;
    const percentLabel = $("#import-progress-percent"); if (percentLabel) percentLabel.textContent = `${percent}%`;
    if (label) label.textContent = message || `Checking ${importState.currentTitle || "next game"}…`;
    if (synced) synced.textContent = `${importState.synced || 0} updated · ${importState.failed || 0} unavailable`;
    if (bar) bar.style.width = `${total ? Math.min(100, completed / total * 100) : importState.phase === "complete" ? 100 : 0}%`;
    if (Date.now() - importNotifyAt > 600) { importNotifyAt = Date.now(); importNotify("updateExportNotification", { total: 100, done: percent, message: message || "Restoring games", filename: importState.fileName || "backup" }); }
    const progress = $(".import-progress-track");
    if (progress) {
      progress.setAttribute("aria-valuemax", String(total));
      progress.setAttribute("aria-valuenow", String(Math.min(completed, total)));
      progress.setAttribute("aria-valuetext", `${percent}%`);
    }
  }
  async function continueImport() {
    if (!importState || importState.phase !== "preview") return;
    const keptSimilar = (importState.similar || []).filter(row => row.keep).map(row => row.item);
    const fresh = [...importState.fresh, ...keptSimilar];
    backupBeforeBulk();
    importState = { ...importState, phase: "saving", total: fresh.length, completed: 0, synced: 0, failed: 0, currentTitle: "" };
    render();
    await new Promise(resolve => requestAnimationFrame(resolve));
    items = [...fresh, ...items];
    history = [...(importState.importedHistory || []), ...history].sort((a, b) => (Number(b.at) || Date.parse(b.at) || 0) - (Number(a.at) || Date.parse(a.at) || 0));
    if (importState.preferences) { const incoming = withLocalStatuses(importState.preferences); Object.assign(prefs, window.SplitAppBackend?.keepSecrets?.(incoming, prefs) ?? incoming); syncStatusOptions(); }
    refreshSourceRegistry(); applyPreferences();
    for (const [field, key] of [["avatar", "savepoint_profile_avatar"], ["cover", "savepoint_profile_cover"]]) {
      if (/^data:image\//i.test(String(importState.profileImages?.[field] || ""))) { try { localStorage.setItem(key, importState.profileImages[field]); } catch (_) {} }
    }
    const patchedIds = [];
    const transferImagesById = new Map(fresh.filter(item => item._transferImagesPending).map(item => [String(item.id), item._transferImagesPending]));
    for (const { id, patch, transferImages } of importState.patches || []) {
      const existing = itemById(id); if (!existing) continue;
      Object.assign(existing, patch, { updatedAt: Object.keys(patch).length ? Date.now() : existing.updatedAt }); patchedIds.push(id);
      if (transferImages) transferImagesById.set(String(id), transferImages);
    }
    fresh.forEach(item => { delete item._transferImagesPending; });
    const importTotal = fresh.length;
    const reportImport = (fraction, message) => {
      if (!importState) return;
      importState.completed = Math.min(importTotal, Math.round(importTotal * Math.max(0, Math.min(1, fraction))));
      updateImportProgress(message);
    };
    const imageJobs = [...fresh, ...patchedIds.map(itemById).filter(Boolean)].filter(item => transferImagesById.get(String(item.id)));
    const saveShare = imageJobs.length ? 0.5 : 1;
    reportImport(0.02, "Saving imported games…");
    await new Promise(resolve => requestAnimationFrame(resolve));
    await persist({ ids: [...fresh.map(item => item.id), ...patchedIds] });
    reportImport(saveShare, imageJobs.length ? "Saving covers and screenshots…" : "Saving imported games…");
    let imageDone = 0;
    await mapPool(imageJobs, Number(navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 2 ? 2 : 3, async item => {
      await cacheImportedTransferImages({ ...item, transferImages: transferImagesById.get(String(item.id)) });
      imageDone += 1;
      reportImport(saveShare + (1 - saveShare) * imageDone / imageJobs.length, `Saving covers and screenshots… ${imageDone}/${imageJobs.length}`);
    });
    const count = fresh.length;
    const updated = (importState.patches || []).length;
    importState = { ...importState, phase: "complete", completed: count, total: count };
    importNotify("finishExportNotification", { success: true, message: `Imported ${count} ${count === 1 ? "game" : "games"}.` });
    render();
    await new Promise(resolve => setTimeout(resolve, 600));
    importState = null; setTransfer(null);
    goto("dashboard");
    const started = startSyncJob(fresh.filter(item => !hasSavedMetadata(item)));
    if (fresh.length) logChange("imported", `Imported ${fresh.length} ${fresh.length === 1 ? "game" : "games"}: ${titlesOf(fresh)}`, []);
    const undoImport = () => {
      logChange("removed", `Undo import of ${fresh.length} games`, fresh.map(item => item.id));
      const ids = new Set(fresh.map(item => String(item.id)));
      items = items.filter(item => !ids.has(String(item.id))); history = history.filter(entry => !ids.has(String(entry.itemId)));
      if (syncJob) { syncJob.queue = syncJob.queue.filter(item => !ids.has(String(item.id))); syncJob.entries = syncJob.entries.filter(entry => !ids.has(String(entry.id))); rebuildSyncIndex(syncJob); }
      persist({ removed: [...ids] }); render(); toast("Import undone.");
    };
    if (count) toastUndo(started ? `Added ${count} ${count === 1 ? "game" : "games"}. Syncing in the background.` : `Added ${count} ${count === 1 ? "game" : "games"}.`, undoImport, 10000);
    else if (updated) toast(`Restored data for ${updated} existing ${updated === 1 ? "game" : "games"}.`);
    else toast("This library already has these games; nothing changed.");
  }
  // ---- Background metadata sync -------------------------------------------
  let syncJob = null, syncHideTimer = 0, syncPersistCount = 0, syncShown = 60, reviewShown = 15, syncBackHref = "#library";
  const SYNC_JOB_KEY = `${storageKey}_metadata_sync_job`;
  let syncJobSaveTimer = 0, syncJobRestored = false;
  function persistSyncJob() {
    clearTimeout(syncJobSaveTimer);
    const save = () => {
      try {
        if (!syncJob) { localStorage.removeItem(SYNC_JOB_KEY); return; }
        localStorage.setItem(SYNC_JOB_KEY, JSON.stringify({
          version: 1, paused: Boolean(syncJob.paused), finished: Boolean(syncJob.finished), retrying: Boolean(syncJob.retrying),
          updatedAt: Date.now(), entries: syncJob.entries.slice(-3000).map(({ id, title, status, error, retried, transient }) => ({ id, title, status, error, retried, transient }))
        }));
      } catch (error) { recordLog("warning", `Could not save metadata sync progress: ${error?.message || error}`); }
    };
    // Persist each completion/failure immediately; retain a short debounce for
    // frequent queue/UI changes while work is active.
    const terminal = Boolean(syncJob?.finished) || Boolean(syncJob?.entries?.length) && syncJob.entries.every(entry => ["done", "failed"].includes(entry.status));
    if (terminal) { syncJobSaveTimer = 0; save(); }
    else syncJobSaveTimer = setTimeout(save, 250);
  }
  function restoreSyncJob() {
    if (syncJobRestored) return;
    syncJobRestored = true;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(SYNC_JOB_KEY) || "null"); } catch (_) { saved = null; }
    if (!saved || saved.version !== 1 || !Array.isArray(saved.entries) || !saved.entries.length) return;
    const entries = saved.entries.filter(row => itemById(String(row?.id))).map(row => ({
      id: String(row.id), title: String(itemById(String(row.id))?.title || row.title || "Game"),
      status: ["queued", "syncing", "done", "failed"].includes(row.status) ? row.status : "queued",
      error: String(row.error || "").slice(0, 500), retried: Boolean(row.retried), transient: row.transient
    }));
    if (!entries.length) { try { localStorage.removeItem(SYNC_JOB_KEY); } catch (_) {} return; }
    const finished = Boolean(saved.finished);
    const unfinished = entries.some(row => row.status === "queued" || row.status === "syncing");
    if (!finished && unfinished) entries.forEach(row => { if (row.status === "syncing") { row.status = "queued"; row.error ||= "Sync resumed after an interruption."; } });
    syncJob = { finished: finished || !unfinished, paused: !finished && unfinished, waiters: [], dirty: [], queue: [], entries, restoredPending: !finished && unfinished };
    syncJob.queue = entries.filter(row => row.status === "queued").map(row => itemById(row.id)).filter(Boolean);
    rebuildSyncIndex(syncJob);
    syncPersistCount = 0;
    updateSyncUI();
  }
  const syncNotifier = () => window.Capacitor?.Plugins?.SyncNotification;
  function rebuildSyncIndex(job) {
    job.entryById = new Map(); job.counts = { queued: 0, syncing: 0, done: 0, failed: 0 };
    for (const entry of job.entries) { job.entryById.set(String(entry.id), entry); if (job.counts[entry.status] != null) job.counts[entry.status]++; }
  }
  function setSyncStatus(job, entry, status) {
    if (!job || !entry || entry.status === status) return;
    if (job.counts?.[entry.status] != null) job.counts[entry.status] = Math.max(0, job.counts[entry.status] - 1);
    entry.status = status;
    if (job.counts?.[status] != null) job.counts[status]++;
  }
  function syncCounts() {
    const job = syncJob, counts = job?.counts || { queued: 0, syncing: 0, done: 0, failed: 0 };
    const total = job?.entries.length || 0, done = counts.done, failed = counts.failed, completed = done + failed;
    return { total, done, failed, completed, syncing: counts.syncing, percent: total ? Math.round(completed / total * 100) : 0 };
  }
  function startSyncJob(list) {
    const sources = window.SplitAppSources?.available("game", prefs) || [];
    const canSync = prefs.metadataMode !== "offline" && navigator.onLine && sources.length > 0 && Boolean(window.SplitAppMix?.load);
    const games = list.filter(item => item.category === "game");
    if (!canSync || !games.length) return false;
    if (syncJob && !syncJob.finished) {
      // A list left over from an interrupted session is paused; adding to it must still fetch.
      if (syncJob.paused && syncJob.restoredPending) setSyncPaused(false, { quiet: true });
      // A game already in the list is re-queued (never listed twice); one being fetched right now is fetched again when it finishes, so a Fix match is not lost.
      for (const game of games) {
        const existing = syncJob.entryById.get(String(game.id));
        if (!existing) { const entry = { id: game.id, title: game.title, status: "queued", error: "" }; syncJob.entries.push(entry); syncJob.entryById.set(String(game.id), entry); syncJob.counts.queued++; syncJob.queue.push(game); }
        else if (existing.status === "syncing") existing.requeue = true;
        else if (existing.status !== "queued") { setSyncStatus(syncJob, existing, "queued"); existing.error = ""; existing.retried = false; syncJob.queue.push(game); }
        else if (!syncJob.queue.some(queued => queued.id === game.id)) syncJob.queue.push(game);
      }
      updateSyncUI();
      return true;
    }
    clearTimeout(syncHideTimer);
    syncJob = { finished: false, paused: false, waiters: [], dirty: [], queue: [...games], entries: games.map(i => ({ id: i.id, title: i.title, status: "queued", error: "" })), restoredPending: false };
    rebuildSyncIndex(syncJob);
    syncPersistCount = 0;
    syncNotifier()?.requestPermission?.().catch(() => {});
    if (!syncActionListener && syncNotifier()?.addListener) {
      // Notification "Pause"/"Resume" button.
      syncActionListener = syncNotifier().addListener("action", event => setSyncPaused(event?.action === "pause"));
    }
    updateSyncUI();
    runSyncJob(syncJob);
    return true;
  }
  // How many lookups may run at once. Scales with cores and memory, backs off on slow or
  // metered networks and when the tab is hidden, and never exceeds the user's setting.
  function syncConcurrency() {
    const cores = Number(navigator.hardwareConcurrency) || 4, memory = Number(navigator.deviceMemory) || 4;
    const connection = navigator.connection || {};
    let limit = Math.round(cores / 2);
    if (memory <= 2) limit = Math.min(limit, 1); else if (memory <= 4) limit = Math.min(limit, 2);
    if (connection.saveData || /^(slow-2g|2g)$/.test(connection.effectiveType || "")) limit = 1;
    else if (connection.effectiveType === "3g") limit = Math.min(limit, 2);
    if (document.hidden) limit = Math.min(limit, 2);
    return Math.max(1, Math.min(limit, Number(prefs.metadataWorkers) || 5, 8));
  }
  // Background work waits for an idle moment and for pending taps/scrolls, so it never
  // competes with what the user is doing.
  function yieldToUser() {
    return new Promise(resolve => {
      const go = () => {
        if (navigator.scheduling?.isInputPending?.()) { setTimeout(go, 40); return; }
        if (window.scheduler?.postTask) window.scheduler.postTask(resolve, { priority: "background" }).catch(resolve);
        else if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 1500 });
        else setTimeout(resolve, 0);
      };
      go();
    });
  }
  // One pass over the queue. Returns when no worker has anything left to do.
  async function runSyncPass(job) {
    // Extra workers are parked while the adaptive limit is lower than their number.
    const workers = Array.from({ length: 8 }, async (_, index) => {
      while (!job.cancelled) {
        // A worker is parked only while the allowed slots are busy. Parking by index alone deadlocked: games added
        // moments after the active workers finished were left "Waiting" because only parked workers were still alive.
        const slotsFull = () => job.counts.syncing >= syncConcurrency();
        while (job.paused || (index >= syncConcurrency() && slotsFull())) {
          if (job.cancelled || (!job.queue.length && !job.counts.syncing)) return;
          if (job.paused) await new Promise(resolve => job.waiters.push(resolve));
          else await new Promise(resolve => setTimeout(resolve, 1500));
          if (index > 0 && !job.queue.length) return;
        }
        if (!job.queue.length) break;
        await yieldToUser();
        if (job.cancelled) return;
        if (!job.queue.length || job.paused) continue;
        const item = job.queue.shift();
        const entry = job.entryById.get(String(item.id));
        if (!entry) continue;
        // Settings → Metadata Sync → Pause between games: game starts are spaced out one after another (not all waiting the same time in parallel).
        { const gap = Number(prefs.syncRequestDelay) || 0; if (gap > 0) { const startAt = Math.max(Date.now(), job.nextStart || 0); job.nextStart = startAt + gap; if (startAt > Date.now()) await new Promise(resolve => setTimeout(resolve, startAt - Date.now())); } }
        setSyncStatus(job, entry, "syncing"); updateSyncUI();
        try {
          const current = itemById(item.id) || item;
          const loaded = await enrichLibraryEntryWithMix(current, { ...current, source: current.metadataSource }, "Background sync", { persist: false, loadImages: false, quiet: true, background: true });
          if (job.cancelled) return;
          setSyncStatus(job, entry, loaded ? "done" : "failed");
          if (!loaded) { const latest = itemById(item.id); entry.error = latest?.mixError || "No metadata found"; entry.transient = latest ? latest.mixTransient !== false : true; }
        } catch (error) { if (job.cancelled) return; setSyncStatus(job, entry, "failed"); entry.error = error?.message || "Request failed"; }
        mixEnrichmentByItem.delete(String(item.id));
        if (entry.requeue) { entry.requeue = false; setSyncStatus(job, entry, "queued"); entry.error = ""; job.queue.push(itemById(item.id) || item); }
        // Paused with nothing left to fetch: finish instead of waiting for a resume.
        if (job.paused && !job.queue.length && !job.counts.syncing && !job.counts.queued) { job.paused = false; const waiters = job.waiters; job.waiters = []; waiters.forEach(resolve => resolve()); }
        job.dirty.push(item.id);
        if (++syncPersistCount % 10 === 0) persist({ ids: job.dirty.splice(0) });
        updateSyncUI();
      }
    });
    await Promise.all(workers);
  }
  async function runSyncJob(job) {
    await runSyncPass(job);
    if (job.cancelled) return;
    // Failures are usually a timeout or a rate limit that clears a moment later (they "fixed themselves on retry"), so every failed game
    // gets one automatic second pass with a short cool-down before it is reported as failed.
    const again = job.entries.filter(entry => entry.status === "failed" && entry.transient !== false && !entry.retried);
    if (again.length && !job.cancelled && prefs.syncAutoRetry !== false) {
      const games = again.map(entry => itemById(entry.id)).filter(Boolean);
      again.forEach(entry => { entry.retried = true; setSyncStatus(job, entry, "queued"); entry.error = ""; });
      games.forEach(game => delete game.mixFailedAt);
      job.queue.push(...games); job.retrying = true; updateSyncUI();
      await new Promise(resolve => setTimeout(resolve, Math.max(1, Number(prefs.syncRetryDelay) || 3) * 1000 + 1000));
      if (job.cancelled) return;
      job.retrying = false;
      await runSyncPass(job);
    }
    if (job.cancelled) return;
    job.finished = true;
    job.restoredPending = false;
    await persist({ ids: job.dirty.splice(0) });
    persistSyncJob();
    updateSyncUI();
    const c = syncCounts();
    toast(c.failed ? `Sync finished · ${c.done} updated, ${c.failed} failed.` : `Metadata sync finished · ${c.done} updated.`);
    // A finished sync stops floating over the app after a while (failures stay listed on the Sync page).
    setTimeout(() => { if (syncJob === job) { job.fabHidden = true; updateSyncUI(); } }, 12000);
    if (!c.failed) syncHideTimer = setTimeout(() => { if (syncJob === job) { syncJob = null; updateSyncUI(); if (page === "sync") render(); } }, 6000);
  }
  let syncActionListener = null;
  function setSyncPaused(paused, { quiet = false } = {}) {
    if (!syncJob || syncJob.finished || syncJob.paused === paused) return;
    const resumeRestored = !paused && syncJob.restoredPending;
    syncJob.paused = paused;
    if (!paused) { const waiters = syncJob.waiters; syncJob.waiters = []; waiters.forEach(resolve => resolve()); }
    updateSyncUI();
    if (page === "sync") render();
    if (resumeRestored) { syncJob.restoredPending = false; runSyncJob(syncJob); }
    if (!quiet) toast(paused ? "Sync paused." : "Sync resumed.");
  }
  // Drop finished rows of one status ("done" = updated, "failed") from the list without touching games that are still queued or syncing.
  function clearSyncEntries(status) {
    if (!syncJob) return;
    syncJob.entries = syncJob.entries.filter(entry => entry.status !== status);
    if (!syncJob.entries.length) { clearSyncJob(); return; }
    rebuildSyncIndex(syncJob);
    if (!syncJob.entries.some(entry => entry.status === "queued" || entry.status === "syncing")) syncJob.finished = true;
    syncPersistCount = 0;
    updateSyncUI(); render();
  }
  function clearSyncJob() {
    if (syncJob) {
      const job = syncJob; job.cancelled = true; job.queue.length = 0;
      const waiters = job.waiters || []; job.waiters = []; waiters.forEach(resolve => resolve());
    }
    clearTimeout(syncHideTimer); syncHideTimer = 0;
    clearTimeout(syncJobSaveTimer); syncJobSaveTimer = 0;
    syncJob = null;
    try { localStorage.removeItem(SYNC_JOB_KEY); } catch (_) {}
    updateSyncUI(); render();
  }
  // Settings → Metadata Sync buttons: choose exactly which games a sync run covers.
  function runSyncAction(key) {
    if (key === "syncRunPrices") { syncAllPrices(); return true; }
    const games = items.filter(item => item.category === "game");
    const enabled = enabledGameSourceKeys();
    const pick = {
      syncRunNeeded: () => games.filter(item => needsMixSync(item, enabled)),
      syncRunMissing: () => games.filter(item => !hasSavedMetadata(item)),
      syncRunFailed: () => games.filter(item => item.mixFailedAt),
      syncRunAll: () => games
    }[key]; if (!pick) return false;
    const list = pick().filter(item => { const entry = syncJob?.entryById.get(String(item.id)); return !(syncJob && !syncJob.finished && entry && (entry.status === "queued" || entry.status === "syncing")); });
    if (!list.length) { toast("No games match. Nothing to sync."); return true; }
    if (key === "syncRunAll" || key === "syncRunFailed") list.forEach(item => { delete item.mixNoMatch; delete item.mixFailedAt; });
    if (!startSyncJob(list)) { toast(prefs.metadataMode === "offline" || !navigator.onLine ? "Go online to sync metadata." : "No metadata sources are enabled."); return true; }
    toast(`Syncing ${list.length} ${list.length === 1 ? "game" : "games"}.`); goto("sync");
    return true;
  }
  function retrySyncFailures() {
    if (!syncJob || !syncJob.finished) return;
    const failed = syncJob.entries.filter(x => x.status === "failed");
    const games = failed.map(x => itemById(x.id)).filter(Boolean);
    if (!games.length) return;
    failed.forEach(x => { setSyncStatus(syncJob, x, "queued"); x.error = ""; x.retried = true; });
    games.forEach(game => delete game.mixNoMatch); // a manual retry also re-searches sources that said "no match
    syncJob.finished = false; syncJob.queue = games; syncPersistCount = 0;
    runSyncJob(syncJob); render();
  }
  // Paint at most once per frame, and talk to the native notification at most once a second
  // (every bridge call costs a JS->Java hop), except when the state itself changes.
  let syncPaintQueued = false, lastNotify = 0, lastNotifyState = "";
  function updateSyncUI() {
    persistSyncJob();
    if (syncPaintQueued) return;
    syncPaintQueued = true;
    requestAnimationFrame(() => { syncPaintQueued = false; paintSyncUI(); });
  }
  function paintSyncUI() {
    let fab = $("#sync-fab");
    const c = syncCounts();
    const show = Boolean(syncJob) && !syncJob.fabHidden && page !== "sync" && page !== "add"; // never cover the add/edit form
    if (!fab && syncJob) {
      fab = document.createElement("a"); fab.id = "sync-fab"; fab.className = "sync-fab"; fab.href = "#sync"; fab.setAttribute("aria-live", "polite"); fab.setAttribute("aria-atomic", "true");
      fab.innerHTML = '<span class="sync-fab-pie"><b></b></span>';
      document.body.appendChild(fab);
    }
    if (fab) {
      fab.hidden = !show;
      fab.style.setProperty("--p", c.percent + "%");
      fab.classList.toggle("is-done", Boolean(syncJob?.finished));
      fab.classList.toggle("is-paused", Boolean(syncJob?.paused));
      fab.classList.toggle("has-failed", c.failed > 0);
      fab.querySelector("b").textContent = syncJob?.finished && !c.failed ? "✓" : syncJob?.paused ? "❚❚" : c.percent + "%";
      fab.setAttribute("aria-label", `Metadata sync ${c.percent}% — ${c.completed} of ${c.total} done. Open details.`);
    }
    if (page === "sync") livePatchSyncPage(c);
    const n = syncNotifier();
    const stateKey = syncJob ? `${syncJob.finished}|${syncJob.paused}` : "none";
    if (n && syncJob && stateKey === lastNotifyState && Date.now() - lastNotify < 1000) return;
    lastNotifyState = stateKey; lastNotify = Date.now();
    if (n && syncJob) {
      const text = syncJob.finished ? `${c.done} updated${c.failed ? ` · ${c.failed} failed` : ""}` : `${c.completed} / ${c.total} games · ${c.percent}%${syncJob.paused ? " · paused" : ""}`;
      n.update({ title: syncJob.finished ? "Metadata sync finished" : syncJob.paused ? "Metadata sync paused" : "Syncing game metadata", text, progress: c.completed, max: c.total, done: Boolean(syncJob.finished), paused: Boolean(syncJob.paused) }).catch(() => {});
    } else if (n && !syncJob) n.cancel?.().catch(() => {});
  }
  function livePatchSyncPage(c) {
    const root = $("#sync-page"); if (!root) return;
    const set = (sel, v) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
    root.style.setProperty("--p", c.percent + "%");
    set("[data-sync-percent]", c.percent + "%"); set("[data-sync-completed]", `${c.completed} / ${c.total}`);
    set("[data-sync-done]", c.done); set("[data-sync-failed]", c.failed); set("[data-sync-active]", c.total - c.completed);
    // Only the ~60 rendered rows matter. Patch changed rows in place: a full render would rebuild the list and
    // throw the scroll position back to the top while the user is reading it.
    const byId = syncJob?.entryById || new Map();
    const labels = { syncing: syncJob?.paused ? "Finishing…" : "Syncing…", queued: syncJob?.paused ? "Paused" : "Waiting", done: "Updated", failed: "Failed" };
    const icons = { syncing: "loader-circle", queued: "clock", done: "circle-check", failed: "circle-alert" };
    root.querySelectorAll("[data-sync-row]").forEach(row => {
      const entry = byId.get(row.dataset.syncRow); if (!entry || entry.status === row.dataset.status) return;
      row.className = `sync-row is-${entry.status}`; row.dataset.status = entry.status;
      // Failed rows carry Retry / Ignore buttons instead of a status label (and lose them again when retried).
      const actions = row.querySelector(".sync-row-actions"); let label = row.querySelector("em");
      if (entry.status === "failed" && !actions) { label?.remove(); label = null; const box = document.createElement("span"); box.className = "sync-row-actions"; box.innerHTML = `<button type="button" class="button secondary small" data-sync-retry-one="${esc(entry.id)}">Retry</button><button type="button" class="button secondary small" data-sync-ignore-one="${esc(entry.id)}">Ignore</button>`; row.appendChild(box); }
      else if (entry.status !== "failed" && actions) { actions.remove(); label = document.createElement("em"); row.appendChild(label); }
      if (label) label.textContent = labels[entry.status] || "";
      const icon = row.querySelector("svg, i[data-lucide]");
      if (icon) { const fresh = document.createElement("i"); fresh.dataset.lucide = icons[entry.status] || "clock"; fresh.setAttribute("aria-hidden", "true"); icon.replaceWith(fresh); window.lucide?.createIcons({ root: row, attrs: { "aria-hidden": "true" } }); }
      const copy = row.querySelector("span"); copy?.querySelector("small")?.remove();
      if (entry.error && copy) { const small = document.createElement("small"); small.textContent = entry.error; copy.appendChild(small); }
    });
  }
  let syncPageRenderTimer = 0;
  function resetDashboard() {
    Object.assign(prefs, { dashboardView: "list", dashboardDefaultCategory: "remember", dashboardStatusFilter: "all", dashboardDefaultPlatform: "all", dashboardPlatformFilter: "all", dashboardSort: "alphabetical-asc", cardCorners: "rounded", dashboardDensity: "comfortable", dashboardGroupBy: "status", dashboardRowActions: "menu", showThumbnails: true, showRatings: true, showProgress: true, ratingFormat: "5-stars", oneHandedMode: "off", tabletTwoColumn: true });
    dashboardStatusFilter = "all"; dashboardPlatformFilter = "all"; activeCategory = "all"; persist({ meta: true }); applyPreferences(); render(); toast("Dashboard preferences restored.");
  }
  function clearDashboardFilters() {
    dashboardStatusFilter = prefs.dashboardStatusFilter = "all";
    prefs.dashboardLastStatus = "all";
    dashboardPlatformFilter = prefs.dashboardPlatformFilter = "all";
    prefs.favoritesOnly = false;
    libraryQuery = "";
    persist({ meta: true }); applyPreferences(); historyPush(); closePopup($("#dashboard-filter-dialog")); render();
  }
  function resetAnimations() {
    ["reduceMotion", "tabAnimation", "animationSpeed", "animationCustom", "animationEasing", "pageTransition", "cardEntrance", "animationStagger", "sheetAnimation", "pressEffect", "hoverLift", "navBounce", "progressAnimation", "skeletonShimmer"].forEach(key => { prefs[key] = JSON.parse(JSON.stringify(prefsDefaults[key])); });
    persist({ meta: true }); applyPreferences(); render(); toast("Animation settings restored.");
  }
  function previewAnimations() {
    const content = $("#page-content"); if (!content) return;
    document.body.dataset.navDir = "forward"; content.classList.remove("page-route-enter"); void content.offsetWidth; content.classList.add("page-route-enter");
    toast("Replaying animations.");
  }
  function resetAppearance() {
    ["theme", "textSize", "font", "dateFormat", "iconStyle", "mainColor", "showSidebar", "showScrollbars", "bloomEffect", "bottomBarStyle", "bottomBarCorners", "bottomBarLabels", "bottomBarBackground", "bottomBarTransparency", "bottomBarLayout"].forEach(key => { prefs[key] = JSON.parse(JSON.stringify(prefsDefaults[key])); });
    prefs.categoryColors = {};
    prefs.navIcons = { ...prefsDefaults.navIcons };
    prefs.navBar = { order: [...prefsDefaults.navBar.order], visible: { ...prefsDefaults.navBar.visible } };
    persist({ meta: true }); applyPreferences(); render(); toast("Appearance settings restored.");
  }

  $("#topbar-actions")?.addEventListener("click", event => {
    if (!event.target.closest("[data-open-collection-filter]")) return;
    event.preventDefault(); event.stopPropagation();
    if (page === "dashboard") showPopup($("#dashboard-filter-dialog"));
  });
  $("#page-content").addEventListener("keydown", event => {
    const gameCard = event.target.closest("[data-watchlist-open]");
    if (gameCard && event.target === gameCard && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openDetails(gameCard.dataset.watchlistOpen);
      return;
    }
    const tab = event.target.closest('[role="tab"]');
    if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabList = tab.closest('[role="tablist"]');
    if (!tabList) return;
    const tabs = [...tabList.querySelectorAll('[role="tab"]')];
    const current = tabs.indexOf(tab);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    tabs[next]?.focus();
    tabs[next]?.click();
  });
  $("#page-content").addEventListener("click", async event => {
    if (event.target.closest("[data-share-badge]")) { await shareAchievementBadge(event.target.closest("[data-share-badge]").dataset.shareBadge); return; }
    const statusToggle = event.target.closest("[data-status-toggle]");
    if (statusToggle) {
      const key = statusToggle.dataset.statusToggle, name = statusToggle.dataset.statusName, hidden = new Set(statusOptions.hidden[key] || []);
      if (hidden.has(name)) hidden.delete(name); else hidden.add(name);
      statusOptions.hidden[key] = [...hidden]; saveStatusOptions(); render(); return;
    }
    const statusDelete = event.target.closest("[data-status-delete]");
    if (statusDelete) {
      const key = statusDelete.dataset.statusDelete, name = statusDelete.dataset.statusName, row = config.categories.find(entry => entry.key === key);
      const moved = items.filter(item => item.category === key && item.status === name);
      statusOptions.custom[key] = (statusOptions.custom[key] || []).filter(value => value !== name); saveStatusOptions();
      if (moved.length && row) { const fallback = row.statuses[0] || "Backlog"; moved.forEach(item => { item.status = fallback; item.updatedAt = Date.now(); }); persist({ ids: moved.map(item => item.id) }); }
      render(); toast(moved.length ? `Status removed. ${moved.length} ${moved.length === 1 ? "game was" : "games were"} moved to ${row?.statuses[0] || "Backlog"}.` : "Status removed."); return;
    }
    const trashBulk = event.target.closest("[data-trash-bulk]");
    if (trashBulk) {
      const picked = new Set($$("[data-trash-pick]:checked").map(box => Number(box.dataset.trashPick)));
      if (!picked.size) return;
      const restoring = trashBulk.dataset.trashBulk === "restore";
      (async () => {
        if (!restoring && !(await appConfirm(`Delete ${picked.size} ${picked.size === 1 ? "entry" : "entries"} forever? This cannot be undone.`, { title: "Delete forever", confirmLabel: "Delete", danger: true }))) return;
        const trash = readTrash(), done = new Set(), restored = [];
        trash.forEach((row, at) => {
          if (!picked.has(at)) return;
          if (restoring) {
            if (!row?.item || itemById(row.item.id) || restored.includes(row.item.id)) return;
            items.splice(Math.min(Number(row.index) || 0, items.length), 0, row.item); restored.push(row.item.id);
          }
          done.add(at);
        });
        writeTrash(trash.filter((_, at) => !done.has(at)));
        // Rows are re-numbered after this; a tick carried over by the redraw would select a different entry.
        $$("[data-trash-pick], [data-trash-all]").forEach(box => { box.checked = false; });
        if (restored.length) { itemIndexItems = null; persist({ ids: restored }); }
        render(); toast(`${done.size} ${done.size === 1 ? "entry" : "entries"} ${restoring ? "restored" : "deleted"}.`);
      })();
      return;
    }
    const trashRestore = event.target.closest("[data-trash-restore]");
    if (trashRestore) { const trash = readTrash(), index = Number(trashRestore.dataset.trashRestore), row = trash[index]; if (row?.item && !itemById(row.item.id)) { items.splice(Math.min(Number(row.index) || 0, items.length), 0, row.item); writeTrash(trash.filter((_, at) => at !== index)); $$("[data-trash-pick], [data-trash-all]").forEach(box => { box.checked = false; }); persist({ ids: [row.item.id] }); render(); toast("Entry restored."); } return; }
    const trashDelete = event.target.closest("[data-trash-delete]");
    if (trashDelete) { const trash = readTrash(); trash.splice(Number(trashDelete.dataset.trashDelete), 1); writeTrash(trash); $$("[data-trash-pick], [data-trash-all]").forEach(box => { box.checked = false; }); render(); return; }
    const sourceKeyToggle = event.target.closest("[data-toggle-source-key]");
    if (sourceKeyToggle) {
      const sourceKey = sourceKeyToggle.dataset.toggleSourceKey;
      const keyInput = [...document.querySelectorAll("[data-source-api-key]")].find(input => input.dataset.sourceApiKey === sourceKey);
      if (keyInput) {
        const reveal = keyInput.type === "password";
        keyInput.type = reveal ? "text" : "password";
        if (sourceKeyToggle.classList.contains("source-key-eye")) { sourceKeyToggle.innerHTML = `<i data-lucide="${reveal ? "eye-off" : "eye"}" aria-hidden="true"></i>`; window.lucide?.createIcons?.({ root: sourceKeyToggle, attrs: { "aria-hidden": "true" } }); }
        else sourceKeyToggle.textContent = reveal ? "Hide" : "Show";
        sourceKeyToggle.setAttribute("aria-label", `${reveal ? "Hide" : "Show"} ${sourceKey} API key`);
      }
      return;
    }
    if (event.target.closest("[data-discover-retry]")) {
      submitDiscover();
      return;
    }
    if (event.target.closest("[data-discover-focus-search]")) { focusDiscoverSearch(); return; }
    if (event.target.closest("[data-open-dashboard-filter]")) { showPopup($("#dashboard-filter-dialog")); return; }
    const searchSurface = event.target.closest(".collection-search[role='search']");
    if (searchSurface && !event.target.closest("input, button")) { searchSurface.querySelector('input[type="search"]')?.focus(); return; }
    const pill = event.target.closest("[data-pill-name]");
    if (pill) {
      const group = pill.closest(".ios-pills");
      group.querySelector('input[type="hidden"]').value = pill.dataset.pillValue;
      group.querySelectorAll("[data-pill-name]").forEach(button => { const on = button === pill; button.classList.toggle("active", on); button.setAttribute("aria-pressed", String(on)); });
      const card = pill.closest(".dashboard-filter-card");
      const selection = card?.querySelector(".dashboard-filter-card-selection");
      const name = pill.dataset.pillName;
      const label = pill.querySelector(".dashboard-view-label")?.textContent.trim()
        || pill.querySelector("span")?.textContent.trim()
        || pill.textContent.replace(/\s+\d+\s*$/, "").trim();
      if (selection && name === "sort") selection.textContent = label;
      if (selection && name === "status") selection.textContent = label;
      if (selection && name === "platform") selection.textContent = label;
      if (selection && name === "view") {
        const grouping = card.querySelector('[data-pill-name="groupBy"].active')?.textContent.trim() || "Status";
        selection.textContent = `${label} · ${grouping}`;
      }
      if (selection && name === "groupBy") {
        const layout = card.querySelector('[data-pill-name="view"].active .dashboard-view-label')?.textContent.trim() || "List";
        selection.textContent = `${layout} · ${label}`;
      }
      if (pill.dataset.pillName === "status") {
        const apply = pill.closest("form")?.querySelector('[type="submit"]');
        const count = pill.querySelector("em")?.textContent || "0";
        if (apply) apply.textContent = `Apply filter (${count})`;
      }
      return;
    }
    if (event.target.closest("[data-favorites-filter]")) { setPreference("favoritesOnly", !prefs.favoritesOnly); render(); return; }
    const favoriteToggle = event.target.closest("[data-action=toggle-favorite]");
    if (favoriteToggle) { toggleFavorite(favoriteToggle.dataset.id); return; }
    const quickStatus = event.target.closest("[data-quick-status]");
    if (quickStatus) { setPreference("dashboardStatusFilter", quickStatus.dataset.quickStatus); return; }
    if (event.target.closest("[data-clear-dashboard-filters-home]")) { clearDashboardFilters(); return; }
    if (event.target.closest("[data-open-collection-filter]")) { showPopup($("#dashboard-filter-dialog")); return; }
    if (event.target.closest("[data-reveal-playing]")) { document.querySelector(".library-section")?.scrollIntoView({ behavior: prefs.reduceMotion ? "auto" : "smooth", block: "start" }); return; }
    const detailStatus = event.target.closest("[data-detail-status-btn]");
    if (detailStatus) {
      const item = itemById(detailItemId);
      if (item) {
        setItemStatus(item, detailStatus.dataset.detailStatusBtn).then(changed => { if (changed) render(); });
      }
      return;
    }
    const shareGroup = event.target.closest("[data-share-group]");
    if (shareGroup) {
      const key = shareGroup.dataset.shareGroup, by = prefs.dashboardGroupBy || "status";
      const list = dashboardSortedItems().filter(item => by === "status" ? item.status === key : by === "category" ? String(item.category || "other") === key : by === "none" ? true : String(item.year || "Unknown release date") === key);
      window.SplitAppShare.open({ title: by === "none" ? "All games" : key, entries: list.map(shareEntry), getImage: shareImageFor }, { showPopup, closePopup, toast, esc, cacheGet: shareCacheGet, cachePut: shareCachePut });
      return;
    }
    const itemCard = event.target.closest(".item-card[data-item]");
    if (itemCard && !event.target.closest("button,a,input,select,textarea,label")) { openDetails(itemCard.dataset.item); return; }
    const itemMenu = event.target.closest("[data-open-item-actions]");
    if (itemMenu) { openItemActions(itemMenu.dataset.openItemActions); return; }
    const dashboardViewChoice = event.target.closest("button[data-dashboard-view]");
    if (dashboardViewChoice) { setPreference("dashboardView", dashboardViewChoice.dataset.dashboardView); return; }
    const dashboardSortChoice = event.target.closest("button[data-dashboard-sort]");
    if (dashboardSortChoice) { setPreference("dashboardSort", dashboardSortChoice.dataset.dashboardSort); return; }
    if (event.target.closest("[data-close-dashboard-filter]")) { closePopup($("#dashboard-filter-dialog")); return; }
    if (event.target.closest("[data-reset-dashboard-filter]")) { clearDashboardFilters(); return; }
    const dashboardLoader = event.target.closest("[data-dashboard-load-more]");
    if (dashboardLoader) { dashboardLazyObserver?.unobserve(dashboardLoader); loadDashboardMore(dashboardLoader); if (dashboardLoader.isConnected) dashboardLazyObserver?.observe(dashboardLoader); return; }
    const detailImage = event.target.closest("[data-detail-image-src]");
    if (detailImage) {
      showDetailImage($$("[data-detail-image-src]", $("#page-content")).indexOf(detailImage));
      return;
    }
    if (event.target.closest("[data-detail-image-rotate]")) { const modal = $("#detail-image-modal"); if (modal) { const next = { "": "cw", cw: "ccw", ccw: "" }[modal.dataset.rotate || ""]; modal.dataset.rotate = next; modal.classList.toggle("is-rotated", Boolean(next)); } return; }
    if (event.target.closest("[data-detail-image-close]")) { closeDetailImage(); return; }
    if (event.target.closest("[data-detail-image-prev]")) { showDetailImage(detailImagePosition - 1); return; }
    if (event.target.closest("[data-detail-image-next]")) { showDetailImage(detailImagePosition + 1); return; }
    if (event.target.id === "detail-image-modal") { closeDetailImage(); return; }
    const steamTab = event.target.closest("[data-steam-tab]");
    if (steamTab) { const key = steamTab.dataset.steamTab; steamPageState.tab = ["charts", "upcoming"].includes(key) ? key : "sales"; steamPageState.error = ""; steamPageState.pageNo = 0; render(); return; }
    const steamView = event.target.closest("[data-steam-view]");
    if (steamView) { steamPageState.upView = ["calendar", "soon", "released", "top"].includes(steamView.dataset.steamView) ? steamView.dataset.steamView : "calendar"; steamPageState.upDay = ""; steamPageState.pageNo = 0; render(); return; }
    const steamDay = event.target.closest("[data-steam-day]");
    if (steamDay) { steamPageState.upDay = steamPageState.upDay === steamDay.dataset.steamDay ? "" : steamDay.dataset.steamDay; steamPageState.pageNo = 0; render(); return; }
    const steamSale = event.target.closest("[data-steam-sale]");
    if (steamSale) { steamPageState.filters.minDiscount = Number(steamSale.dataset.steamSale) || 1; steamPageState.pageNo = 0; render(); return; }
    if (event.target.closest("[data-steam-filter-toggle]")) { showPopup($("#steam-filter-dialog")); return; }
    if (event.target.closest("[data-steam-filter-close]")) { closePopup($("#steam-filter-dialog")); return; }
    const steamChipF = event.target.closest("[data-steam-fchip]");
    if (steamChipF) { const on = steamChipF.classList.toggle("active"); steamChipF.setAttribute("aria-pressed", String(on)); return; }
    if (event.target.closest("[data-steam-reset]")) { closePopup($("#steam-filter-dialog")); const defaults = steamDefaultFilters(); if (steamPageState.tab === "charts") steamPageState.filters.minPlayers = defaults.minPlayers; else steamPageState.filters = { ...defaults, minPlayers: steamPageState.filters.minPlayers }; steamPageState.pageNo = 0; steamPageState.month = ""; render(); return; }
    if (event.target.closest("[data-steam-apply]")) {
      const panel = event.target.closest(".steam-filters"); closePopup($("#steam-filter-dialog")); const val = name => panel.querySelector(`[name="${name}"]`)?.value ?? "", group = name => [...panel.querySelectorAll(`[data-steam-fchip="${name}"].active`)].map(node => node.dataset.value);
      // Each tab shows only some of the filters; the ones it does not show keep their values.
      const has = name => Boolean(panel.querySelector(`[name="${name}"]`)), next = {};
      for (const name of ["currency", "type", "maxPrice", "minReviews", "maxReviews", "minRating", "minDiscount", "minPlayers"]) if (has(name)) next[name] = val(name);
      if (next.type === "") next.type = "all";
      if ("minRating" in next) next.minRating = Number(next.minRating) || 0;
      if ("minDiscount" in next) next.minDiscount = Number(next.minDiscount) || 1;
      if (panel.querySelector('[data-steam-fchip="systems"]')) next.systems = group("systems");
      Object.assign(steamPageState.filters, next);
      steamPageState.filtersOpen = false; steamPageState.error = ""; steamPageState.pageNo = 0; render(); return;
    }
    const steamMonth = event.target.closest("[data-steam-month]");
    if (steamMonth) { steamPageState.month = steamMonth.dataset.steamMonth; steamPageState.pageNo = 0; render(); return; }
    const steamSort = event.target.closest("[data-steam-sort]");
    if (steamSort) { const state = steamPageState, order = state.tab === "charts" ? ["rank", "players", "name"] : ["popular", "discount", "price", "rating", "name"], keyName = state.tab === "charts" ? "chartSort" : "saleSort"; state[keyName] = order[(order.indexOf(state[keyName]) + 1) % order.length]; steamPageState.pageNo = 0; render(); return; }
    const steamPageBtn = event.target.closest("[data-steam-page]");
    if (steamPageBtn) { steamPageState.pageNo = Math.max(0, Number(steamPageBtn.dataset.steamPage) || 0); render(); document.querySelector(".steam-page")?.scrollIntoView({ block: "start" }); return; }
    const steamChart = event.target.closest("[data-steam-chart]");
    if (steamChart) { steamPageState.chart = steamChart.dataset.steamChart === "daily" ? "daily" : "live"; steamPageState.error = ""; steamPageState.pageNo = 0; render(); return; }
    if (event.target.closest("[data-steam-refresh]")) { loadSteamPage(true); return; }
    const steamOpen = event.target.closest("[data-steam-open]");
    if (steamOpen) { openDiscoverDetails({ source: "steamdb", metadataSource: "steamdb", category: "game", providerId: `app:${steamOpen.dataset.steamOpen}`, title: steamOpen.dataset.steamTitle || "", image: steamOpen.dataset.steamImage || "", url: `https://steamdb.info/app/${steamOpen.dataset.steamOpen}/` }); return; }
    const statsViewButton = event.target.closest("[data-stats-view]");
    if (statsViewButton) { statsView = statsViewButton.dataset.statsView === "detailed" ? "detailed" : "overall"; render(); return; }
    const statsFilter = event.target.closest("[data-stats-filter]");
    if (statsFilter) { setPreference("dashboardStatusFilter", statsFilter.dataset.statsFilter); goto("dashboard"); return; }
    if (event.target.closest("[data-mix-search]")) { runMixSearch(); return; }
    if (event.target.closest("[data-clear-mix]")) { const input = $("#mix-query"); exploreQuery = ""; if (input) { input.value = ""; input.focus(); } event.target.closest("[data-clear-mix]").hidden = true; return; }
    const mixAdd = event.target.closest("[data-mix-add]");
    if (mixAdd) { event.stopPropagation(); const row = mixCache?.results?.[Number(mixAdd.dataset.mixAdd)]; if (row) addMixResult(row); return; }
    const mixOpen = event.target.closest("[data-mix-open]");
    if (mixOpen) { const row = mixCache?.results?.[Number(mixOpen.dataset.mixOpen)]; if (row) openMixDetails(row); return; }
    const backLink = event.target.closest("[data-back]");
    if (backLink && inAppNav) { event.preventDefault(); navigateBackTo(new URL(backLink.getAttribute("href") || "#dashboard", location.href).hash); return; }
    const csInsert = event.target.closest("[data-cs-insert]");
    if (csInsert) { const input = $("#custom-source-form")?.elements.searchUrl; if (input) { const at = input.selectionStart ?? input.value.length; input.setRangeText(csInsert.dataset.csInsert, at, input.selectionEnd ?? at, "end"); input.focus(); } return; }
    const sourceTest = event.target.closest("[data-test-metadata-source]");
    if (sourceTest) { testMetadataSource(sourceTest.dataset.testMetadataSource, sourceTest); return; }
    if (event.target.closest("[data-custom-source-test]")) { testCustomSourceForm(); return; }
    if (event.target.closest("[data-custom-source-delete]")) { deleteCustomSource(); return; }
    const rangeButton = event.target.closest("[data-stats-range]");
    if (rangeButton) { statsRange = rangeButton.dataset.statsRange === "month" ? "month" : "week"; statsActivityDate = ""; statsLimits = { ...statsLimits, pages: { ...(statsLimits.pages || {}), act: 0 } }; render(); return; }
    const activityDay = event.target.closest("[data-stats-activity-date]");
    if (activityDay) { statsActivityDate = activityDay.dataset.statsActivityDate; statsLimits = { ...statsLimits, pages: { ...(statsLimits.pages || {}), act: 0 } }; render(); return; }
    const statsGroup = event.target.closest("[data-stats-group]");
    if (statsGroup) { const score = statsGroup.dataset.statsGroup; const wasOpen = statsGroup.getAttribute("aria-expanded") === "true"; statsLimits = { ...statsLimits, open: { ...(statsLimits.open || {}), [score]: !wasOpen } }; render(); return; }
    const statsMore = event.target.closest("[data-stats-more]");
    if (statsMore) { const kind = statsMore.dataset.statsMore === "rated" ? "rated" : "quick"; statsLimits = { ...statsLimits, [kind]: statsLimits[kind] + (kind === "rated" ? 15 : 10) }; render(); return; }
    if (event.target.closest("[data-clear-all-ratings]")) { clearAllRatings(); return; }
    const pgBtn = event.target.closest("[data-stats-pg]");
    if (pgBtn) { const [key, dir] = pgBtn.dataset.statsPg.split("|"); const pages = { ...(statsLimits.pages || {}) }; pages[key] = Math.max(0, (pages[key] || 0) + (dir === "next" ? 1 : -1)); statsLimits = { ...statsLimits, pages }; render(); return; }
    const libSummary = event.target.closest("details[data-stats-lib] > summary");
    if (libSummary) { event.preventDefault(); const k2 = libSummary.parentElement.dataset.statsLib; statsLimits = { ...statsLimits, libOpen: { ...(statsLimits.libOpen || {}), [k2]: !(statsLimits.libOpen || {})[k2] } }; render(); return; }
    const ptBtn = event.target.closest("[data-stats-pt]");
    if (ptBtn) { statsLimits = { ...statsLimits, playtimePage: Math.max(0, (statsLimits.playtimePage || 0) + (ptBtn.dataset.statsPt === "next" ? 1 : -1)) }; render(); return; }
    const statsRating = event.target.closest("[data-stats-rating]");
    if (statsRating) {
      const item = itemById(String(statsRating.dataset.statsRating));
      if (item) { item.rating = Number(statsRating.dataset.score) || 0; delete item.ratingExact; item.updatedAt = Date.now(); persist({ ids: [item.id] }); render(); toast(`Rated ${item.title} ${item.rating}/${prefs.ratingFormat === "10-point" ? 10 : 5}.`); }
      return;
    }
    if (event.target.closest("[data-stats-nohours-more]")) { statsLimits.noHoursShown = (Number(statsLimits.noHoursShown) || 8) + 20; render(); return; }
    const findHours = event.target.closest("[data-stats-find-hours]");
    if (findHours) { findMissingHours(findHours); return; }
    const fetchFacts = event.target.closest("[data-stats-fetch-facts]");
    if (fetchFacts) { fetchMissingFacts(fetchFacts); return; }
    const adjust = event.target.closest("[data-adjust-progress]");
    if (adjust) {
      const item = itemById(detailItemId);
      if (item) { const delta = Number(adjust.dataset.adjustProgress); item.progress = Math.max(0, (Number(item.progress) || 0) + delta); item.updatedAt = Date.now(); persist({ ids: [item.id] }); render(); }
      return;
    }
    const stepper = event.target.closest("[data-step-input]");
    if (stepper) {
      const input = $("#item-form")?.elements[stepper.dataset.stepInput];
      if (input) { input.value = Math.max(0, (Number(input.value) || 0) + Number(stepper.dataset.step)); input.dispatchEvent(new Event("input", { bubbles: true })); }
      return;
    }
    const addStar = event.target.closest("[data-add-star]");
    if (addStar) {
      const select = $("#item-form")?.elements.rating;
      if (select) {
        const value = Number(select.value) === Number(addStar.dataset.addStar) ? "" : addStar.dataset.addStar;
        select.value = value;
        $$("[data-add-star]").forEach(star => {
          star.classList.toggle("active", Number(star.dataset.addStar) <= Number(value || 0));
          star.setAttribute("aria-pressed", String(Number(star.dataset.addStar) === Number(value || 0)));
        });
        const label = $("#add-rating-label"); if (label) label.textContent = value ? `${value} / ${select.options.length - 1}` : "No rating";
      }
      return;
    }
    const detailRating = event.target.closest("[data-detail-rating]");
    if (detailRating) {
      const item = itemById(detailItemId);
      if (!item) return;
      item.rating = Number(detailRating.dataset.detailRating) || 0;
      item.updatedAt = Date.now();
      persist({ ids: [item.id] });
      $$("[data-detail-rating]").forEach(button => {
        const active = Number(button.dataset.detailRating) <= item.rating;
        button.setAttribute("aria-pressed", String(Number(button.dataset.detailRating) === item.rating));
        const star = button.querySelector("svg, i"); star?.classList.toggle("active", active);
        if (button === detailRating) { star?.classList.remove("pop"); void star?.getBoundingClientRect(); star?.classList.add("pop"); }
      });
      return;
    }
    const cancelAdd = event.target.closest("[data-cancel-add]");
    if (cancelAdd) { entryDraftId = null; goto(addReturnPage); return; }
    const entryStatus = event.target.closest("[data-entry-status]");
    if (entryStatus) {
      const form = entryStatus.closest("form");
      if (form?.elements.status) form.elements.status.value = entryStatus.dataset.entryStatus;
      entryStatus.parentElement?.querySelectorAll("[data-entry-status]").forEach(button => {
        const selected = button === entryStatus; button.classList.toggle("active", selected); button.setAttribute("aria-pressed", String(selected));
      });
      return;
    }
    const clearCookies = event.target.closest("[data-source-clear-cookies]");
    if (clearCookies) {
      const key = clearCookies.dataset.sourceClearCookies, provider = window.SplitAppSources.list().find(row => row.key === key);
      if (prefs.sourceOptions[key]) { delete prefs.sourceOptions[key].cookies; if (!Object.keys(prefs.sourceOptions[key]).length) delete prefs.sourceOptions[key]; }
      const host = window.SplitAppMetadata.cleanDomain(prefs.sourceOptions[key]?.domain) || provider?.domain;
      try { window.Capacitor?.Plugins?.CapacitorCookies?.clearCookies?.({ url: `https://${host}` }); } catch (_) {}
      persist(); render(); toast("Cookies cleared."); return;
    }
    const resetOptions = event.target.closest("[data-source-reset-options]");
    if (resetOptions) { delete prefs.sourceOptions[resetOptions.dataset.sourceResetOptions]; persist({ meta: true }); render(); toast("Source options reset."); return; }
    // ---- Games home ----
    const moreButton = event.target.closest("[data-games-more]");
    if (moreButton) { window.SplitAppPages.gamesShowMore?.(moreButton.dataset.gamesMore); render(); return; }
    const startButton = event.target.closest("[data-games-start]");
    if (startButton) { event.stopPropagation(); const item = itemById(startButton.dataset.gamesStart); if (item) setItemStatus(item, "Playing").then(changed => { if (changed) { toast(`${item.title} moved to Ongoing.`); render(); } }); return; }
    const gamesTabButton = event.target.closest("[data-games-tab]");
    if (gamesTabButton) { changeGamesTab(gamesTabButton.dataset.gamesTab); return; }
    if (event.target.closest("[data-discover-view-toggle]")) { const next = document.body.dataset.discoverView === "list" ? "grid" : "list"; document.body.dataset.discoverView = next; try { localStorage.setItem(`${config.key}_discover_view`, next); } catch (_) {} return; }
    const reqTab = event.target.closest("[data-req-tab]");
    if (reqTab) { const box = reqTab.closest(".detail-requirements"); box.querySelectorAll("[data-req-tab]").forEach(b => { const on = b === reqTab; b.classList.toggle("active", on); b.setAttribute("aria-selected", String(on)); }); box.querySelectorAll("[data-req-panel]").forEach(panel => { panel.hidden = panel.dataset.reqPanel !== reqTab.dataset.reqTab; }); return; }
    const libraryAction = event.target.closest("[data-library-groups],[data-library-view],[data-library-share],[data-library-filters],[data-library-filter-close],[data-library-sort],[data-library-status],[data-library-platform],[data-library-tag],[data-library-favorites],[data-library-reset]");
    if (libraryAction && page === "library") {
      const d = libraryAction.dataset;
      const reopen = () => { saveLibraryState(); render(); requestAnimationFrame(() => showPopup($("#library-filter-dialog"), { silent: true })); };
      if ("libraryGroups" in d) { libraryStatusGroups = !libraryStatusGroups; try { localStorage.setItem(`${config.key}_library_status_groups`, libraryStatusGroups ? "1" : "0"); } catch (_) {} render(); return; }
      if ("libraryView" in d) { const order = ["grid", "large", "list"]; libraryState.view = order[(order.indexOf(libraryState.view) + 1) % order.length]; saveLibraryState(); render(); return; }
      if ("libraryShare" in d) { const rows = window.SplitAppPages.libraryRows?.() || []; if (rows.length) window.SplitAppShare.open({ title: "My games", entries: rows.map(shareEntry), getImage: shareImageFor }, { showPopup, closePopup, toast, esc, cacheGet: shareCacheGet, cachePut: shareCachePut }); return; }
      if ("libraryFilters" in d) { showPopup($("#library-filter-dialog")); return; }
      if ("libraryFilterClose" in d) { closePopup($("#library-filter-dialog")); return; }
      if ("librarySort" in d) { libraryState.sort = d.librarySort; return reopen(); }
      if ("libraryStatus" in d) { libraryState.status = d.libraryStatus; libraryState.pickedStatus = true; historyReplace(); return reopen(); }
      if ("libraryPlatform" in d) { libraryState.platform = d.libraryPlatform; return reopen(); }
      if ("libraryTag" in d) { libraryState.tag = d.libraryTag; return reopen(); }
      if ("libraryReset" in d) { Object.assign(libraryState, { sort: "alpha", status: page === "library" && libraryRouteStatuses.has(new URLSearchParams(location.hash.split("?")[1] || "").get("status")) ? new URLSearchParams(location.hash.split("?")[1] || "").get("status") : "all", platform: "all", tag: "", favorites: false }); saveLibraryState(); render(); return; }
    }
    if (event.target.closest("[data-games-view]")) { gamesView = gamesView === "list" ? "posters" : gamesView === "posters" ? "cards" : gamesView === "cards" ? "large" : "list"; try { localStorage.setItem(gamesStore, gamesView); } catch (_) {} render(); return; }
    if (event.target.closest("[data-favorite-picker-toggle]")) { favoritePickerMode = !favoritePickerMode; render(); return; }
    if (event.target.closest("[data-favorites-more]")) { window.SplitAppPages.showMoreFavorites?.(); render(); return; }
    if (event.target.closest("[data-search-more]")) { window.SplitAppPages.showMoreSearch?.(); render(); return; }
    const gameCard = event.target.closest("[data-watchlist-open]");
    if (gameCard && !event.target.closest("button, a, input, select, textarea")) { openDetails(gameCard.dataset.watchlistOpen); return; }
    // ---- Profile ----
    const sectionEye = event.target.closest("[data-section-eye]");
    if (sectionEye) {
      const key = sectionEye.closest("[data-order-key]")?.dataset.orderKey; let hidden = [];
      try { hidden = JSON.parse(localStorage.getItem("savepoint_profile_hidden_sections") || "[]"); } catch (_) {}
      hidden = hidden.includes(key) ? hidden.filter(entry => entry !== key) : [...hidden, key];
      try { localStorage.setItem("savepoint_profile_hidden_sections", JSON.stringify(hidden)); } catch (_) {}
      const off = hidden.includes(key), section = $(`[data-profile-section="${key}"]`);
      sectionEye.setAttribute("aria-pressed", String(off)); sectionEye.setAttribute("aria-label", `${off ? "Show" : "Hide"} ${sectionEye.closest("[data-order-key]").querySelector("strong").textContent} on profile`);
      sectionEye.innerHTML = `<i data-lucide="${off ? "eye-off" : "eye"}" aria-hidden="true"></i>`; window.lucide?.createIcons({ root: sectionEye, attrs: { "aria-hidden": "true" } });
      if (section) section.hidden = off; else if (!off) { render(); showPopup($("#profile-reorder-dialog"), { silent: true }); }
      return;
    }
    if (event.target.closest("[data-open-profile-menu]")) { showPopup($("#profile-options-dialog")); return; }
    if (event.target.closest("[data-profile-refresh-thumbnails]")) { closePopup($("#profile-options-dialog"), { preserveHistory: true }); goto("thumbnails"); return; }
    if (event.target.closest("[data-thumbs-start]")) { runThumbJob(); return; }
    if (event.target.closest("[data-thumbs-pause]")) { thumbJob.paused = true; thumbJob.message = "Paused."; thumbJobPaint(); return; }
    if (event.target.closest("[data-thumbs-resume]")) { thumbJob.paused = false; thumbJob.message = ""; thumbJobPaint(); return; }
    if (event.target.closest("[data-thumbs-stop]")) { thumbJob.paused = false; thumbJob.stop = true; thumbJob.message = "Stopping…"; thumbJobPaint(); return; }
    if (event.target.closest("[data-profile-reorder-open]")) { closePopup($("#profile-options-dialog"), { preserveHistory: true }); showPopup($("#profile-reorder-dialog")); return; }
    if (event.target?.id === "profile-reorder-dialog" || event.target.closest("[data-profile-reorder-close]")) { closePopup($("#profile-reorder-dialog")); return; }
    const orderMove = event.target.closest("[data-order-move]");
    if (orderMove) {
      const row = orderMove.closest("[data-order-key]"), list = row?.parentElement, target = orderMove.dataset.orderMove === "up" ? row?.previousElementSibling : row?.nextElementSibling;
      if (row && target) {
        if (orderMove.dataset.orderMove === "up") list.insertBefore(row, target); else list.insertBefore(target, row);
        const rows = [...list.querySelectorAll("[data-order-key]")];
        rows.forEach((entry, index) => { entry.querySelector(".profile-reorder-count").textContent = String(index + 1); entry.querySelector('[data-order-move="up"]').disabled = index === 0; entry.querySelector('[data-order-move="down"]').disabled = index === rows.length - 1; });
        const keys = rows.map(entry => entry.dataset.orderKey);
        try { localStorage.setItem("savepoint_profile_section_order", JSON.stringify(keys)); } catch (_) {}
        const sectionList = $(`[data-profile-sections]`);
        keys.forEach(key => { const section = sectionList?.querySelector(`[data-profile-section="${key}"]`); if (section) sectionList.append(section); });
      }
      return;
    }
    const related = event.target.closest("[data-detail-related]");
    if (related) {
      const source = related.dataset.relatedSource || "rawg", providerId = related.dataset.detailRelated;
      const saved = items.find(row => row.metadataSource === source && String(row.providerId) === String(providerId) || String(row.sourceIds?.[source] || "") === String(providerId));
      if (saved) { openDetails(saved.id); return; }
      detailStack.push(detailSnapshot()); if (detailStack.length > 10) detailStack.shift();
      detailTab = ""; detailPreview = { source, metadataSource: source, category: "game", providerId, title: related.dataset.relatedTitle, image: related.dataset.relatedImage, year: related.dataset.relatedYear };
      detailEditMode = false; detailItemId = null; detailData = null; detailError = ""; render(); window.scrollTo({ top: 0, behavior: "instant" }); historyPush(true); loadDetails();
      return;
    }
    const showMore = event.target.closest("[data-detail-show-more]");
    if (showMore) {
      const step = Number(showMore.dataset.detailShowMore) || 10, hiddenRows = [...showMore.parentElement.querySelectorAll("[data-page-extra][hidden]")];
      hiddenRows.slice(0, step).forEach(row => { row.hidden = false; });
      if (hiddenRows.length <= step) showMore.remove(); else showMore.textContent = `Show more (${hiddenRows.length - step} left)`;
      return;
    }
    if (event.target.closest("[data-profile-add]")) { goto("add"); return; }
    if (event.target?.id === "profile-options-dialog") { closePopup(event.target); return; }
    if (event.target.closest("[data-profile-menu-close]")) { closePopup($("#profile-options-dialog")); return; }
    if (event.target.closest("#profile-options-dialog a")) closePopup($("#profile-options-dialog"), { preserveHistory: true });
    const trailerPlay = event.target.closest("[data-video-play]");
    if (trailerPlay) { event.preventDefault(); playTrailer(trailerPlay.closest(".detail-video-card")); return; }
    const coverSelect = event.target.closest("[data-cover-select-mode]");
    if (coverSelect) {
      const kind = coverSelect.dataset.coverKind, prefix = kind === "avatar" ? "profileAvatar" : "profileCover", id = String(coverSelect.dataset.id), key = coverSelect.dataset.coverSelectMode === "selected" ? prefix + "SelectedIds" : prefix + "TitleId";
      if (coverSelect.dataset.coverSelectMode === "selected") { const selected = (prefs[key] || []).map(String); prefs[key] = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]; }
      else prefs[key] = id;
      setPreference(key, prefs[key]); render(); return;
    }
    const coverTitle = event.target.closest("[data-cover-title]");
    if (coverTitle) {
      const kind = coverTitle.dataset.coverTitle, id = String(coverTitle.dataset.id), title = itemById(id);
      window.SplitAppPages.setCoverBrowseLoading?.(kind, id); window.SplitAppPages.browseCover(kind, id); render(); window.scrollTo({ top: 0, behavior: "auto" });
      (async () => {
        if (!title) return;
        const merge = local => { if (itemById(id) === title && local && Object.keys(local).length) title.localImageData = { ...(title.localImageData || {}), ...local }; };
        // Reads the on-device image store and the storage folder (packs included).
        try { merge(await window.SplitAppBackend?.loadItemImages?.(title)); } catch (_) {}
        window.SplitAppPages.resetCoverCandidates?.(title);
      })().catch(() => {}).finally(() => {
        const activeRequest = window.SplitAppPages.setCoverBrowseLoading?.(kind, "", id);
        if (activeRequest && page === "profile-cover") render();
      });
      return;
    }
    const coverBack = event.target.closest("[data-cover-back]");
    if (coverBack) { window.SplitAppPages.browseCover(coverBack.dataset.coverBack, ""); render(); return; }
    const coverImage = event.target.closest("[data-cover-image]");
    if (coverImage) {
      const pickItem = itemById(coverImage.dataset.id), kind = coverImage.dataset.coverImage, chosen = pickItem && window.SplitAppPages.coverCandidates(pickItem, kind)[Number(coverImage.dataset.index)];
      if (chosen) {
        openProfileCrop({ kind, src: chosen.value, onApply: result => {
          const prefix = kind === "avatar" ? "profileAvatar" : "profileCover";
          prefs[prefix + "Pinned"] = String(pickItem.id); prefs[prefix + "PinnedImage"] = typeof result === "string" ? result : result.image; prefs[prefix + "PinnedCrop"] = typeof result === "string" ? null : result.crop;
          setPreference(prefix + "Source", "pinned"); window.SplitAppPages.browseCover(kind, ""); render(); toast(kind === "avatar" ? "Profile photo updated." : "Background updated.");
        } });
      }
      return;
    }
    const coverMore = event.target.closest("[data-cover-more]");
    if (coverMore) { window.SplitAppPages.moreCovers(coverMore.dataset.coverMore); render(); return; }
    const coverTabButton = event.target.closest("[data-cover-tab]");
    if (coverTabButton) { window.SplitAppPages.setCoverTab(coverTabButton.dataset.coverTab); render(); return; }
    if (event.target.closest("[data-profile-avatar-remove]")) { try { localStorage.removeItem("savepoint_profile_avatar"); } catch (_) {} render(); return; }
    const shuffle = event.target.closest("[data-profile-cover-shuffle]");
    if (shuffle) { window.SplitAppPages.shuffleProfileCover(items, prefs, shuffle.dataset.profileCoverShuffle); render(); return; }
    if (event.target.closest("[data-detail-back]")) { detailBack(); return; }
    const go = event.target.closest("[data-go]"); if (go) { if (go.classList.contains("detail-back")) navigateBackTo(go.dataset.go); else goto(go.dataset.go); return; }
    if (event.target.closest("[data-category-colors-picker]")) { openCategoryColorsPicker(); return; }
    const sourceFilter = event.target.closest("[data-source-filter]");
    if (sourceFilter) {
      metadataSourceFilter = sourceFilter.dataset.sourceFilter;
      $$('[data-source-filter]').forEach(button => { const selected = button === sourceFilter; button.classList.toggle("active", selected); button.setAttribute("aria-pressed", String(selected)); });
      $$('[data-source-row]').forEach(row => { const enabled = row.dataset.sourceEnabledState === "true"; row.hidden = metadataSourceFilter === "enabled" ? !enabled : metadataSourceFilter === "disabled" ? enabled : false; });
      return;
    }
    const storageAction = event.target.closest("[data-storage-action]");
    if (storageAction) { runStorageAction(storageAction.dataset.storageAction); return; }
    const backupFolderAction = event.target.closest("[data-backup-folder-action]");
    if (backupFolderAction) {
      if (backupFolderAction.dataset.backupFolderAction === "choose") chooseBackupDatabaseFolder();
      else if (backupFolderAction.dataset.backupFolderAction === "repair") repairSavedFolderImages(backupFolderAction);
      else refreshBackupFolderStatus();
      return;
    }
    const logAction = event.target.closest("[data-log-action]");
    if (logAction?.dataset.logAction === "clear") { localStorage.removeItem(`${storageKey}_log`); render(); toast("Logs cleared."); return; }
    const settingPicker = event.target.closest("[data-setting-picker]");
    if (settingPicker) { openSettingPicker(settingPicker); return; }
    if (event.target.closest("[data-close-setting-picker]")) { closePopup($("#setting-picker-dialog")); return; }
    if (event.target.id === "setting-picker-dialog") { closePopup(event.target); return; }
    const episode = event.target.closest("[data-episode-toggle]");
    if (episode) { toggleEpisodeWatched(detailItemId, episode.dataset.episodeId, episode.dataset.episodeTitle || "Episode"); return; }
    const tabButton = event.target.closest("[data-detail-tab]");
    if (tabButton) {
      detailTab = tabButton.dataset.detailTab; const root = tabButton.closest(".detail-page");
      root.querySelectorAll("[data-detail-tab]").forEach(button => { const on = button === tabButton; button.classList.toggle("active", on); button.setAttribute("aria-selected", String(on)); button.tabIndex = on ? 0 : -1; });
      root.querySelectorAll("[data-detail-panel]").forEach(panel => { panel.hidden = panel.dataset.detailPanel !== detailTab; });
      return;
    }
    const action = event.target.closest("[data-action]");
    if (action) { if (action.dataset.action === "add") openItem(); else if (action.dataset.action === "progress") updateProgress(action.dataset.id); else if (action.dataset.action === "edit") { if (page === "details") { detailEditMode = true; render(); } else openEdit(action.dataset.id); } else if (action.dataset.action === "cancel-detail-edit") { detailEditMode = false; render(); } else if (action.dataset.action === "details") openDetails(action.dataset.id); else if (action.dataset.action === "refresh-details") loadDetails({ force: true }); else if (action.dataset.action === "delete-detail") requestDeleteDetails(action.dataset.id); else if (action.dataset.action === "save-detail-item") { const saved = await addDiscoverResult(detailPreview); if (saved) { detailPreview = null; detailItemId = saved.id; detailData = null; loadDetails(); } } return; }
    const deleteButton = event.target.closest("#delete-item"); if (deleteButton) { deleteItem(deleteButton.dataset.id); return; }
    const settingAction = event.target.closest("[data-setting-action]");
    if (settingAction && settingAction.type !== "file") {
      const key = settingAction.dataset.settingAction;
      if (key.startsWith("syncRun")) runSyncAction(key); else if (key === "export") goto("export"); else if (key === "resetDashboard") resetDashboard(); else if (key === "resetAnimations") resetAnimations(); else if (key === "previewAnimations") previewAnimations(); else if (key === "resetAppearance") resetAppearance();
      else if (key.startsWith("clear-")) {
        clearAppCaches(key === "clear-images" ? "images" : key === "clear-metadata" ? "metadata" : "temporary")
          .then(() => toast(key === "clear-images" ? "Image cache cleared." : key === "clear-metadata" ? "Metadata cache cleared." : "Temporary cache cleared."))
          .catch(error => toast(error.message || "Could not clear the cache."));
      }
      return;
    }
    if (event.target.closest("[data-sync-start]")) { runSyncAction("syncRunNeeded"); return; }
    if (event.target.closest("[data-sync-toggle]")) { setSyncPaused(!syncJob?.paused); return; }
    if (event.target.closest("[data-sync-retry]")) { retrySyncFailures(); return; }
    const clearStatus = event.target.closest("[data-sync-clear-status]");
    if (clearStatus) { clearSyncEntries(clearStatus.dataset.syncClearStatus); return; }
    if (event.target.closest("[data-sync-clear]")) { clearSyncJob(); return; }
    if (event.target.closest("[data-sync-more]")) { syncShown += 100; render(); return; }
    if (event.target.closest("[data-review-more]")) { reviewShown += 15; render(); return; }
    const matchOk = event.target.closest("[data-match-ok]");
    if (matchOk) { acceptMatches([matchOk.dataset.matchOk]); return; }
    if (event.target.closest("[data-match-ok-all]")) { acceptMatches(items.filter(item => item.matchReview?.length).map(item => item.id)); return; }
    if (event.target.closest("[data-log-dates-clear]")) { logFrom = ""; logTo = ""; render(); return; }
    if (event.target.closest("[data-log-filter-open]")) { openLogFilter(); return; }
    const keepSimilar = event.target.closest("[data-import-keep]");
    if (keepSimilar && importState?.similar) { const row = importState.similar[Number(keepSimilar.dataset.importKeep)]; if (row) row.keep = !row.keep; render(); return; }
    if (event.target.closest("[data-import-similar-more]")) { window.SplitAppPages.showMoreImportSimilar?.(); render(); return; }
    if (event.target.closest("[data-sync-dismiss]")) { if (syncJob?.finished) { syncJob = null; updateSyncUI(); goto("dashboard"); } return; }
    if (event.target.closest("[data-continue-import]")) { continueImport().catch(error => { if (importState) { importState.phase = "restore-error"; importState.error = error.message || "Could not restore this library."; setTransfer(null); render(); } }); return; }
    const exportFormat = event.target.closest("[data-export-format]");
    if (exportFormat) { exportOptions = { ...exportOptions, format: exportFormat.dataset.exportFormat }; render(); return; }
    const exportOpt = event.target.closest("[data-export-opt]");
    if (exportOpt) { exportOptions = { ...exportOptions, [exportOpt.dataset.exportOpt]: !exportOptions[exportOpt.dataset.exportOpt] }; render(); return; }
    if (event.target.closest("[data-run-export]")) { runExport(); return; }
    if (event.target.closest("[data-run-export-encrypted]")) {
      const password = await appPrompt("Create a transfer password (at least 8 characters). You will need it on the receiving device.", { title: "Protect transfer", inputLabel: "New password", autocomplete: "new-password", minLength: 8 });
      if (password == null) return;
      const confirmation = await appPrompt("Enter the transfer password again to confirm.", { title: "Confirm transfer password", inputLabel: "Confirm password", confirmLabel: "Create transfer", autocomplete: "new-password", minLength: 8 });
      if (confirmation == null) return;
      if (password !== confirmation) { toast("The passwords do not match."); return; }
      exportList({ password }); return;
    }
    if (event.target.closest("[data-run-export-share]")) {
      if (!nativeAndroid) { toast("Nearby sharing is available in the Android app."); return; }
      const password = await appPrompt("Create a transfer password (at least 8 characters). You will need it on the receiving device.", { title: "Protect transfer", inputLabel: "New password", autocomplete: "new-password", minLength: 8 });
      if (password == null) return;
      const confirmation = await appPrompt("Enter the transfer password again to confirm.", { title: "Confirm transfer password", inputLabel: "Confirm password", confirmLabel: "Create transfer", autocomplete: "new-password", minLength: 8 });
      if (confirmation == null) return;
      if (password !== confirmation) { toast("The passwords do not match."); return; }
      exportList({ password, share: true }); return;
    }
    if (event.target.closest("[data-cancel-import]")) { importState = null; setTransfer(null); settingsGroup = "backups"; goto("settings"); return; }
    const discoverAdd = event.target.closest("[data-discover-add]"); if (discoverAdd) { await addDiscoverResult($("#discover-results")._results?.[Number(discoverAdd.dataset.discoverAdd)]); return; }
    if (event.target.closest("[data-discover-row-add]")) return;
    const sourceDetails = event.target.closest("[data-discover-details]"); if (sourceDetails) { openDiscoverDetails($("#discover-results")._results?.[Number(sourceDetails.dataset.discoverDetails)]); return; }
  });
  document.addEventListener("input", event => {
    const box = event.target?.closest?.("[data-cover-search]"); if (!box) return;
    const needle = box.value.trim().toLocaleLowerCase();
    box.closest(".profile-cover-library")?.querySelectorAll("[data-title]").forEach(tile => { tile.hidden = Boolean(needle) && !tile.dataset.title.includes(needle); });
  });
  document.addEventListener("input", event => {
    const box = event.target.closest?.("[data-steam-search]");
    if (!box) return;
    steamPageState.query = box.value; steamPageState.pageNo = 0;
    const caret = box.selectionStart; render();
    const next = document.querySelector("[data-steam-search]");
    if (next) { next.focus(); try { next.setSelectionRange(caret, caret); } catch (_) {} }
  });
  document.addEventListener("change", event => {
    if (!event.target.matches?.("[data-trash-pick], [data-trash-all]")) return;
    if (event.target.matches("[data-trash-all]")) $$("[data-trash-pick]").forEach(box => { box.checked = event.target.checked; });
    const count = $$("[data-trash-pick]:checked").length;
    $$("[data-trash-bulk]").forEach(button => { button.disabled = !count; });
    const all = $("[data-trash-all]"); if (all) all.checked = count > 0 && count === $$("[data-trash-pick]").length;
  });
  document.addEventListener("change", event => {
    const size = event.target.closest?.("[data-steam-per-page]");
    if (size) { steamPageState.perPage = Number(size.value) || 25; steamPageState.pageNo = 0; render(); }
  });
  document.addEventListener("change", event => {
    const input = event.target;
    if (input.matches("[data-profile-avatar-file]")) {
      const file = input.files?.[0]; input.value = "";
      if (!file || !file.type.startsWith("image/")) return;
      const url = URL.createObjectURL(file);
      openProfileCrop({ kind: "avatar", src: url, onApply: image => { try { localStorage.setItem("savepoint_profile_avatar", image); } catch (_) { toast("Could not save photo."); } render(); } });
      return;
    }
    if (input.matches("[data-detail-status]")) {
      const item = itemById(detailItemId);
      if (!item || item.status === input.value) return;
      setItemStatus(item, input.value).then(changed => { if (!changed) input.value = item.status; else render(); });
      return;
    }
    if (input.matches("[data-detail-rating-select]")) {
      const item = itemById(detailItemId);
      if (item) { item.rating = Number(input.value) || 0; item.updatedAt = Date.now(); persist({ ids: [item.id] }); }
      return;
    }
    if (input.matches("[data-custom-picker]")) {
      setPreference("mainColor", input.value); render();
      const list = $("[data-setting-picker-list]");
      list?.querySelectorAll(".setting-picker-option").forEach(option => { option.classList.remove("active"); option.setAttribute("aria-pressed", "false"); });
      return;
    }
    if (input.matches("[data-pref]")) {
      const key = input.dataset.pref; let value = input.type === "checkbox" ? input.checked : input.value;
      if (input.type === "number" || input.type === "range") value = Number(value);
      setPreference(key, value); if (/^profile(Cover|Avatar)/.test(key)) { render(); return; } if (input.type === "range") input.nextElementSibling.value = `${value}%`;
    }
    if (input.matches("[data-category-color]")) { prefs.categoryColors[input.dataset.categoryColor] = input.value; persist({ meta: true }); render(); }
    if (input.matches("[data-api-key]")) { prefs.apiKeys[input.dataset.apiKey] = input.value.trim(); persist({ meta: true }); }
    if (input.matches("[data-source]")) { window.SplitAppSources.setEnabled(prefs, input.dataset.source, input.checked); persist({ meta: true }); }
    if (input.matches("[data-nav-visible]")) {
      const key = input.dataset.navVisible;
      if (!navItems.find(item => item.key === key)?.locked) prefs.navBar.visible[key] = input.checked;
      persist({ meta: true }); applyPreferences(); render();
    }
    if (input.matches("[data-source-enabled]")) {
      window.SplitAppSources.setEnabled(prefs, input.dataset.sourceEnabled, input.checked);
      persist({ meta: true }); render();
    }
    if (input.matches("[data-source-option]")) {
      const [key, field] = input.dataset.sourceOption.split("|");
      const next = { ...(prefs.sourceOptions[key] || {}) }, value = field === "domain" ? window.SplitAppMetadata.cleanDomain(input.value) : input.value.trim();
      if (value) next[field] = value; else delete next[field];
      if (Object.keys(next).length) prefs.sourceOptions[key] = next; else delete prefs.sourceOptions[key];
      if (field === "domain") input.value = value;
      persist({ meta: true }); return;
    }
    if (input.matches("[data-source-api-key]")) { prefs.apiKeys[input.dataset.sourceApiKey] = input.value.trim(); persist({ meta: true }); }
    if (input.matches("[data-setting-action=import]")) { const file = input.files?.[0]; input.value = ""; importList(file); }
  });
  // Games page: swipe left/right anywhere on the page to switch between Ongoing and Upcoming (touch and mouse drag).
  function changeGamesTab(tab) {
    const next = tab === "upcoming" ? "upcoming" : "ongoing";
    if (next === gamesTab) return;
    const previous = gamesTab;
    gamesTab = next; try { localStorage.setItem(gamesTabStore, gamesTab); } catch (_) {}
    // Both tabs stay attached and only swap visibility: removing and re-adding the cards cost 100-200 ms of style work.
    const content = $("#page-content"), built = gamesPanels.get(next), current = [...content.children].find(node => node !== built);
    if (page === "games" && built?.parentNode === content && current) {
      gamesPanels.set(previous, current);
      current.style.display = "none";
      built.style.display = "";
      lastPageHtml = "";
      // A tab seen before is already being watched. A new one is measured after it has been drawn, not inside the tap.
      current.dataset.watched = "1";
      if (!built.dataset.watched) { built.dataset.watched = "1"; requestAnimationFrame(() => setTimeout(() => observeDeferredImages(built), 0)); }
    } else render();
    window.scrollTo({ top: 0, behavior: "auto" });
  }
  let gamesSwipe = null;
  const detailSwipeScroller = target => {
    for (let node = target; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 2) return node;
    }
    return null;
  };
  const detailSwipeRowCanScroll = (swipe, dx) => swipe.row && (dx < 0 ? swipe.rowLeft + swipe.row.clientWidth < swipe.row.scrollWidth - 4 : swipe.rowLeft > 4);
  let detailPageTouchSwipe = null;
  const navigateDetailTabBySwipe = (swipe, x) => {
    if (!swipe) return;
    const dx = x - swipe.x;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(swipe.yEnd - swipe.y) * 1.15 || detailSwipeRowCanScroll(swipe, dx)) return;
    const buttons = [...document.querySelectorAll(".detail-page [data-detail-tab]")];
    const current = buttons.find(button => button.getAttribute("aria-selected") === "true")?.dataset.detailTab;
    const next = window.SplitAppPages.adjacentDetailTab(buttons.map(button => button.dataset.detailTab), current, dx < 0 ? 1 : -1);
    buttons.find(button => button.dataset.detailTab === next)?.click();
  };
  document.addEventListener("touchstart", event => {
    const target = event.target, touch = event.touches[0];
    if (event.touches.length !== 1 || !target?.closest?.(".detail-tabs, .detail-tab-panel") || target.closest("input, select, textarea, dialog")) { detailPageTouchSwipe = null; return; }
    const row = detailSwipeScroller(target);
    detailPageTouchSwipe = { id: touch.identifier, x: touch.clientX, y: touch.clientY, xEnd: touch.clientX, yEnd: touch.clientY, row, rowLeft: row?.scrollLeft || 0 };
  }, { capture: true, passive: true });
  document.addEventListener("touchmove", event => {
    const touch = event.touches[0];
    if (detailPageTouchSwipe && touch?.identifier === detailPageTouchSwipe.id) { detailPageTouchSwipe.xEnd = touch.clientX; detailPageTouchSwipe.yEnd = touch.clientY; }
  }, { capture: true, passive: true });
  document.addEventListener("touchend", event => {
    const swipe = detailPageTouchSwipe, touch = [...event.changedTouches].find(point => point.identifier === swipe?.id);
    if (swipe) navigateDetailTabBySwipe(swipe, touch?.clientX ?? swipe.xEnd);
    detailPageTouchSwipe = null;
  }, { capture: true, passive: true });
  document.addEventListener("touchcancel", event => {
    const swipe = detailPageTouchSwipe, touch = [...event.changedTouches].find(point => point.identifier === swipe?.id);
    if (swipe) navigateDetailTabBySwipe(swipe, touch?.clientX ?? swipe.xEnd);
    detailPageTouchSwipe = null;
  }, { capture: true, passive: true });
  const gamesSwipeStart = (x, y, target, id) => {
    if (page === "statistics" && !statsSubpage && !target?.closest?.("input, select, textarea, dialog, [data-stats-view], #bottom-bar, nav")) { gamesSwipe = { id, x, y, tab: statsView, stats: true }; return; }
    if (page !== "games" || !target?.closest?.(".games-page") || target.closest("input, select, textarea, dialog, [data-games-view], .watchlist-view-toggle")) { gamesSwipe = null; return; }
    gamesSwipe = { id, x, y, tab: gamesTab };
  };
  const gamesSwipeEnd = (x, y, id) => {
    const swipe = gamesSwipe; if (!swipe || (id != null && swipe.id != null && swipe.id !== id)) return;
    gamesSwipe = null;
    const dx = x - swipe.x, dy = y - swipe.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
    if (swipe.stats) { const next = dx < 0 ? "detailed" : "overall"; if (next !== statsView) { statsView = next; render(); window.scrollTo({ top: 0, behavior: "auto" }); } return; }
    if (dx < 0 && swipe.tab === "ongoing") changeGamesTab("upcoming");
    else if (dx > 0 && swipe.tab === "upcoming") changeGamesTab("ongoing");
  };
  document.addEventListener("touchstart", event => {
    if (event.touches.length !== 1) { gamesSwipe = null; return; }
    const touch = event.touches[0]; gamesSwipeStart(touch.clientX, touch.clientY, event.target, touch.identifier);
  }, { passive: true });
  document.addEventListener("touchend", event => { const touch = event.changedTouches[0]; if (touch) gamesSwipeEnd(touch.clientX, touch.clientY, touch.identifier); }, { passive: true });
  // Android WebView fires touchcancel once it starts a scroll, so judge the swipe by the last touchmove position.
  document.addEventListener("touchmove", event => { const touch = event.touches[0]; if (gamesSwipe && touch) { gamesSwipe.lx = touch.clientX; gamesSwipe.ly = touch.clientY; } }, { passive: true });
  document.addEventListener("touchcancel", () => { const swipe = gamesSwipe; if (swipe && swipe.lx != null) gamesSwipeEnd(swipe.lx, swipe.ly, swipe.id); gamesSwipe = null; }, { passive: true });
  document.addEventListener("pointerdown", event => { if (event.pointerType === "mouse" && event.isPrimary && event.button === 0) gamesSwipeStart(event.clientX, event.clientY, event.target, event.pointerId); }, { passive: true });
  document.addEventListener("pointerup", event => { if (event.pointerType === "mouse") gamesSwipeEnd(event.clientX, event.clientY, event.pointerId); }, { passive: true });
  document.addEventListener("pointercancel", () => { gamesSwipe = null; }, { passive: true });
  let navTouchDrag = null;
  const handleNavTouchMove = event => {
    const drag = navTouchDrag;
    const touch = drag && [...event.changedTouches].find(point => point.identifier === drag.identifier);
    if (!drag || !touch) return;
    if (!drag.moved && Math.abs(touch.clientY - drag.startY) < 7) return;
    drag.moved = true;
    event.preventDefault();
    drag.row.classList.add("dragging");
    const target = document.elementFromPoint(touch.clientX, touch.clientY)?.closest("[data-nav-row]");
    if (!target || target === drag.row || target.parentElement !== drag.row.parentElement) return;
    const rect = target.getBoundingClientRect();
    target.parentElement.insertBefore(drag.row, touch.clientY < rect.top + rect.height / 2 ? target : target.nextSibling);
  };
  document.addEventListener("touchstart", event => {
    if (navTouchDrag || event.touches.length !== 1) return;
    const handle = event.target.closest?.(".nav-layout-row .drag-handle");
    const row = handle?.closest("[data-nav-row]");
    if (!handle || !row) return;
    const touch = event.touches[0];
    navTouchDrag = { identifier: touch.identifier, row, startY: touch.clientY, moved: false, wasDraggable: row.draggable };
    row.draggable = false;
    document.addEventListener("touchmove", handleNavTouchMove, { passive: false });
  }, { passive: true });
  const finishNavTouchDrag = event => {
    const drag = navTouchDrag;
    if (!drag || (event && ![...event.changedTouches].some(touch => touch.identifier === drag.identifier))) return;
    navTouchDrag = null;
    document.removeEventListener("touchmove", handleNavTouchMove);
    drag.row.classList.remove("dragging");
    drag.row.draggable = drag.wasDraggable;
    if (!drag.moved) return;
    const list = drag.row.closest("#nav-bar-arrangement-list");
    if (!list) return;
    prefs.navBar.order = [...list.querySelectorAll("[data-nav-row]")].map(row => row.dataset.navRow);
    persist({ meta: true }); applyPreferences(); render();
  };
  document.addEventListener("touchend", finishNavTouchDrag);
  document.addEventListener("touchcancel", finishNavTouchDrag);
  document.addEventListener("dragstart", event => {
    const row = event.target.closest("[data-nav-row], [data-source-row]");
    if (!row || !event.dataTransfer) return;
    const kind = row.hasAttribute("data-nav-row") ? "nav" : "source";
    const key = row.dataset.navRow || row.dataset.sourceRow;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", `${kind}:${key}`);
    row.classList.add("dragging");
  });
  document.addEventListener("dragend", event => event.target.closest("[data-nav-row], [data-source-row]")?.classList.remove("dragging"));
  document.addEventListener("dragover", event => {
    if (event.target.closest("[data-nav-row], [data-source-row]")) event.preventDefault();
  });
  document.addEventListener("drop", event => {
    const targetRow = event.target.closest("[data-nav-row], [data-source-row]");
    if (!targetRow || !event.dataTransfer) return;
    event.preventDefault();
    const [kind, key] = event.dataTransfer.getData("text/plain").split(":");
    if (kind === "nav" && targetRow.dataset.navRow) {
      prefs.navBar.order = moveInOrder([...prefs.navBar.order], key, null, targetRow.dataset.navRow); persist({ meta: true }); applyPreferences(); render();
    } else if (kind === "source" && targetRow.dataset.sourceRow) {
      prefs.metadataSourceOrder = moveInOrder([...prefs.metadataSourceOrder], key, null, targetRow.dataset.sourceRow); persist({ meta: true }); render();
    }
  });
  document.addEventListener("input", event => {
    if (event.target.matches("[data-detail-notes]")) {
      const item = itemById(detailItemId);
      if (item) { item.notes = event.target.value; item.updatedAt = Date.now(); persist({ ids: [item.id] }); }
      return;
    }
    if (event.target.matches("[data-settings-index-search]")) {
      const query = event.target.value.trim().toLowerCase();
      let hasMatch = false;
      document.querySelectorAll("[data-settings-index-result]").forEach(result => {
        const matches = Boolean(query) && result.dataset.searchValue.includes(query);
        result.hidden = query !== "" && !matches;
        hasMatch ||= matches;
      });
      const results = $("[data-settings-index-results]");
      const categories = $("[data-settings-index-categories]");
      const empty = $("[data-settings-index-empty]");
      if (results) results.hidden = query === "";
      if (categories) categories.hidden = query !== "";
      if (empty) empty.hidden = query === "" || hasMatch;
      return;
    }
    if (event.target.matches("[data-settings-search]")) {
      const query = event.target.value.trim().toLowerCase();
      document.querySelectorAll(".settings-section").forEach(section => {
        const rows = [...section.querySelectorAll("[data-setting-search-row]")];
        rows.forEach(row => { row.hidden = query !== "" && !row.dataset.settingSearchRow.includes(query); });
        section.hidden = rows.length > 0 && rows.every(row => row.hidden);
      });
      let hasGlobalMatch = false;
      document.querySelectorAll("[data-settings-global-result]").forEach(result => {
        const matches = query !== "" && result.dataset.searchValue.includes(query);
        result.hidden = !matches;
        hasGlobalMatch ||= matches;
      });
      const globalResults = $("[data-settings-global-results]");
      if (globalResults) globalResults.hidden = !hasGlobalMatch;
      return;
    }
    if (event.target.matches?.("[data-log-search]")) { logQuery = event.target.value; clearTimeout(logSearchTimer); logSearchTimer = setTimeout(render, 220); return; } // debounced: a full page render per keystroke made typing laggy on phones
    if (event.target.id === "explore-source-search") {
      const query = event.target.value.trim().toLowerCase();
      const rows = $$("[data-explore-search]");
      let matches = 0;
      rows.forEach(row => { row.hidden = query !== "" && !row.dataset.exploreSearch.includes(query); if (!row.hidden) matches++; });
      const noEnabledSources = $("#explore-no-enabled-sources");
      const noMatches = $("#explore-no-sources");
      if (noEnabledSources) noEnabledSources.hidden = rows.length > 0;
      if (noMatches) noMatches.hidden = query === "" || matches > 0 || rows.length === 0;
      return;
    }
    if (event.target.matches?.("[data-library-search]")) {
      libraryState.query = event.target.value;
      clearTimeout(searchRenderTimer);
      searchRenderTimer = setTimeout(() => { const caret = event.target.selectionStart; render(); const input = $("[data-library-search]"); if (input) { input.focus({ preventScroll: true }); try { input.setSelectionRange(caret, caret); } catch (_) {} } }, 160);
      return;
    }
    if (event.target.matches?.("[data-favorites-search]")) {
      const input = event.target, caret = input.selectionStart;
      window.SplitAppPages.setFavoritesQuery?.(input.value);
      clearTimeout(searchRenderTimer);
      searchRenderTimer = setTimeout(() => { render(); const next = $("[data-favorites-search]"); if (next) { next.focus({ preventScroll: true }); try { next.setSelectionRange(caret, caret); } catch (_) {} } }, 140);
      return;
    }
    if (event.target.id === "global-search") {
      libraryQuery = event.target.value;
      const clearButton = $("[data-clear-collection-search]");
      if (clearButton) clearButton.hidden = !libraryQuery;
      clearTimeout(searchRenderTimer);
      searchRenderTimer = setTimeout(() => refreshSearchResults("dashboard", "#collection-results"), 120);
      return;
    }
    if (event.target.id === "library-search") {
      libraryQuery = event.target.value;
      window.SplitAppPages.resetSearchWindow?.();
      const clearButton = $("[data-clear-library-search]");
      if (clearButton) clearButton.hidden = !libraryQuery;
      clearTimeout(searchRenderTimer);
      searchRenderTimer = setTimeout(() => refreshSearchResults("search", "#search-results"), 120);
    }
  });
  document.addEventListener("submit", event => {
    const statusAdd = event.target.closest("[data-status-add]"), statusRename = event.target.closest("[data-status-rename]");
    if (statusAdd || statusRename) {
      event.preventDefault();
      const form = statusAdd || statusRename, key = form.dataset.statusAdd || form.dataset.statusRename, row = config.categories.find(entry => entry.key === key), name = String(new FormData(form).get(statusAdd ? "status-new" : "status-rename") || "").trim().replace(/\s+/g, " ");
      if (!row || !name) return;
      const old = statusRename ? form.dataset.statusOld : "";
      if (name === old) return;
      if (row.statuses.concat(row.baseStatuses || []).some(value => value.toLocaleLowerCase() === name.toLocaleLowerCase() && value !== old)) { toast("That status already exists."); return; }
      if (statusAdd) { statusOptions.custom[key] = [...(statusOptions.custom[key] || []), name]; saveStatusOptions(); render(); toast("Status added."); return; }
      statusOptions.custom[key] = (statusOptions.custom[key] || []).map(value => value === old ? name : value); saveStatusOptions();
      const renamed = items.filter(item => item.category === key && item.status === old); renamed.forEach(item => { item.status = name; item.updatedAt = Date.now(); });
      if (renamed.length) persist({ ids: renamed.map(item => item.id) });
      render(); toast("Status renamed."); return;
    }
    if (event.target.id === "custom-source-form") { saveCustomSource(event); return; }
    if (event.target.id !== "dashboard-filter-form") return;
    event.preventDefault();
    dashboardStatusFilter = event.target.elements.status.value || "all";
    prefs.dashboardStatusFilter = dashboardStatusFilter;
    prefs.dashboardLastStatus = dashboardStatusFilter;
    dashboardPlatformFilter = event.target.elements.platform.value || "all";
    prefs.dashboardPlatformFilter = dashboardPlatformFilter;
    prefs.dashboardView = event.target.elements.view?.value || prefs.dashboardView;
    persist({ meta: true });
    applyPreferences();
    closePopup($("#dashboard-filter-dialog"));
    render();
  });
  $("#bottom-bar").addEventListener("click", event => {
    const button = event.target.closest(".nav-button[data-page]");
    if (!button) return;
    settingsGroup = null;
    goto(button.dataset.page);
  });
  $("#sidebar-nav").addEventListener("click", event => {
    const button = event.target.closest(".sidebar-nav-button[data-sidebar-page]");
    if (!button) return;
    settingsGroup = null;
    goto(button.dataset.sidebarPage);
  });
  async function refreshCurrentPage() {
    if (page === "details") { await loadDetails({ force: true }); return; }
    if (page === "steam") { await loadSteamPage(true); return; }
    if (page === "discover") {
      if (prefs.metadataMode === "offline" || !navigator.onLine) { render(); return; }
      if (discoverQuery.trim()) { await discover({ forceRefresh: true }); return; }
      suggestionsCache = null;
      await loadDiscoverSuggestions(true);
      return;
    }
    // Statistics → Detailed: pulling down refreshes the Steam price of every saved game.
    if (page === "statistics" && statsView === "detailed") { await syncAllPrices(); return; }
    if (page === "settings" && ["metadata-sources", "source-options", "custom-source"].includes(settingsGroup)) refreshSourceRegistry();
    if (page === "library" || page === "games") syncUnsyncedGames();
    render();
  }
  // Long-press a Home card and drop it on another card to merge them into one Mix game
  // (e.g. a Steam entry onto its HowLongToBeat entry); the merged game re-fetches every pinned source, shown on the Sync page.
  function mergeIntoMix(sourceId, targetId) {
    const from = itemById(sourceId), to = itemById(targetId);
    if (!from || !to || from === to) return;
    backupBeforeBulk();
    const undoState = { from: cloneJson(from), to: cloneJson(to), fromIndex: items.indexOf(from), moved: history.filter(entry => String(entry.itemId) === String(from.id)) };
    const pinsOf = item => {
      const out = { ...(item.mixPins || {}) };
      if (item.metadataSource && item.metadataSource !== "mix" && item.providerId) out[item.metadataSource] = item.providerId;
      if (item.mixPrimary?.key) out[item.mixPrimary.key] = item.mixPrimary.providerId;
      return out;
    };
    const primary = to.metadataSource === "mix" ? to.mixPrimary : (to.metadataSource && to.providerId ? { key: to.metadataSource, providerId: to.providerId } : null);
    to.mixPins = { ...pinsOf(from), ...pinsOf(to) };
    if (primary) to.mixPrimary = primary;
    to.source = to.metadataSource = "mix";
    to.mixSourceKeys = [...new Set([...(to.mixSourceKeys || []), ...(from.mixSourceKeys || []), ...Object.keys(to.mixPins)])];
    to.progress = Math.max(Number(to.progress) || 0, Number(from.progress) || 0);
    if (!Number(to.rating) && Number(from.rating)) to.rating = from.rating;
    to.favorite = Boolean(to.favorite || from.favorite);
    history.forEach(entry => { if (String(entry.itemId) === String(from.id)) entry.itemId = to.id; });
    items = items.filter(entry => entry !== from);
    to.updatedAt = Date.now();
    logChange("merged", `Merged “${from.title}” into “${to.title}”`, [from.id]);
    persist();
    if (!startSyncJob([to])) enrichLibraryEntryWithMix(to, { ...to, source: "mix" }, "Merge");
    render();
    toastUndo(`Merged into “${to.title}”. Fetching from all enabled sources…`, () => {
      if (syncJob) { syncJob.queue = syncJob.queue.filter(entry => String(entry.id) !== String(to.id)); syncJob.entries = syncJob.entries.filter(entry => String(entry.id) !== String(to.id)); rebuildSyncIndex(syncJob); }
      const index = items.findIndex(entry => String(entry.id) === String(to.id));
      if (index >= 0) items[index] = undoState.to;
      items.splice(Math.min(undoState.fromIndex, items.length), 0, undoState.from);
      undoState.moved.forEach(entry => { entry.itemId = undoState.from.id; });
      persist({ ids: [undoState.to.id, undoState.from.id] }); render(); toast("Merge undone.");
    }, 10000);
  }
  (() => {
    let timer = 0, drag = null, start = null;
    const cardAt = (x, y, exceptId) => { const el = document.elementFromPoint(x, y)?.closest?.(".item-card[data-item]"); return el && el.dataset.item !== exceptId ? el : null; };
    const clear = () => { document.querySelectorAll(".mix-drop-target").forEach(el => { el.classList.remove("mix-drop-target"); el.style.outline = ""; }); };
    let finish = async (x, y, cancelled) => {
      clearTimeout(timer);
      if (!drag) { start = null; return; }
      const { id, ghost, source, moved } = drag; drag = null; start = null;
      ghost.remove(); source.style.opacity = ""; clear();
      if (cancelled) return;
      const target = cardAt(x, y, id);
      if (!target) { if (!moved) enterSelectMode(id); return; } // hold and release in place = select
      const from = itemById(id), to = itemById(target.dataset.item); if (!from || !to) return;
      if (await appConfirm(`Merge “${from.title}” into “${to.title}” as one Mix game? “${from.title}” will be removed and “${to.title}” fetches from both sources.`, { title: "Merge as Mix", confirmLabel: "Merge" })) mergeIntoMix(id, to.id);
    };
    document.addEventListener("pointerdown", event => {
      if ((page !== "dashboard" && page !== "library") || selectMode || (event.pointerType === "mouse" && event.button !== 0)) return;
      const card = event.target.closest?.(".item-card[data-item]"); if (!card || event.target.closest("[data-item-menu], .item-menu")) return;
      start = { x: event.clientX, y: event.clientY };
      clearTimeout(timer);
      if (page === "library") {
        const id = card.dataset.item;
        timer = setTimeout(() => { suppressHoldClick = id; enterSelectMode(id); }, 500);
        return;
      }
      timer = setTimeout(() => {
        const rect = card.getBoundingClientRect(), ghost = card.cloneNode(true);
        Object.assign(ghost.style, { position: "fixed", left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", margin: "0", zIndex: 9999, pointerEvents: "none", opacity: ".92", transform: "scale(.94)", boxShadow: "0 12px 30px rgba(0,0,0,.3)" });
        document.body.appendChild(ghost); card.style.opacity = ".4";
        drag = { id: card.dataset.item, ghost, source: card, dx: start.x - rect.left, dy: start.y - rect.top, sx: start.x, sy: start.y, moved: false };
        navigator.vibrate?.(25);
      }, 500);
    }, true);
    document.addEventListener("pointermove", event => {
      if (!drag) { if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) { clearTimeout(timer); start = null; } return; }
      if (Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) > 14) drag.moved = true;
      drag.ghost.style.left = event.clientX - drag.dx + "px"; drag.ghost.style.top = event.clientY - drag.dy + "px";
      clear(); const target = cardAt(event.clientX, event.clientY, drag.id);
      if (target) { target.classList.add("mix-drop-target"); target.style.outline = "3px solid var(--accent, #6355f5)"; }
    }, true);
    document.addEventListener("touchmove", event => { if (drag && event.cancelable) event.preventDefault(); }, { passive: false });
    document.addEventListener("pointerup", event => finish(event.clientX, event.clientY, false), true);
    document.addEventListener("pointercancel", event => finish(event.clientX, event.clientY, true), true);
    document.addEventListener("contextmenu", event => { if (drag || start) event.preventDefault(); }, true);
    // A drag must not also open the card it started on.
    document.addEventListener("click", event => { if (Date.now() - dragEndedAt < 400) { event.preventDefault(); event.stopPropagation(); } }, true);
    let dragEndedAt = 0;
    const baseFinish = finish; finish = async (...args) => { if (drag) dragEndedAt = Date.now(); return baseFinish(...args); };
  })();

  // ================= Library tools: undo, bulk select, fix match, cover picker, import duplicates =================

  // ---- Library history: what was added, removed, merged or restored, plus a drift check for unexplained losses ----
  const changeKey = `${storageKey}_changes`, snapshotKey = `${storageKey}_snapshot`;
  function logChange(action, detail, ids = []) {
    try {
      const list = JSON.parse(localStorage.getItem(changeKey) || "[]");
      const entry = { at: Date.now(), action, detail: String(detail || "").slice(0, 400), ids: ids.slice(0, 60).map(String) };
      list.unshift(entry);
      localStorage.setItem(changeKey, JSON.stringify(list.slice(0, 400)));
      window.SplitAppBackend?.appendLog?.("history", entry);
      fullLogs.history = null; // the page re-reads the file so the new entry shows without restarting the app
    } catch (_) {}
  }
  const titlesOf = list => { const names = list.map(entry => entry.title || entry).filter(Boolean); return names.slice(0, 6).join(", ") + (names.length > 6 ? ` and ${names.length - 6} more` : ""); };
  // Full logs come from savepoint-db/ (all history); the page shows the recent local copy first and swaps in the full list when it arrives.
  const fullLogs = { logcat: null, history: null }, fullLogLoading = new Set();
  let logQuery = "", logFrom = "", logTo = "", logSearchTimer = 0;
  const logStamp = entry => Date.parse(entry?.at) || Number(entry?.at) || 0;
  const normalizeLogRows = rows => (Array.isArray(rows) ? rows : []).map(entry => {
    if (entry?.level !== "error" || !/^App data restore failed:\s*(?:user cancelled folder selection|no storage folder was selected)\.?$/i.test(String(entry.message || ""))) return entry;
    return { ...entry, level: "warning", message: String(entry.message).replace(/^App data restore failed:/i, "App data restore cancelled:") };
  });
  function mergeLogLists(fromFile, local) {
    if (!Array.isArray(fromFile) || !fromFile.length) return Array.isArray(local) ? local : [];
    if (!Array.isArray(local) || !local.length) return fromFile;
    const seen = new Set(fromFile.map(entry => `${logStamp(entry)}|${entry.action || entry.level || ""}|${entry.detail || entry.message || ""}`));
    const extra = local.filter(entry => !seen.has(`${logStamp(entry)}|${entry.action || entry.level || ""}|${entry.detail || entry.message || ""}`));
    return extra.length ? [...extra, ...fromFile].sort((a, b) => logStamp(b) - logStamp(a)) : fromFile;
  }
  // Date filter popup (From / To) opened by the filter button next to the search box.
  function openLogFilter() {
    let dialog = $("#log-filter-dialog");
    if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "log-filter-dialog"; dialog.className = "choice-dialog log-filter-dialog"; document.body.appendChild(dialog); }
    dialog.innerHTML = `<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">FILTER</p><h2>Date range</h2></div><button class="choice-dialog-close" type="button" data-lf-close aria-label="Close">×</button></header>
      <div class="log-filter-body"><label><span>From</span><input type="date" data-lf-from value="${esc(logFrom)}"></label><label><span>To</span><input type="date" data-lf-to value="${esc(logTo)}"></label>
      <div class="log-filter-quick"><button type="button" class="button secondary small" data-lf-days="1">Today</button><button type="button" class="button secondary small" data-lf-days="7">Last 7 days</button><button type="button" class="button secondary small" data-lf-days="30">Last 30 days</button></div>
      <div class="log-filter-actions"><button type="button" class="button secondary" data-lf-clear>Clear</button><button type="button" class="button primary" data-lf-apply>Apply</button></div></div>`;
    const day = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    dialog.onclick = event => {
      if (event.target === dialog || event.target.closest("[data-lf-close]")) { closePopup(dialog); return; }
      const quick = event.target.closest("[data-lf-days]");
      if (quick) { const to = new Date(), from = new Date(); from.setDate(from.getDate() - (Number(quick.dataset.lfDays) - 1)); dialog.querySelector("[data-lf-from]").value = day(from); dialog.querySelector("[data-lf-to]").value = day(to); return; }
      if (event.target.closest("[data-lf-clear]")) { logFrom = ""; logTo = ""; closePopup(dialog); render(); return; }
      if (event.target.closest("[data-lf-apply]")) {
        logFrom = dialog.querySelector("[data-lf-from]").value; logTo = dialog.querySelector("[data-lf-to]").value;
        if (logFrom && logTo && logFrom > logTo) [logFrom, logTo] = [logTo, logFrom];
        closePopup(dialog); render();
      }
    };
    showPopup(dialog);
  }
  function loadFullLog(kind) {
    const read = window.SplitAppBackend?.readLog;
    if (!read || fullLogs[kind] || fullLogLoading.has(kind)) return;
    fullLogLoading.add(kind);
    read(kind).then(list => { fullLogs[kind] = kind === "logcat" ? normalizeLogRows(list) : Array.isArray(list) ? list : []; }).catch(() => { fullLogs[kind] = []; /* unreadable file: show this device's entries, and don't retry in a render loop */ }).finally(() => { fullLogLoading.delete(kind); if (page === "settings" && settingsGroup === kind) render(); });
  }
  async function clearLogKind(kind) {
    fullLogs[kind] = null;
    await window.SplitAppBackend?.clearLog?.(kind);
    if (!window.SplitAppBackend?.clearLog) localStorage.removeItem(kind === "logcat" ? `${storageKey}_log` : changeKey);
  }
  let snapshotTimer = 0;
  // This is a last-verified-startup baseline for crash/loss diagnostics, not
  // application data. Rewriting all library IDs after every scoped mutation
  // stalls large-library syncs on synchronous localStorage serialization.
  function saveLibrarySnapshot() {
    clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(() => { try { localStorage.setItem(snapshotKey, JSON.stringify(Object.fromEntries(items.map(item => [String(item.id), String(item.title || "")])))); } catch (_) {} }, 4000);
  }
  // Called after the library finished loading: anything that left since last time without a recorded reason is logged.
  function checkLibraryDrift() {
    try {
      const previous = JSON.parse(localStorage.getItem(snapshotKey) || "null");
      if (previous && items.length) {
        const have = new Set(items.map(item => String(item.id)));
        const explained = new Set(JSON.parse(localStorage.getItem(changeKey) || "[]").flatMap(entry => entry.ids || []));
        const lost = Object.entries(previous).filter(([id]) => !have.has(id) && !explained.has(id));
        if (lost.length) logChange("lost", `${lost.length} ${lost.length === 1 ? "game is" : "games are"} missing without a recorded removal: ${titlesOf(lost.map(([, title]) => title))}`, lost.map(([id]) => id));
      }
    } catch (_) {}
    saveLibrarySnapshot();
    applyDefaultGoals();
  }
  // Time-to-beat -> goal: a game with no goal gets its HowLongToBeat Main story + extras hours (main story if that is missing); an automatic goal follows later updates, a goal you set yourself is never touched.
  function applyDefaultGoal(item) {
    const facts = { ...(item?.cachedDetails?.facts || {}), ...(item?.facts || {}) };
    const completed = item?.status === "Completed";
    const useExtrasDefault = completed && item.completionTarget === "extrasHours";
    // A finished game keeps the section it was finished on; every other game prefers Main story + extras, also when it replaces an earlier main-story goal.
    const preferred = completed && (item.completionTarget || Number(item.goal)) ? [item.completionTarget || "mainHours"] : [];
    const targetKey = [...preferred, "extrasHours", "mainHours", "completionistHours"].find(key => Number(facts[key]) > 0) || "";
    const hours = Number(facts[targetKey]) || 0;
    if (!hours) return false;
    const goal = Number(item.goal) || 0;
    // A goal the user set stays; but a game Quick setup just marked Completed still waits for its Main story + extras hours.
    const waitingForQuickSetup = useExtrasDefault && item.quickSetupPending;
    if (goal && !(item.goalAutoValue && goal === Number(item.goalAutoValue)) && !waitingForQuickSetup) return false;
    const changed = goal !== hours || (item.quickSetupCompleted && Number(item.progress) < hours);
    // The selected time-to-beat section is remembered so the details page and the status follow it.
    if (!completed || !item.completionTarget) item.completionTarget = targetKey;
    item.goal = hours; item.goalAutoValue = hours;
    if (useExtrasDefault) {
      item.completionTargetHours = hours;
      item.progress = Math.max(Number(item.progress) || 0, hours);
      delete item.quickSetupCompleted; delete item.quickSetupPending;
    }
    return changed;
  }
  // Covers that came from different sources are kept in the Screenshots gallery too (appended, so saved image indexes stay valid).
  function ensureCoverGallery(item) {
    const details = item?.cachedDetails; if (!details || typeof details !== "object") return false;
    const urls = [...new Set([item.customCover, details.portraitImage, details.image, details.landscapeImage, details.backgroundImage, item.image, item.backdrop].filter(url => /^https?:/i.test(url || "")))];
    if (!urls.length) return false;
    if (!Array.isArray(details.sections)) details.sections = [];
    let section = details.sections.find(entry => entry.kind === "gallery" && /screenshot/i.test(entry.title || "")) || details.sections.find(entry => entry.kind === "gallery");
    if (!section) { section = { title: "Screenshots", kind: "gallery", items: [] }; details.sections.push(section); }
    const have = new Set((section.items || []).map(entry => entry.image || entry.url));
    let added = false;
    urls.forEach(url => { if (!have.has(url)) { section.items.push({ title: "Cover", image: url, url }); added = true; } });
    return added;
  }
  function applyDefaultGoals() {
    const changed = items.filter(item => item.category === "game" && (applyDefaultGoal(item) | ensureCoverGallery(item))).map(item => item.id);
    if (changed.length) persist({ ids: changed });
  }
  function cloneJson(value) { return JSON.parse(JSON.stringify(value)); }
  // Toast with an Undo button (a few seconds to take the action back).
  function toastUndo(message, undo, ms = 8000) {
    const node = $("#toast"); node.textContent = "";
    const label = document.createElement("span"); label.textContent = message;
    const button = document.createElement("button"); button.type = "button"; button.className = "toast-undo"; button.textContent = "Undo";
    button.addEventListener("click", async event => {
      event.stopPropagation(); node.classList.remove("show", "has-action");
      try { await undo(); } catch (error) { recordLog("error", `Undo failed: ${error?.message || error}`); toast("Could not undo that."); }
    });
    node.append(label, button); node.classList.add("show", "has-action");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove("show", "has-action"), ms);
  }
  // Automatic backup before bulk changes (throttled; follows the "Backup before destructive actions" setting).
  function backupBeforeBulk() {
    if (!prefs.backupBeforeDestructive || Date.now() - lastAutoBackup < 60000) return;
    lastAutoBackup = Date.now();
    try { exportList({ silent: true }); } catch (_) {}
  }
  function removeItemsWithUndo(list, message) {
    const removed = list.map(entry => ({ item: cloneJson(entry), index: items.indexOf(entry) })).filter(row => row.index >= 0);
    if (!removed.length) return;
    backupBeforeBulk();
    const ids = new Set(removed.map(row => String(row.item.id)));
    const deletedAt = Date.now();
    if (!writeTrash([...removed.map(row => ({ item: row.item, index: row.index, deletedAt })), ...readTrash()])) { toast("Recently deleted is full, so nothing was deleted. Empty it in Settings and try again."); return; }
    items = items.filter(entry => !ids.has(String(entry.id)));
    if (syncJob) { syncJob.queue = syncJob.queue.filter(entry => !ids.has(String(entry.id))); syncJob.entries = syncJob.entries.filter(entry => !ids.has(String(entry.id))); rebuildSyncIndex(syncJob); }
    logChange("removed", `Removed ${titlesOf(removed.map(row => row.item))}`, [...ids]);
    persist({ removed: [...ids] }); render();
    toastUndo(message || `Removed ${removed.length} ${removed.length === 1 ? "game" : "games"}.`, () => {
      removed.sort((a, b) => a.index - b.index).forEach(row => items.splice(Math.min(row.index, items.length), 0, row.item));
      writeTrash(readTrash().filter(row => row.deletedAt !== deletedAt || !ids.has(String(row.item?.id))));
      logChange("restored", `Undo: restored ${titlesOf(removed.map(row => row.item))}`, [...ids]);
      persist({ ids: [...ids] }); render(); toast("Restored.");
    }, 30000);
  }

  // ---- Bulk select (hold a card and release without moving, or use the select button) ----
  function enterSelectMode(id) {
    selectMode = true; selectedIds.clear(); if (id != null) selectedIds.add(String(id));
    document.body.classList.add("select-mode"); applySelectionUI(); navigator.vibrate?.(15);
  }
  function exitSelectMode() { selectMode = false; selectedIds.clear(); document.body.classList.remove("select-mode"); applySelectionUI(); }
  function applySelectionUI() {
    document.querySelectorAll(".item-card[data-item]").forEach(card => card.classList.toggle("is-selected", selectMode && selectedIds.has(card.dataset.item)));
    let bar = $("#select-bar");
    if (!selectMode) { bar?.remove(); $("#select-toggle")?.classList.remove("is-active"); $("[data-library-select-toggle]")?.classList.remove("is-active"); return; }
    $("#select-toggle")?.classList.add("is-active"); $("[data-library-select-toggle]")?.classList.add("is-active");
    if (!bar) {
      bar = document.createElement("div"); bar.id = "select-bar"; bar.className = "select-bar"; bar.setAttribute("role", "toolbar");
      bar.innerHTML = '<span class="select-count" data-select-count></span><button type="button" data-select-act="status" aria-label="Change status" title="Change status"><i data-lucide="list-checks" aria-hidden="true"></i><span>Status</span></button><button type="button" data-select-act="favorite" aria-label="Toggle favorites" title="Toggle favorites"><i data-lucide="heart" aria-hidden="true"></i></button><button type="button" data-select-act="delete" class="danger" aria-label="Move to recycle bin" title="Move to recycle bin"><i data-lucide="trash-2" aria-hidden="true"></i></button><button type="button" data-select-act="done" aria-label="Done selecting" title="Done"><i data-lucide="check" aria-hidden="true"></i></button>';
      document.body.appendChild(bar); bar.addEventListener("click", onSelectBarClick);
      window.lucide?.createIcons?.({ root: bar, attrs: { "aria-hidden": "true" } });
    }
    const countNode = bar.querySelector("[data-select-count]"); countNode.textContent = `${selectedIds.size} ✓`; countNode.setAttribute("aria-label", `${selectedIds.size} selected`);
    bar.querySelectorAll('[data-select-act="status"],[data-select-act="favorite"],[data-select-act="delete"]').forEach(button => { button.disabled = selectedIds.size === 0; });
    { const favButton = bar.querySelector('[data-select-act="favorite"]'); if (favButton) { const chosen = selectedItems(); const allFavorite = chosen.length > 0 && chosen.every(item => item.favorite); favButton.classList.toggle("is-all-favorite", allFavorite); favButton.setAttribute("aria-pressed", String(allFavorite)); const label = allFavorite ? "Remove from favorites" : "Add to favorites"; favButton.setAttribute("aria-label", label); favButton.title = label; } }
  }
  const selectedItems = () => items.filter(item => selectedIds.has(String(item.id)));
  async function onSelectBarClick(event) {
    const act = event.target.closest("[data-select-act]")?.dataset.selectAct; if (!act) return;
    const list = selectedItems();
    if (act === "done") { exitSelectMode(); return; }
    if (act === "all") {
      if (page === "library") (window.SplitAppPages.libraryRows?.() || []).forEach(item => selectedIds.add(String(item.id)));
      else document.querySelectorAll(".item-card[data-item]").forEach(card => selectedIds.add(card.dataset.item));
      applySelectionUI(); return;
    }
    if (!list.length) return;
    if (act === "favorite") {
      const makeFavorite = list.some(item => !item.favorite);
      const before = list.map(item => [item, Boolean(item.favorite), item.updatedAt]);
      list.forEach(item => { item.favorite = makeFavorite; item.updatedAt = Date.now(); });
      logChange("favorite", `${makeFavorite ? "Favorited" : "Unfavorited"} ${titlesOf(list)}`, list.map(item => item.id));
      persist({ ids: list.map(item => item.id) }); exitSelectMode(); render();
      toastUndo(makeFavorite ? `Added ${list.length} to favorites.` : `Removed ${list.length} from favorites.`, () => { before.forEach(([item, fav, at]) => { item.favorite = fav; item.updatedAt = at; }); persist({ ids: list.map(item => item.id) }); render(); });
    } else if (act === "delete") {
      if (!(await appConfirm(`Remove ${list.length} ${list.length === 1 ? "game" : "games"} from your collection?`, { title: "Remove games", confirmLabel: "Remove", danger: true }))) return;
      exitSelectMode(); removeItemsWithUndo(list);
    } else if (act === "status") {
      const bulkStatusIcons = { Playing: "gamepad-2", Upcoming: "calendar-clock", Backlog: "bookmark", "On Hold": "circle-pause", Dropped: "circle-x", Completed: "circle-check" };
      const statuses = [...new Set(category("game")?.statuses || ["Backlog", "Playing", "On Hold", "Dropped", "Completed", "Upcoming"])];
      let dialog = $("#bulk-status-dialog");
      if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "bulk-status-dialog"; dialog.className = "ios-action-sheet"; document.body.appendChild(dialog); }
      dialog.innerHTML = `<div class="ios-action-group"><p>Set ${list.length} ${list.length === 1 ? "game" : "games"} to…</p>${statuses.map(status => `<button type="button" data-bulk-status="${esc(status)}"><i data-lucide="${bulkStatusIcons[status] || "circle-dot"}" aria-hidden="true"></i><span>${esc(status)}</span></button>`).join("")}</div><div class="ios-action-group"><button type="button" data-bulk-status=""><i data-lucide="x" aria-hidden="true"></i><span>Cancel</span></button></div>`;
      window.lucide?.createIcons?.({ root: dialog, attrs: { "aria-hidden": "true" } });
      dialog.onclick = event2 => {
        if (event2.target === dialog) { closePopup(dialog); return; }
        const choice = event2.target.closest("[data-bulk-status]"); if (!choice) return;
        const status = choice.dataset.bulkStatus; closePopup(dialog);
        if (status) applyBulkStatus(list, status);
      };
      showPopup(dialog);
    }
  }
  function applyBulkStatus(list, status) {
    backupBeforeBulk();
    const before = list.map(item => ({ item, status: item.status, progress: item.progress, lastProgressAt: item.lastProgressAt, updatedAt: item.updatedAt }));
    const addedHistory = [];
    list.forEach(item => {
      if (item.status === status) return;
      item.status = status; item.updatedAt = Date.now();
      if (status === "Completed" && Number(item.goal) > 0) item.progress = Math.max(Number(item.progress) || 0, Number(item.goal));
      if (status === "Backlog") { item.progress = 0; delete item.lastProgressAt; }
      if (["Dropped", "Completed", "On Hold", "Playing", "Upcoming"].includes(status)) { const entry = { itemId: item.id, title: item.title, action: status, status, at: Date.now() }; history.unshift(entry); addedHistory.push(entry); }
    });
    logChange("status", `Marked ${list.length} as ${status}: ${titlesOf(list)}`, list.map(item => item.id));
    persist({ ids: list.map(item => item.id) }); exitSelectMode(); render();
    toastUndo(`Marked ${list.length} as ${status}.`, () => {
      before.forEach(row => { row.item.status = row.status; row.item.progress = row.progress; if (row.lastProgressAt === undefined) delete row.item.lastProgressAt; else row.item.lastProgressAt = row.lastProgressAt; row.item.updatedAt = row.updatedAt; });
      history = history.filter(entry => !addedHistory.includes(entry));
      persist({ ids: list.map(item => item.id) }); render();
    });
  }
  document.addEventListener("click", event => {
    if (!selectMode || (page !== "dashboard" && page !== "library")) return;
    const card = event.target.closest?.(".item-card[data-item]");
    if (!card) return;
    if (suppressHoldClick === card.dataset.item) { suppressHoldClick = ""; event.preventDefault(); event.stopPropagation(); return; }
    event.preventDefault(); event.stopPropagation();
    selectedIds.has(card.dataset.item) ? selectedIds.delete(card.dataset.item) : selectedIds.add(card.dataset.item);
    applySelectionUI();
  }, true);
  document.addEventListener("click", event => {
    if (event.target.closest?.("#select-toggle,[data-library-select-toggle]")) { event.preventDefault(); event.stopPropagation(); selectMode ? exitSelectMode() : enterSelectMode(); }
  }, true);

  // ---- Fix match: pick the right entry for any source, or unlink one ----
  function resetMixCheck(item) { delete item.mixCheckedAt; delete item.mixCheckedSources; delete item.mixFailedAt; }
  function resyncAfterRelink(item, message) {
    resetMixCheck(item); delete item.matchReview; delete item.mixNoMatch; item.relinkFresh = true;
    // Saved copies of the old source's artwork would mask the new match's cover.
    ["localImageData", "localPortraitData", "localThumbnailData", "localLandscapeData", "thumbnailPath", "thumbnailMime", "localImageFiles", "localImageFingerprint"].forEach(key => delete item[key]); item.updatedAt = Date.now(); persist({ ids: [item.id] });
    if (!startSyncJob([item])) enrichLibraryEntryWithMix(item, { ...item, source: item.metadataSource }, "Fix match");
    render(); toast(message);
  }
  function openFixMatch(id) {
    const item = itemById(String(id)); if (!item) return;
    const sources = (window.SplitAppSources?.available("game", prefs) || []);
    if (!sources.length) { toast("Enable a metadata source first."); return; }
    let dialog = $("#fix-match-dialog");
    if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "fix-match-dialog"; dialog.className = "choice-dialog fix-match-dialog"; document.body.appendChild(dialog); }
    const state = { id: item.id, key: sources[0].key, rows: [], busy: false, message: "" };
    // Shows the name of the game each source is linked to (not only its id) so a wrong link is visible at a glance.
    const linkedLabel = key => { const current = itemById(String(state.id)), link = (current?.sourceIds || {})[key], name = current?.sourceMeta?.[key]?.title; return link ? `Linked${name ? ` · ${esc(name)}` : ""} <span class="fix-match-id">(${esc(String(link).replace(/^app:/, "#"))})</span>` : current?.mixNoMatch?.[key] ? "No match found" : "Not linked"; };
    const paint = () => {
      const current = itemById(String(state.id)); if (!current) return;
      const linkedCount = Object.keys(current.sourceIds || {}).length;
      const row = state.preview != null ? state.rows[state.preview] : null;
      if (row) {
        const sourceName = sources.find(source => source.key === state.key)?.name || state.key;
        const facts = [["Source", sourceName], ["Year", row.year], ["ID", String(row.providerId).replace(/^app:/, "#")], ["Platforms", Array.isArray(row.platforms) ? row.platforms.join(", ") : row.platforms], ["Developer", row.developer], ["Genre", Array.isArray(row.genres) ? row.genres.join(", ") : row.genre]].filter(([, value]) => value);
        dialog.innerHTML = `<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">IS THIS THE RIGHT GAME?</p><h2>${esc(current.title)}</h2></div><button class="choice-dialog-close" type="button" data-fix-close aria-label="Close">×</button></header>
          <div class="fix-match-body fix-match-preview">
            <div class="fix-match-preview-head">${row.image ? `<img src="${esc(row.image)}" alt="" data-onerror="hide">` : `<span class="fix-match-preview-noart">No cover</span>`}<div><small>${esc(sourceName)} result</small><h3>${esc(row.title)}</h3><dl>${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl></div></div>
            ${row.description || row.subtitle ? `<p class="fix-match-preview-desc">${esc(row.description || row.subtitle)}</p>` : `<p class="fix-match-status">This source gave no description. Check the title, year and cover.</p>`}
            <div class="fix-match-preview-compare"><span>Your game</span><strong>${esc(current.title)}${current.year ? ` · ${esc(current.year)}` : ""}</strong></div>
            <div class="fix-match-preview-actions">${row.url ? `<a class="button secondary" href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">Open source page ↗</a>` : ""}<button type="button" class="button secondary" data-fix-back>Back</button><button type="button" class="button primary" data-fix-use="${state.preview}">Use this match</button></div>
          </div>`;
        return;
      }
      dialog.innerHTML = `<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">FIX MATCH</p><h2>${esc(current.title)}</h2></div><button class="choice-dialog-close" type="button" data-fix-close aria-label="Close">×</button></header>
        <div class="fix-match-body">
          <div class="fix-match-links">${sources.map(source => `<div class="fix-match-link"><strong>${esc(source.name)}</strong><small>${linkedLabel(source.key)}${current.mixSkip?.[source.key] ? " · skipped" : ""}</small>${(current.sourceIds || {})[source.key] && linkedCount > 1 ? `<button type="button" class="button secondary small" data-fix-unlink="${esc(source.key)}">Unlink</button>` : current.mixSkip?.[source.key] ? `<button type="button" class="button secondary small" data-fix-unskip="${esc(source.key)}">Allow</button>` : ""}</div>`).join("")}</div>
          <div class="fix-match-search"><select data-fix-source aria-label="Source">${sources.map(source => `<option value="${esc(source.key)}"${source.key === state.key ? " selected" : ""}>${esc(source.name)}</option>`).join("")}</select><input type="search" data-fix-query value="${esc(state.query ?? current.title)}" placeholder="Search this source" autocomplete="off"><button type="button" class="button primary small" data-fix-search>Search</button></div>
          <p class="fix-match-status" role="status">${esc(state.message)}</p>
          <ul class="fix-match-results">${state.rows.map((row, index) => `<li><span class="fix-match-art">${row.image ? `<img src="${esc(row.image)}" alt="" loading="lazy" data-onerror="hide">` : ""}</span><span class="fix-match-copy"><strong>${esc(row.title)}</strong><small>${esc([row.year, row.description].filter(Boolean).join(" · ") || row.providerId)}</small></span><button type="button" class="button secondary small" data-fix-view="${index}">View</button><button type="button" class="button primary small" data-fix-use="${index}">Use</button></li>`).join("")}</ul>
        </div>`;
    };
    const search = async () => {
      const query = dialog.querySelector("[data-fix-query]")?.value.trim() || ""; state.query = query; state.key = dialog.querySelector("[data-fix-source]")?.value || state.key;
      if (!query) return; state.message = "Searching…"; state.rows = []; state.preview = null; paint();
      try { state.rows = (await window.SplitAppDiscovery.searchSource(query, "game", detailSettings(), state.key)).slice(0, 15); state.message = state.rows.length ? "Pick the right one." : "No results from this source."; }
      catch (error) { state.message = error?.message || "Search failed."; }
      paint();
    };
    dialog.onclick = event => {
      const current = itemById(String(state.id)); if (!current) return;
      if (event.target === dialog || event.target.closest("[data-fix-close]")) { closePopup(dialog); return; }
      if (event.target.closest("[data-fix-search]")) { search(); return; }
      const view = event.target.closest("[data-fix-view]"); if (view) { state.preview = Number(view.dataset.fixView); paint(); dialog.scrollTop = 0; return; }
      if (event.target.closest("[data-fix-back]")) { state.preview = null; paint(); return; }
      const use = event.target.closest("[data-fix-use]");
      if (use) {
        const row = state.rows[Number(use.dataset.fixUse)]; if (!row) return; const key = state.key, providerId = String(row.providerId);
        current.sourceIds = { ...(current.sourceIds || {}), [key]: providerId }; current.mixPins = { ...(current.mixPins || {}), [key]: providerId };
        current.sourceMeta = { ...(current.sourceMeta || {}), [key]: { title: row.title, year: row.year || "", url: row.url || "", image: row.image || "" } };
        if (current.mixSkip) delete current.mixSkip[key];
        if (current.metadataSource === key) current.providerId = providerId;
        if (current.metadataSource === "mix" && current.mixPrimary?.key === key) current.mixPrimary = { key, providerId };
        closePopup(dialog); resyncAfterRelink(current, `Linked “${row.title}”. Fetching details…`); return;
      }
      const unlink = event.target.closest("[data-fix-unlink]");
      if (unlink) {
        const key = unlink.dataset.fixUnlink;
        if (current.sourceIds) delete current.sourceIds[key]; if (current.mixPins) delete current.mixPins[key]; if (current.sourceMeta) delete current.sourceMeta[key];
        current.mixSkip = { ...(current.mixSkip || {}), [key]: true };
        if (current.mixPrimary?.key === key) delete current.mixPrimary;
        if (current.metadataSource === key) { const other = Object.entries(current.sourceIds || {})[0]; if (other) { current.metadataSource = "mix"; current.providerId = other[1]; current.mixPrimary = { key: other[0], providerId: other[1] }; } }
        closePopup(dialog); resyncAfterRelink(current, "Source unlinked. Refreshing details…"); return;
      }
      const unskip = event.target.closest("[data-fix-unskip]");
      if (unskip) { delete current.mixSkip?.[unskip.dataset.fixUnskip]; resetMixCheck(current); persist({ ids: [current.id] }); paint(); }
    };
    dialog.onchange = event => { if (event.target.matches("[data-fix-source]")) { state.key = event.target.value; state.rows = []; state.preview = null; state.message = ""; paint(); } };
    dialog.onkeydown = event => { if (event.key === "Enter" && event.target.matches("[data-fix-query]")) { event.preventDefault(); search(); } };
    paint(); showPopup(dialog);
  }

  // ---- Cover picker ----
  // Every picture this game has, as { url, src }: `url` is what gets saved as the cover, `src` is what is shown (the on-device copy when one exists, so the picker works offline).
  function coverCandidates(item, local = {}) {
    const details = item.cachedDetails || {}, rows = [];
    const add = (url, ...paths) => {
      if (!/^https?:/i.test(url || "") || rows.some(row => row.url === url)) return;
      const src = paths.map(path => (path === "@portrait" ? item.localPortraitData || item.localThumbnailData : path === "@landscape" ? item.localLandscapeData : local[path])).find(Boolean) || local[`imageUrl:${url}`] || "";
      // Profile cover choices are restricted to artwork already saved locally.
      if (src && src !== url) rows.push({ url, src });
    };
    const steamId = String((item.sourceIds || {}).steamdb || (item.metadataSource === "steamdb" ? item.providerId : "") || "").replace(/^app:/, "");
    if (steamId) ["https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/" + steamId + "/library_600x900.jpg", "https://cdn.cloudflare.steamstatic.com/steam/apps/" + steamId + "/library_600x900.jpg", "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/" + steamId + "/library_hero.jpg"].forEach(url => add(url));
    add(details.portraitImage, "cachedDetails.portraitImage", "@portrait"); add(details.image, "cachedDetails.image", "@portrait");
    add(details.landscapeImage, "cachedDetails.landscapeImage", "@landscape"); add(details.backgroundImage, "cachedDetails.backgroundImage", "@landscape");
    add(item.image, "image", "@portrait"); add(item.backdrop, "backdrop", "@landscape");
    (details.sections || []).forEach((section, sectionIndex) => { if (section.kind !== "gallery") return; (section.items || []).slice(0, 30).forEach((entry, index) => add(entry.image, `cachedDetails.sections.${sectionIndex}.items.${index}.image`)); });
    return rows;
  }
  function openCoverPicker(id) {
    const item = itemById(String(id)); if (!item) return;
    let dialog = $("#cover-picker-dialog");
    if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "cover-picker-dialog"; dialog.className = "choice-dialog cover-picker-dialog"; document.body.appendChild(dialog); }
    dialog.dataset.itemId = String(item.id);
    const paint = (localImages, loaded = false) => {
      if (dialog.dataset.itemId !== String(item.id)) return;
      const urls = coverCandidates(item, localImages);
      dialog.innerHTML = `<div class="choice-dialog-grabber"></div><header class="choice-dialog-header"><div><p class="settings-overline">COVER</p><h2>${esc(item.title)}</h2></div><button class="choice-dialog-close" type="button" data-cover-close aria-label="Close">×</button></header>
        <div class="cover-picker-body"><p class="fix-match-status">${item.customCover ? "Using your chosen cover." : "Pick a cover already saved on this device."}</p>
        <div class="cover-picker-grid">${urls.length ? urls.map(({ url, src }) => `<button type="button" class="cover-choice${item.customCover === url ? " is-current" : ""}" data-cover-url="${esc(url)}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" data-onerror="hide-button"></button>`).join("") : `<p class="fix-match-status">${loaded ? "No saved image copy is linked to this game yet. Only artwork already saved on this device appears here." : "Loading saved pictures from this device…"}</p>`}</div>
        ${item.customCover ? '<button type="button" class="button secondary" data-cover-auto>Use automatic cover</button>' : ""}</div>`;
    };
    paint(item.localImageData || {});
    dialog.onclick = event => {
      if (event.target === dialog || event.target.closest("[data-cover-close]")) { closePopup(dialog); return; }
      const choice = event.target.closest("[data-cover-url]"), auto = event.target.closest("[data-cover-auto]");
      if (!choice && !auto) return;
      const finish = () => { item.updatedAt = Date.now(); persist({ ids: [item.id] }); closePopup(dialog); render(); toast(auto ? "Automatic cover restored." : "Cover updated."); };
      if (!choice) {
        // Automatic cover: back to the source's own poster, with a fresh thumbnail for lists and the details page.
        const original = item.cachedDetails?.portraitImage || item.cachedDetails?.image || (item.customCover === item.image ? "" : item.image) || "";
        delete item.customCover; if (original) item.image = original;
        item.localPortraitData = item.localThumbnailData = "";
        (async () => {
          let src = "";
          try {
            const loaded = (await window.SplitAppBackend?.loadItemImages?.(item, { cacheOnly: true })) || {};
            src = loaded[`imageUrl:${original}`] || loaded["cachedDetails.portraitImage"] || loaded["cachedDetails.image"] || "";
            if (Object.keys(loaded).length) item.localImageData = { ...(item.localImageData || {}), ...loaded };
          } catch (_) {}
          if (src) { item.localPortraitData = item.localThumbnailData = src; await cacheThumbFromItem(item, src); }
          else { try { await window.SplitAppIDB?.deleteThumbs?.([thumbKeyOf(item, false)]); } catch (_) {} }
        })().catch(() => {}).finally(finish);
        return;
      }
      item.customCover = choice.dataset.coverUrl; item.image = item.customCover;
      { const chosen = choice.querySelector("img")?.currentSrc || choice.querySelector("img")?.src || ""; if (chosen) item.localImageData = { ...(item.localImageData || {}), [`imageUrl:${item.customCover}`]: chosen }; }
      // The library poster is a saved thumbnail of the old cover. Drop it and save one made from the picture just chosen (already on
      // this device), so the list and grid change straight away, also offline and after a restart.
      item.localPortraitData = item.localThumbnailData = choice.querySelector("img")?.currentSrc || choice.querySelector("img")?.src || "";
      cacheThumbFromItem(item, choice.querySelector("img")?.currentSrc || choice.querySelector("img")?.src || "").catch(() => {}).finally(finish);
    };
    showPopup(dialog);
    Promise.resolve(window.SplitAppBackend?.loadItemImages?.(item)).then(loaded => {
      if (dialog.dataset.itemId !== String(item.id) || itemById(String(item.id)) !== item) return;
      if (loaded && Object.keys(loaded).length) item.localImageData = { ...(item.localImageData || {}), ...loaded };
      paint(item.localImageData || {}, true);
    }).catch(() => { if (dialog.dataset.itemId === String(item.id)) paint(item.localImageData || {}, true); });
  }
  document.addEventListener("click", event => {
    const fix = event.target.closest?.("[data-fix-match]"); if (fix) { event.preventDefault(); event.stopPropagation(); openFixMatch(fix.dataset.fixMatch); return; }
    const goalChip = event.target.closest?.("[data-set-goal]");
    if (goalChip) { event.preventDefault(); event.stopPropagation(); const target = itemById(detailItemId); const hours = Number(goalChip.dataset.setGoal); if (target && hours) { target.goal = hours; delete target.goalAutoValue; target.updatedAt = Date.now(); persist({ ids: [target.id] }); render(); toast(`Goal set to ${hours}h.`); } return; }
    const cover = event.target.closest?.("[data-change-cover]"); if (cover) { event.preventDefault(); event.stopPropagation(); openCoverPicker(cover.dataset.changeCover); return; }
    const retry = event.target.closest?.("[data-sync-retry-one]");
    if (retry) {
      event.preventDefault(); event.stopPropagation();
      const id = retry.dataset.syncRetryOne, entry = syncJob?.entryById.get(String(id)), item = itemById(String(id));
      if (!entry || !item) return;
      setSyncStatus(syncJob, entry, "queued"); entry.error = ""; entry.retried = true; delete item.mixFailedAt; delete item.mixNoMatch;
      if (syncJob.finished) { syncJob.finished = false; syncJob.queue = [item]; syncPersistCount = 0; runSyncJob(syncJob); } else syncJob.queue.push(item);
      updateSyncUI(); render(); return;
    }
    const ignore = event.target.closest?.("[data-sync-ignore-one]");
    if (ignore) {
      event.preventDefault(); event.stopPropagation();
      const id = ignore.dataset.syncIgnoreOne, item = itemById(String(id));
      if (item) { item.mixFailedAt = Date.now(); persist({ ids: [item.id] }); }
      if (syncJob) { syncJob.entries = syncJob.entries.filter(row => String(row.id) !== String(id)); if (!syncJob.entries.length) syncJob = null; else rebuildSyncIndex(syncJob); }
      updateSyncUI(); render();
    }
  }, true);

  // ---- Import: spot near-duplicates (edition names, missing years) before they are added ----
  const EDITION_WORDS = /\b(definitive|complete|ultimate|deluxe|enhanced|special|gold|standard|anniversary|remastered|remaster|game of the year|goty|directors cut|director s cut|digital|premium)\b( edition| cut| collection| version)?/g;
  function dupTitleKey(title) {
    return normalizeLibraryTitle(title).replace(/^the /, "").replace(EDITION_WORDS, " ").replace(/\s+/g, " ").trim();
  }
  const yearOfItem = item => String(item?.year || item?.originYear || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
  function splitSimilarImports(fresh) {
    const library = new Map();
    items.forEach(entry => { const key = `${entry.category || "game"}:${dupTitleKey(entry.title)}`; if (key.length > 6 && !library.has(key)) library.set(key, entry); });
    const kept = [], similar = [], exact = [], seen = new Map();
    for (const entry of fresh) {
      const key = `${entry.category || "game"}:${dupTitleKey(entry.title)}`;
      const hit = library.get(key) || seen.get(key);
      const compatible = hit && (!yearOfItem(hit) || !yearOfItem(entry) || yearOfItem(hit) === yearOfItem(entry));
      if (hit && compatible && key.length > 6) {
        // Same title once punctuation/case is ignored = plainly already there; only edition-name differences need a decision.
        if (normalizeLibraryTitle(hit.title) === normalizeLibraryTitle(entry.title)) exact.push(entry);
        else similar.push({ item: entry, matchTitle: hit.title, keep: false });
      } else { kept.push(entry); seen.set(key, entry); }
    }
    return { kept, similar, exact };
  }

  // "Looks right": remember the confirmed id per source so the same match is never flagged again.
  function acceptMatches(ids) {
    const done = [];
    for (const id of ids) {
      const item = itemById(String(id)); if (!item?.matchReview?.length) continue;
      item.matchOk = { ...(item.matchOk || {}) };
      item.matchReview.forEach(flag => { item.matchOk[flag.key] = String((item.sourceIds || {})[flag.key] ?? ""); });
      delete item.matchReview; item.updatedAt = Date.now(); done.push(item.id);
    }
    if (done.length) { persist({ ids: done }); render(); toast(done.length === 1 ? "Match confirmed." : `${done.length} matches confirmed.`); }
  }
  const enabledGameSourceKeys = () => (window.SplitAppSources?.available("game", prefs) || []).map(source => source.key).sort();
  // A game needs a (re)sync when it was never fetched, a newly enabled source hasn't been tried on it, it is older than
  // the refresh interval, or a previous attempt failed more than a few hours ago. Everything else is skipped.
  function needsMixSync(item, enabled = enabledGameSourceKeys()) {
    if (!hasSavedMetadata(item)) return !item.mixFailedAt || Date.now() - item.mixFailedAt > 6 * 3600000;
    // Marked as synced, but the saved details are gone.
    if (!item.detailsStore && !item.cachedDetails && item.metadataSource && item.providerId) return !item.mixFailedAt || Date.now() - item.mixFailedAt > 6 * 3600000;
    // Merged with a source that is switched off right now: leave it alone until that source is back (its data stays).
    if (Object.keys(item.sourceIds || {}).some(key => !enabled.includes(key))) return false;
    if (item.mixFailedAt && Date.now() - item.mixFailedAt > 30 * 60000) return true; // a known source didn't answer last time
    // Sources already tried on this game (older saves only know the ones that answered).
    const tried = new Set(item.mixCheckedSources || [...(item.mixSourceKeys || []), ...(item.facts?.sources || [])]);
    if (enabled.some(key => !tried.has(key) && !item.mixSkip?.[key])) return true;
    const maxAge = { daily: 86400000, weekly: 604800000, monthly: 2592000000, never: Infinity }[prefs.metadataRefreshInterval] ?? 604800000;
    const stamp = Number(item.mixCheckedAt || item.metadataFetchedAt || item.cachedDetails?.fetchedAt || item.facts?.fetchedAt) || 0;
    return !stamp || Date.now() - stamp >= maxAge;
  }
  let upToDateAt = 0;
  // Pull-to-refresh on the library: sync only what needs it. Pulling again right after "all up to date" forces every game.
  function syncUnsyncedGames() {
    const active = new Set(syncJob && !syncJob.finished ? [...syncJob.entries].filter(e => e.status === "queued" || e.status === "syncing").map(e => e.id) : []);
    const enabled = enabledGameSourceKeys(), force = Date.now() - upToDateAt < 20000;
    const games = items.filter(item => item.category === "game" && !active.has(item.id));
    const scope = prefs.syncScope || "needed";
    const pending = scope === "all" || force ? games : scope === "missing" ? games.filter(item => !hasSavedMetadata(item)) : games.filter(item => needsMixSync(item, enabled));
    if (force) pending.forEach(item => delete item.mixNoMatch); // a deliberate full re-check searches every source again (saved ids are still fetched directly)
    if (!pending.length) { upToDateAt = Date.now(); toast(active.size ? "Sync is already running." : games.length ? (scope === "missing" ? "Every game already has data." : "Everything is up to date. Pull again to re-check all games.") : "No games to sync."); return; }
    upToDateAt = 0;
    if (!startSyncJob(pending)) { toast(prefs.metadataMode === "offline" || !navigator.onLine ? "Go online to sync metadata." : "No metadata sources are enabled."); return; }
    toast(`Syncing ${pending.length} of ${games.length} ${games.length === 1 ? "game" : "games"}${force || scope === "all" ? "" : scope === "missing" ? " with no data" : " that need it"}.`);
  }
  // Pull to refresh on the requested library, activity, discovery, statistics, and source pages.
  (() => {
    const THRESHOLD = 72, MAX = 130; let ptr = null, startY = 0, candidate = false, pulling = false, distance = 0, busy = false;
    const element = () => {
      if (ptr) return ptr;
      ptr = document.createElement("div"); ptr.className = "ptr"; ptr.setAttribute("role", "status"); ptr.setAttribute("aria-live", "polite");
      ptr.innerHTML = '<span class="ptr-bubble"><svg class="ptr-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg><span class="ptr-spinner"></span><svg class="ptr-check" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg></span><span class="ptr-text"></span>';
      document.body.appendChild(ptr); return ptr;
    };
    const show = (state, text, offset) => { const el = element(); el.dataset.state = state; el.querySelector(".ptr-text").textContent = text; el.style.setProperty("--pull", `${offset}px`); el.style.setProperty("--turn", `${Math.min(1, offset / THRESHOLD) * 180}deg`); el.classList.add("show"); };
    const hide = () => { if (ptr) { ptr.classList.remove("show"); ptr.dataset.state = ""; ptr.style.setProperty("--pull", "0px"); } };
    const allowed = target => {
      const settingsSourcePage = page === "settings" && ["metadata-sources", "source-options", "custom-source"].includes(settingsGroup);
      const refreshable = ["games", "library", "statistics", "discover", "details", "steam"].includes(page) || settingsSourcePage;
      // Steam sales, charts and upcoming are made of tappable cards and chips (buttons): a pull may start on any of them there.
      const steamCard = page === "steam" && !target.closest?.("input, textarea, select, dialog");
      return refreshable && !busy && window.scrollY <= 0 && (steamCard || !target.closest?.("input, textarea, select, button, a, label, dialog, [draggable=true], [role=button], [data-detail-image-src], .detail-carousel, .detail-gallery, .discover-rail, .ep-ratings-scroll, .season-pills, .detail-tabs"));
    };
    const handleTouchMove = event => move(event.touches[0].clientY, event);
    const begin = (y, target) => {
      candidate = allowed(target); startY = y; pulling = false; distance = 0;
      if (candidate) document.addEventListener("touchmove", handleTouchMove, { passive: false });
    };
    const move = (y, event) => {
      if (!candidate) return;
      const dy = y - startY;
      if (dy <= 6 || window.scrollY > 0) { if (pulling) { pulling = false; hide(); } return; }
      pulling = true; distance = Math.min(MAX, dy * .55);
      if (event.cancelable) event.preventDefault();
      show(distance >= THRESHOLD ? "ready" : "pull", distance >= THRESHOLD ? "Release to refresh" : "Pull to refresh", distance);
    };
    const finish = async () => {
      const shouldRefresh = pulling && distance >= THRESHOLD; candidate = false; pulling = false;
      if (!shouldRefresh) { hide(); return; }
      busy = true; show("loading", "Refreshing…", 62);
      try { await refreshCurrentPage(); show("done", "Updated", 62); }
      catch (_) { show("done", "Could not refresh", 62); }
      await new Promise(resolve => setTimeout(resolve, 650)); hide(); busy = false;
    };
    const finishTouch = async () => {
      document.removeEventListener("touchmove", handleTouchMove);
      await finish();
    };
    const cancelTouch = () => { document.removeEventListener("touchmove", handleTouchMove); candidate = false; pulling = false; hide(); };
    document.addEventListener("touchstart", event => begin(event.touches[0].clientY, event.target), { passive: true });
    document.addEventListener("touchend", finishTouch); document.addEventListener("touchcancel", cancelTouch);
    let mouseDown = false;
    document.addEventListener("mousedown", event => { if (event.button !== 0 || event.target.closest("button, a, label")) return; mouseDown = true; begin(event.clientY, event.target); });
    document.addEventListener("mousemove", event => { if (mouseDown) move(event.clientY, event); });
    document.addEventListener("mouseup", () => { if (mouseDown) { mouseDown = false; finish(); } });
  })();

  $("[data-close-setting-picker]")?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); closePopup($("#setting-picker-dialog")); });
  // Following a link also fires popstate; remember the tap so it animates forward and only real Back animates back.
  let forwardTapAt = 0;
  document.addEventListener("click", event => {
    const link = event.target.closest?.('a[href^="#"]');
    forwardTapAt = link && !link.matches('[data-back], .topbar-back, [aria-label^="Back"]') ? performance.now() : 0;
  }, true);
  const routeDirection = () => forwardTapAt && performance.now() - forwardTapAt < 600 ? "forward" : "back";
  function syncRouteFromHash() {
    const [hashPath, hashQuery = ""] = location.hash.slice(1).split("?");
    const route = hashPath.split("/"); const next = route[0];
    if (next === "dashboard") { location.replace("#library"); return; }
    if (next === "search") { page = "library"; settingsGroup = null; historyPush(); render(); syncPageNavigation(); return; }
    if (!(next in titles)) return;
    if (next === "details" && detailStack.length) {
      const requestedId = detailIdFromQuery(hashQuery), previous = detailStack[detailStack.length - 1];
      if (String(requestedId || "") === String(previous.detailItemId || "")) { detailBack(); return; }
      detailStack = [];
    } else if (next !== "details") detailStack = [];
    if (next === "explore") { location.replace("#discover" + (hashQuery ? "?" + hashQuery : "")); return; }
    if (next === "settings" && (route[1] === "history" || route[1] === "logcat")) fullLogs[route[1]] = null; // fresh read each time the page is opened
    rememberScroll();
    const previousPage = page;
    if (previousPage === "details" && next !== "details") { detailRequest++; detailLoading = false; }
    const switchingExploreMode = ["discover", "mix"].includes(previousPage) && ["discover", "mix"].includes(next);
    if (!switchingExploreMode) {
      discoverQuery = ""; exploreQuery = ""; discoverSubmitted = ""; discoverInFlight = ""; discoverRequestId++;
      discoverAbortController?.abort(); discoverAbortController = null;
      suggestionsAbortController?.abort(); suggestionsAbortController = null; suggestionsPendingKey = ""; suggestionsRequest++;
    }
    if (next !== "add") { addMetadataQuery = ""; addMetadataRequestId++; entryDraftId = null; }
    else if (previousPage !== "add") { entryDraftId = null; addMetadataQuery = ""; } // opening Add from a link/back is a new entry
    const previousDiscoverSource = discoverSource;
    discoverSource = next === "discover" ? new URLSearchParams(hashQuery).get("source") || "" : "";
    if (switchingExploreMode) discoverQuery = exploreQuery;
    if (next !== "statistics") statsView = "overall";
    page = next; achievementId = next === "achievements" ? route[1] || "" : ""; settingsGroup = next === "settings" ? (route[1] === "manage-backups" ? "backups" : route[1] || null) : null;
    if (next === "library") {
      const status = new URLSearchParams(hashQuery).get("status") || "";
      libraryState.status = libraryRouteStatuses.has(status) ? status : "all";
      libraryState.favorites = false;
    }
    statsSubpage = next === "statistics" && statsSections.includes(route[1]) ? normalizeStatsSection(route[1]) : "";
    settingsParam = next === "settings" ? new URLSearchParams(hashQuery).get("id") || "" : "";
    document.body.dataset.navDir = routeDirection();
    if (next === "details") {
      const id = detailIdFromQuery(hashQuery);
      const changedDetail = Boolean(id && id !== detailItemId);
      if (changedDetail) { detailItemId = id; detailPreview = null; detailData = null; detailError = ""; }
      if (!detailRestorePending && !detailPreview && !items.some(item => String(item.id) === String(detailItemId))) { redirectHomeIfDetailMissing(); return; }
      if (changedDetail || previousPage !== "details") { render(); syncPageNavigation(); loadDetails(); return; }
    }
    render(); syncPageNavigation(); restoreScroll();
    if (next === "discover" && discoverQuery.trim() && (switchingExploreMode || previousDiscoverSource !== discoverSource)) submitDiscover();
    else if (next === "mix" && switchingExploreMode && exploreQuery.trim()) runMixSearch();
  }
  document.addEventListener("input", event => { if (event.target?.id === "mix-query") { exploreQuery = event.target.value; const clear = $("[data-clear-mix]"); if (clear) clear.hidden = !event.target.value; } });
  document.addEventListener("keydown", event => { if (event.key === "Enter" && event.target?.id === "mix-query") { event.preventDefault(); runMixSearch(); } });
  window.addEventListener("popstate", event => {
    if (skipNextPop) { skipNextPop = false; const callback = dialogPopCallback; dialogPopCallback = null; callback?.(); event.stopImmediatePropagation(); return; }
    const open = document.querySelector("dialog[open]");
    if (open && dialogEntries > 0) { dialogEntries -= 1; closingFromPop = true; closePopup(open); closingFromPop = false; event.stopImmediatePropagation(); }
  });
  // Tapping the dimmed area outside a sheet/dialog closes it.
  document.addEventListener("click", event => {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePopup(dialog);
  });
  // Going back to a hash fires popstate and then hashchange for the same address: render it once.
  let poppedUrl = "";
  window.addEventListener("popstate", () => { poppedUrl = location.href; syncRouteFromHash(); });
  // Android hardware back: close an open sheet, then step back through pages, then leave the app from Home.
  // Show the version that is actually installed (from the APK), not the one baked into app-config.js.
  window.Capacitor?.Plugins?.App?.getInfo?.().then(info => {
    const version = info?.version || config.version;
    if (!version) return;
    window.APP_INSTALLED_VERSION = version;
    if (page === "settings" && settingsGroup === "app-info") render();
  }).catch(() => {});
  window.Capacitor?.Plugins?.App?.addListener?.("backButton", () => {
    const openDialog = document.querySelector("dialog[open]");
    if (openDialog) { closePopup(openDialog); return; }
    if (selectMode) { exitSelectMode(); return; }
    const backRoute = currentPageBackRoute();
    if (backRoute) { navigateBackTo(backRoute); return; }
    if (window.history.length > 1 && inAppNav) { window.history.back(); return; }
    if (page !== "games") { navigateBackTo("games"); return; }
    window.Capacitor.Plugins.App.exitApp?.();
  });
  window.addEventListener("hashchange", () => { const handled = location.href === poppedUrl; poppedUrl = ""; if (!handled) syncRouteFromHash(); });
  window.addEventListener("storage", event => { if (event.key === storageKey) toast("Library changed in another tab."); });
  window.addEventListener("beforeunload", flushPersist);
  // Save battery: metadata sync stops while the app is in the background and resumes when it comes back.
  let syncAutoPaused = false;
  function applyBackgroundState(hidden) {
    if (hidden) {
      flushPersist();
      if (prefs.pauseSyncInBackground !== false && syncJob && !syncJob.finished && !syncJob.paused) { syncAutoPaused = true; setSyncPaused(true, { quiet: true }); }
    } else if (syncAutoPaused) { syncAutoPaused = false; if (syncJob && !syncJob.finished && syncJob.paused) setSyncPaused(false, { quiet: true }); }
  }
  document.addEventListener("visibilitychange", () => applyBackgroundState(document.visibilityState === "hidden"));
  try { window.Capacitor?.Plugins?.App?.addListener?.("appStateChange", state => applyBackgroundState(!state?.isActive)); } catch (_) {}
  window.addEventListener("error", event => recordLog("error", event.message || "Unknown page error"));
  window.addEventListener("unhandledrejection", event => recordLog("error", event.reason?.message || event.reason || "Unhandled promise rejection"));
  async function restoreNativeData({ fast = false } = {}) {
    if (!window.SplitAppBackend?.load) return;
    const initialRevision = localMutationRevision;
    // Taken before the await, so edits, deletions and additions made while loading can be told apart.
    const snapshotOf = item => JSON.stringify(item, (key, value) => key === "cachedDetails" || key.startsWith("local") ? undefined : value);
    const initialItems = new Map(items.map(item => [String(item.id), snapshotOf(item)]));
    const initialPreferences = JSON.parse(JSON.stringify(prefs));
    try {
      const restored = await window.SplitAppBackend.load({ fast });
      if (!restored) return null; // nothing stored locally: caller runs the full restore
      // Runtime-only artwork already loaded for the visible list survives the library swap.
      const runtimeArt = new Map(items.filter(item => item.localPortraitData || item.localThumbnailData || item.localLandscapeData).map(item => [String(item.id), item]));
      if (runtimeArt.size && Array.isArray(restored.items)) restored.items.forEach(item => {
        const old = runtimeArt.get(String(item.id));
        if (old) { item.localPortraitData = old.localPortraitData; item.localThumbnailData = old.localThumbnailData; item.localLandscapeData = old.localLandscapeData; }
      });
      const nativeItems = Array.isArray(restored.items) ? restored.items.filter(item => config.categories.some(category => category.key === item.category)) : items;
      // A game saved without a status would not appear under any Home group; give it the default one.
      const repairedIds = nativeItems.filter(item => item && !item.status).map(item => { item.status = prefs.defaultStatus || defaultStatus(item.category); return item.id; });
      if (repairedIds.length) persist({ ids: repairedIds });
      const nativeHistory = Array.isArray(restored.history) ? restored.history : history;
      const storedPreferences = restored.preferences && typeof restored.preferences === "object" ? restored.preferences : {};
      const nativePreferences = window.SplitAppBackend?.keepSecrets?.(storedPreferences, prefs) ?? storedPreferences;
      if (localMutationRevision === initialRevision) {
        // Older edits could save a temporary blob: link as the poster; it is dead after a restart.
        nativeItems.forEach(item => { if (String(item.image || "").startsWith("blob:")) item.image = item.customCover || item.cachedDetails?.portraitImage || item.cachedDetails?.image || ""; });
        items = nativeItems;
        history = nativeHistory;
        if (restored.loadedFromFolder) {
          Object.keys(prefs).forEach(key => delete prefs[key]);
          Object.assign(prefs, JSON.parse(JSON.stringify(prefsDefaults)), nativePreferences);
        } else Object.assign(prefs, nativePreferences);
      } else {
        const currentItems = new Map(items.map(item => [String(item.id), item]));
        const mergedItems = new Map(nativeItems.map(item => [String(item.id), item]));
        for (const id of initialItems.keys()) if (!currentItems.has(id)) mergedItems.delete(id);
        for (const [id, item] of currentItems) {
          if (!initialItems.has(id) || initialItems.get(id) !== snapshotOf(item)) mergedItems.set(id, item);
        }
        items = [...mergedItems.values()];
        history = [...new Map([...history, ...nativeHistory].map(entry => [JSON.stringify(entry), entry])).values()];
        for (const [key, value] of Object.entries(prefs)) {
          if (JSON.stringify(value) !== JSON.stringify(initialPreferences[key])) nativePreferences[key] = value;
        }
        Object.assign(prefs, nativePreferences);
      }
      dashboardSortedItemsCache = null;
      normalizeDashboardView();
      delete prefs.defaultCategory;
      delete prefs.appLook;
      delete prefs.appDisplayName;
      refreshSourceRegistry();
      normalizeNavigationPrefs();
      if (!restored.fast) await window.SplitAppBackend.save({ items, history, preferences: prefs });
      return true;
    } catch (error) {
      const errorMessage = String(error?.message || error);
      const cancelled = /user cancelled folder selection|no storage folder was selected/i.test(errorMessage);
      recordLog(cancelled ? "warning" : "error", `App data restore ${cancelled ? "cancelled" : "failed"}: ${errorMessage}`);
      const message = $("#storage-folder-gate-message");
      if (message) message.textContent = `${errorMessage || "SavePoint could not open its database folder."} Select a storage folder to continue.`;
      return false;
    }
  }
  const storageFolderGate = $("#storage-folder-gate");
  const nativeFolderStorage = Boolean(window.SplitAppBackend?.isNativeFolderStorageAvailable?.());
  const folderGateRetry = $("#storage-folder-gate-retry");
  folderGateRetry?.addEventListener("click", async () => {
    folderGateRetry.disabled = true;
    try {
      const selected = await window.SplitAppBackend.chooseFolder({ items, history, preferences: prefs });
      applySelectedFolderData(selected);
      await window.SplitAppBackend.save({ items, history, preferences: prefs });
      initializeAchievementAwards();
      if (storageFolderGate) storageFolderGate.hidden = true;
      detailRestorePending = false;
      redirectHomeIfDetailMissing();
      openSetupIfFresh();
      applyPreferences(); render(); syncBackupSchedule();
    } catch (error) {
      const message = $("#storage-folder-gate-message");
      if (message) message.textContent = `${error.message || "SavePoint could not open that folder."} Choose a folder to continue.`;
    } finally { folderGateRetry.disabled = false; }
  });
  document.addEventListener("change", event => {
    const input = event.target;
    if (input.matches?.("[data-perf-bench-page]")) {
      const key = input.dataset.perfBenchPage, set = new Set(performanceBenchmarkSelection.pages);
      input.checked ? set.add(key) : set.delete(key);
      performanceBenchmarkSelection.pages = performanceBenchmarkPages.filter(value => set.has(value));
    } else if (input.matches?.("[data-perf-bench-mode]")) {
      const key = input.dataset.perfBenchMode, set = new Set(performanceBenchmarkSelection.modes);
      input.checked ? set.add(key) : set.delete(key);
      performanceBenchmarkSelection.modes = performanceBenchmarkModes.filter(value => set.has(value));
    } else if (input.matches?.("[data-perf-bench-operation]")) {
      const key = input.dataset.perfBenchOperation, set = new Set(performanceBenchmarkSelection.operations);
      input.checked ? set.add(key) : set.delete(key);
      performanceBenchmarkSelection.operations = ["batch-write", "batch-read", "single-write", "single-read", "pages"].filter(value => set.has(value));
    } else if (input.matches?.("[data-perf-bench-passes]")) performanceBenchmarkSelection.passes = Number(input.value) || 3;
    else if (input.matches?.("[data-perf-bench-records]")) performanceBenchmarkSelection.records = Number(input.value) || 32;
    else if (input.matches?.("[data-perf-bench-single-records]")) performanceBenchmarkSelection.singleRecords = Number(input.value) || 4;
    else if (input.matches?.("[data-perf-bench-transport]")) performanceBenchmarkSelection.transport = ["auto", "direct", "direct-compressed", "capacitor"].includes(input.value) ? input.value : "auto";
    else return;
    try { localStorage.setItem(performanceBenchmarkSelectionKey, JSON.stringify(performanceBenchmarkSelection)); } catch (_) {}
  });
  document.addEventListener("click", event => {
    const pbTab = event.target.closest?.("[data-pb-tab]");
    if (pbTab) { performanceBenchmark = { ...performanceBenchmark, tab: pbTab.dataset.pbTab }; render(); window.scrollTo(0, 0); return; }
    if (event.target.closest?.("[data-run-performance-benchmark]")) {
      const root = event.target.closest(".perf-benchmark-page");
      if (root) {
        const checked = selector => [...root.querySelectorAll(selector)].filter(input => input.checked).map(input => input.dataset.perfBenchPage || input.dataset.perfBenchMode || input.dataset.perfBenchOperation);
        performanceBenchmarkSelection.pages = performanceBenchmarkPages.filter(key => checked("[data-perf-bench-page]").includes(key));
        performanceBenchmarkSelection.modes = performanceBenchmarkModes.filter(key => checked("[data-perf-bench-mode]").includes(key));
        performanceBenchmarkSelection.operations = ["batch-write", "batch-read", "single-write", "single-read", "pages"].filter(key => checked("[data-perf-bench-operation]").includes(key));
        performanceBenchmarkSelection.transport = root.querySelector("[data-perf-bench-transport]")?.value || "auto";
        const passes = root.querySelector("[data-perf-bench-passes]"), records = root.querySelector("[data-perf-bench-records]"), singles = root.querySelector("[data-perf-bench-single-records]");
        if (passes) performanceBenchmarkSelection.passes = Number(passes.value) || 3;
        if (records) performanceBenchmarkSelection.records = Number(records.value) || 32;
        if (singles) performanceBenchmarkSelection.singleRecords = Number(singles.value) || 4;
        try { localStorage.setItem(performanceBenchmarkSelectionKey, JSON.stringify(performanceBenchmarkSelection)); } catch (_) {}
      }
      runPerformanceBenchmark();
    }
  });
  async function startSavePoint() {
  // Start the splash's minimum-duration timer before the first full render or
  // storage reconciliation; either can take several seconds on large libraries.
  window.SavePointSplash?.ready?.();
  try {
    const launchState = await window.Capacitor?.Plugins?.LaunchState?.consumeResetHome?.();
    if (launchState?.resetHome) {
      page = "games"; detailItemId = null; detailPreview = null; detailRestorePending = false; detailReturnPage = "games";
      window.history.replaceState({ page: "games" }, "", "#games");
      try { localStorage.removeItem(sessionUiKey); } catch (_) {}
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(sessionUiKey) || "null");
        if (saved && saved.hash === (location.hash || "#games") && Date.now() - Number(saved.at) < 86400000) {
          lastVisibleScrollHash = saved.hash; lastVisibleScrollY = Number(saved.scrollY) || 0; scrollMemory.set(scrollKey(), lastVisibleScrollY);
        }
      } catch (_) {}
    }
  } catch (_) {}
  applyPreferences();
  render();
  window.SplitAppCompanion?.init({ items: () => items, prefs: () => prefs, toast, save: () => { persist({ meta: true }); render(); } });
  if (page === "details" && detailItemId) loadDetails();
  const finishStartup = success => {
    libraryLoading = false;
    if (!success) {
      if (nativeFolderStorage && storageFolderGate) storageFolderGate.hidden = false;
      else {
        detailRestorePending = false;
        redirectHomeIfDetailMissing();
      }
      return;
    }
    initializeAchievementAwards();
    restoreSyncJob();
    if (storageFolderGate) storageFolderGate.hidden = true;
    detailRestorePending = false;
    const redirectedFromMissingDetail = redirectHomeIfDetailMissing();
    openSetupIfFresh();
    applyPreferences(); render(); syncBackupSchedule();
    restoreScroll();
    if (!redirectedFromMissingDetail && page === "details" && detailItemId && !detailPreview) loadDetails();
  };
  // Phase 1: paint the library straight from IndexedDB (instant). Phase 2: reconcile with the
  // saved folder / encrypted store in the background and fill the artwork cache.
  restoreNativeData({ fast: true }).then(async fastResult => {
    if (fastResult === true) {
      finishStartup(true);
      await new Promise(resolve => setTimeout(resolve, 2500));
      const libraryStamp = () => `${items.length}:${items.reduce((sum, item) => sum + (Number(item.updatedAt) || 0), 0)}`;
      const before = libraryStamp();
      const full = await restoreNativeData();
      if (full === false) finishStartup(false);
      else if (full) { initializeAchievementAwards(); if (libraryStamp() !== before) { applyPreferences(); render(); } } // keep scroll position when nothing changed
      if (full) checkLibraryDrift();
      if (nativeAndroid) primeThumbUrls().catch(() => {});
      scheduleAutoPackBackfill();
      setTimeout(() => {
        fillThumbCache();
        window.SplitAppBackend?.cacheLibraryImages?.(items, { shouldContinue: () => page !== "details" }).catch(() => {});
      }, 1500);
      return;
    }
    const full = await restoreNativeData();
    finishStartup(full);
    if (full) checkLibraryDrift();
    if (nativeAndroid && full) primeThumbUrls().catch(() => {});
    if (full) scheduleAutoPackBackfill();
    setTimeout(() => {
      fillThumbCache();
      if (full) window.SplitAppBackend?.cacheLibraryImages?.(items, { shouldContinue: () => page !== "details" }).catch(() => {});
    }, 3000);
  }).catch(error => {
    console.error("SavePoint startup restore failed", error);
    libraryLoading = false;
    detailRestorePending = false;
    if (nativeFolderStorage && storageFolderGate) {
      storageFolderGate.hidden = false;
      const message = $("#storage-folder-gate-message");
      if (message) message.textContent = `Could not load the saved library: ${String(error?.message || error)}. Retry storage access or reload SavePoint.`;
    }
    applyPreferences(); render();
  });
  }
  startSavePoint();
})();
