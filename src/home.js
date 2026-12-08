(() => {
  const Kroki = window.Kroki = window.Kroki || {};
  const home = document.querySelector("#home");
  const fullscreenButton = document.querySelector("#btnHomeTamEkran");
  const fullscreenLabel = document.querySelector("#lblHomeTamEkran");
  const readyList = document.querySelector("#hazirKavsaklarListesi");
  const uploadModal = document.querySelector("#homeUploadModal");
  const uploadError = document.querySelector("#homeUploadError");
  const guideModal = document.querySelector("#homeGuideModal");
  const panels = { recent: "sonKrokilerListesi", template: "sablonlarimListesi", ready: "hazirKavsaklarListesi" };
  const titles = { recent: "Son Krokiler", template: "Şablonlarım", ready: "Hazır Çizimler" };
  let activeTab = "recent";
  let readyRendered = false;
  let readyLoading = null;
  const readySource = document.currentScript?.dataset.readySource;
  const guideSource = document.currentScript?.dataset.guideSource || "kilavuz.html?v=2.1.10";
  let modalFocus = null;
  let uploadBusy = false;
  let forcedFullscreenOffUntil = 0;
  let fullscreenPreferred = false;

  function currentFullscreen() {
    if (window.Kroki?.Browser?.fullscreenEnabled === false) return null;
    return document.fullscreenElement || document.webkitFullscreenElement
      || document.mozFullScreenElement || document.msFullscreenElement || null;
  }

  function requestFullscreen() {
    if (window.Kroki?.Browser?.fullscreenEnabled === false) return Promise.resolve();
    const target = document.documentElement;
    const request = target.requestFullscreen || target.webkitRequestFullscreen
      || target.mozRequestFullScreen || target.msRequestFullscreen;
    return request ? Promise.resolve(request.call(target)) : Promise.resolve();
  }

  function exitFullscreen() {
    if (window.Kroki?.Browser?.fullscreenEnabled === false) return Promise.resolve();
    const exit = document.exitFullscreen || document.webkitExitFullscreen
      || document.mozCancelFullScreen || document.msExitFullscreen;
    return exit ? Promise.resolve(exit.call(document)) : Promise.resolve();
  }

  function restoreFullscreen() {
    if (!Kroki.Browser.fullscreenEnabled) return;
    if (fullscreenPreferred && !currentFullscreen() && Date.now() >= forcedFullscreenOffUntil) {
      void requestFullscreen().catch(() => {});
    }
  }

  function syncFullscreen() {
    fullscreenButton.hidden = !Kroki.Browser.fullscreenEnabled;
    const active = Boolean(currentFullscreen()) && Date.now() >= forcedFullscreenOffUntil;
    fullscreenButton.setAttribute("aria-pressed", String(active));
    fullscreenButton.setAttribute("aria-label", active ? "Tam ekrandan çık" : "Tam ekran aç");
    fullscreenButton.title = active ? "Tam ekrandan çık" : "Tam ekran aç";
    fullscreenLabel.textContent = active ? "Tam Ekrandan Çık" : "Tam Ekran";
  }

  function scheduleFullscreenSync() {
    syncFullscreen();
    window.setTimeout(syncFullscreen, 100);
    window.setTimeout(syncFullscreen, 400);
  }

  function syncCount() {
    document.querySelector("#homeListeAdet").textContent = document.getElementById(panels[activeTab]).dataset.count || "0";
  }

  function loadReady() {
    if (readyRendered) return Promise.resolve();
    if (readyLoading) return readyLoading;
    readyList.textContent = "Hazır çizimler yükleniyor…";
    readyLoading = new Promise((resolve, reject) => {
      if (Array.isArray(Kroki.ReadyDrawings)) { resolve(); return; }
      if (!readySource) { reject(new Error("Ready drawing source missing")); return; }
      const script = document.createElement("script");
      script.src = readySource;
      script.onload = () => {
        script.remove();
        if (Array.isArray(Kroki.ReadyDrawings)) resolve();
        else reject(new Error("Ready drawings unavailable"));
      };
      script.onerror = () => { script.remove(); reject(new Error("Ready drawings failed to load")); };
      document.head.append(script);
    }).then(() => { renderReady(); syncCount(); }).catch(() => {
      readyList.textContent = "Hazır çizimler yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin. ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Tekrar dene";
      retry.addEventListener("click", () => { void loadReady(); });
      readyList.append(retry);
    }).finally(() => { readyLoading = null; });
    return readyLoading;
  }

  function renderReady() {
    if (readyRendered) return;
    const items = (Kroki.ReadyDrawings || []).filter((item) => item && item.svg);
    const grid = document.createElement("div");
    grid.className = "stored-doc-list";
    items.forEach((item) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "stored-doc-card";
      card.dataset.readyDrawingId = item.id;
      const thumb = document.createElement("span");
      thumb.className = "stored-doc-thumb";
      const image = document.createElement("img");
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(item.svg);
      const category = document.createElement("small");
      category.className = "stored-doc-category";
      category.textContent = item.category || "Hazır çizim";
      thumb.append(image, category);
      const meta = document.createElement("span");
      meta.className = "stored-doc-meta";
      const title = document.createElement("strong");
      title.textContent = item.title || "Hazır çizim";
      meta.append(title);
      card.append(thumb, meta);
      grid.append(card);
    });
    readyList.replaceChildren(grid);
    readyList.dataset.count = String(items.length);
    if (!items.length) readyList.textContent = "Hazır çizim bulunmuyor.";
    readyRendered = true;
  }

  function selectTab(kind) {
    if (!panels[kind]) return;
    activeTab = kind;
    if (kind === "ready") void loadReady();
    home.querySelectorAll("[data-home-tab]").forEach((button) => {
      const selected = button.dataset.homeTab === kind;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    home.querySelectorAll("[data-home-panel]").forEach((panel) => panel.classList.toggle("gizli", panel.dataset.homePanel !== kind));
    document.querySelector("#homeListeBaslik").textContent = titles[kind];
    syncCount();
  }

  function trapFocus(event, container) {
    if (event.key !== "Tab") return;
    const nodes = Array.from(container.querySelectorAll('button:not([disabled]), input:not([hidden]), textarea, a[href], iframe, [tabindex="0"]'))
      .filter((node) => node.getClientRects().length && node.tabIndex >= 0);
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  function clearUpload() {
    uploadError.classList.add("gizli");
    uploadError.textContent = "";
  }

  function closeModals(restoreFocus = true) {
    home.querySelectorAll(".modal-panel").forEach((modal) => modal.classList.add("gizli"));
    clearUpload();
    if (restoreFocus && modalFocus && !home.classList.contains("gizli")) modalFocus.focus({ preventScroll: true });
    modalFocus = null;
  }

  function openModal(modal) {
    const origin = document.activeElement;
    closeModals(false);
    modalFocus = origin;
    modal.classList.remove("gizli");
    modal.querySelector("button").focus({ preventScroll: true });
  }

  function showUploadError(message) {
    uploadError.textContent = message;
    uploadError.classList.remove("gizli");
  }

  async function confirmUpload() {
    if (uploadBusy) return;
    const code = document.querySelector("#homeUploadCode").value.trim();
    if (!code) {
      showUploadError("Önce SVG kodunu yapıştırın.");
      return;
    }
    restoreFullscreen();
    uploadBusy = true;
    uploadModal.setAttribute("aria-busy", "true");
    uploadModal.querySelectorAll("button").forEach((button) => { button.disabled = true; });
    uploadError.classList.add("gizli");
    try {
      await window.KrokiMainMenu.importKrokiSvgText(code);
      if (home.classList.contains("gizli")) closeModals(false);
    } catch (error) {
      console.warn("Home import failed", error);
      showUploadError("Dosya okunamadı. Dosyanızı kontrol edip yeniden deneyin.");
    } finally {
      uploadBusy = false;
      uploadModal.removeAttribute("aria-busy");
      uploadModal.querySelectorAll("button").forEach((button) => { button.disabled = false; });
    }
  }

  home.querySelectorAll("[data-home-tab]").forEach((button) => {
    button.addEventListener("click", () => selectTab(button.dataset.homeTab));
  });
  readyList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-ready-drawing-id]");
    if (button) void window.KrokiMainMenu.openEntryPreview("ready", button.dataset.readyDrawingId);
  });
  home.querySelectorAll("[data-modal-close]").forEach((button) => button.addEventListener("click", () => closeModals()));
  home.querySelectorAll(".modal-panel").forEach((modal) => {
    modal.addEventListener("click", (event) => { if (event.target === modal && !uploadBusy) closeModals(); });
  });
  const moreActions = document.querySelector("#homeMoreActions");
  const moreTrigger = moreActions.querySelector("summary");
  document.querySelector("#btnSvgYukle").addEventListener("click", () => {
    moreActions.open = false;
    moreTrigger.focus({ preventScroll: true });
    openModal(uploadModal);
  });
  document.addEventListener("click", (event) => {
    if (moreActions.open && !moreActions.contains(event.target)) moreActions.open = false;
  });
  moreActions.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !moreActions.open) return;
    event.preventDefault();
    moreActions.open = false;
    moreTrigger.focus({ preventScroll: true });
  });
  document.querySelector("#homeUploadPasteConfirm").addEventListener("click", () => { void confirmUpload(); });
  document.querySelector("#btnKlavuz").addEventListener("click", () => {
    openModal(guideModal);
    const frame = document.querySelector("#homeGuideFrame");
    if (!frame.getAttribute("src") || frame.dataset.retry === "1") {
      delete frame.dataset.retry;
      frame.src = guideSource;
    }
  });
  document.querySelector("#homeGuideFrame").addEventListener("load", (event) => {
    try {
      if (event.target.contentDocument?.querySelector('meta[name="kroki-guide-unavailable"]')) event.target.dataset.retry = "1";
      event.target.contentWindow.addEventListener("keydown", (keyEvent) => { if (keyEvent.key === "Escape") closeModals(); });
    } catch {                                                                     }
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented) return;
    const modal = home.querySelector(".modal-panel:not(.gizli)");
    if (!modal || document.querySelector(".kroki-dialog-layer:not(.gizli)")) return;
    if (event.key === "Escape" && !uploadBusy) {
      event.preventDefault();
      closeModals();
    }
    else trapFocus(event, modal);
  });
  fullscreenButton.addEventListener("click", async () => {
    if (!Kroki.Browser.fullscreenEnabled) return;
    const active = Boolean(currentFullscreen()) && Date.now() >= forcedFullscreenOffUntil;
    forcedFullscreenOffUntil = 0;
    fullscreenPreferred = !active;
    try {
      if (active) await exitFullscreen();
      else {
        if (currentFullscreen()) await exitFullscreen();
        await requestFullscreen();
      }
    } catch {                                                            }
    scheduleFullscreenSync();
  });
  ["fullscreenchange", "webkitfullscreenchange", "mozfullscreenchange", "MSFullscreenChange", "visibilitychange"].forEach((name) => document.addEventListener(name, scheduleFullscreenSync));
  ["focus", "pageshow", "resize", "orientationchange", "kroki:fullscreen-state-sync"].forEach((name) => window.addEventListener(name, scheduleFullscreenSync));
  window.addEventListener("kroki:fullscreen-force-off", (event) => {
    forcedFullscreenOffUntil = Date.now() + Math.max(1000, Number(event.detail && event.detail.ms) || 12000);
    scheduleFullscreenSync();
  });
  window.addEventListener("kroki:home-lists-rendered", syncCount);
  Kroki.Home = Object.freeze({ selectTab, closeModals, trapFocus, restoreFullscreen });
  selectTab("recent");
  syncFullscreen();
})();
