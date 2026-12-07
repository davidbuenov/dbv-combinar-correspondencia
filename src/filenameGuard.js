// =============================================================================
// dbv-combinar-correspondencia — Validación única multiplataforma de nombres de fichero
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-03, REQ-04, REQ-16

(function () {
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);
  const INVALID_CHARS_RE = /[<>:"/\\|?*\x00-\x1F]/g;
  const RESERVED_WIN_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

  /**
   * Valida un patrón de nombre de fichero para Windows, macOS y Linux.
   * Ignora los marcadores `{{Campo}}` al comprobar caracteres prohibidos.
   */
  function validateFilenamePattern(raw) {
    const text = String(raw ?? "").trim();
    if (!text) return { valid: true, message: "" };

    const literal = text.replace(/\{\{[^{}]*\}\}/g, "X");
    const badMatches = literal.match(INVALID_CHARS_RE);
    if (badMatches) {
      const unique = Array.from(new Set(badMatches)).join(" ");
      return {
        valid: false,
        message: bi(
          `Caracteres no permitidos en nombres de archivo (Windows/macOS/Linux): ${unique}`,
          `Characters not allowed in filenames (Windows/macOS/Linux): ${unique}`
        ),
      };
    }

    if (/[.\s]$/.test(literal)) {
      return {
        valid: false,
        message: bi(
          "El nombre de archivo no puede terminar en punto ni en espacio (Windows).",
          "Filenames cannot end with a dot or trailing space (Windows)."
        ),
      };
    }

    const stem = literal.replace(/\.[^.]+$/, "");
    if (RESERVED_WIN_RE.test(stem)) {
      return {
        valid: false,
        message: bi(
          `«${stem}» es un nombre reservado en Windows y se renombrará automáticamente.`,
          `«${stem}» is a reserved name on Windows and will be automatically prefixed.`
        ),
      };
    }

    return { valid: true, message: "" };
  }

  /**
   * Engancha validación visual en vivo a cualquier input de patrón de nombre de fichero.
   * Marca el borde/fondo en ámbar, envía el aviso a la consola y deshabilita los botones
   * asociados mientras el patrón sea inválido (restaurándolos cuando vuelva a ser válido).
   */
  function attachFilenameGuard(inputEl, associatedButtons) {
    if (!inputEl) return;
    const buttons = Array.isArray(associatedButtons) ? associatedButtons.filter(Boolean) : [];
    let lastLogged = "";

    const applyButtonsState = (isValid, message) => {
      for (const btn of buttons) {
        if (!isValid) {
          if (!btn.dataset.guardDisabled) {
            btn.dataset.guardWasDisabled = String(Boolean(btn.disabled));
            btn.dataset.guardPrevTitle = btn.title || "";
          }
          btn.dataset.guardDisabled = "true";
          btn.disabled = true;
          btn.title = message;
        } else if (btn.dataset.guardDisabled === "true") {
          btn.disabled = btn.dataset.guardWasDisabled === "true";
          btn.title = btn.dataset.guardPrevTitle || "";
          delete btn.dataset.guardDisabled;
          delete btn.dataset.guardWasDisabled;
          delete btn.dataset.guardPrevTitle;
        }
      }
    };

    const check = (logToConsole) => {
      const res = validateFilenamePattern(inputEl.value);
      inputEl.classList.toggle("input-invalid", !res.valid);
      inputEl.setAttribute("aria-invalid", String(!res.valid));
      inputEl.title = res.valid ? "" : res.message;
      applyButtonsState(res.valid, res.message);
      if (!res.valid && logToConsole && res.message !== lastLogged) {
        lastLogged = res.message;
        window.dbvConsole?.setOpen?.(true);
        window.dbvConsole?.log?.("warn", res.message);
      } else if (res.valid) {
        lastLogged = "";
      }
    };

    inputEl.addEventListener("input", () => check(true));
    // Aplica el estado inicial (borde + botones) sin abrir la consola en cada render
    check(false);
  }

  window.dbvFilenameGuard = { validateFilenamePattern, attachFilenameGuard };
})();
