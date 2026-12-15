(() => {
  "use strict";
  const brand = document.querySelector(".brand[data-nav='dashboard']");
  const dialog = document.getElementById("site-local-reset");
  const home = document.getElementById("view-dashboard");
  if (!brand || !dialog || !home || typeof dialog.showModal !== "function") return;
  // GitHub Pages projects share an origin. Never clear origin-wide storage or caches.
  const recordKeys = [
    "shanghai-vocab:v1:known", "shanghai-vocab:v1:wordbook", "shanghai-vocab:v1:progress",
    "shanghai-vocab:v1:plan", "shanghai-vocab:v1:log", "shanghai-vocab:v1:sim",
    "shanghai-vocab:v1:rewards", "shanghai-vocab:textbook:v1", "shanghai-vocab:grammar:v1",
    "shanghai-vocab:teacher-task:v1", "shanghai-vocab:study-today:v1"
  ];
  const ownCache = name => /^english-vocubulary:(?:offline|assets)(?::[\w.-]+)?$/.test(name);
  const $ = selector => dialog.querySelector(selector);
  const control = name => $(`[data-reset-action="${name}"]`);
  let stage = 0, mode = null, lastClick = -Infinity, armedAt = 0, busy = false;

  function paint() {
    const reset = mode === "records";
    $("#site-reset-step").textContent = stage ? `第 ${stage} / 2 步` : "仅此浏览器";
    $("#site-reset-title").textContent = !stage ? "本机缓存管理" :
      stage === 1 ? (reset ? "确认重置本机学习记录？" : "确认清理本站缓存？") :
      reset ? "最后确认：永久删除本机学习记录" : "最后确认：清理并重新载入";
    $("#site-reset-text").textContent = !stage
      ? "清理本站离线缓存不影响学习进度。网页不能清空浏览器的 HTTP 缓存；清理后会重新载入本站。"
      : reset
        ? "将删除本浏览器的学习进度、生词本、计划、积分、语法与听写等记录。无法撤销，不影响其他网站或设备。"
        : "只清理本站专用的离线缓存，再重新载入。保留所有学习记录，不影响其他网站。";
    $(".site-reset-choices").hidden = stage !== 0;
    control("back").hidden = stage === 0;
    control("confirm").hidden = stage === 0;
    control("confirm").textContent = stage === 1 ? "继续到最后确认" :
      reset ? "永久删除本机学习记录" : "清理缓存并重新载入";
    control("confirm").classList.toggle("site-reset-danger", reset && stage === 2);
    if (dialog.open) control("cancel").focus();
  }

  function open() {
    if (!home.classList.contains("active") || dialog.open) return;
    stage = 0; mode = null; paint();
    dialog.showModal();
    control("cancel").focus();
  }
  // Mouse and touch both emit real click events. Check the view before app.js navigates.
  brand.addEventListener("click", event => {
    const now = performance.now();
    if (!home.classList.contains("active") || event.detail === 0 || event.ctrlKey ||
        event.metaKey || event.shiftKey || event.altKey) {
      lastClick = -Infinity;
      return;
    }
    if (now - lastClick < 420) {
      lastClick = -Infinity;
      event.preventDefault();
      event.stopPropagation();
      open();
      return;
    }
    lastClick = now;
  });
  brand.addEventListener("keydown", event => {
    if (event.key !== "Enter" || !event.shiftKey || event.repeat ||
        !home.classList.contains("active")) return;
    event.preventDefault();
    open();
  });

  dialog.addEventListener("close", () => { lastClick = -Infinity; if (home.classList.contains("active")) brand.focus(); });
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  dialog.addEventListener("click", async event => {
    const action = event.target.closest("[data-reset-action]")?.dataset.resetAction;
    if (!action || busy) return;
    if (action === "cancel") { dialog.close(); return; }
    if (action === "back") { stage--; paint(); return; }
    if (stage === 0 && (action === "cache" || action === "records")) {
      mode = action; stage = 1; paint(); return;
    }
    if (action !== "confirm") return;
    if (stage === 1) { stage = 2; armedAt = performance.now(); paint(); return; }
    if (stage !== 2 || performance.now() - armedAt < 350) return;
    busy = true;
    try {
      if (mode === "records") {
        const storage = window.localStorage;
        recordKeys.forEach(key => storage.removeItem(key));
      } else if (window.caches) {
        const names = (await caches.keys()).filter(ownCache);
        await Promise.all(names.map(name => caches.delete(name)));
      }
      const url = new URL(location.href);
      url.hash = "dashboard";
      // Bust the document URL only; individual resources still obey HTTP cache rules.
      if (mode === "cache") url.searchParams.set("_refresh", Date.now().toString(36));
      else url.searchParams.delete("_refresh");
      if (url.href === location.href) location.reload();
      else location.replace(url.href);
    } catch {
      stage = 1;
      paint();
      $("#site-reset-text").textContent = "操作未能完成。可以取消，或再次确认重试。";
      busy = false;
    }
  });
})();
