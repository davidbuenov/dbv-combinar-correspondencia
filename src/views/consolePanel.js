// =============================================================================
// dbv-combinar-correspondencia — Consola de actividad en tiempo real
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-11

(function () {
  const MAX_ENTRIES = 2000;
  const VALID_LEVELS = ["info", "ok", "warn", "error"];

  let entries = [];
  let activeFilter = "all";
  let isOpen = false;
  let autoScroll = true;

  let drawerEl = null;
  let listEl = null;
  let countEl = null;
  let progressBarEl = null;
  let progressLabelEl = null;
  let toggleBtnEl = null;

  function formatTimestamp(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function updateCounter() {
    if (!countEl) return;
    const errors = entries.filter((item) => item.level === "error").length;
    const warns = entries.filter((item) => item.level === "warn").length;
    const suffix = errors > 0 ? ` · ${errors} err` : warns > 0 ? ` · ${warns} warn` : "";
    countEl.textContent = `${entries.length}${suffix}`;
  }

  function renderEntryNode(entry) {
    const row = document.createElement("div");
    row.className = `console-entry console-entry--${entry.level}`;
    row.dataset.level = entry.level;

    const time = document.createElement("span");
    time.className = "console-time";
    time.textContent = entry.time;

    const badge = document.createElement("span");
    badge.className = `console-badge console-badge--${entry.level}`;
    badge.textContent = entry.level.toUpperCase();

    const msg = document.createElement("span");
    msg.className = "console-msg";
    msg.textContent = entry.message;

    row.append(time, badge, msg);
    return row;
  }

  function renderList() {
    if (!listEl) return;
    const fragment = document.createDocumentFragment();
    const visible =
      activeFilter === "all"
        ? entries
        : entries.filter((entry) => entry.level === activeFilter);
    for (const entry of visible) {
      fragment.append(renderEntryNode(entry));
    }
    listEl.replaceChildren(fragment);
    if (autoScroll) {
      listEl.scrollTop = listEl.scrollHeight;
    }
  }

  function log(level, message, meta) {
    const normalized = VALID_LEVELS.includes(level) ? level : "info";
    const entry = {
      id: entries.length + 1,
      time: formatTimestamp(new Date()),
      level: normalized,
      message: String(message ?? ""),
      meta: meta || null,
    };
    entries.push(entry);
    if (entries.length > MAX_ENTRIES) {
      entries = entries.slice(entries.length - MAX_ENTRIES);
    }
    updateCounter();
    if (listEl && (activeFilter === "all" || activeFilter === normalized)) {
      listEl.append(renderEntryNode(entry));
      if (autoScroll) {
        listEl.scrollTop = listEl.scrollHeight;
      }
    }
    return entry;
  }

  function setProgress(current, total, etaText) {
    const safeTotal = Math.max(0, Number(total) || 0);
    const safeCurrent = Math.max(0, Math.min(Number(current) || 0, safeTotal || 0));
    const pct = safeTotal > 0 ? Math.round((safeCurrent / safeTotal) * 100) : 0;
    if (progressBarEl) {
      progressBarEl.style.width = `${pct}%`;
    }
    if (progressLabelEl) {
      const eta = etaText ? ` · ${etaText}` : "";
      progressLabelEl.textContent = safeTotal > 0 ? `${safeCurrent}/${safeTotal} (${pct}%)${eta}` : "";
    }
  }

  function setOpen(open) {
    isOpen = Boolean(open);
    if (drawerEl) {
      drawerEl.classList.toggle("console-drawer--collapsed", !isOpen);
    }
    if (toggleBtnEl) {
      toggleBtnEl.setAttribute("aria-expanded", String(isOpen));
    }
    if (isOpen && listEl && autoScroll) {
      listEl.scrollTop = listEl.scrollHeight;
    }
  }

  function toggle() {
    setOpen(!isOpen);
  }

  function clear() {
    entries = [];
    updateCounter();
    renderList();
    setProgress(0, 0, "");
  }

  function setFilter(filter) {
    activeFilter = filter === "all" || VALID_LEVELS.includes(filter) ? filter : "all";
    if (drawerEl) {
      drawerEl.querySelectorAll("[data-console-filter]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.consoleFilter === activeFilter);
      });
    }
    renderList();
  }

  function getEntries() {
    return entries.slice();
  }

  function init() {
    drawerEl = document.querySelector("#console-drawer");
    listEl = document.querySelector("#console-entries");
    countEl = document.querySelector("#console-count");
    progressBarEl = document.querySelector("#console-progress-fill");
    progressLabelEl = document.querySelector("#console-progress-label");
    toggleBtnEl = document.querySelector("#btn-console-toggle");

    if (!drawerEl) return;

    if (toggleBtnEl) {
      toggleBtnEl.addEventListener("click", toggle);
    }
    const clearBtn = document.querySelector("#btn-console-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", clear);
    }
    drawerEl.querySelectorAll("[data-console-filter]").forEach((btn) => {
      btn.addEventListener("click", () => setFilter(btn.dataset.consoleFilter));
    });
    if (listEl) {
      listEl.addEventListener("scroll", () => {
        const gap = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
        autoScroll = gap < 24;
      });
    }

    // Escucha eventos en tiempo real del backend Rust si estamos en Tauri.
    const listen = window.__TAURI__?.event?.listen;
    if (typeof listen === "function") {
      listen("batch-log", (event) => {
        const payload = event.payload || {};
        log(payload.level || "info", payload.message || "", payload.meta);
      });
      listen("batch-progress", (event) => {
        const payload = event.payload || {};
        setProgress(payload.current, payload.total, payload.eta);
      });
    }

    setOpen(false);
    updateCounter();
  }

  window.dbvConsole = {
    init,
    log,
    setProgress,
    setOpen,
    toggle,
    clear,
    setFilter,
    getEntries,
  };
})();
