(() => {
  const Kroki = window.Kroki = window.Kroki || {};
  let activeResolve = null;
  let lastFocus = null;
  let toastSeed = 0;
  let requiresAcknowledgement = false;

  const layer = document.createElement("div");
  layer.className = "kroki-dialog-layer gizli";
  layer.setAttribute("role", "presentation");

  const panel = document.createElement("div");
  panel.className = "kroki-dialog-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  layer.append(panel);

  const toastHost = document.createElement("div");
  toastHost.className = "kroki-toast-host";
  toastHost.setAttribute("aria-live", "polite");
  toastHost.setAttribute("aria-atomic", "false");
  let lastSyncPulse = 0;

  function currentFullscreenElement() {
    if (window.Kroki?.Browser?.fullscreenEnabled === false) return null;
    return document.fullscreenElement
      || document.webkitFullscreenElement
      || document.mozFullScreenElement
      || document.msFullscreenElement
      || null;
  }

  function appHost() {
    const fullscreen = currentFullscreenElement();
    if (fullscreen && fullscreen !== document.documentElement) return fullscreen;
    return document.body
      || document.querySelector("#uygulama")
      || document.documentElement;
  }

  function ensureOverlayHost() {
    const host = appHost();
    if (host && layer.parentNode !== host) host.append(layer);
    if (host && toastHost.parentNode !== host) host.append(toastHost);
  }

  function scheduleFullscreenSync() {
    const fire = () => window.dispatchEvent(new CustomEvent("kroki:fullscreen-state-sync"));
    fire();
    window.setTimeout(fire, 80);
    window.setTimeout(fire, 350);
    window.setTimeout(fire, 900);
  }

  function pulseFullscreenSync() {
    const now = Date.now();
    if (now - lastSyncPulse < 120) return;
    lastSyncPulse = now;
    scheduleFullscreenSync();
  }

  ensureOverlayHost();

  function syncViewportHeight() {
    const height = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 720;
    const minimumHeight = Kroki.uiPx?.(320) || 320;
    document.documentElement.style.setProperty("--kroki-vvh", `${Math.max(minimumHeight, height)}px`);
  }

  syncViewportHeight();
  window.visualViewport?.addEventListener("resize", syncViewportHeight);
  window.addEventListener("resize", syncViewportHeight);

  function close(result) {
    if (!activeResolve) return;
    const resolve = activeResolve;
    activeResolve = null;
    requiresAcknowledgement = false;
    layer.classList.add("gizli");
    panel.replaceChildren();
    resolve(result);
    scheduleFullscreenSync();
    if (lastFocus?.focus) window.setTimeout(() => lastFocus.focus({ preventScroll: true }), 0);
  }

  function button(label, value, variant = "") {
    const item = document.createElement("button");
    item.type = "button";
    item.className = `kroki-dialog-btn ${variant}`.trim();
    item.textContent = label;
    item.addEventListener("click", () => close(value));
    return item;
  }

  function open(options = {}) {
    if (activeResolve && requiresAcknowledgement) return Promise.resolve(null);
    if (activeResolve) close(null);
    requiresAcknowledgement = options.requireAcknowledgement === true;
    ensureOverlayHost();
    scheduleFullscreenSync();
    syncViewportHeight();
    lastFocus = document.activeElement;

    panel.className = `kroki-dialog-panel ${options.kind ? `is-${options.kind}` : ""}`.trim();
    panel.replaceChildren();

    const title = document.createElement("div");
    title.className = "kroki-dialog-title";
    title.textContent = options.title || "Kroki";

    const body = document.createElement("div");
    body.className = "kroki-dialog-body";
    if (options.message) {
      const message = document.createElement("p");
      message.textContent = options.message;
      body.append(message);
    }

    if (options.steps?.length) {
      const list = document.createElement("ol");
      for (const step of options.steps) {
        const item = document.createElement("li");
        item.textContent = step;
        list.append(item);
      }
      body.append(list);
    }

    let input = null;
    if (options.input) {
      const field = document.createElement("label");
      field.className = "kroki-dialog-field";
      const label = document.createElement("span");
      label.textContent = options.input.label || "";
      input = document.createElement("input");
      input.type = "text";
      input.value = options.input.value || "";
      input.placeholder = options.input.placeholder || "";
      input.maxLength = options.input.maxLength || 80;
      field.append(label, input);
      body.append(field);
    }

    let select = null;
    if (options.select) {
      const field = document.createElement("label");
      field.className = "kroki-dialog-field";
      const label = document.createElement("span");
      label.textContent = options.select.label || "Araç";
      select = document.createElement("select");
      select.id = "krokiDialogSelect";
      select.append(new Option("Bir araç seçin", ""), ...(options.select.choices || []).map(item => new Option(item.label, item.value)));
      select.value = options.select.value || "";
      const preview = document.createElement("div");
      preview.className = "kroki-dialog-select-preview";
      const refresh = () => {
        preview.replaceChildren();
        const node = options.select.preview?.(select.value);
        if (node) preview.append(node);
        options.select.onChange?.(select.value);
      };
      select.addEventListener("change", refresh);
      field.append(label, select);
      body.append(field, preview);
      refresh();
    }

    const actions = document.createElement("div");
    actions.className = "kroki-dialog-actions";
    (options.actions || [{ label: "Tamam", value: true, variant: "primary" }]).forEach((action) => {
      const actionButton = button(action.label, action.value, action.variant);
      if (action.value === "__input__") {
        actionButton.addEventListener("click", (event) => {
          event.stopImmediatePropagation();
          const value = input?.value?.trim?.() || "";
          if (options.input?.required && !value) {
            input?.focus({ preventScroll: true });
            panel.classList.add("is-shaking");
            window.setTimeout(() => panel.classList.remove("is-shaking"), 180);
            return;
          }
          close(value);
        }, true);
      }
      if (action.value === "__select__") {
        actionButton.addEventListener("click", (event) => {
          event.stopImmediatePropagation();
          if (!select?.value) { select?.focus(); return; }
          close(select.value);
        }, true);
      }
      actions.append(actionButton);
    });

    panel.append(title, body, actions);
    layer.classList.remove("gizli");

    return new Promise((resolve) => {
      activeResolve = resolve;
      window.setTimeout(() => {
        const focusTarget = input || select || actions.querySelector(".primary") || actions.querySelector("button");
        focusTarget?.focus?.({ preventScroll: true });
        input?.select?.();
      }, 0);
    });
  }

  function toast(message, title = "", options = {}) {
    ensureOverlayHost();
    scheduleFullscreenSync();
    const text = String(message || "").trim();
    if (!text) return Promise.resolve(false);

    const item = document.createElement("div");
    item.className = "kroki-toast";
    item.dataset.toastId = String(++toastSeed);
    item.setAttribute("role", "status");

    if (title) {
      const heading = document.createElement("strong");
      heading.textContent = title;
      item.append(heading);
    }

    const body = document.createElement("span");
    body.textContent = text;
    item.append(body);

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "kroki-toast-close";
    closeButton.setAttribute("aria-label", "Kapat");
    closeButton.textContent = "x";
    item.append(closeButton);

    const remove = () => {
      item.classList.add("is-hiding");
      window.setTimeout(() => item.remove(), 160);
    };
    closeButton.addEventListener("click", remove);
    toastHost.append(item);

    const duration = Math.max(1400, Number(options.duration) || 2600);
    window.setTimeout(remove, duration);
    return Promise.resolve(true);
  }

  layer.addEventListener("pointerdown", (event) => {
    if (event.target === layer && !requiresAcknowledgement) close(null);
  });

  document.addEventListener("keydown", (event) => {
    if (!activeResolve) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (!requiresAcknowledgement) close(null);
    }
    if (event.key === "Enter" && panel.classList.contains("is-prompt")) {
      const inputButton = panel.querySelector(".kroki-dialog-btn.primary");
      inputButton?.click();
    }
  });

  ["fullscreenchange", "webkitfullscreenchange", "mozfullscreenchange", "MSFullscreenChange"].forEach((eventName) => {
    document.addEventListener(eventName, () => {
      ensureOverlayHost();
      scheduleFullscreenSync();
    });
  });
  ["pointerdown", "click"].forEach((eventName) => {
    document.addEventListener(eventName, pulseFullscreenSync, true);
  });
  ["pageshow", "focus", "resize", "orientationchange", "kroki:fullscreen-state-sync"].forEach((eventName) => {
    window.addEventListener(eventName, ensureOverlayHost);
  });

  Kroki.Dialog = {
    toast,
    alert(message, title = "Kroki") {
      return open({
        title,
        message,
        actions: [{ label: "Tamam", value: true, variant: "primary" }]
      });
    },
    instructions({ title, message, steps }) {
      return open({ title, message, steps, requireAcknowledgement: true });
    },
    choice(options = {}) {
      const actions = Array.isArray(options.actions) && options.actions.length
        ? options.actions
        : [{ label: "Tamam", value: true, variant: "primary" }];
      return open({
        kind: options.kind,
        title: options.title || "Kroki",
        message: options.message || "",
        actions
      });
    },
    select(options = {}) {
      return open({
        kind: "coupling", title: options.title || "Birleştir", message: options.message || "",
        select: { label: options.label, choices: options.choices, value: options.value,
          preview: options.preview, onChange: options.onChange },
        actions: [{ label: "İptal", value: null }, { label: "Tamam", value: "__select__", variant: "primary" }]
      });
    },
    confirm(message, title = "Onay") {
      return open({
        title,
        message,
        actions: [
          { label: "İptal", value: false },
          { label: "Devam", value: true, variant: "primary" }
        ]
      }).then(Boolean);
    },
    prompt(options = {}) {
      return open({
        kind: "prompt",
        title: options.title || "Bilgi gir",
        message: options.message || "",
        input: {
          label: options.label || "",
          value: options.value || "",
          placeholder: options.placeholder || "",
          maxLength: options.maxLength || 80,
          required: options.required !== false
        },
        actions: [
          { label: "İptal", value: null },
          { label: "Kaydet", value: "__input__", variant: "primary" }
        ]
      });
    }
  };

  window.KrokiDialog = Kroki.Dialog;
  window.alert = (message) => {
    void Kroki.Dialog.alert(String(message || ""), "Kroki");
  };
})();
