// =============================================================================
// dbv-combinar-correspondencia — Puente DOM → barra de menús nativa de macOS
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13
// Patrón estándar de la familia DBV (dbv-md-reader RF-65 / dbv-typst-editor RF-125):
// lee los tres paneles de la cabecera (Archivo, Herramientas, Preferencias) del DOM,
// oculta `.header-menu` mediante `body.native-menus` en macOS y publica la descripción
// al comando Rust `set_native_menu`. Al hacer clic en una entrada nativa, macOS emite
// `menu-item` y aquí se ejecuta `click()` sobre el botón original del DOM.

(function () {
  const NATIVE_PANELS = [
    ["file", "file-menu", "menu.file"],
    ["tools", "tools-menu", "menu.tools"],
    ["prefs", "prefs-menu", "menu.prefs"],
  ];

  const MODIFIERS = {
    mod: "CmdOrCtrl",
    shift: "Shift",
    alt: "Alt",
    ctrl: "Ctrl",
    cmd: "Cmd",
  };

  const KEY_RE = /^([A-Z0-9]|F([1-9]|1[0-9]|2[0-4]))$/;

  /** Detecta si la aplicación se ejecuta en macOS. */
  function isMacOs(nav) {
    const target = nav || (typeof navigator !== "undefined" ? navigator : null);
    if (!target) return false;
    const raw = `${target.platform || ""} ${target.userAgent || ""}`;
    return /Mac|Macintosh|MacIntel|MacPPC|Mac68K/i.test(raw);
  }

  /** Convierte `Mod-Shift-o` en acelerador Tauri (`CmdOrCtrl+Shift+O`). */
  function toAccelerator(combo) {
    if (typeof combo !== "string" || !combo.trim()) return null;
    const parts = combo.trim().split("-");
    if (parts.length === 0) return null;
    const key = parts.pop().toUpperCase();
    const mods = parts.map((part) => MODIFIERS[part.toLowerCase()]);
    if (!KEY_RE.test(key) || !mods.every(Boolean)) return null;
    return [...mods, key].join("+");
  }

  /** Limpia etiquetas de Windows/Linux como ` (Ctrl+O)` que en macOS muestra el acelerador nativo. */
  function cleanNativeLabel(text) {
    return String(text ?? "")
      .replace(/\s*\(Ctrl\+[^)]+\)\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** Quita entradas ocultas, poda separadores sobrantes y descarta menús vacíos. */
  function describeMenus(menus) {
    const seen = new Set();
    const result = [];
    for (const menu of menus || []) {
      const items = [];
      for (const src of menu.items || []) {
        if (src.hidden) continue;
        if (src.kind === "sep") {
          const last = items[items.length - 1];
          if (last && last.kind !== "sep") {
            items.push({ id: "", kind: "sep", label: "", accel: null, enabled: true, checked: false });
          }
          continue;
        }
        const id = `${menu.id}:${src.key}`;
        if (!src.key || seen.has(id)) continue;
        seen.add(id);
        const isCheck = src.kind === "check";
        items.push({
          id,
          kind: isCheck ? "check" : "item",
          label: cleanNativeLabel(src.label),
          accel: toAccelerator(src.accel),
          enabled: !src.disabled,
          checked: isCheck && Boolean(src.checked),
        });
      }
      while (items.length > 0 && items[items.length - 1].kind === "sep") {
        items.pop();
      }
      if (items.length > 0) {
        result.push({ id: menu.id, title: String(menu.title ?? "").trim(), items });
      }
    }
    return { menus: result };
  }

  function signature(description) {
    return JSON.stringify(description);
  }

  function labelOf(itemEl) {
    const labelEl = itemEl.querySelector("[data-i18n]");
    return (labelEl || itemEl).textContent || "";
  }

  /** Lee los tres paneles HTML y devuelve la descripción para Rust y el mapa de botones. */
  function collectNativeMenus(doc, t) {
    const items = new Map();
    const menus = NATIVE_PANELS.map(([id, panelId, titleKey]) => {
      const panel = doc.getElementById(panelId);
      const entries = [];
      for (const el of panel ? Array.from(panel.children) : []) {
        if (el.classList.contains("menu-separator")) {
          entries.push({ kind: "sep" });
        } else if (el.classList.contains("menu-item") && el.id) {
          const role = el.getAttribute("role");
          entries.push({
            key: el.id,
            kind: role === "menuitemcheckbox" || role === "menuitemradio" ? "check" : "item",
            label: labelOf(el),
            accel: el.dataset.accel || null,
            hidden: el.hidden || el.classList.contains("hidden") || el.dataset.nativeOmit === "true",
            disabled: el.disabled === true || el.getAttribute("aria-disabled") === "true",
            checked: el.getAttribute("aria-checked") === "true",
          });
          items.set(`${id}:${el.id}`, el);
        }
      }
      return { id, title: t(titleKey), items: entries };
    });
    return { description: describeMenus(menus), items };
  }

  /**
   * Activa los menús nativos en macOS dentro de Tauri. Fuera de macOS no toca el DOM.
   */
  function initNativeMenu(deps) {
    const {
      doc = document,
      enabled = false,
      publish,
      listen,
      t,
      onError = () => {},
      win = window,
    } = deps || {};

    if (!enabled) return null;
    doc.body.classList.add("native-menus");

    let items = new Map();
    let lastSignature = "";
    let scheduled = false;

    function push(force) {
      const collected = collectNativeMenus(doc, t);
      items = collected.items;
      const current = signature(collected.description);
      if (!force && current === lastSignature) return;
      lastSignature = current;
      Promise.resolve(publish(collected.description)).catch((error) => {
        lastSignature = "";
        onError(String(error?.message || error || "set_native_menu"));
      });
    }

    function schedule() {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        push(false);
      });
    }

    function activate(id) {
      const el = typeof id === "string" ? items.get(id) : undefined;
      if (!el || el.disabled) return false;
      el.click();
      for (const ms of [60, 450]) {
        win.setTimeout(() => push(true), ms);
      }
      return true;
    }

    if (typeof MutationObserver === "function") {
      const observer = new MutationObserver(schedule);
      for (const [, panelId] of NATIVE_PANELS) {
        const panel = doc.getElementById(panelId);
        if (!panel) continue;
        observer.observe(panel, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["disabled", "class", "hidden", "aria-checked", "aria-disabled"],
        });
      }
    }

    win.addEventListener("focus", () => push(true));
    doc.addEventListener("dbv-lang-changed", schedule);
    if (typeof listen === "function") {
      listen("menu-item", activate);
    }
    push(true);
    return { push, activate };
  }

  window.dbvNativeMenu = {
    NATIVE_PANELS,
    isMacOs,
    toAccelerator,
    cleanNativeLabel,
    describeMenus,
    signature,
    collectNativeMenus,
    initNativeMenu,
  };
})();
