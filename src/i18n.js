// =============================================================================
// dbv-combinar-correspondencia — Internacionalización ES/EN sin librería
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13
// Expone `window.dbvI18n` y `window.DBV_I18N` (compatibilidad con `src/ai/`).

(function () {
  const translations = {
    es: {
      "app.title": "DBV Combinar Correspondencia",
      "app.subtitle": "Combinación de correspondencia nativa · Typst · PDF · IA",
      "mode.draft": "Modo Solo Borradores",
      "mode.live": "Modo Envío Real",
      "step.1": "1. Datos",
      "step.2": "2. Documentos",
      "step.3": "3. Correo",
      "step.4": "4. Vista previa",
      "step.5": "5. Envío",
      "step.prev": "Anterior",
      "step.next": "Siguiente",
      "panel.data.title": "1. Fuente de datos (Excel / CSV)",
      "panel.data.desc": "Carga un libro Excel (.xlsx/.xls/.ods) o un archivo CSV para seleccionar destinatarios y columnas combinables.",
      "panel.data.action": "Abrir Excel / CSV…",
      "panel.data.reload": "🔄 Actualizar",
      "panel.data.reloadTitle": "Recargar el archivo Excel / CSV actual desde disco",
      "panel.docs.title": "2. Documentos base (Typst), división y cifrado PDF",
      "panel.docs.desc": "Genera documentos personalizados con Typst (.typ), divide PDFs multipágina, aplica cifrado AES-256 o prepara la firma en 2 fases con AutoFirma.",
      "panel.mail.title": "3. Editor visual de correo y adjuntos",
      "panel.mail.desc": "Redacta el correo con barra visual de formato, inserta campos {{Columna}} con un clic y combina adjuntos genéricos y personalizados por patrón.",
      "panel.preview.title": "4. Vista previa por destinatario y Preflight",
      "panel.preview.desc": "Comprueba correo a correo el resultado real, los adjuntos detectados y las advertencias antes de lanzar el lote.",
      "panel.send.title": "5. Cuentas, velocidad de envío y ejecución",
      "panel.send.desc": "Envía con Google (Gmail), Microsoft 365 (Graph), SMTP/IMAP o Outlook con control de velocidad anti-bloqueo y modo Solo Borradores.",
      "panel.coming": "Módulo preparado para la siguiente vertical de construcción.",
      "console.title": "Consola de actividad",
      "console.toggle": "Mostrar u ocultar consola (Ctrl+J)",
      "console.clear": "Limpiar",
      "console.filter.all": "Todos",
      "console.filter.ok": "OK",
      "console.filter.warn": "Avisos",
      "console.filter.error": "Errores",
      "console.ready": "Aplicación lista. Modo seguro «Solo Borradores» activado por defecto.",
      "theme.button": "Temas y colores",
      "theme.dialogTitle": "Temas y colores",
      "theme.curatedHeading": "Temas disponibles",
      "theme.slotsHeading": "Botones rápidos de cabecera",
      "theme.slotLabel": "Botón {n}",
      "theme.customHeading": "Tema personalizado",
      "theme.cloneFrom": "Copiar paleta desde:",
      "theme.applyClone": "Copiar y activar",
      "theme.contrastOk": "Contraste texto/fondo: {ratio}:1 (WCAG AA correcto)",
      "theme.contrastLow": "Contraste texto/fondo: {ratio}:1 (recomendado ≥ 4.5:1)",
      "theme.dark": "Oscuro",
      "theme.light": "Claro",
      "theme.sepia": "Sepia",
      "theme.highContrast": "Alto contraste",
      "theme.nord": "Nord",
      "theme.dracula": "Dracula",
      "theme.catppuccinMocha": "Catppuccin Mocha",
      "theme.catppuccinLatte": "Catppuccin Latte",
      "theme.solarizedDark": "Solarized Dark",
      "theme.gruvboxDark": "Gruvbox Dark",
      "theme.custom": "Personalizado",
      "theme.varBgPrimary": "Fondo principal",
      "theme.varBgSecondary": "Fondo de paneles",
      "theme.varTextPrimary": "Texto principal",
      "theme.varTextSecondary": "Texto secundario",
      "theme.varAccent": "Color de acento",
      "theme.varBorder": "Bordes",
      "menu.file": "Archivo",
      "menu.file.openData": "Abrir Excel / CSV… (Ctrl+O)",
      "menu.file.openProject": "Abrir proyecto (.dbvmail.json)…",
      "menu.file.saveProject": "Guardar proyecto… (Ctrl+S)",
      "menu.file.closeProject": "Cerrar proyecto",
      "menu.file.quit": "Salir (Ctrl+Q)",
      "menu.tools": "Herramientas",
      "menu.tools.split": "Dividir PDF multipágina…",
      "menu.tools.encrypt": "Cifrar PDFs (AES-256)…",
      "menu.tools.autofirma": "Firma en 2 fases (AutoFirma)…",
      "menu.tools.mcp": "Activar servidor MCP HTTP (puerto 3847)",
      "menu.tools.console": "Mostrar / ocultar consola (Ctrl+J)",
      "menu.prefs": "Preferencias",
      "menu.prefs.themes": "🎨 Temas y colores…",
      "menu.prefs.connectAi": "✨ Conectar a una IA…",
      "menu.prefs.mailAccounts": "✉ Cuentas de correo…",
      "about.tagline": "Combinación de correspondencia nativa multiplataforma con Word (.docx), Typst, cifrado PDF AES-256, envío multi-proveedor e IA integrada.",
      "about.platform": "Plataforma",
      "about.typst": "Compilador Typst",
      "about.footer": "David Bueno Vallejo · Licencia MIT · Construido con dbv-specs-ops",
      "modal.title": "¿Cerrar sin guardar?",
      "modal.body": "Hay cambios sin guardar o un lote en curso. Si cierras ahora, se perderán.",
      "modal.confirm": "Cerrar de todas formas",
      "modal.cancel": "Cancelar",
      "lang.label": "Idioma",
      "ai.button": "Asistente de IA (Ctrl+Mayús+I)",
      "ai.connectTitle": "Conectar una IA",
      "ai.loadFailed": "No se pudo cargar la IA. Reinicia la aplicación e inténtalo de nuevo.",
      "action.close": "Cerrar",
      "action.copy": "Copiar",
      "action.copyDenied": "El sistema no permitió acceder al portapapeles.",
      "toolbar.alwaysOnTop": "Mantener siempre visible",
      "toolbar.alwaysOnTopActive": "Siempre visible (activado)",
      "toolbar.help": "Ayuda integrada (F1)",
      "toolbar.about": "Acerca de",
      "accounts.dialogTitle": "Cuentas de correo",
      "help.dialogTitle": "Ayuda integrada — DBV Combinar Correspondencia",
      "about.title": "Acerca de DBV Combinar Correspondencia",
      "about.version": "Versión {version}",
      "about.builtWith": "Licencia MIT · Construido con Tauri v2 y dbv-specs-ops.",
      "about.close": "Cerrar",
    },
    en: {
      "app.title": "DBV Mail Merge",
      "app.subtitle": "Native Mail Merge · Typst · PDF · AI",
      "mode.draft": "Drafts-Only Mode",
      "mode.live": "Live Send Mode",
      "step.1": "1. Data",
      "step.2": "2. Documents",
      "step.3": "3. Email",
      "step.4": "4. Preview",
      "step.5": "5. Send",
      "step.prev": "Previous",
      "step.next": "Next",
      "panel.data.title": "1. Data Source (Excel / CSV)",
      "panel.data.desc": "Load an Excel workbook (.xlsx/.xls/.ods) or CSV file to choose recipients and merge fields.",
      "panel.data.action": "Open Excel / CSV…",
      "panel.data.reload": "🔄 Refresh",
      "panel.data.reloadTitle": "Reload the current Excel / CSV file from disk",
      "panel.docs.title": "2. Base Documents (Typst), PDF Split & Encryption",
      "panel.docs.desc": "Generate personalized Typst (.typ) PDFs, split multi-page PDFs, apply native AES-256 encryption, or prepare 2-phase AutoFirma signing.",
      "panel.mail.title": "3. Visual Email Editor & Attachments",
      "panel.mail.desc": "Compose with a rich formatting toolbar, insert {{Field}} tokens in one click, and combine common and pattern-based per-recipient attachments.",
      "panel.preview.title": "4. Recipient Preview & Preflight",
      "panel.preview.desc": "Inspect each resolved email, detected attachments, and preflight warnings before launching the batch.",
      "panel.send.title": "5. Accounts, Throttling & Execution",
      "panel.send.desc": "Send via Google (Gmail), Microsoft 365 (Graph), SMTP/IMAP, or Outlook with configurable anti-spam throttling and Drafts-Only safety mode.",
      "panel.coming": "Module staged for the next build vertical.",
      "console.title": "Activity Console",
      "console.toggle": "Show or hide console (Ctrl+J)",
      "console.clear": "Clear",
      "console.filter.all": "All",
      "console.filter.ok": "OK",
      "console.filter.warn": "Warnings",
      "console.filter.error": "Errors",
      "console.ready": "Application ready. Safe «Drafts-Only» mode enabled by default.",
      "theme.button": "Themes & colors",
      "theme.dialogTitle": "Themes & colors",
      "theme.curatedHeading": "Available themes",
      "theme.slotsHeading": "Quick header buttons",
      "theme.slotLabel": "Button {n}",
      "theme.customHeading": "Custom theme",
      "theme.cloneFrom": "Copy palette from:",
      "theme.applyClone": "Copy & activate",
      "theme.contrastOk": "Text/background contrast: {ratio}:1 (WCAG AA pass)",
      "theme.contrastLow": "Text/background contrast: {ratio}:1 (recommended ≥ 4.5:1)",
      "theme.dark": "Dark",
      "theme.light": "Light",
      "theme.sepia": "Sepia",
      "theme.highContrast": "High contrast",
      "theme.nord": "Nord",
      "theme.dracula": "Dracula",
      "theme.catppuccinMocha": "Catppuccin Mocha",
      "theme.catppuccinLatte": "Catppuccin Latte",
      "theme.solarizedDark": "Solarized Dark",
      "theme.gruvboxDark": "Gruvbox Dark",
      "theme.custom": "Custom",
      "theme.varBgPrimary": "Main background",
      "theme.varBgSecondary": "Panel background",
      "theme.varTextPrimary": "Primary text",
      "theme.varTextSecondary": "Secondary text",
      "theme.varAccent": "Accent color",
      "theme.varBorder": "Borders",
      "menu.file": "File",
      "menu.file.openData": "Open Excel / CSV… (Ctrl+O)",
      "menu.file.openProject": "Open project (.dbvmail.json)…",
      "menu.file.saveProject": "Save project… (Ctrl+S)",
      "menu.file.closeProject": "Close project",
      "menu.file.quit": "Quit (Ctrl+Q)",
      "menu.tools": "Tools",
      "menu.tools.split": "Split multi-page PDF…",
      "menu.tools.encrypt": "Encrypt PDFs (AES-256)…",
      "menu.tools.autofirma": "2-phase Signing (AutoFirma)…",
      "menu.tools.mcp": "Start MCP HTTP server (port 3847)",
      "menu.tools.console": "Toggle activity console (Ctrl+J)",
      "menu.prefs": "Preferences",
      "menu.prefs.themes": "🎨 Themes & colors…",
      "menu.prefs.connectAi": "✨ Connect an AI…",
      "menu.prefs.mailAccounts": "✉ Mail accounts…",
      "about.tagline": "Cross-platform native mail merge with Word (.docx), Typst, AES-256 PDF encryption, multi-provider sending, and built-in AI.",
      "about.platform": "Platform",
      "about.typst": "Typst compiler",
      "about.footer": "David Bueno Vallejo · MIT License · Built with dbv-specs-ops",
      "modal.title": "Close without saving?",
      "modal.body": "There are unsaved changes or an active batch. Closing now will discard them.",
      "modal.confirm": "Close anyway",
      "modal.cancel": "Cancel",
      "lang.label": "Language",
      "ai.button": "AI assistant (Ctrl+Shift+I)",
      "ai.connectTitle": "Connect an AI",
      "ai.loadFailed": "Could not load the AI. Restart the app and try again.",
      "action.close": "Close",
      "action.copy": "Copy",
      "action.copyDenied": "The system did not allow access to the clipboard.",
      "toolbar.alwaysOnTop": "Keep always on top",
      "toolbar.alwaysOnTopActive": "Always on top (active)",
      "toolbar.help": "Built-in Help (F1)",
      "toolbar.about": "About",
      "accounts.dialogTitle": "Mail accounts",
      "help.dialogTitle": "Built-in Help — DBV Mail Merge",
      "about.title": "About DBV Mail Merge",
      "about.version": "Version {version}",
      "about.builtWith": "MIT License · Built with Tauri v2 and dbv-specs-ops.",
      "about.close": "Close",
    },
  };

  const STORAGE_KEY = "dbv-combinar:lang";

  function detectLanguage() {
    let lang = "es";
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "es" || stored === "en") {
        lang = stored;
      } else {
        const browserLang = (navigator.language || "es").slice(0, 2);
        lang = browserLang === "en" ? "en" : "es";
      }
    } catch (_) {
      lang = "es";
    }
    return lang;
  }

  let currentLang = detectLanguage();

  function t(key, vars) {
    const dict = translations[currentLang] || translations.es;
    let text = dict[key] || translations.es[key] || key;
    if (vars) {
      for (const [placeholder, value] of Object.entries(vars)) {
        text = text.replace(`{${placeholder}}`, value);
      }
    }
    return text;
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.title = t(el.getAttribute("data-i18n-title"));
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.placeholder = t(el.getAttribute("data-i18n-placeholder"));
    });
  }

  function setLanguage(lang) {
    if (lang !== "es" && lang !== "en") return;
    currentLang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (_) {
      // Ignorar si localStorage no está disponible.
    }
    applyTranslations();
    document.dispatchEvent(new CustomEvent("dbv-lang-changed", { detail: { lang } }));
  }

  function getLanguage() {
    return currentLang;
  }

  function bi(esText, enText) {
    return currentLang === "en" ? enText : esText;
  }

  function registerTranslations(more) {
    if (!more) return;
    for (const [lang, strings] of Object.entries(more)) {
      translations[lang] = Object.assign(translations[lang] || {}, strings);
    }
    applyTranslations();
  }

  window.dbvI18n = { t, bi, applyTranslations, setLanguage, getLanguage, registerTranslations };
  window.DBV_I18N = {
    t,
    bi,
    applyTranslations,
    setLang: setLanguage,
    getLang: getLanguage,
    register: registerTranslations,
  };
})();
