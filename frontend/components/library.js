// Shared library card and category components used by Dashboard and Search.
(() => {
  // One shared collator: String.localeCompare with options builds a new one per call, which dominates sorting 1000+ titles.
  const titleCollator = new Intl.Collator(undefined, { sensitivity: "base" });
  window.SplitAppLibrary = Object.freeze({
    create(context) {
      const { prefs, items, activeCategory, category, labelCategory, esc, isLocalImageUrlAvailable } = context;
      return { card, filteredItems, listOrEmpty, dashboardItems, countItems };
  function card(item) {
    const cat = category(item.category), progress = Math.max(0, Number(item.progress) || 0), goal = Math.max(0, Number(item.goal) || 0, Number(item.completionTargetHours) || 0);
    const percent = goal ? Math.min(100, Math.round(progress / goal * 100)) : 0;
    const unit = String(cat?.unit || "");
    const progressUnit = /^hours?$/i.test(unit) ? "h" : unit;
    const rating = item.rating ? `★ ${esc(item.rating)}${prefs.ratingFormat === "10-point" ? "/10" : "/5"}` : "";
      const fieldValue = pattern => item.cachedDetails?.fields?.find(field => pattern.test(String(field.label || "")))?.value || "";
      const displayValue = value => {
        if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).slice(0, 2).join(", ");
        if (value && typeof value === "object") return displayValue(value.name || value.title || value.label || value.value || "");
        return String(value || "").trim();
      };
      const developers = displayValue(item.facts?.developers || item.cachedDetails?.developers || item.cachedDetails?.developer || fieldValue(/^(developer|developers|studio|studios)$/i));
      const genres = displayValue(item.facts?.genres || item.cachedDetails?.genres || item.cachedDetails?.genre || fieldValue(/^(genre|genres)$/i));
      const subtitle = [developers, genres].filter(Boolean).join(" · ");
    const useLandscape = ["detailed-grid", "compact-grid"].includes(prefs.dashboardView);
    const usableLocal = value => Boolean(value) && (!/^blob:/i.test(String(value)) || isLocalImageUrlAvailable?.(value));
    const localLandscape = usableLocal(item.localLandscapeData) ? item.localLandscapeData : "";
    const localPortrait = usableLocal(item.localPortraitData) ? item.localPortraitData : "";
    const localThumbnail = usableLocal(item.localThumbnailData) ? item.localThumbnailData : "";
    const thumbnail = item.customCover ? item.customCover : useLandscape
      ? localLandscape || item.localImageData?.backdrop || item.localImageData?.["cachedDetails.landscapeImage"] || item.backdrop || item.cachedDetails?.landscapeImage || item.cachedDetails?.backgroundImage || localPortrait || localThumbnail || item.image
      : localPortrait || localThumbnail || item.localImageData?.image || item.localImageData?.["cachedDetails.portraitImage"] || item.cachedDetails?.portraitImage || item.image;
    const localPending = Boolean(!item.customCover && (useLandscape ? !localLandscape : !localPortrait && !localThumbnail) && (item.thumbnailPath || item.localImageFiles?.length));
    const showArtwork = prefs.showThumbnails && Boolean(thumbnail || localPending);
    const art = `${showArtwork ? `<img data-deferred-image data-lazy-src="${esc(thumbnail || "")}"${localPending ? ` data-local-item-id="${esc(item.id)}" data-local-image-mode="${useLandscape ? "landscape" : "portrait"}"` : ""} alt="" loading="lazy" decoding="async" fetchpriority="low" onerror="this.hidden=true;this.nextElementSibling.hidden=false">` : ""}<span class="item-art-fallback" aria-hidden="true"${showArtwork ? " hidden" : ""}>${esc(cat?.icon || "✦")}</span>`;
    const accent = prefs.categoryColors[item.category] || cat?.color || prefs.mainColor;
    const actions = prefs.dashboardRowActions === "quick"
      ? `<button type="button" class="card-quick-progress-button" data-action="progress" data-id="${esc(item.id)}" aria-label="Add progress to ${esc(item.title)}" title="Add progress to ${esc(item.title)}">＋</button>`
      : `<button type="button" class="card-menu-button" data-open-item-actions="${esc(item.id)}" aria-label="Actions for ${esc(item.title)}" title="Actions for ${esc(item.title)}">⋮</button>`;
      return `<article class="item-card dashboard-card" data-item="${esc(item.id)}" style="--item-accent:${esc(accent)}"><div class="item-art">${art}</div><div class="item-copy"><h3><button type="button" class="item-title-link" data-open-details data-action="details" data-id="${esc(item.id)}">${esc(item.title)}</button>${item.favorite ? `<span class="card-heart" title="Favorite" aria-label="Favorite">♥</span>` : ""}</h3>${subtitle ? `<p class="item-subtitle">${esc(subtitle)}</p>` : ""}<div class="item-meta">${rating && prefs.showRatings ? `<span class="item-rating">${rating}</span>` : ""}<span class="status-pill" data-status="${esc(String(item.status || "").toLowerCase())}">${esc(item.status)}</span>${goal && prefs.showProgress ? `<span class="dashboard-progress-summary" aria-label="${progress} of ${goal} ${esc(unit || "units")}"><strong>${progress}</strong><span aria-hidden="true">/</span><span>${goal}${progressUnit ? ` ${esc(progressUnit)}` : ""}</span></span>` : ""}</div>${goal && prefs.showProgress ? `<div class="progress-line" data-status="${esc(String(item.status || "").toLowerCase())}"><span style="width:${percent}%"></span></div>` : ""}</div><div class="card-actions">${actions}</div></article>`;
  }
  function filteredItems(query = "") {
    const normalized = query.trim().toLocaleLowerCase();
    return items.filter(item => (activeCategory === "all" || item.category === activeCategory) && (!prefs.favoritesOnly || item.favorite) && (!normalized || `${item.title} ${item.status}`.toLocaleLowerCase().includes(normalized)));
  }
  function dashboardItems(status, query = "") {
    const compareTitle = (left, right) => titleCollator.compare(String(left.title || ""), String(right.title || ""));
    return filteredItems(query).filter(item => !status || item.status === status).sort((left, right) => {
      switch (prefs.dashboardSort) {
        case "recent": case "recently-added": case "created-desc": return (Number(right.createdAt) || 0) - (Number(left.createdAt) || 0) || compareTitle(left, right);
        case "recently-updated": case "updated-desc": return (Number(right.updatedAt) || 0) - (Number(left.updatedAt) || 0) || compareTitle(left, right);
        case "rating": case "highest-rated": case "rating-desc": return (Number(right.rating) || 0) - (Number(left.rating) || 0) || compareTitle(left, right);
        case "most-progress": case "progress-desc": return (Number(right.progress) || 0) - (Number(left.progress) || 0) || compareTitle(left, right);
        case "least-progress": case "progress-asc": return (Number(left.progress) || 0) - (Number(right.progress) || 0) || compareTitle(left, right);
        case "newest-release": case "release-desc": return (Number(right.year) || 0) - (Number(left.year) || 0) || compareTitle(left, right);
        case "title-desc": case "alphabetical-desc": return compareTitle(right, left);
        case "alphabetical-asc": return compareTitle(left, right);
        default: return compareTitle(left, right);
      }
    });
  }
  // Count without sorting (status pills only need numbers).
  function countItems(status, query = "", accept = () => true) {
    return filteredItems(query).filter(item => (!status || item.status === status) && accept(item)).length;
  }
  function listOrEmpty(list, message = "Nothing here yet.", hint = "Add something to get started.") {
    return list.length ? `<div class="item-list">${list.map(card).join("")}</div>` : `<div class="empty-state"><strong>${esc(message)}</strong><span>${esc(hint)}</span></div>`;
  }
    }
  });
})();
