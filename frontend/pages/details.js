// Source-rich detail screen shared by the split apps.
(() => {
  window.SplitAppPages = window.SplitAppPages || {};
  window.SplitAppPages.adjacentDetailTab = (tabs, current, direction) => {
    const rows = Array.isArray(tabs) ? tabs : [];
    const index = rows.findIndex(tab => String(tab?.key ?? tab) === String(current));
    return index < 0 ? null : rows[index + (Number(direction) < 0 ? -1 : 1)] ?? null;
  };
  window.SplitAppPages.details = context => {
    const {
      detailPreview, items, detailItemId, detailReturnPage, detailData,
      detailLoading, detailError, detailEditMode, detailRestorePending, category, labelCategory, prefs, esc
    } = context;

    const detailValue = value => Array.isArray(value)
      ? value.map(detailValue).filter(Boolean).join(", ")
      : value && typeof value === "object"
        ? Object.values(value).map(detailValue).filter(Boolean).join(" · ")
        : window.SplitAppDates.text(String(value ?? ""));
    const currency = window.SplitAppCurrency;
    const targetCurrency = currency.target(prefs);
    const steamPriceText = loadedValue => {
      const item = detailPreview || items.find(row => row.id === detailItemId);
      const appId = window.SplitAppSteamPrice?.appIdOf?.(item, detailData) || "";
      return appId && !/free|unavailable/i.test(String(loadedValue ?? "")) ? window.SplitAppSteamPrice?.get?.(appId, targetCurrency) || "" : "";
    };
    const convertPriceText = value => {
      const text = String(value ?? "");
      if (!text || /free|unavailable/i.test(text)) return text;
      const regional = steamPriceText(text); if (regional) return regional;
      const source = currency.detect(text);
      if (!source || source === targetCurrency) return text;
      const token = text.match(/\d[\d,]*(?:\.\d+)?/);
      if (!token) return text;
      const amount = Number(token[0].replace(/,/g, ""));
      return Number.isFinite(amount) ? currency.format(currency.convert(amount, source, targetCurrency, prefs), targetCurrency) : text;
    };

    const safeUrl = value => {
      try {
        const url = new URL(String(value || ""));
        return ["https:", "http:"].includes(url.protocol) ? url.href : "";
      } catch { return ""; }
    };
    const safeImage = value => {
      const text = String(value || "");
      if (/^blob:/i.test(text)) return context.isLocalImageUrlAvailable?.(text) === false ? "" : text;
      return /^data:image\/[a-z0-9.+-]+;base64,/i.test(text) ? text : safeUrl(text);
    };

    const PAGE = 10;
    const renderSection = (section, watchedIds = new Set(), canToggleEpisodes = false, item = null, sectionIndex = 0, imageButton = () => "") => {
      const items = section.items || [];
      const body = section.kind === "videos"
        ? `<div class="detail-video-list">${items.map((entry, entryIndex) => {
            const videoUrl = safeUrl(entry.videoUrl || entry.url);
            const poster = safeImage(item?.localImageData?.[`cachedDetails.sections.${sectionIndex}.items.${entryIndex}.image`] || item?.localImageData?.[`imageUrl:${entry.image || ""}`] || entry.image);
            if (!videoUrl) return "";
            const mime = /\.m3u8(\?|$)/i.test(videoUrl) || entry.videoType === "application/vnd.apple.mpegurl" ? "application/vnd.apple.mpegurl" : entry.videoType === "video/webm" || /\.webm(\?|$)/i.test(videoUrl) ? "video/webm" : "video/mp4";
            const openUrl = safeUrl(entry.url) || videoUrl;
            // Tap-to-play: the saved link is kept with the game, so the thumbnail always shows; the player starts on tap (online) and falls back to the link.
            return `<article class="detail-video-card" data-video-src="${esc(videoUrl)}" data-video-type="${esc(mime)}" data-video-open="${esc(openUrl)}"><button type="button" class="detail-video-stage" data-video-play aria-label="Play ${esc(entry.title || "trailer")}">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async" onerror="this.hidden=true">` : ""}<span class="detail-video-play" aria-hidden="true"><i data-lucide="play"></i></span></button><a class="detail-video-fallback" href="${esc(openUrl)}" target="_blank" rel="noopener noreferrer" hidden>Can't play here · Open the video ↗</a></article>`;
          }).join("")}</div>`
        : section.kind === "carousel"
        ? `<div class="detail-carousel">${items.map((entry, entryIndex) => {
            const href = safeUrl(entry.url);
            const image = safeImage(item?.localImageData?.[`cachedDetails.sections.${sectionIndex}.items.${entryIndex}.image`] || item?.localImageData?.[`imageUrl:${entry.image || ""}`] || entry.image);
            const inner = `<span class="detail-carousel-art">${image ? `<img data-deferred-image data-lazy-src="${esc(image)}" alt="" loading="lazy" decoding="async" fetchpriority="low" onerror="this.hidden=true;this.nextElementSibling.hidden=false">` : ""}<i data-lucide="image" aria-hidden="true"${image ? " hidden" : ""}></i></span><strong>${esc(entry.title || "Untitled")}</strong>${entry.meta ? `<small>${esc(detailValue(entry.meta))}</small>` : ""}`;
            const rawgSlug = /^https?:\/\/rawg\.io\/games\/([^/?#]+)/i.exec(entry.url || "")?.[1];
            const relatedId = entry.providerId || (item?.metadataSource === "rawg" || entry.source === "rawg" ? rawgSlug : "");
            if (relatedId) return `<button type="button" class="detail-carousel-card" data-detail-related="${esc(relatedId)}" data-related-source="${esc(entry.source || "rawg")}" data-related-title="${esc(entry.title || "")}" data-related-image="${esc(entry.image || "")}" data-related-year="${esc(String(entry.meta || "").slice(0, 4))}">${inner}</button>`;
            return href ? `<a class="detail-carousel-card" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<div class="detail-carousel-card">${inner}</div>`;
          }).join("")}</div>`
        : section.kind === "gallery"
        ? `<div class="detail-gallery">${items.map((entry, entryIndex) => {
            const image = safeImage(item?.localImageData?.[`cachedDetails.sections.${sectionIndex}.items.${entryIndex}.image`] || item?.localImageData?.[`imageUrl:${entry.image || entry.url || ""}`] || entry.image || entry.url);
            return image ? imageButton(image, entry.title || "Screenshot", `<span class="detail-gallery-art"><img data-deferred-image data-lazy-src="${esc(image)}" alt="${esc(entry.title || "Source image")}" loading="lazy" decoding="async" fetchpriority="low" onerror="this.hidden=true;this.nextElementSibling.hidden=false;this.closest('.detail-gallery-image')?.removeAttribute('data-detail-image-src');this.closest('.detail-gallery-image')?.setAttribute('aria-disabled','true')"><i data-lucide="image" aria-hidden="true" hidden></i></span><span>${esc(entry.title || "")}</span>`, "detail-gallery-image") : "";
          }).join("")}</div>`
        : `<div class="detail-source-list">${items.map((entry, entryIndex) => {
            const href = safeUrl(entry.url);
            const image = safeImage(item?.localImageData?.[`cachedDetails.sections.${sectionIndex}.items.${entryIndex}.image`] || item?.localImageData?.[`imageUrl:${entry.image || ""}`] || entry.image);
            const title = esc(entry.title || "Untitled");
            const episodeId = String(entry.id ?? entry.title ?? "");
            const watched = watchedIds.has(episodeId);
            const toggle = section.kind === "episodes" && canToggleEpisodes
              ? `<button class="episode-toggle ${watched ? "is-watched" : ""}" type="button" data-episode-toggle data-episode-id="${esc(episodeId)}" data-episode-title="${title}" aria-pressed="${watched}">${watched ? "Watched ✓" : "Mark watched"}</button>`
              : "";
            const thumbnail = image ? imageButton(image, entry.title || "Source image", `<span class="detail-source-art"><img data-deferred-image data-lazy-src="${esc(image)}" alt="" loading="lazy" decoding="async" fetchpriority="low" onerror="this.hidden=true;this.nextElementSibling.hidden=false;this.closest('.detail-source-image')?.removeAttribute('data-detail-image-src');this.closest('.detail-source-image')?.setAttribute('aria-disabled','true')"><i data-lucide="image" aria-hidden="true" hidden></i></span>`, "detail-source-image") : "";
            const content = `<div class="detail-source-item"${section.paged && entryIndex >= PAGE ? " hidden data-page-extra" : ""}>${thumbnail}<div><strong>${title}</strong>${entry.meta ? `<small>${esc(detailValue(entry.meta))}</small>` : ""}${entry.description ? `<p>${esc(entry.description)}</p>` : ""}${href && section.kind !== "episodes" ? `<a class="detail-entry-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ""}${toggle}</div></div>`;
            return content;
          }).join("")}</div>${section.paged && items.length > PAGE ? `<button type="button" class="detail-show-more" data-detail-show-more="${PAGE}">Show more (${items.length - PAGE} left)</button>` : ""}`;
      return section.collapsed
        ? `<details class="detail-section detail-collapsible"><summary><h3>${esc(section.title || "More details")}</h3><span aria-hidden="true">›</span></summary>${body}</details>`
        : `<section class="detail-section${section.kind === "gallery" ? " demo-gallery-section" : section.kind === "carousel" ? " demo-related-section" : ""}"><h3>${esc(section.title || "More details")}</h3>${body}</section>`;
    };

    function renderDetails() {
      const item = detailPreview || items.find(row => row.id === detailItemId);
      if (!item) return detailRestorePending
        ? `<div class="empty-state" role="status"><strong>Checking your library…</strong><p>Opening this game if it’s saved on this device.</p></div>`
        : `<div class="empty-state"><strong>That game is no longer in your library.</strong><a class="button secondary" href="#games">Back to Games</a></div>`;

      const previewYear = String(item.year || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
      const sameTitle = row => row.category === item.category && String(row.title || "").trim().toLocaleLowerCase() === String(item.title || "").trim().toLocaleLowerCase();
      const sameYear = row => String(row.year || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
      const titleMatches = detailPreview ? items.filter(sameTitle) : [];
      const alreadySaved = detailPreview ? (previewYear
        ? titleMatches.find(row => sameYear(row) === previewYear) || (titleMatches.length === 1 && !sameYear(titleMatches[0]) ? titleMatches[0] : null)
        : (titleMatches.length === 1 ? titleMatches[0] : null)) : null;
      const source = window.SplitAppMetadata.providers.find(row => row.key === (item.metadataSource || item.source));
      const loaded = detailData || {};
      const image = safeImage((item.customCover && (item.localImageData?.[`imageUrl:${item.customCover}`] || item.localPortraitData || item.localThumbnailData || item.customCover)) || item.localImageData?.["cachedDetails.portraitImage"] || item.localImageData?.[`imageUrl:${item.image || loaded.portraitImage || loaded.image || ""}`] || loaded.portraitImage || item.cachedDetails?.portraitImage || item.localThumbnailData || item.localImageData?.["image"] || item.localImageData?.["cachedDetails.image"] || loaded.image || item.image);
      const landscape = safeImage(item.localImageData?.["cachedDetails.landscapeImage"] || item.localImageData?.["cachedDetails.backgroundImage"] || item.localImageData?.[`imageUrl:${item.backdrop || loaded.landscapeImage || loaded.backgroundImage || ""}`] || loaded.landscapeImage || loaded.backgroundImage);
      const summary = loaded.description || item.description || item.summary || "No description is available for this entry yet.";
      const sourceUrl = safeUrl(loaded.url || item.url || item.providerUrl);
      const goal = Math.max(0, Number(loaded.goal) || 0, Number(item.goal) || 0, Number(item.completionTargetHours) || 0);
      const progress = Math.max(0, Number(item.progress) || 0);
      const percent = goal ? Math.max(0, Math.min(100, Math.round(progress / goal * 100))) : 0;
      const unit = category(item.category)?.unit || "";
      const facts = [
        ["Year", loaded.year || item.year],
        ["Rating", loaded.rating || item.rating ? `★ ${loaded.rating || item.rating}` : ""]
      ].filter(([, value]) => value !== "" && value !== undefined && value !== null);
      const fields = (loaded.fields || []).filter(row => row && row.value !== "" && row.value != null).map(row => /^price$/i.test(row.label) ? { ...row, value: convertPriceText(row.value) } : row);
      const links = (loaded.links || []).map(link => ({ ...link, href: safeUrl(link.url) })).filter(link => link.href);
      const sections = (loaded.sections || []).filter(section => section && section.items?.length);
      const canProgress = !detailPreview;
      const popupImageButton = (src, label, content, className = "") => src
        ? `<button type="button" class="detail-image-trigger ${className}" data-detail-image-src="${esc(src)}" data-detail-image-label="${esc(label)}" aria-label="View ${esc(label)}">${content}</button>`
        : "";
      const detailImage = popupImageButton(image, `${item.title} cover`, `<img class="detail-image" src="${esc(image)}" alt="${esc(item.title)} cover" onerror="this.hidden=true;this.nextElementSibling.hidden=false;this.closest('.detail-cover-trigger')?.removeAttribute('data-detail-image-src');this.closest('.detail-cover-trigger')?.setAttribute('aria-disabled','true');this.closest('.detail-hero')?.classList.add('no-hero-art')"><span class="detail-cover-placeholder" aria-hidden="true" hidden>${esc(category(item.category)?.icon || "✦")}</span>`, "detail-cover-trigger");
      const buySub = [fields.find(row => /developer/i.test(row.label))?.value, loaded.year || item.year].filter(Boolean).map(detailValue).join(" • ");
      const purchase = loaded.purchase && safeUrl(loaded.purchase.url)
        ? `<div class="ios-buy"><div class="ios-buy-copy"><p>${loaded.purchase.isFree ? "Play" : "Buy"} ${esc(item.title)} <span>on Steam</span></p>${buySub ? `<small>${esc(buySub)}</small>` : ""}</div><strong>${esc(convertPriceText(loaded.purchase.price || ""))}</strong><a class="button primary" href="${esc(loaded.purchase.url)}" target="_blank" rel="noopener noreferrer">${loaded.purchase.isFree ? "Play on Steam" : "Buy on Steam"}</a></div>`
        : "";
      const statuses = category(item.category)?.statuses || [];
      const maxRating = prefs?.ratingFormat === "10-point" ? 10 : 5;
      const ratingControl = maxRating === 5
        ? `<div class="detail-rating-stars" role="group" aria-label="Rate this game from 1 to 5">${Array.from({ length: 5 }, (_, index) => { const score = index + 1; const active = score <= Number(item.rating); return `<button type="button" data-detail-rating="${score}" aria-label="Rate ${score} out of 5" aria-pressed="${Number(item.rating) === score}"><i data-lucide="star" class="${active ? "active" : ""}" aria-hidden="true"></i></button>`; }).join("")}</div>`
        : `<label class="detail-rating-select"><span>Rating</span><span class="detail-select-wrap"><select data-detail-rating-select aria-label="Rating"><option value="0">No rating</option>${Array.from({ length: 10 }, (_, index) => `<option value="${index + 1}" ${Number(item.rating) === index + 1 ? "selected" : ""}>${index + 1} / 10</option>`).join("")}</select><i data-lucide="chevron-down" aria-hidden="true"></i></span></label>`;

      const watchedSet = new Set((item.watchedEpisodeIds || []).map(String));
      // Trailers need a connection: hide them while offline (or in offline metadata mode); the saved links come back when online.
      const online = typeof navigator === "undefined" || navigator.onLine !== false, showTrailers = online && prefs?.metadataMode !== "offline";
      const indexedSections = sections.map((section, index) => ({ section, index })).filter(({ section }) => section.kind !== "videos" || showTrailers), taken = new Set();
      const takeSlot = pattern => indexedSections.filter(({ section, index }) => !taken.has(index) && pattern.test(section.title || "") && taken.add(index));
      const slots = { media: takeSlot(/^(screenshots|trailers)/i), achievements: takeSlot(/^achievements/i), series: takeSlot(/^(same series|editions)/i), team: takeSlot(/^development team/i) };
      slots.other = indexedSections.filter(({ index }) => !taken.has(index));
      const renderRows = rows => rows.map(({ section, index }) => renderSection(section, watchedSet, canProgress, item, index, popupImageButton)).join("");
      const part = {
        tracking: canProgress ? `<section class="detail-section detail-tracking-section"><h3>Tracking</h3>${detailEditMode ? "" : `<span class="ios-sub">Status</span><div class="ios-pills detail-status-pills" role="group" aria-label="Game status">${statuses.map(status => `<button type="button" class="ios-pill${status === item.status ? " active" : ""}" data-detail-status-btn="${esc(status)}" aria-pressed="${status === item.status}">${esc(status)}</button>`).join("")}</div>`}</section><section class="detail-section detail-rating-section"><h3>My rating</h3><div class="detail-tracking-row">${ratingControl}</div></section><dialog class="choice-dialog detail-delete-dialog" id="detail-delete-dialog"><form method="dialog"><div class="choice-dialog-grabber"></div><h2>Delete ${esc(item.title)}?</h2><p>This removes the game from your collection.</p><footer class="choice-dialog-actions"><button type="button" class="button secondary" data-detail-delete-cancel>Cancel</button><button type="button" class="button primary" data-detail-delete-confirm>Delete</button></footer></form></dialog>` : "",
        media: renderRows(slots.media),
        stores: (loaded.stores || []).length ? `<section class="detail-section detail-stores"><h3>Where to buy</h3><div class="detail-store-list">${loaded.stores.map(row => safeUrl(row.url) ? `<a class="detail-store-pill" href="${esc(safeUrl(row.url))}" target="_blank" rel="noopener noreferrer">${esc(row.name)} ↗</a>` : "").join("")}</div></section>` : "",
        tags: (loaded.tags || []).length ? `<section class="detail-section detail-tags-section"><h3>Tags</h3><div class="detail-link-list detail-tag-list">${loaded.tags.map(tag => `<span>${esc(tag)}</span>`).join("")}</div></section>` : "",
        ratings: (loaded.ratingBreakdown || []).length ? `<section class="detail-section detail-rating-breakdown"><h3>Player ratings${loaded.ratingCount ? ` · ${Number(loaded.ratingCount).toLocaleString()}` : ""}</h3><div class="rating-bar" role="img" aria-label="${esc(loaded.ratingBreakdown.map(row => `${row.label} ${row.percent}%`).join(", "))}">${loaded.ratingBreakdown.map((row, index) => `<span class="rating-seg rating-seg-${index % 4}" style="width:${Math.max(2, Number(row.percent) || 0)}%"></span>`).join("")}</div><div class="rating-legend">${loaded.ratingBreakdown.map((row, index) => `<span><i class="rating-seg-${index % 4}"></i>${esc(row.label)} <b>${esc(row.percent)}%</b></span>`).join("")}</div></section>` : "",
        facts: facts.length || fields.length ? `<section class="detail-section"><h3>Details</h3><div class="detail-facts">${facts.map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(detailValue(value))}</strong></div>`).join("")}${fields.map(row => `<div><span>${esc(row.label)}</span><strong>${esc(detailValue(row.value))}</strong></div>`).join("")}</div></section>` : "",
        requirements: loaded.requirements ? (() => {
          const { minimum = [], recommended = [] } = loaded.requirements;
          const labels = [...new Set([...minimum, ...recommended].map(([label]) => label))];
          const get = (rows, label) => rows.find(([key]) => key === label)?.[1] || "";
          const both = minimum.length && recommended.length;
          const table = (rows, kind, hidden) => `<div class="detail-table-wrap" data-req-panel="${kind}"${hidden ? " hidden" : ""}><table class="detail-table req-table req-single"><tbody>${labels.map(label => `<tr><th scope="row">${esc(label)}</th><td>${esc(get(rows, label)) || "\u2014"}</td></tr>`).join("")}</tbody></table></div>`;
          const tabs = both ? `<div class="req-tabs" role="tablist" aria-label="System requirements"><button type="button" role="tab" class="active" aria-selected="true" data-req-tab="min">Minimum</button><button type="button" role="tab" aria-selected="false" data-req-tab="rec">Recommended</button></div>` : `<p class="req-only">${minimum.length ? "Minimum" : "Recommended"}</p>`;
          return `<section class="detail-section detail-requirements"><h3>System requirements</h3>${tabs}${minimum.length ? table(minimum, "min", false) : ""}${recommended.length ? table(recommended, "rec", Boolean(both)) : ""}</section>`;
        })() : "",
        achievements: renderRows(slots.achievements.map(row => ({ ...row, section: { ...row.section, collapsed: false, paged: true } }))),
        languages: (loaded.languages || []).length ? `<details class="detail-section detail-collapsible detail-languages"><summary><h3>Languages (${loaded.languages.length})</h3><span aria-hidden="true">›</span></summary><div class="detail-table-wrap"><table class="detail-table lang-table"><thead><tr><th scope="col">Language</th><th scope="col">Interface</th><th scope="col">Full audio</th></tr></thead><tbody>${loaded.languages.map(row => `<tr><th scope="row">${esc(row.name)}</th><td class="lang-yes">✓</td><td class="${row.audio ? "lang-yes" : "lang-no"}">${row.audio ? "✓" : "—"}</td></tr>`).join("")}</tbody></table></div></details>` : "",
        links: links.length ? `<section class="detail-section detail-links-section"><h3>Links</h3><div class="detail-link-list">${links.map(link => `<a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">${esc(link.label || link.title || link.site || link.href)} ↗</a>`).join("")}</div></section>` : "",
        series: renderRows(slots.series),
        team: renderRows(slots.team),
        other: renderRows(slots.other),
        overview: `<section class="detail-section"><h3>Overview</h3><p class="detail-description">${esc(summary)}</p></section>`
      };
      const hasAchievements = slots.achievements.length > 0;
      const hasMedia = slots.media.length + slots.series.length > 0;
      const tabs = [["overview", "Overview"], ["details", "Details"], hasMedia && ["media", "Media"], hasAchievements && ["achievements", "Achievements"]].filter(Boolean);
      const activeTab = tabs.some(([key]) => key === context.detailTab) ? context.detailTab : "overview";
      const panel = (key, html) => `<div class="detail-tab-panel" id="detail-panel-${key}" role="tabpanel" aria-labelledby="detail-tab-${key}" data-detail-panel="${key}"${activeTab === key ? "" : " hidden"}>${html}</div>`;
      const detailBody = `<div class="detail-tabs" role="tablist" aria-label="Game information">${tabs.map(([key, label]) => `<button type="button" id="detail-tab-${key}" role="tab" class="${activeTab === key ? "active" : ""}" aria-selected="${activeTab === key}" aria-controls="detail-panel-${key}" tabindex="${activeTab === key ? "0" : "-1"}" data-detail-tab="${key}">${label}</button>`).join("")}</div>`
        + panel("overview", [part.overview, part.ratings, part.tracking, part.tags, part.stores].join(""))
        + panel("details", [part.facts, part.requirements, part.other, part.links].join(""))
        + (hasMedia ? panel("media", part.media + part.series) : "")
        + (hasAchievements ? panel("achievements", part.achievements) : "");
      const detailHeading = `<header class="detail-page-heading demo-detail-heading"><button type="button" class="detail-back" ${context.detailStackSize ? "data-detail-back" : `data-go="${esc(detailReturnPage)}"`}><span aria-hidden="true">‹</span> Back</button>${detailPreview ? `<span class="detail-heading-actions">${alreadySaved ? `<button type="button" class="button secondary small detail-preview-add" data-action="open-saved-entry" data-id="${esc(alreadySaved.id)}"><i data-lucide="check" aria-hidden="true"></i><span>In library · Open</span></button>` : `<button type="button" class="button primary small detail-preview-add" data-action="save-detail-item"><i data-lucide="plus" aria-hidden="true"></i><span>Add to library</span></button>`}</span>` : detailEditMode ? `<span class="detail-heading-actions detail-edit-actions"><button type="button" class="button secondary small" data-action="cancel-detail-edit">Cancel</button><button type="button" class="button primary small" data-detail-save>Save</button></span>` : `<span class="detail-heading-actions"><button type="button" class="detail-icon-button" data-action="edit" data-id="${esc(item.id)}" aria-label="Edit entry" title="Edit entry"><i data-lucide="pencil"></i></button><button type="button" class="detail-icon-button detail-favorite-button${item.favorite ? " active" : ""}" data-action="toggle-favorite" data-id="${esc(item.id)}" aria-pressed="${Boolean(item.favorite)}" aria-label="${item.favorite ? "Remove from favorites" : "Add to favorites"}" title="${item.favorite ? "Remove from favorites" : "Add to favorites"}"><i data-lucide="heart"></i></button><button type="button" class="detail-delete-button" data-action="delete-detail" data-id="${esc(item.id)}" aria-label="Delete from collection" title="Delete from collection"><i data-lucide="trash-2"></i></button></span>`}</header>`;
      return `<div class="detail-page demo-cinema-page demo-title-page demo-show-page">
        <article class="detail-hero ios-hero">
          ${detailHeading}
          <div class="ios-hero-bg"${(landscape || image) ? ` style="background-image:url('${esc(landscape || image)}')"` : ""}><span class="hero-source-badge"><i data-lucide="gamepad-2" aria-hidden="true"></i>${esc(source?.name || item.metadataSource || "SavePoint")} • Game</span></div>
          <div class="ios-hero-body">
            ${image ? detailImage : `<div class="detail-image-placeholder">${esc(category(item.category)?.icon || "✦")}</div>`}
            <div class="detail-hero-copy">
              ${(() => { const label = `🎮 ${esc(item.metadataSource === "mix" ? `Mix · ${(loaded.mixSources || []).join(" + ") || "all sources"}` : source?.name || item.metadataSource || "SavePoint")} · Game`; return sourceUrl ? `<a class="dh-source-tag" href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>` : `<span class="dh-source-tag">${label}</span>`; })()}
              <h2>${esc(canProgress ? item.title : (loaded.title || item.title))}</h2>
              <div class="detail-badges">${facts.slice(0, 3).map(([label, value]) => label === "Rating" ? `<span class="is-rating">★ ${esc(String(value).replace(/^★\s*/, ""))}</span>` : `<span class="${label === "Year" ? "is-year" : ""}">${esc(detailValue(value))}</span>`).join("")}${canProgress ? `<span class="ios-status-badge${String(item.status).toLowerCase() === "completed" ? " is-done" : ""}">${esc(item.status)}</span>` : ""}${loaded.badge ? `<span class="detail-age-badge">${esc(loaded.badge)}</span>` : ""}</div>
              ${(loaded.tags || []).length ? `<p class="detail-genres">${esc(loaded.tags.slice(0, 4).join(" · "))}</p>` : ""}
            </div>
          </div>
          ${purchase}
        </article>
        ${detailLoading ? `<p class="app-info detail-loading">Loading full details from ${esc(source?.name || "the metadata source")}…</p>` : ""}
        ${detailError ? `<div class="detail-error"><p>${esc(detailError)}</p><button class="button secondary small" data-action="refresh-details">Try again</button></div>` : ""}
        ${canProgress && detailEditMode ? `<form id="detail-edit-form" class="detail-edit-form"><label>Title<input name="title" required maxlength="180" value="${esc(item.title)}"></label><label>Status<span class="detail-select-wrap"><select name="status">${statuses.map(status => `<option value="${esc(status)}" ${status === item.status ? "selected" : ""}>${esc(status)}</option>`).join("")}</select><i data-lucide="chevron-down" aria-hidden="true"></i></span></label><div class="detail-edit-numbers"><label>Progress<input name="progress" type="number" min="0" step="any" inputmode="decimal" value="${progress}"></label><label>Goal<input name="goal" type="number" min="0" step="any" inputmode="decimal" value="${goal}"></label></div></form>` : ""}
        <div class="detail-body-grid"><aside class="demo-detail-console">${canProgress && !detailEditMode ? `<section class="detail-progress-card progress-console"><div class="pc-top-row"><div class="pc-big-ratio"><b>${progress}</b>${goal ? `/${goal}` : ""} <small>${esc(/^hours?$/i.test(unit) || !unit ? "h" : unit)}</small> <span>${percent}%</span></div><span class="pc-remaining">${goal ? `${Math.max(0, Math.round((goal - progress) * 10) / 10)} h left` : item.status === "Completed" && item.completionTarget === "extrasHours" ? "Main + extras target pending" : "No goal set"}</span></div><div class="progress-line pc-bar-track"><span style="width:${percent}%"></span></div><div class="detail-quick-adjust pc-steppers"><span class="pc-step-label">Quick adjust</span><div class="ios-stepper pc-step-group"><button type="button" data-adjust-progress="-1">−1h</button><button type="button" class="accent" data-adjust-progress="1">+1h</button><button type="button" data-adjust-progress="5">+5h</button></div></div></section>${(() => { const f = { ...(item.facts || {}), ...(loaded.facts || {}) }; const rows = [["mainHours", "Main story"], ["extrasHours", "Main + extras"], ["completionistHours", "Completionist"]].map(([key, label]) => [label, Number(f[key]) || 0]).filter(row => row[1] > 0); return rows.length ? `<section class="detail-ttb"><div class="detail-ttb-head"><span>Time to beat</span><small>${item.goalAutoValue && Number(item.goal) === Number(item.goalAutoValue) ? "Goal set automatically · tap to change" : "Tap one to use it as a goal"}</small></div><div class="detail-ttb-row">${rows.map(([label, hours]) => `<button type="button" class="detail-ttb-chip${Number(item.goal) === hours ? " is-goal" : ""}" data-set-goal="${hours}"><strong>${hours}h</strong><span>${esc(label)}</span></button>`).join("")}</div></section>` : ""; })()}` : ""}${canProgress && !detailEditMode && item.category === "game" ? `<section class="detail-manage-card inline-tools-strip" aria-label="Metadata and artwork"><button type="button" class="detail-manage-btn mini-tool-btn" data-fix-match="${esc(item.id)}"><i data-lucide="link" aria-hidden="true"></i>Fix match</button><button type="button" class="detail-manage-btn mini-tool-btn" data-change-cover="${esc(item.id)}"><i data-lucide="image" aria-hidden="true"></i>Change cover</button></section>` : ""}</aside><div class="demo-detail-content">${detailBody}</div></div>
        <dialog class="detail-image-modal" id="detail-image-modal" aria-label="Image viewer">
          <header class="detail-image-modal-toolbar"><span class="detail-image-counter" data-detail-image-counter aria-live="polite"></span><div class="detail-image-toolbar-actions"><button type="button" data-detail-image-rotate aria-label="Rotate image" title="Rotate"><i data-lucide="rotate-cw" aria-hidden="true"></i></button><button type="button" data-detail-image-download aria-label="Download image" title="Download"><i data-lucide="download" aria-hidden="true"></i></button><button type="button" data-detail-image-copy aria-label="Copy image" title="Copy"><i data-lucide="copy" aria-hidden="true"></i></button><button type="button" data-detail-image-share aria-label="Share image" title="Share"><i data-lucide="share-2" aria-hidden="true"></i></button><button type="button" class="detail-image-modal-close" data-detail-image-close aria-label="Close image viewer" title="Close"><i data-lucide="x" aria-hidden="true"></i></button></div></header>
          <button type="button" class="detail-image-modal-nav detail-image-modal-prev" data-detail-image-prev aria-label="Previous image"><i data-lucide="chevron-left" aria-hidden="true"></i></button>
          <figure><span class="detail-image-stage"><span class="detail-image-status" data-detail-image-status role="status">Loading image…</span><img data-detail-modal-img alt=""></span><figcaption data-detail-modal-caption></figcaption></figure>
          <button type="button" class="detail-image-modal-nav detail-image-modal-next" data-detail-image-next aria-label="Next image"><i data-lucide="chevron-right" aria-hidden="true"></i></button>
          <p class="detail-image-modal-hint" data-detail-image-hint>Swipe to browse</p>
        </dialog>
      </div>`;
    }

    return renderDetails();
  };
})();
