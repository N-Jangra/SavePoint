// Experimental Steam page (Settings → Tracking → Steam sales & charts): Sales, Charts and Upcoming, with SteamDB-style filters.
(() => {
  window.SplitAppPages = window.SplitAppPages || {};
  const SYSTEMS = [["windows", "Windows"], ["mac", "macOS"], ["linux", "Linux"]];
  window.SplitAppPages.steam = context => {
    const { esc, steamPage: state = {}, prefs = {} } = context;
    const f = state.filters || {};
    const count = value => Number(value || 0).toLocaleString();
    const compact = value => value >= 1e6 ? `${(value / 1e6).toFixed(2)}M` : value >= 1e3 ? `${Math.round(value / 1e3)}K` : String(value);
    const fallback = id => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`;
    const thumb = (id, image) => `<span class="steam-thumb"><img src="${esc(image || fallback(id))}" alt="" loading="lazy" decoding="async" data-fallback="${esc(fallback(id))}" onerror="if(this.dataset.fallback&&this.src!==this.dataset.fallback){this.src=this.dataset.fallback}else{this.hidden=true}"></span>`;
    const card = (row, inner) => `<button type="button" class="steam-card" data-steam-open="${esc(row.id)}" data-steam-title="${esc(row.name)}" data-steam-image="${esc(row.image || "")}" aria-label="Open ${esc(row.name)}">${inner}</button>`;
    const left = ts => { const d = Math.ceil((ts * 1000 - Date.now()) / 86400000); return d > 0 ? `Ends in ${d}d` : "Ends today"; };
    const shortDate = row => new Date(row.date * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const view = state.upView || "calendar";
    const saleCard = row => card(row, `${thumb(row.id, row.image)}<span class="steam-info"><strong class="steam-title">${esc(row.name)}</strong><span class="steam-tags">${row.score ? `<span class="steam-sub">${row.score}% · ${compact(row.reviews)} reviews</span>` : ""}${row.ends ? `<span class="steam-sub">${left(row.ends)}</span>` : ""}</span></span><span class="steam-price-col"><span class="steam-price-row"><b class="steam-pill">-${row.percent}%</b><span class="steam-final">${esc(row.priceText || "Free")}</span></span><s class="steam-orig">${esc(row.origText)}</s></span>`);
    const live = state.chart === "live";
    const chartMax = Math.max(1, ...(state[state.chart] || []).map(row => live ? row.now : row.peak));
    const chartCard = row => card(row, `<span class="steam-rank${row.rank <= 3 ? ` top-${row.rank}` : ""}">${row.rank}</span>${thumb(row.id, row.image)}<span class="steam-info"><strong class="steam-title">${esc(row.name)}</strong><span class="steam-peakwrap"><span class="steam-track"><i style="width:${Math.max(3, Math.round(((live ? row.now : row.peak) / chartMax) * 100))}%"></i></span><span class="steam-sub">${live ? `Peak ${compact(row.peak)}` : row.last ? `Last week #${row.last}` : "New in top"}</span></span></span><span class="steam-stats"><span class="steam-live">${live ? `<i class="steam-dot"></i>` : ""}${count(live ? row.now : row.peak)}</span><span class="steam-sub">${live ? "playing now" : "24h peak"}</span></span>`);
    const upCard = row => card(row, `${thumb(row.id, row.image)}<span class="steam-info"><strong class="steam-title">${esc(row.name)}</strong><span class="steam-tags">${row.percent ? `<b class="steam-pill small">-${row.percent}%</b>` : ""}<span class="steam-sub">${esc(row.priceText || (row.free ? "Free" : "Price TBA"))}${view === "soon" || view === "top" ? ` · ${shortDate(row)}` : ""}${view === "top" && row.score ? ` · ${row.score}% (${count(row.reviews)})` : ""}</span></span></span><span class="steam-plus" aria-hidden="true">›</span>`);
    const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const monthKey = ms => dayKey(ms).slice(0, 7);
    const monthName = (key, style) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, style === "short" ? { month: "short", year: "2-digit" } : { month: "long", year: "numeric" }); };

    const tabs = [["sales", "SALES"], ["charts", "CHARTS"], ["upcoming", "UPCOMING"]];
    const chip = (attr, key, label, on) => `<button type="button" class="steam-chip${on ? " active" : ""}" data-steam-${attr}="${key}" aria-pressed="${on}">${label}</button>`;
    const query = String(state.query || "").trim().toLowerCase();
    const now = Date.now(), todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    // SteamDB-style filters run over everything that was loaded, not only the visible page.
    const passes = row => {
      if (f.maxPrice !== "" && f.maxPrice != null && !(row.final / 100 <= Number(f.maxPrice))) return false;
      if (f.minReviews && row.reviews < Number(f.minReviews)) return false;
      if (f.maxReviews && row.reviews > Number(f.maxReviews)) return false;
      if (f.minRating && row.score < Number(f.minRating)) return false;
      if ((f.systems || []).some(key => !row.sys?.[key])) return false;
      return true;
    };
    const rows = state.rows;
    let list = [], chips = "", meta = "", extra = "", renderCard = saleCard, link = "https://steamdb.info/sales/", dated = false, source = rows;
    if (state.tab === "sales") {
      const sort = state.saleSort || "popular";
      list = (rows || []).filter(passes);
      list = list.slice().sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "price" ? a.final - b.final : sort === "discount" ? b.percent - a.percent : sort === "rating" ? b.score - a.score || b.reviews - a.reviews : a.order - b.order);
      chips = [[1, "All deals"], [50, "≥ 50%"], [75, "≥ 75%"], [90, "≥ 90%"]].map(([v, label]) => chip("sale", v, label, Number(f.minDiscount) === v)).join("");
      meta = `<span>${list.length} deals${rows ? ` of ${rows.length}` : ""}</span><span>Sort: <strong>${{ popular: "Popular", discount: "Discount", price: "Price", rating: "Rating", name: "Name" }[sort]}</strong></span>`;
    } else if (state.tab === "charts") {
      source = state[state.chart]; link = "https://steamdb.info/charts/"; renderCard = chartCard;
      const sort = state.chartSort || "rank";
      list = (source || []).filter(row => !f.minPlayers || (live ? row.now : row.peak) >= Number(f.minPlayers));
      list = list.slice().sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "players" ? (live ? b.now - a.now : b.peak - a.peak) : a.rank - b.rank);
      chips = chip("chart", "live", "Playing now", live) + chip("chart", "daily", "24h peak", !live);
      meta = `<span>${live ? "Steam live concurrent players" : "Steam most played today"}</span><span>Sort: <strong>${{ rank: "Rank", players: "Players", name: "Name" }[sort]}</strong></span>`;
    } else {
      link = "https://steamdb.info/upcoming/"; renderCard = upCard;
      const all = (rows || []).filter(passes), future = all.filter(row => row.date * 1000 >= todayStart.getTime());
      if (view === "calendar") {
        dated = true;
        const months = [...new Set(future.map(row => monthKey(row.date * 1000)))].sort();
        const active = months.includes(state.month) ? state.month : months[0] || "";
        const index = months.indexOf(active);
        list = future.filter(row => monthKey(row.date * 1000) === active).sort((x, y) => x.date - y.date || x.order - y.order);
        extra = months.length ? `<div class="steam-monthbar"><button type="button" class="steam-arrow" data-steam-month="${months[index - 1] || active}" aria-label="Previous month"${index > 0 ? "" : " disabled"}>‹</button><div><strong>${esc(monthName(active))}</strong><span>${list.length} releases</span></div><button type="button" class="steam-arrow" data-steam-month="${months[index + 1] || active}" aria-label="Next month"${index + 1 < months.length ? "" : " disabled"}>›</button></div><div class="steam-months">${months.map(key => `<button type="button" class="steam-chip${key === active ? " active" : ""}" data-steam-month="${key}" aria-pressed="${key === active}">${esc(monthName(key, "short"))} <small>${future.filter(row => monthKey(row.date * 1000) === key).length}</small></button>`).join("")}</div>` : "";
        meta = `<span>Release calendar</span><span>${future.length} upcoming</span>`;
        link = `https://steamdb.info/calendar/${active}/`;
      } else if (view === "soon") { list = future.slice(); meta = `<span>${list.length} upcoming, most wishlisted first</span>`; }
      else if (view === "released") { list = all.filter(row => row.date * 1000 < now && row.date * 1000 >= now - 8 * 86400000).sort((x, y) => y.date - x.date || x.order - y.order); meta = `<span>${list.length} released in the last 7 days</span>`; link = "https://steamdb.info/upcoming/?lastweek"; }
      else { list = all.filter(row => row.date * 1000 < now && row.reviews >= 10).sort((x, y) => y.score - x.score || y.reviews - x.reviews); meta = `<span>${list.length} new releases, best rated first</span><span>Last 30 days</span>`; link = "https://steamdb.info/stats/gameratings/"; }
      chips = chip("view", "calendar", "Calendar", view === "calendar") + chip("view", "soon", "Upcoming", view === "soon") + chip("view", "released", "Last week", view === "released") + chip("view", "top", "Top rated", view === "top");
    }
    const matches = list.filter(row => !query || row.name.toLowerCase().includes(query));
    const perPage = [10, 25, 50, 100].includes(state.perPage) ? state.perPage : 25;
    const pages = Math.max(1, Math.ceil(matches.length / perPage));
    const pageNo = Math.min(Math.max(0, state.pageNo || 0), pages - 1);
    const shown = matches.slice(pageNo * perPage, pageNo * perPage + perPage);
    let body;
    if (!source && !state.error) body = Array.from({ length: 8 }, () => `<div class="steam-card steam-skeleton" aria-hidden="true"><i class="sk-thumb"></i><span class="steam-info"><i class="sk-line"></i><i class="sk-line short"></i></span><i class="sk-price"></i></div>`).join("") + `<span class="sr-only" role="status">Loading from Steam…</span>`;
    else if (state.error && !source) body = `<p class="steam-note">${esc(state.error)}</p><button type="button" class="button secondary steam-retry" data-steam-refresh>Try again</button>`;
    else if (!shown.length) body = `<p class="steam-note">${query || Object.keys(f).some(key => ["maxPrice", "minReviews"].includes(key) && f[key]) ? "No matches. Try loosening the filters." : "Nothing to show right now."}</p>`;
    else if (dated) { let last = "", total = {}; matches.forEach(row => { const k = dayKey(row.date * 1000); total[k] = (total[k] || 0) + 1; }); body = shown.map(row => { const k = dayKey(row.date * 1000), head = k === last ? "" : `<div class="steam-group">${esc(new Date(row.date * 1000).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }))}<small>${total[k]}</small></div>`; last = k; return head + renderCard(row); }).join(""); }
    else body = shown.map(renderCard).join("");
    const pager = `<nav class="steam-pager" aria-label="Pages"><label class="steam-per-page"><span>Per page</span><select data-steam-per-page aria-label="Titles per page">${[10, 25, 50, 100].map(n => `<option value="${n}"${n === perPage ? " selected" : ""}>${n}</option>`).join("")}</select></label><div class="steam-pages"><button type="button" class="steam-pg" data-steam-page="${pageNo - 1}"${pageNo ? "" : " disabled"}>‹ Prev</button><span>${pageNo + 1} / ${pages}</span><button type="button" class="steam-pg" data-steam-page="${pageNo + 1}"${pageNo + 1 < pages ? "" : " disabled"}>Next ›</button></div></nav>`;
    const defaults = { type: "all" };
    const activeCount = [f.currency, f.type !== defaults.type, (f.systems || []).length, f.maxPrice !== "" && f.maxPrice != null, f.minReviews, f.maxReviews, f.minRating, f.minPlayers].filter(Boolean).length;
    const fchip = (group, value, label, on) => `<button type="button" class="steam-chip steam-fchip${on ? " active" : ""}" data-steam-fchip="${group}" data-value="${value}" aria-pressed="${on}">${esc(label)}</button>`;
    const field = (label, inner) => `<label class="steam-field"><span>${label}</span>${inner}</label>`;
    const num = (name, value, ph) => `<input type="number" inputmode="numeric" min="0" name="${name}" placeholder="${ph}" value="${esc(value ?? "")}">`;
    const isCharts = state.tab === "charts";
    const panel = `<dialog class="profile-options-dialog steam-filter-dialog" id="steam-filter-dialog" aria-label="Filters"><header><strong>Filters</strong><button type="button" data-steam-filter-close aria-label="Close filters">×</button></header><div class="steam-filters" role="group" aria-label="Filters">${isCharts ? field("Players at least", num("minPlayers", f.minPlayers, "e.g. 10000")) : `${field("Currency", `<select name="currency"><option value="">App currency (${esc(window.SplitAppCurrency?.target?.(prefs) || "USD")})</option>${(state.currencies || []).map(code => `<option value="${code}"${f.currency === code ? " selected" : ""}>${code}</option>`).join("")}</select>`)}${field("Filter by type", `<select name="type">${[["all", "All"], ["game", "Game"], ["dlc", "DLC"], ["software", "Software"]].map(([v, l]) => `<option value="${v}"${f.type === v ? " selected" : ""}>${l}</option>`).join("")}</select>`)}<div class="steam-field"><span>Filter by system</span><div class="steam-fchips">${SYSTEMS.map(([k, l]) => fchip("systems", k, l, (f.systems || []).includes(k))).join("")}</div></div><div class="steam-field-row">${state.tab === "sales" ? field("Discount ≥ %", num("minDiscount", f.minDiscount, "50")) : ""}${field("Rating ≥ %", num("minRating", f.minRating || "", "0"))}</div><div class="steam-field-row">${field("Price to", num("maxPrice", f.maxPrice, "any"))}<span></span></div><div class="steam-field-row">${field("Reviews from", num("minReviews", f.minReviews, "any"))}${field("Reviews to", num("maxReviews", f.maxReviews, "any"))}</div>`}${isCharts ? `<p class="steam-note">Steam only publishes live and 24-hour peak numbers, so all-time peak sorting isn't available.</p>` : ""}<div class="steam-filter-actions"><button type="button" class="button secondary" data-steam-reset>Reset</button><button type="button" class="button primary" data-steam-apply>Apply</button></div></div></dialog>`;
    const sortBtn = state.tab === "upcoming" ? `<button type="button" class="steam-filter-btn" data-steam-refresh aria-label="Refresh" title="Refresh"><i data-lucide="refresh-cw" aria-hidden="true"></i></button>` : `<button type="button" class="steam-filter-btn" data-steam-sort aria-label="Change sort" title="Change sort"><i data-lucide="arrow-up-down" aria-hidden="true"></i></button>`;
    const filterBtn = `<button type="button" class="steam-filter-btn${activeCount ? " has-filters" : ""}" data-steam-filter-toggle aria-haspopup="dialog" aria-label="Filters" title="Filters"><i data-lucide="sliders-horizontal" aria-hidden="true"></i>${activeCount ? `<b>${activeCount}</b>` : ""}</button>`;
    return `<section class="steam-page"><header class="steam-header"><nav class="steam-tabs" role="tablist" aria-label="Steam pages">${tabs.map(([key, label]) => `<button type="button" role="tab" class="steam-tab${state.tab === key ? " active" : ""}" aria-selected="${state.tab === key}" data-steam-tab="${key}">${label}</button>`).join("")}</nav><div class="steam-toolbar"><label class="steam-search"><i data-lucide="search" aria-hidden="true"></i><input type="search" data-steam-search placeholder="Search games or deals…" autocomplete="off" aria-label="Search this list" value="${esc(state.query || "")}"></label>${filterBtn}${sortBtn}</div><div class="steam-chips">${chips}</div></header>${panel}${extra}<div class="steam-meta">${meta}</div><div class="steam-list">${body}</div>${pager}</section>`;
  };
})();
