// =============================================================================
// dbv-combinar-correspondencia — Orquestador principal de la interfaz
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-11, REQ-13, RF-IA-03

(function () {
  const runningInTauri = Boolean(window.__TAURI__?.core?.invoke);
  const invoke = runningInTauri ? window.__TAURI__.core.invoke : null;
  const getCurrentWindow = runningInTauri ? window.__TAURI__.window.getCurrentWindow : null;
  const getVersion = runningInTauri ? window.__TAURI__.app.getVersion : null;
  const listen = runningInTauri ? window.__TAURI__.event?.listen : null;

  const { t, applyTranslations, setLanguage, getLanguage } = window.dbvI18n;
  const themeApi = window.dbvTheme;
  const consoleApi = window.dbvConsole;

  let currentStep = 1;
  const TOTAL_STEPS = 5;
  let isDirty = false;
  let closeConfirmPending = false;
  let workspaceRoot = null;
  let currentWindow = null;

  let discardModalEl;
  let aboutModalEl;
  let aboutVersionEl;
  let themesModalEl;
  let themeDialogCtrl;
  let btnAlwaysOnTop;
  let btnAi;
  let aiPanelEl;
  let aiResizerEl;
  let connectModalEl;
  let btnPrev;
  let btnNext;

  let aiApp = null;
  let aiLoading = null;

  function setDirty(value) {
    isDirty = Boolean(value);
    document.body.classList.toggle("is-dirty", isDirty);
  }

  async function goToStep(stepNumber) {
    const clamped = Math.max(1, Math.min(TOTAL_STEPS, Number(stepNumber) || 1));
    // Red de seguridad anti-olvido en Paso 3 si escribió un patrón sin pulsar "+ Añadir patrón" (@spec REQ-17)
    if (currentStep === 3 && clamped > 3 && window.dbvMailView?.hasPendingPattern?.()) {
      const choice = await aiConfirm({
        title: window.dbvI18n.bi("Patrón de adjunto sin añadir", "Unadded attachment pattern"),
        text: window.dbvI18n.bi(
          "Has escrito un patrón o carpeta en el Paso 3 pero no pulsaste «+ Añadir patrón». ¿Qué deseas hacer?",
          "You typed a pattern or folder in Step 3 without clicking «+ Add pattern». What would you like to do?"
        ),
        choices: [
          { key: "stay", label: window.dbvI18n.bi("Quedarme aquí", "Stay here"), tone: "secondary" },
          { key: "skip", label: window.dbvI18n.bi("Continuar sin añadir", "Continue without adding"), tone: "secondary" },
          { key: "add", label: window.dbvI18n.bi("Añadir patrón y continuar", "Add pattern & continue"), tone: "primary" },
        ],
      });
      if (choice === "stay" || choice === "cancel") return;
      if (choice === "add") {
        const added = window.dbvMailView.commitPendingPattern();
        if (!added) {
          showToast(window.dbvI18n.bi("Indica patrón y carpeta antes de añadirlo.", "Enter both pattern and folder first."), "error");
          return;
        }
      }
    }
    currentStep = clamped;
    document.querySelectorAll("[data-step]").forEach((btn) => {
      const active = Number(btn.dataset.step) === currentStep;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-step-panel]").forEach((panel) => {
      const active = Number(panel.dataset.stepPanel) === currentStep;
      panel.classList.toggle("hidden", !active);
    });
    if (btnPrev) btnPrev.disabled = currentStep <= 1;
    if (btnNext) btnNext.disabled = currentStep >= TOTAL_STEPS;
    if (currentStep === 2) {
      window.dbvDocsView?.onStepEnter?.();
    } else if (currentStep === 4) {
      window.dbvPreviewView?.refresh?.();
    } else if (currentStep === 5) {
      window.dbvSendView?.render?.();
    }
    syncLiveContextFile();
    aiApp?.refreshContext?.();
  }

  let toastTimer = null;
  function showToast(message, tone) {
    let el = document.querySelector("#app-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "app-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = "app-toast" + (tone === "error" ? " app-toast-error" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.className = "app-toast hidden";
    }, 4200);
  }

  function aiConfirm(options) {
    return new Promise((resolve) => {
      const modal = document.querySelector("#ai-confirm-modal");
      const actions = document.querySelector("#ai-confirm-actions");
      document.querySelector("#ai-confirm-title").textContent = options.title || "";
      document.querySelector("#ai-confirm-text").textContent = options.text || "";
      actions.replaceChildren();
      const finish = (key) => {
        modal.classList.add("hidden");
        document.removeEventListener("keydown", onKey, true);
        resolve(key);
      };
      const onKey = (event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        finish("cancel");
      };
      for (const choice of options.choices) {
        const button = document.createElement("button");
        button.type = "button";
        button.className =
          "button button--compact" +
          (choice.tone === "primary"
            ? " button--primary"
            : choice.tone === "danger"
              ? " button--danger"
              : "");
        button.textContent = choice.label;
        button.addEventListener("click", () => finish(choice.key));
        actions.append(button);
      }
      document.querySelector("#ai-confirm-backdrop").onclick = () => finish("cancel");
      document.addEventListener("keydown", onKey, true);
      modal.classList.remove("hidden");
      actions.lastElementChild?.focus();
    });
  }

  function confirmDiscardChanges() {
    return new Promise((resolve) => {
      discardModalEl.classList.remove("hidden");
      const confirmBtn = discardModalEl.querySelector("#discard-confirm");
      const cancelBtn = discardModalEl.querySelector("#discard-cancel");
      const cleanup = () => {
        discardModalEl.classList.add("hidden");
        confirmBtn.removeEventListener("click", onConfirm);
        cancelBtn.removeEventListener("click", onCancel);
      };
      const onConfirm = () => {
        cleanup();
        resolve(true);
      };
      const onCancel = () => {
        cleanup();
        resolve(false);
      };
      confirmBtn.addEventListener("click", onConfirm);
      cancelBtn.addEventListener("click", onCancel);
    });
  }

  function addCopyButton(pre) {
    const code = pre.querySelector("code")?.textContent ?? "";
    const actions = document.createElement("div");
    actions.className = "code-actions";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "code-action-btn";
    button.textContent = t("action.copy");
    button.addEventListener("click", () => {
      navigator.clipboard.writeText(code).catch(() => showToast(t("action.copyDenied"), "error"));
    });
    actions.append(button);
    pre.append(actions);
  }

  const STEP_DESCRIPTIONS = {
    1: {
      title: "Paso 1: Datos (Excel / CSV)",
      help: "Cargar un archivo .xlsx/.xls/.ods/.csv, elegir la hoja, seleccionar la columna de correo electrónico, buscar/filtrar filas y marcar qué destinatarios se incluyen en el lote.",
    },
    2: {
      title: "Paso 2: Documentos base (Modo Visual / Typst), PDFs y AutoFirma",
      help: "Opcional (se puede saltar si ya tienes los PDFs). Permite diseñar documentos en Modo Visual sin saber Typst o editar código Typst (.typ) con campos del Excel, dividir PDFs multipágina, cifrarlos en AES-256 y verificar firmas AutoFirma en 2 fases.",
    },
    3: {
      title: "Paso 3: Editor visual de correo y adjuntos",
      help: "Redactar asunto y cuerpo con barra de formato WYSIWYG, insertar campos {{Columna}} con un clic, adjuntar archivos genéricos y añadir reglas de adjuntos personalizados (por columna o patrón como {{Ref}}.zip), y guardar/abrir proyectos .dbvmail.json.",
    },
    4: {
      title: "Paso 4: Vista previa por destinatario y Preflight",
      help: "Revisar destinatario a destinatario el correo resuelto y sanitizado, comprobar el peso y existencia de adjuntos y revisar advertencias o errores bloqueantes antes de enviar.",
    },
    5: {
      title: "Paso 5: Cuentas, velocidad de envío (throttling) y ejecución",
      help: "Configurar cuentas Google (Gmail API), Microsoft 365 (Graph), SMTP o Outlook, elegir velocidad anti-bloqueo (@uma.es), alternar entre Modo Solo Borradores y Envío Real, pausar/cancelar/reintentar fallidos, exportar informes CSV/JSON y activar el servidor MCP local.",
    },
  };

  /** Construye un resumen seguro en Markdown de la pestaña activa y el estado del lote para la IA (@spec RF-IA-03, RNF-IA.2). */
  function buildLiveContextMarkdown() {
    const stepInfo = STEP_DESCRIPTIONS[currentStep] || STEP_DESCRIPTIONS[1];
    const ds = window.dbvDataView?.getDataset?.();
    const mailState = window.dbvMailView?.getState?.();
    const logs = (consoleApi?.getEntries?.() || []).slice(-5);

    const lines = [
      `# Contexto activo — DBV Combinar Correspondencia`,
      ``,
      `## Pestaña abierta actualmente`,
      `- **Paso activo:** ${stepInfo.title} (Paso ${currentStep} de ${TOTAL_STEPS})`,
      `- **Qué puede hacer el usuario aquí:** ${stepInfo.help}`,
      ``,
      `## Estado del lote Excel/CSV (sin datos personales masivos)`,
    ];

    if (ds) {
      const selected = ds.rows.filter((r) => r.selected).length;
      const invalid = ds.rows.filter((r) => r.selected && !r.emailValid).length;
      lines.push(`- **Archivo:** ${ds.sourcePath}`);
      lines.push(`- **Hoja activa:** ${ds.activeSheet}`);
      lines.push(`- **Columnas disponibles:** ${ds.headers.join(", ")}`);
      lines.push(`- **Columna de email:** ${ds.emailColumn || "(sin asignar)"}`);
      lines.push(`- **Filas seleccionadas:** ${selected} de ${ds.rows.length} (${invalid} con email inválido)`);
    } else {
      lines.push(`- Todavía no se ha cargado ningún archivo Excel o CSV.`);
    }

    if (currentStep === 2 && window.dbvDocsView) {
      lines.push(``, `## Paso 2 — Documentos`);
      lines.push(`- **Modo actual:** ${window.dbvDocsView.getMode?.() === "typst" ? "Avanzado (Typst .typ)" : "Visual (sencillo)"}`);
      lines.push(`- **Código Typst generado/actual:**`, "```typst", (window.dbvDocsView.getTypstSource?.() || "").slice(0, 2000), "```");
    }

    if (mailState) {
      lines.push(``, `## Plantilla de correo y adjuntos`);
      lines.push(`- **Asunto:** ${mailState.mailTemplate.subject || "(vacío)"}`);
      lines.push(`- **Adjuntos comunes:** ${mailState.attachments.commonFiles.length}`);
      lines.push(`- **Reglas de adjuntos personalizados:** ${mailState.attachments.rules.length}`);
    }

    if (window.dbvSendView) {
      const acc = window.dbvSendView.getSelectedAccount?.();
      const drafts = window.dbvSendView.isDraftsOnly?.() !== false;
      lines.push(``, `## Configuración de envío`);
      lines.push(`- **Cuenta activa:** ${acc ? `${acc.email} (${acc.kind})` : "(ninguna configurada todavía)"}`);
      lines.push(`- **Modo de ejecución:** ${drafts ? "Solo Borradores (seguro)" : "Envío Real"}`);
    }

    if (logs.length) {
      lines.push(``, `## Últimos eventos de la consola`);
      for (const entry of logs) {
        lines.push(`- [${entry.time}] (${entry.level.toUpperCase()}) ${entry.message}`);
      }
    }

    // Incluye errores/avisos visibles actualmente en el panel activo para que la IA los vea sin copiar/pegar.
    const activePanel = document.querySelector(`[data-step-panel="${currentStep}"]`);
    if (activePanel) {
      const alertNodes = activePanel.querySelectorAll(".alert-box, .boot-error-banner, .pill-err");
      const visibleAlerts = Array.from(alertNodes)
        .map((n) => n.textContent.trim())
        .filter(Boolean)
        .slice(0, 8);
      if (visibleAlerts.length) {
        lines.push(``, `## Errores o avisos visibles ahora mismo en pantalla`);
        for (const msg of visibleAlerts) {
          lines.push(`- ${msg}`);
        }
      }
    }

    return lines.join("\n");
  }

  const LIVE_CONTEXT_FILE = "estado-actual.md";
  let lastSyncedContext = "";

  /** Persiste el resumen de contexto en un fichero real del workspace para que los agentes ACP puedan leerlo a la primera (@spec RF-IA-02, RF-IA-03). */
  function syncLiveContextFile() {
    if (!invoke || !workspaceRoot) return;
    const content = buildLiveContextMarkdown();
    if (content === lastSyncedContext) return;
    lastSyncedContext = content;
    invoke("ai_write_file", {
      root: workspaceRoot,
      relative: LIVE_CONTEXT_FILE,
      content,
    }).catch(() => {});
  }

  /** Puente vivo con `src/ai/aiApp.js`: la IA (local, nube y agentes ACP) siempre ve la pestaña abierta y errores reales (@spec RF-IA-03). */
  function buildAiHost(renderMarkdownNodes) {
    return {
      elements: {
        panel: aiPanelEl,
        connectBody: document.querySelector("#ai-connect-body"),
        editorOverlay: document.querySelector("#editor-overlay"),
      },
      toast: showToast,
      filesChanged() {},
      confirm: aiConfirm,
      renderMarkdown(target, markdown) {
        target.replaceChildren(renderMarkdownNodes(markdown));
        target.querySelectorAll("pre").forEach(addCopyButton);
      },
      getFolderName: () => (workspaceRoot ?? "").split(/[\\/]/).filter(Boolean).pop() ?? "",
      getActive() {
        syncLiveContextFile();
        const content = buildLiveContextMarkdown();
        return { relative: LIVE_CONTEXT_FILE, content, cursor: 0, selection: "" };
      },
      isOpenDocument: (rel) => String(rel).replace(/\\/g, "/").toLowerCase() === LIVE_CONTEXT_FILE,
      getOpenText: () => buildLiveContextMarkdown(),
      isDirty: () => isDirty,
      getOutline: () =>
        Object.entries(STEP_DESCRIPTIONS).map(([num, info]) => ({
          level: 2,
          text: `${Number(num) === currentStep ? "[PESTAÑA ACTIVA] " : ""}${info.title}`,
        })),
      getVisibleSection() {
        const info = STEP_DESCRIPTIONS[currentStep] || STEP_DESCRIPTIONS[1];
        return { title: info.title, text: buildLiveContextMarkdown() };
      },
      openDocument() {},
      applyToEditor: () => false,
      insertAtCursor: () => false,
      getEditorSelection: () => ({ from: 0, to: 0, text: "", value: buildLiveContextMarkdown() }),
      replaceRange: () => false,
      showPanel(open) {
        aiPanelEl.classList.toggle("hidden", !open);
        aiResizerEl?.classList.toggle("hidden", !open);
        if (open) {
          syncLiveContextFile();
          aiApp?.refreshContext?.();
        }
      },
      openConnect() {
        connectModalEl.classList.remove("hidden");
      },
      closeConnect() {
        connectModalEl.classList.add("hidden");
      },
      onVisibilityChanged(info) {
        btnAi.classList.toggle("hidden", !info.visible);
      },
    };
  }

  function loadAi() {
    if (!aiLoading) {
      aiLoading = Promise.all([import("./ai/entry.js"), import("./ai/markdown.js")])
        .then(([entry, markdown]) => entry.createAi(buildAiHost(markdown.renderMarkdown)))
        .then((app) => {
          aiApp = app;
          app.onRootChanged(workspaceRoot);
          return app;
        })
        .catch((error) => {
          aiLoading = null;
          console.error("[ai]", error);
          showToast(t("ai.loadFailed"), "error");
          throw error;
        });
    }
    return aiLoading;
  }

  function openAssistant() {
    loadAi()
      .then((app) => {
        if (!app.isReady()) {
          app.openConnect();
          return;
        }
        aiPanelEl.classList.remove("hidden");
        aiResizerEl?.classList.remove("hidden");
        app.focusInput();
      })
      .catch(() => {});
  }

  function toggleAssistant() {
    if (!aiPanelEl.classList.contains("hidden")) {
      aiPanelEl.classList.add("hidden");
      aiResizerEl?.classList.add("hidden");
    } else {
      openAssistant();
    }
  }

  function closeAllHeaderMenus() {
    document.querySelectorAll(".floating-menu").forEach((m) => m.classList.add("hidden"));
    document.querySelectorAll(".menu-trigger").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }

  function renderQuickThemeSlots() {
    const bar = document.querySelector("#quick-theme-slots");
    if (!bar || !themeApi) return;
    const activeId = themeApi.getTheme();
    const slots = themeApi.getThemeSlots();
    bar.replaceChildren();
    for (const id of slots) {
      const desc = themeApi.getThemeDescriptor(id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-slot-btn" + (id === activeId ? " active" : "");
      btn.textContent = desc.icon;
      btn.title = t(desc.labelKey);
      btn.setAttribute("aria-label", t(desc.labelKey));
      btn.addEventListener("click", () => {
        themeApi.setTheme(id);
        renderQuickThemeSlots();
      });
      bar.append(btn);
    }
  }

  function syncLangButtons() {
    const current = getLanguage();
    document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
      const active = btn.dataset.langBtn === current;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function openThemesModal() {
    closeAllHeaderMenus();
    if (!themesModalEl) return;
    if (!themeDialogCtrl && window.dbvThemeDialog) {
      themeDialogCtrl = window.dbvThemeDialog.createThemeDialog(
        document.querySelector("#themes-modal-body"),
        () => renderQuickThemeSlots()
      );
    }
    themeDialogCtrl?.render();
    themesModalEl.classList.remove("hidden");
  }

  function openConnectAiDialog() {
    closeAllHeaderMenus();
    loadAi()
      .then((app) => app.openConnect())
      .catch(() => {});
  }

  function setAlwaysOnTopButtonState(active) {
    const key = active ? "toolbar.alwaysOnTopActive" : "toolbar.alwaysOnTop";
    btnAlwaysOnTop.classList.toggle("active", active);
    btnAlwaysOnTop.setAttribute("data-i18n-title", key);
    btnAlwaysOnTop.title = t(key);
  }

  async function toggleAlwaysOnTop() {
    if (!currentWindow) return;
    const current = await currentWindow.isAlwaysOnTop();
    await currentWindow.setAlwaysOnTop(!current);
    setAlwaysOnTopButtonState(!current);
  }

  async function openAboutModal() {
    closeAllHeaderMenus();
    aboutVersionEl.textContent = t("about.version", { version: "3.1.2" });
    const platEl = document.querySelector("#about-platform");
    if (platEl) {
      const ua = navigator.userAgent || "";
      platEl.textContent = ua.includes("Win") ? "windows" : ua.includes("Mac") ? "macos" : "linux";
    }
    const typstEl = document.querySelector("#about-typst");
    if (typstEl) {
      typstEl.textContent = window.dbvI18n.bi("Comprobando…", "Checking…");
    }
    // Abre el modal al instante (0 ms) sin bloquear esperando a typst --version
    aboutModalEl.classList.remove("hidden");

    if (getVersion) {
      getVersion()
        .then((version) => { aboutVersionEl.textContent = t("about.version", { version }); })
        .catch(() => {});
    }
    if (typstEl && invoke) {
      invoke("typst_status", { customPath: null })
        .then((st) => {
          typstEl.textContent = st.available ? (st.version || "disponible") : "no detectado en PATH";
        })
        .catch(() => {
          typstEl.textContent = "—";
        });
    }
  }

  function handleMenuAction(actionId) {
    switch (actionId) {
      case "menu:open-data":
        goToStep(1);
        window.dbvDataView?.pickAndLoadFile?.();
        break;
      case "menu:save-project":
        window.dbvMailView?.saveProjectAction?.();
        break;
      case "menu:load-project":
        window.dbvMailView?.loadProjectAction?.();
        break;
      case "menu:about":
        openAboutModal();
        break;
      case "menu:toggle-console":
        consoleApi.toggle();
        break;
      case "menu:toggle-ai":
        toggleAssistant();
        break;
      case "menu:step-1":
        goToStep(1);
        break;
      case "menu:step-2":
        goToStep(2);
        break;
      case "menu:step-3":
        goToStep(3);
        break;
      case "menu:step-4":
        goToStep(4);
        break;
      case "menu:step-5":
        goToStep(5);
        break;
      default:
        break;
    }
  }

  async function closeCurrentProject() {
    if (isDirty) {
      const ok = await confirmDiscardChanges();
      if (!ok) return;
    }
    await window.dbvDataView?.reset?.();
    window.dbvMailView?.reset?.();
    if (invoke) {
      await invoke("close_typst_preview_window").catch(() => {});
    }
    setDirty(false);
    await goToStep(1);
    showToast(window.dbvI18n.bi("Proyecto cerrado.", "Project closed."));
    consoleApi.log("info", window.dbvI18n.bi("Proyecto cerrado.", "Project closed."));
  }

  async function quitApplication() {
    if (currentWindow?.close) {
      await currentWindow.close();
    } else {
      window.close();
    }
  }

  async function handleCloseRequested(event) {
    if (!isDirty) {
      aiApp?.dispose?.();
      return;
    }
    if (closeConfirmPending) {
      event.preventDefault();
      return;
    }
    closeConfirmPending = true;
    const shouldClose = await confirmDiscardChanges();
    closeConfirmPending = false;
    if (!shouldClose) {
      event.preventDefault();
      return;
    }
    aiApp?.dispose?.();
  }

  window.addEventListener("DOMContentLoaded", async () => {
    discardModalEl = document.querySelector("#discard-modal");
    aboutModalEl = document.querySelector("#about-modal");
    aboutVersionEl = document.querySelector("#about-version");
    themesModalEl = document.querySelector("#themes-modal");
    btnAlwaysOnTop = document.querySelector("#btn-always-on-top");
    btnAi = document.querySelector("#btn-ai");
    aiPanelEl = document.querySelector("#ai-panel-container");
    aiResizerEl = document.querySelector("#ai-resizer");
    connectModalEl = document.querySelector("#ai-connect-modal");

    // Divisor arrastrable para redimensionar el panel lateral de IA sin tapar el contenido
    const AI_WIDTH_KEY = "dbv-combinar:aiWidth";
    try {
      const savedWidth = Number(localStorage.getItem(AI_WIDTH_KEY));
      if (savedWidth >= 280 && savedWidth <= 800) {
        document.documentElement.style.setProperty("--ai-panel-width", `${savedWidth}px`);
      }
    } catch (_) {}
    if (aiResizerEl) {
      aiResizerEl.addEventListener("mousedown", (event) => {
        event.preventDefault();
        aiResizerEl.classList.add("dragging");
        document.body.classList.add("resizing-ai");
        const onMove = (moveEvent) => {
          const maxW = Math.max(320, Math.round(window.innerWidth * 0.65));
          const nextW = Math.max(280, Math.min(maxW, window.innerWidth - moveEvent.clientX));
          document.documentElement.style.setProperty("--ai-panel-width", `${nextW}px`);
        };
        const onUp = () => {
          aiResizerEl.classList.remove("dragging");
          document.body.classList.remove("resizing-ai");
          document.removeEventListener("mousemove", onMove);
          document.removeEventListener("mouseup", onUp);
          const currentW = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--ai-panel-width"), 10);
          if (currentW >= 280) {
            try { localStorage.setItem(AI_WIDTH_KEY, String(currentW)); } catch (_) {}
          }
        };
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
      });
    }
    btnPrev = document.querySelector("#btn-step-prev");
    btnNext = document.querySelector("#btn-step-next");
    currentWindow = getCurrentWindow ? getCurrentWindow() : null;

    consoleApi.init();
    window.dbvDataView?.init({
      onDataChanged: (ds) => {
        const cols = ds?.headers || [];
        const firstRow = ds?.rows?.[0]?.values || null;
        window.dbvMailView?.setHeaders(cols, firstRow);
        window.dbvDocsView?.setHeaders(cols);
        aiApp?.refreshContext?.();
      },
    });
    window.dbvMailView?.init();
    window.dbvDocsView?.init();
    window.dbvPreviewView?.init();
    window.dbvSendView?.init();

    document.querySelectorAll("[data-step]").forEach((btn) => {
      btn.addEventListener("click", () => goToStep(Number(btn.dataset.step)));
    });
    btnPrev.addEventListener("click", () => goToStep(currentStep - 1));
    btnNext.addEventListener("click", () => goToStep(currentStep + 1));

    // Menús desplegables de la cabecera (Archivo, Herramientas, Preferencias)
    const menuPairs = [
      ["#btn-file-menu", "#file-menu"],
      ["#btn-tools-menu", "#tools-menu"],
      ["#btn-prefs-menu", "#prefs-menu"],
    ];
    for (const [btnSel, menuSel] of menuPairs) {
      const trigger = document.querySelector(btnSel);
      const menu = document.querySelector(menuSel);
      if (!trigger || !menu) continue;
      trigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const wasHidden = menu.classList.contains("hidden");
        closeAllHeaderMenus();
        if (wasHidden) {
          menu.classList.remove("hidden");
          trigger.setAttribute("aria-expanded", "true");
        }
      });
    }
    document.addEventListener("click", () => closeAllHeaderMenus());

    document.querySelectorAll("[data-menu-cmd]").forEach((item) => {
      item.addEventListener("click", () => {
        closeAllHeaderMenus();
        const cmd = item.dataset.menuCmd;
        if (cmd === "open-data") { goToStep(1); window.dbvDataView?.pickAndLoadFile?.(); }
        else if (cmd === "load-project") window.dbvMailView?.loadProjectAction?.();
        else if (cmd === "save-project") window.dbvMailView?.saveProjectAction?.();
        else if (cmd === "close-project") closeCurrentProject();
        else if (cmd === "quit-app") quitApplication();
        else if (cmd === "tool-split-pdf") { goToStep(2); window.dbvDocsView?.openPdfToolTab?.("split"); }
        else if (cmd === "tool-encrypt-pdf") { goToStep(2); window.dbvDocsView?.openPdfToolTab?.("encrypt"); }
        else if (cmd === "tool-autofirma") { goToStep(2); window.dbvDocsView?.openPdfToolTab?.("autofirma"); }
        else if (cmd === "tool-toggle-mcp") window.dbvSendView?.toggleMcpServer?.();
        else if (cmd === "toggle-console") consoleApi.toggle();
        else if (cmd === "open-themes") openThemesModal();
        else if (cmd === "connect-ai") openConnectAiDialog();
        else if (cmd === "mail-accounts") window.dbvSendView?.openAccountsModal?.();
        else if (cmd?.startsWith("step-")) goToStep(Number(cmd.slice(5)));
      });
    });

    document.querySelector("#btn-help")?.addEventListener("click", () => {
      const stepTabMap = { 1: "data", 2: "docs", 3: "mail", 4: "preview", 5: "send" };
      window.dbvHelpDialog?.open?.(stepTabMap[currentStep] || "data");
    });

    // Selector segmentado de idioma ES | EN
    document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setLanguage(btn.dataset.langBtn);
        syncLangButtons();
        renderQuickThemeSlots();
        themeDialogCtrl?.render();
      });
    });

    document.addEventListener("dbv-theme-slots-changed", () => renderQuickThemeSlots());
    document.addEventListener("dbv-theme-changed", () => renderQuickThemeSlots());

    btnAlwaysOnTop.addEventListener("click", toggleAlwaysOnTop);
    btnAi.addEventListener("click", toggleAssistant);
    document.querySelector("#btn-about").addEventListener("click", openAboutModal);
    document.querySelector("#about-close").addEventListener("click", () => aboutModalEl.classList.add("hidden"));
    document.querySelector("#themes-close")?.addEventListener("click", () => themesModalEl.classList.add("hidden"));
    themesModalEl?.addEventListener("click", (e) => { if (e.target === themesModalEl) themesModalEl.classList.add("hidden"); });
    aboutModalEl?.addEventListener("click", (e) => { if (e.target === aboutModalEl) aboutModalEl.classList.add("hidden"); });
    document.querySelector("#ai-connect-close").addEventListener("click", () => connectModalEl.classList.add("hidden"));
    document.querySelector("#ai-connect-backdrop").addEventListener("click", () => connectModalEl.classList.add("hidden"));

    // Bloquear Ctrl+rueda global para evitar que WebView2 descuadre la UI entera;
    // dentro de la vista previa SVG (.typst-svg-preview-body) tiene su propio zoom controlado.
    window.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        if (!event.target?.closest?.(".typst-svg-preview-body")) {
          event.preventDefault();
        }
      },
      { passive: false }
    );

    document.addEventListener("keydown", (event) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (event.key === "Escape") {
        closeAllHeaderMenus();
        if (themesModalEl && !themesModalEl.classList.contains("hidden")) themesModalEl.classList.add("hidden");
        if (!connectModalEl.classList.contains("hidden")) connectModalEl.classList.add("hidden");
        if (!aboutModalEl.classList.contains("hidden")) aboutModalEl.classList.add("hidden");
        window.dbvSendView?.closeAccountsModal?.();
        window.dbvHelpDialog?.close?.();
      } else if (event.key === "F1") {
        event.preventDefault();
        const stepTabMap = { 1: "data", 2: "docs", 3: "mail", 4: "preview", 5: "send" };
        window.dbvHelpDialog?.open?.(stepTabMap[currentStep] || "data");
      } else if (mod && event.shiftKey && key === "i") {
        event.preventDefault();
        toggleAssistant();
      } else if (mod && !event.shiftKey && key === "j") {
        event.preventDefault();
        consoleApi.toggle();
      } else if (mod && !event.shiftKey && key === "o") {
        event.preventDefault();
        goToStep(1);
        window.dbvDataView?.pickAndLoadFile?.();
      } else if (mod && !event.shiftKey && key === "s") {
        event.preventDefault();
        window.dbvMailView?.saveProjectAction?.();
      } else if (mod && event.shiftKey && key === "w") {
        event.preventDefault();
        closeCurrentProject();
      } else if (mod && !event.shiftKey && key === "q" && !window.dbvNativeMenu?.isMacOs?.()) {
        event.preventDefault();
        quitApplication();
      } else if (mod && !event.shiftKey && ["1", "2", "3", "4", "5"].includes(key)) {
        event.preventDefault();
        goToStep(Number(key));
      }
    });

    syncLangButtons();
    applyTranslations();
    renderQuickThemeSlots();
    goToStep(1);
    consoleApi.log("info", t("console.ready"));

    if (invoke) {
      try {
        workspaceRoot = await invoke("app_workspace");
        syncLiveContextFile();
      } catch (error) {
        consoleApi.log("warn", String(error));
      }
    }
    if (currentWindow) {
      setAlwaysOnTopButtonState(await currentWindow.isAlwaysOnTop());
      await currentWindow.onCloseRequested(handleCloseRequested);
    }
    if (typeof listen === "function") {
      listen("menu-action", (event) => handleMenuAction(String(event.payload || "")));
    }
    if (window.dbvNativeMenu && runningInTauri && window.dbvNativeMenu.isMacOs()) {
      window.dbvNativeMenu.initNativeMenu({
        enabled: true,
        publish: (spec) => invoke("set_native_menu", { spec }),
        listen: (eventName, handler) =>
          typeof listen === "function" ? listen(eventName, (event) => handler(event.payload)) : null,
        t,
        onError: (msg) => consoleApi.log("warn", `Menú nativo macOS: ${msg}`),
      });
    }
  });

  window.dbvApp = {
    goToStep,
    setDirty,
    showToast,
    confirmDialog: aiConfirm,
    refreshAiContext: () => {
      syncLiveContextFile();
      aiApp?.refreshContext?.();
    },
  };
})();