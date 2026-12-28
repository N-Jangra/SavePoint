// Thumbnails page: progress of the poster refresh started from the profile menu.
(() => {
  window.SplitAppPages = window.SplitAppPages || {};
  const pct = (done, total) => total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;
  const bar = (label, done, total, detail) => `<div class="thumbs-row"><div class="thumbs-row-head"><strong>${label}</strong><span>${done} / ${total}</span></div><div class="thumbs-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(done, total)}"><span style="width:${pct(done, total)}%"></span></div>${detail ? `<small>${detail}</small>` : ""}</div>`;
  window.SplitAppPages.thumbnails = context => {
    const esc = context.esc, job = context.thumbJob;
    if (!job) return `<section class="sync-page thumbs-page">${window.SplitAppSkeleton?.html("rows") || "<p>Loading…</p>"}</section>`;
    const title = { idle: "Ready", posters: "Refreshing posters", sources: "Refreshing linked sources", media: "Saving media and achievements", folder: "Saving to the folder", packs: "Building art packs", done: "Finished", stopped: "Stopped", failed: "Failed" }[job.phase] || job.phase;
    const label = job.phase === "idle" ? "Start refresh" : "Run again";
    const heading = `<header class="detail-page-heading analytics-page-heading"><a class="detail-back" href="#profile"><span aria-hidden="true">‹</span> Back</a><strong>Thumbnails</strong>${job.running
      ? `<button type="button" class="sync-refresh-action" data-thumbs-stop aria-label="Stop" title="Stop"><i data-lucide="square" aria-hidden="true"></i></button>`
      : `<button type="button" class="sync-refresh-action" data-thumbs-start aria-label="${label}" title="${label}" ${job.available ? "" : "disabled"}><i data-lucide="refresh-cw" aria-hidden="true"></i></button>`}</header>`;
const actions = job.running
      ? `<div class="thumbs-actions"><button type="button" class="thumbs-action" ${job.paused ? "data-thumbs-resume" : "data-thumbs-pause"}>${job.paused ? "Resume" : "Pause"}</button><button type="button" class="thumbs-action" data-thumbs-stop>Stop</button></div>`
      : `<div class="thumbs-actions"><button type="button" class="thumbs-action" data-thumbs-start ${job.available ? "" : "disabled"}>${job.phase === "idle" ? "Start" : "Run again"}</button></div>`;
    const p = job.posters;
    const sr = job.sources || { total: 0, done: 0, failed: 0, achievements: 0 }, md = job.media || { total: 0, done: 0, images: 0 }, ac = job.achievements || { total: 0, done: 0 }, pk = job.packs || { total: 0, done: 0, built: 0 }, fd = job.folder || { total: 0, done: 0, failed: 0 };
    const rows = [
      bar("Posters", p.done, p.total, `${p.downloaded} downloaded${p.failed ? `, ${p.failed} failed` : ""}${p.missing ? `, ${p.missing} still without a picture` : ""}`),
      bar("Linked sources (RAWG, Steam, HowLongToBeat, free-to-play)", sr.done, sr.total, `${sr.achievements} games with achievements${sr.failed ? `, ${sr.failed} failed` : ""}`),
      bar("Media (screenshots, backdrops)", md.done, md.total, `${md.images} pictures saved this run`),
      bar("Achievements (icons)", ac.done, ac.total, "Games whose RAWG achievement list is saved"),
      bar("Saved to folder (art pack + poster)", fd.done, fd.total, `${fd.failed ? `${fd.failed} failed` : "Screenshots, backdrops and achievement icons in one pack per game"}`),
      bar("Art packs", pk.done, pk.total, `${pk.built} built or updated`)
    ].join("");
    return `<section class="sync-page thumbs-page">${heading}<header class="thumbs-head"><h2>${esc(job.paused ? "Paused" : title)}</h2><p>${job.running && job.current ? `Working on ${esc(job.current)}` : esc(job.message || "Rebuilds every list poster from the saved folder, then downloads any that are missing.")}</p>${job.online ? "" : `<p class="thumbs-warn">Offline: only saved pictures can be used.</p>`}</header>${actions}${rows}<h3>Activity</h3><ul class="thumbs-log">${job.log.length ? job.log.map(line => `<li>${esc(line)}</li>`).join("") : "<li>Nothing yet.</li>"}</ul></section>`;
  };
})();
