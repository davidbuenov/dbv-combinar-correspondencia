// =============================================================================
// dbv-combinar-correspondencia — Paso 3: Editor de correo, {{Campo}} y adjuntos
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-02, REQ-03, REQ-16, REQ-17, REQ-19

(function () {
  const invoke = () => window.__TAURI__?.core?.invoke;
  const openDialog = () => window.__TAURI__?.dialog?.open;
  const saveDialog = () => window.__TAURI__?.dialog?.save;
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);

  const EMAIL_STARTERS = [
    {
      id: "notas",
      name: "Notificación de calificación",
      subject: "Calificación final — {{Nombre}}",
      bodyHtml:
        "<p>Estimado/a <strong>{{Nombre}}</strong>,</p>" +
        "<p>Te comunicamos que tu nota final es <strong>{{Nota}}</strong>. En el documento adjunto encontrarás el detalle completo.</p>" +
        "<p>Un cordial saludo,<br/>Equipo Docente</p>",
    },
    {
      id: "certificado",
      name: "Envío de certificado",
      subject: "Certificado de asistencia — {{Nombre}}",
      bodyHtml:
        "<p>Hola <strong>{{Nombre}}</strong>,</p>" +
        "<p>Adjuntamos tu certificado acreditativo en formato PDF. Gracias por tu participación.</p>" +
        "<p>Atentamente,<br/>Organización</p>",
    },
    {
      id: "convocatoria",
      name: "Convocatoria / Aviso general",
      subject: "Información importante para {{Nombre}}",
      bodyHtml:
        "<p>Estimado/a <strong>{{Nombre}}</strong>,</p>" +
        "<p>Te remitimos la documentación correspondiente. Por favor, revísala antes de la fecha indicada.</p>" +
        "<p>Saludos cordiales.</p>",
    },
  ];

  let rootEl = null;
  let editor = null;
  let headers = [];
  let sampleRow = null;
  let state = {
    mailTemplate: {
      subject: EMAIL_STARTERS[0].subject,
      bodyHtml: EMAIL_STARTERS[0].bodyHtml,
      bodyText: "Estimado/a {{Nombre}},\n\nTe comunicamos que tu nota final es {{Nota}}.",
      isHtml: true,
      cc: "",
      bcc: "",
      replyTo: "",
    },
    attachments: {
      commonFiles: [],
      rules: [],
    },
  };

  let subjectInput;
  let ccInput;
  let bccInput;
  let replyToInput;
  let subjectChipsEl;
  let subjectDropEl;
  let patternDropEl;
  let patternPreviewEl;
  let patternInputEl;
  let dirInputEl;
  let pendingPatternWarnEl;
  let colSelectEl;
  let activeAttCountEl;
  let activeAttListEl;
  let activeAddTab = "pattern"; // 'common' | 'pattern' | 'column'

  function getState() {
    if (editor) {
      const val = editor.getValue();
      state.mailTemplate.bodyHtml = val.bodyHtml;
      state.mailTemplate.bodyText = val.bodyText;
      state.mailTemplate.isHtml = val.isHtml;
    }
    return {
      mailTemplate: Object.assign({}, state.mailTemplate),
      attachments: {
        commonFiles: state.attachments.commonFiles.slice(),
        rules: state.attachments.rules.slice(),
      },
    };
  }

  function applyProject(project) {
    if (!project) return;
    if (project.mailTemplate) {
      state.mailTemplate = Object.assign({}, state.mailTemplate, project.mailTemplate);
      if (subjectInput) subjectInput.value = state.mailTemplate.subject || "";
      if (ccInput) ccInput.value = state.mailTemplate.cc || "";
      if (bccInput) bccInput.value = state.mailTemplate.bcc || "";
      if (replyToInput) replyToInput.value = state.mailTemplate.replyTo || "";
      if (editor) editor.setValue(state.mailTemplate);
    }
    if (project.attachments) {
      state.attachments = {
        commonFiles: (project.attachments.commonFiles || []).slice(),
        rules: (project.attachments.rules || []).slice(),
      };
      renderAttachments();
    }
  }

  function addPatternRule(pattern, baseDir) {
    const p = String(pattern || "").trim();
    const d = String(baseDir || "").trim();
    if (!p || !d) return false;
    const exists = state.attachments.rules.some(
      (r) => r.kind === "pattern" && r.pattern === p && r.baseDir === d
    );
    if (exists) {
      return false;
    }
    state.attachments.rules.push({ kind: "pattern", pattern: p, baseDir: d });
    renderAttachments();
    window.dbvApp?.setDirty(true);
    return true;
  }

  function hasPendingPattern() {
    const pat = patternInputEl?.value?.trim() || "";
    const dir = dirInputEl?.value?.trim() || "";
    return Boolean(pat || dir);
  }

  function commitPendingPattern() {
    const pat = patternInputEl?.value?.trim() || "";
    const dir = dirInputEl?.value?.trim() || "";
    if (!pat || !dir) return false;
    addPatternRule(pat, dir);
    if (patternInputEl) patternInputEl.value = "";
    updatePatternPreview();
    return true;
  }

  function setHeaders(cols, firstRowValues) {
    headers = Array.isArray(cols) ? cols.slice() : [];
    sampleRow = firstRowValues || null;
    if (editor) editor.setFields(headers);
    refreshDynamicFieldPickers();
  }

  function insertIntoInput(inputEl, fieldName) {
    if (!inputEl || !fieldName) return;
    const start = inputEl.selectionStart ?? inputEl.value.length;
    const end = inputEl.selectionEnd ?? inputEl.value.length;
    const token = `{{${fieldName}}}`;
    inputEl.value = inputEl.value.slice(0, start) + token + inputEl.value.slice(end);
    inputEl.focus();
    inputEl.setSelectionRange(start + token.length, start + token.length);
    inputEl.dispatchEvent(new Event("input"));
  }

  function populateColumnSelect(selectEl, placeholderText) {
    if (!selectEl) return;
    const prev = selectEl.value;
    selectEl.replaceChildren();
    const first = document.createElement("option");
    first.value = "";
    first.textContent = headers.length ? placeholderText : bi("(Carga un Excel en el Paso 1)", "(Load an Excel in Step 1)");
    selectEl.append(first);
    for (const h of headers) {
      const opt = document.createElement("option");
      opt.value = h;
      opt.textContent = h;
      selectEl.append(opt);
    }
    selectEl.disabled = headers.length === 0;
    if (headers.includes(prev)) selectEl.value = prev;
  }

  function updatePatternPreview() {
    if (pendingPatternWarnEl) {
      const hasPat = Boolean(patternInputEl?.value?.trim());
      const hasDir = Boolean(dirInputEl?.value?.trim());
      if (hasPat && hasDir) {
        pendingPatternWarnEl.className = "alert-box alert-box--warn";
        pendingPatternWarnEl.textContent = bi(
          "Tienes un patrón listo sin añadir: pulsa «+ Añadir patrón» para incluirlo en los adjuntos activos.",
          "You have a pattern ready to add: click «+ Add pattern» to include it in active attachments."
        );
      } else if (hasPat && !hasDir) {
        pendingPatternWarnEl.className = "alert-box alert-box--warn";
        pendingPatternWarnEl.textContent = bi(
          "Falta elegir la carpeta donde están esos archivos y pulsar «+ Añadir patrón».",
          "Pick the folder containing those files and click «+ Add pattern»."
        );
      } else {
        pendingPatternWarnEl.className = "hidden";
        pendingPatternWarnEl.textContent = "";
      }
    }
    if (!patternPreviewEl || !patternInputEl) return;
    const raw = patternInputEl.value.trim();
    if (!raw) {
      patternPreviewEl.textContent = "";
      return;
    }
    if (!sampleRow) {
      patternPreviewEl.textContent = bi(`Patrón: ${raw}`, `Pattern: ${raw}`);
      return;
    }
    const rendered = raw.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, col) => {
      const val = sampleRow[col.trim()];
      return val !== undefined && val !== "" ? val : match;
    });
    patternPreviewEl.textContent = bi(`Ejemplo fila #1 → ${rendered}`, `Row #1 preview → ${rendered}`);
  }

  function refreshDynamicFieldPickers() {
    populateColumnSelect(subjectDropEl, bi("+ Campo Excel…", "+ Excel field…"));
    populateColumnSelect(patternDropEl, bi("+ Campo Excel…", "+ Excel field…"));
    populateColumnSelect(colSelectEl, bi("Elegir columna con archivos…", "Pick attachment column…"));

    if (subjectChipsEl) {
      subjectChipsEl.replaceChildren();
      if (headers.length) {
        const lbl = document.createElement("span");
        lbl.className = "merge-fields-label";
        lbl.textContent = bi("Campos rápidos:", "Quick fields:");
        subjectChipsEl.append(lbl);
        for (const h of headers) {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "field-chip field-chip--sm";
          chip.textContent = `{{${h}}}`;
          chip.addEventListener("mousedown", (e) => e.preventDefault());
          chip.addEventListener("click", () => insertIntoInput(subjectInput, h));
          subjectChipsEl.append(chip);
        }
      }
    }
    updatePatternPreview();
  }

  async function addCommonFiles() {
    const dlg = openDialog();
    if (!dlg) return;
    const picked = await dlg({ multiple: true });
    if (!picked) return;
    const list = Array.isArray(picked) ? picked : [picked];
    for (const f of list) {
      if (!state.attachments.commonFiles.includes(f)) {
        state.attachments.commonFiles.push(f);
      }
    }
    renderAttachments();
    window.dbvApp?.setDirty(true);
  }

  function previewPatternSample(pattern) {
    if (!sampleRow) return "";
    const rendered = String(pattern || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, col) => {
      const val = sampleRow[col.trim()];
      return val !== undefined && val !== "" ? val : match;
    });
    return bi(` · ej. fila #1: ${rendered}`, ` · row #1: ${rendered}`);
  }

  function renderAttachments() {
    const total = state.attachments.commonFiles.length + state.attachments.rules.length;
    if (activeAttCountEl) {
      activeAttCountEl.textContent = String(total);
    }
    if (!activeAttListEl) return;
    activeAttListEl.replaceChildren();

    if (total === 0) {
      const empty = document.createElement("div");
      empty.className = "att-empty-state";
      empty.textContent = bi(
        "Ningún adjunto añadido todavía. Usa las pestañas de abajo para añadir archivos comunes o personalizados por destinatario.",
        "No attachments added yet. Use the tabs below to add common or per-recipient attachments."
      );
      activeAttListEl.append(empty);
      return;
    }

    state.attachments.commonFiles.forEach((filePath, idx) => {
      const item = document.createElement("div");
      item.className = "att-item att-item--active";
      const left = document.createElement("div");
      left.className = "att-item-main";
      const badge = document.createElement("span");
      badge.className = "att-type-badge att-type-badge--common";
      badge.textContent = bi("Común", "Common");
      const name = document.createElement("span");
      name.textContent = filePath;
      left.append(badge, name);

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn-icon";
      rm.title = bi("Quitar adjunto", "Remove attachment");
      rm.textContent = "✕";
      rm.addEventListener("click", () => {
        state.attachments.commonFiles.splice(idx, 1);
        renderAttachments();
      });
      item.append(left, rm);
      activeAttListEl.append(item);
    });

    state.attachments.rules.forEach((rule, idx) => {
      const item = document.createElement("div");
      item.className = "att-item att-item--active";
      const left = document.createElement("div");
      left.className = "att-item-main";
      const badge = document.createElement("span");
      badge.className =
        "att-type-badge " +
        (rule.kind === "pattern" ? "att-type-badge--pattern" : "att-type-badge--column");
      badge.textContent = rule.kind === "pattern" ? bi("Patrón", "Pattern") : bi("Columna", "Column");
      const desc = document.createElement("span");
      desc.textContent =
        rule.kind === "pattern"
          ? bi(`«${rule.pattern}» en ${rule.baseDir}`, `«${rule.pattern}» in ${rule.baseDir}`) +
            previewPatternSample(rule.pattern)
          : bi(`Columna «${rule.column}»`, `Column «${rule.column}»`) +
            (rule.baseDir ? bi(` (carpeta ${rule.baseDir})`, ` (folder ${rule.baseDir})`) : "");
      left.append(badge, desc);

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn-icon";
      rm.title = bi("Quitar regla", "Remove rule");
      rm.textContent = "✕";
      rm.addEventListener("click", () => {
        state.attachments.rules.splice(idx, 1);
        renderAttachments();
      });
      item.append(left, rm);
      activeAttListEl.append(item);
    });
  }

  async function saveProjectAction() {
    const dlg = saveDialog();
    const inv = invoke();
    if (!dlg || !inv) return;
    const path = await dlg({
      defaultPath: "proyecto.dbvmail.json",
      filters: [{ name: "Proyecto DBV Mail", extensions: ["json"] }],
    });
    if (!path) return;
    const st = getState();
    const ds = window.dbvDataView?.getDataset();
    const project = {
      schemaVersion: 1,
      name: "Proyecto DBV",
      dataSourcePath: ds?.sourcePath || null,
      activeSheet: ds?.activeSheet || null,
      emailColumn: ds?.emailColumn || null,
      mailTemplate: st.mailTemplate,
      attachments: st.attachments,
      typstTemplate: window.dbvDocsView?.getTypstSource?.() || "",
      typstOutputPattern: "{{Nombre}}.pdf",
      throttle: window.dbvSendView?.getThrottle?.() || {
        delayMinSecs: 3,
        delayMaxSecs: 5,
        batchPauseEvery: 25,
        batchPauseSecs: 45,
        maxRetries: 2,
      },
      draftsOnly: true,
    };
    try {
      await inv("save_project_file", { path, project });
      window.dbvDataView?.rememberRecentProject?.(path);
      window.dbvApp?.setDirty(false);
      window.dbvApp?.showToast(bi("Proyecto completo guardado correctamente.", "Full project saved."));
      window.dbvConsole?.log("ok", `Proyecto guardado: ${path}`);
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function loadProjectFromPath(path) {
    const inv = invoke();
    if (!inv || !path) return;
    try {
      const project = await inv("load_project_file", { path });
      window.dbvDataView?.rememberRecentProject?.(path);
      if (project.dataSourcePath && window.dbvDataView?.loadFile) {
        try {
          await window.dbvDataView.loadFile(project.dataSourcePath, project.activeSheet || null);
          if (project.emailColumn) {
            await inv("set_email_column", { column: project.emailColumn });
          }
        } catch (dataErr) {
          window.dbvConsole?.log("warn", `No se pudo recargar el Excel vinculado: ${dataErr}`);
        }
      }
      if (project.typstTemplate) {
        window.dbvDocsView?.setTypstSource?.(project.typstTemplate);
      }
      applyProject(project);
      window.dbvApp?.showToast("Proyecto restaurado (Excel, documentos y correo).");
      window.dbvConsole?.log("ok", `Proyecto cargado: ${path}`);
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function loadProjectAction() {
    const dlg = openDialog();
    if (!dlg) return;
    const picked = await dlg({
      multiple: false,
      filters: [{ name: "Proyecto DBV Mail", extensions: ["json"] }],
    });
    if (!picked) return;
    const path = Array.isArray(picked) ? picked[0] : picked;
    await loadProjectFromPath(path);
  }

  function init() {
    rootEl = document.querySelector("#mail-view-root");
    if (!rootEl) return;
    rootEl.className = "mail-view";
    rootEl.replaceChildren();

    // ─── Barra superior: plantillas rápidas + «ABC» Vista previa de resultados ─
    const projectBar = document.createElement("div");
    projectBar.className = "view-toolbar";

    const starterSel = document.createElement("select");
    const firstOpt = document.createElement("option");
    firstOpt.value = "";
    firstOpt.textContent = "Plantillas rápidas de correo…";
    starterSel.append(firstOpt);
    for (const s of EMAIL_STARTERS) {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      starterSel.append(opt);
    }
    starterSel.addEventListener("change", () => {
      const found = EMAIL_STARTERS.find((s) => s.id === starterSel.value);
      if (!found) return;
      if (inlinePreviewOn) toggleInlinePreview(false);
      state.mailTemplate.subject = found.subject;
      state.mailTemplate.bodyHtml = found.bodyHtml;
      state.mailTemplate.isHtml = true;
      subjectInput.value = found.subject;
      editor.setValue(state.mailTemplate);
      starterSel.value = "";
    });

    let inlinePreviewOn = false;
    let inlinePreviewOffset = 0;

    const btnInlinePreview = document.createElement("button");
    btnInlinePreview.type = "button";
    btnInlinePreview.className = "btn-preview-abc";

    const inlineNav = document.createElement("div");
    inlineNav.className = "typst-row-nav inline-preview-nav--idle";
    const btnInlinePrev = document.createElement("button");
    btnInlinePrev.type = "button";
    btnInlinePrev.textContent = "◀";
    const inlineCounter = document.createElement("span");
    inlineCounter.className = "stats-pill";
    inlineCounter.textContent = "#1";
    const btnInlineNext = document.createElement("button");
    btnInlineNext.type = "button";
    btnInlineNext.textContent = "▶";
    inlineNav.append(btnInlinePrev, inlineCounter, btnInlineNext);

    function getPreviewRows() {
      const ds = window.dbvDataView?.getDataset?.();
      if (!ds || !Array.isArray(ds.rows)) return [];
      const sel = ds.rows.filter((r) => r.selected);
      return sel.length ? sel : ds.rows;
    }

    async function renderInlinePreview() {
      const rows = getPreviewRows();
      if (!rows.length) {
        window.dbvApp?.showToast(bi("Carga un Excel/CSV en el Paso 1 para ver resultados reales.", "Load an Excel/CSV in Step 1 to preview real values."), "error");
        toggleInlinePreview(false);
        return;
      }
      if (inlinePreviewOffset >= rows.length) inlinePreviewOffset = rows.length - 1;
      if (inlinePreviewOffset < 0) inlinePreviewOffset = 0;
      const targetRow = rows[inlinePreviewOffset];
      inlineCounter.textContent = `#${inlinePreviewOffset + 1}/${rows.length}`;
      btnInlinePrev.disabled = inlinePreviewOffset <= 0;
      btnInlineNext.disabled = inlinePreviewOffset >= rows.length - 1;

      const inv = invoke();
      const snap = getState();
      if (inv) {
        try {
          const prev = await inv("preview_recipient", {
            rowIndex: targetRow.index,
            mailTemplate: snap.mailTemplate,
            attachments: snap.attachments,
          });
          subjectInput.value = prev.subject || "";
          editor.setPreviewMode(true, prev.bodyHtml, prev.bodyText, snap.mailTemplate.isHtml);
          return;
        } catch (_) {}
      }
      const subFallback = (snap.mailTemplate.subject || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, c) => targetRow.values?.[c.trim()] ?? m);
      const htmlFallback = (snap.mailTemplate.bodyHtml || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, c) => targetRow.values?.[c.trim()] ?? m);
      subjectInput.value = subFallback;
      editor.setPreviewMode(true, htmlFallback, snap.mailTemplate.bodyText, snap.mailTemplate.isHtml);
    }

    function toggleInlinePreview(forceState) {
      const next = typeof forceState === "boolean" ? forceState : !inlinePreviewOn;
      inlinePreviewOn = next;
      btnInlinePreview.classList.toggle("active", inlinePreviewOn);
      inlineNav.classList.toggle("inline-preview-nav--idle", !inlinePreviewOn);
      subjectInput.readOnly = inlinePreviewOn;
      subjectInput.classList.toggle("input-readonly-preview", inlinePreviewOn);
      subjectDropEl.disabled = inlinePreviewOn || headers.length === 0;
      subjectChipsEl.classList.toggle("hidden", inlinePreviewOn);
      if (inlinePreviewOn) {
        renderInlinePreview();
      } else {
        subjectInput.value = state.mailTemplate.subject || "";
        editor.setPreviewMode(false);
      }
    }

    btnInlinePreview.addEventListener("click", () => toggleInlinePreview());
    btnInlinePrev.addEventListener("click", () => {
      if (inlinePreviewOffset > 0) {
        inlinePreviewOffset -= 1;
        renderInlinePreview();
      }
    });
    btnInlineNext.addEventListener("click", () => {
      const rows = getPreviewRows();
      if (inlinePreviewOffset < rows.length - 1) {
        inlinePreviewOffset += 1;
        renderInlinePreview();
      }
    });

    const inlinePreviewGroup = document.createElement("div");
    inlinePreviewGroup.className = "inline-preview-center";
    inlinePreviewGroup.append(btnInlinePreview, inlineNav);

    projectBar.append(starterSel);

    // ─── Asunto con desplegable y fichas rápidas ──────────────────────
    const subjectRow = document.createElement("div");
    subjectRow.className = "form-group";
    const subjectTop = document.createElement("div");
    subjectTop.className = "subject-top-bar";
    const subjectLbl = document.createElement("label");
    subjectLbl.textContent = "Asunto del correo";
    subjectDropEl = document.createElement("select");
    subjectDropEl.className = "field-dropdown";
    subjectDropEl.addEventListener("change", () => {
      if (!subjectDropEl.value) return;
      insertIntoInput(subjectInput, subjectDropEl.value);
      subjectDropEl.value = "";
    });
    const subjectTopSpacer = document.createElement("span");
    subjectTop.append(subjectLbl, inlinePreviewGroup, subjectTopSpacer);

    subjectInput = document.createElement("input");
    subjectInput.type = "text";
    subjectInput.placeholder = "Ej.: Calificación final de {{Nombre}}";
    subjectInput.value = state.mailTemplate.subject;
    subjectInput.addEventListener("input", () => {
      state.mailTemplate.subject = subjectInput.value;
      window.dbvApp?.setDirty(true);
    });
    const subjectInputRow = document.createElement("div");
    subjectInputRow.className = "input-with-btn";
    subjectInputRow.append(subjectInput, subjectDropEl);

    subjectChipsEl = document.createElement("div");
    subjectChipsEl.className = "merge-fields-bar merge-fields-bar--compact";
    subjectRow.append(subjectTop, subjectInputRow, subjectChipsEl);

    // ─── CC / CCO / Responder a en acordeón limpio ────────────────────
    const extraDetails = document.createElement("details");
    extraDetails.className = "compact-details";
    const extraSummary = document.createElement("summary");
    extraSummary.className = "details-summary";
    extraSummary.textContent = "+ Añadir CC, CCO o Responder a (opcional)";
    const extraRow = document.createElement("div");
    extraRow.className = "form-grid-3";
    extraRow.style.marginTop = "8px";
    ccInput = document.createElement("input");
    ccInput.type = "text";
    ccInput.placeholder = "CC (admite {{Campo}})";
    ccInput.addEventListener("input", () => { state.mailTemplate.cc = ccInput.value; });

    bccInput = document.createElement("input");
    bccInput.type = "text";
    bccInput.placeholder = "CCO / BCC (copia oculta)";
    bccInput.addEventListener("input", () => { state.mailTemplate.bcc = bccInput.value; });

    replyToInput = document.createElement("input");
    replyToInput.type = "text";
    replyToInput.placeholder = "Responder a (Reply-To)";
    replyToInput.addEventListener("input", () => { state.mailTemplate.replyTo = replyToInput.value; });
    extraRow.append(ccInput, bccInput, replyToInput);
    extraDetails.append(extraSummary, extraRow);

    // ─── Editor WYSIWYG ───────────────────────────────────────────────
    const editorHost = document.createElement("div");
    editor = window.dbvRichEditor.createRichEditor(editorHost, {
      onChange: (val) => {
        state.mailTemplate.bodyHtml = val.bodyHtml;
        state.mailTemplate.bodyText = val.bodyText;
        state.mailTemplate.isHtml = val.isHtml;
        window.dbvApp?.setDirty(true);
      },
    });
    editor.setValue(state.mailTemplate);

    // ─── Adjuntos: Zona 1 (Activos) separada de Zona 2 (Añadir nuevos) (@spec REQ-17) ─
    const attSection = document.createElement("div");
    attSection.className = "sub-card";

    const attHeader = document.createElement("div");
    attHeader.className = "view-toolbar";
    const attHeading = document.createElement("h3");
    attHeading.style.marginBottom = "0";
    attHeading.textContent = "Adjuntos del correo";
    const btnAttHelp = document.createElement("button");
    btnAttHelp.type = "button";
    btnAttHelp.className = "btn-help-inline";
    btnAttHelp.textContent = bi("? Ayuda adjuntos", "? Attachments help");
    btnAttHelp.addEventListener("click", () => window.dbvHelpDialog?.open?.("mail"));
    attHeader.append(attHeading, btnAttHelp);

    // Zona 1: Adjuntos activos
    const activeBox = document.createElement("div");
    activeBox.className = "att-active-box";
    const activeHeader = document.createElement("div");
    activeHeader.className = "att-zone-title";
    const activeLbl = document.createElement("span");
    activeLbl.textContent = bi("Adjuntos activos en este correo", "Active attachments in this email");
    activeAttCountEl = document.createElement("span");
    activeAttCountEl.className = "console-count";
    activeAttCountEl.textContent = "0";
    activeHeader.append(activeLbl, activeAttCountEl);
    activeAttListEl = document.createElement("div");
    activeAttListEl.className = "att-list";
    activeBox.append(activeHeader, activeAttListEl);

    // Zona 2: Herramienta para añadir nuevos adjuntos (3 pestañas claras)
    const builderBox = document.createElement("div");
    builderBox.className = "att-builder-box";
    const builderHeader = document.createElement("div");
    builderHeader.className = "view-toolbar";
    builderHeader.style.marginBottom = "10px";
    const builderTitle = document.createElement("span");
    builderTitle.className = "att-zone-title";
    builderTitle.textContent = bi("Añadir nuevo adjunto:", "Add new attachment:");

    const addSeg = document.createElement("div");
    addSeg.className = "segmented-control";
    const tabPatternBtn = document.createElement("button");
    tabPatternBtn.type = "button";
    tabPatternBtn.className = "segmented-btn active";
    const tabCommonBtn = document.createElement("button");
    tabCommonBtn.type = "button";
    tabCommonBtn.className = "segmented-btn";
    const tabColumnBtn = document.createElement("button");
    tabColumnBtn.type = "button";
    tabColumnBtn.className = "segmented-btn";
    addSeg.append(tabPatternBtn, tabCommonBtn, tabColumnBtn);
    builderHeader.append(builderTitle, addSeg);

    // Panel A: Patrón {{Campo}}
    const panePattern = document.createElement("div");
    const ruleForm = document.createElement("div");
    ruleForm.className = "rule-builder";
    patternInputEl = document.createElement("input");
    patternInputEl.type = "text";
    patternInputEl.placeholder = "Patrón (ej. {{Usuario}}.zip o {{Usuario}}-viaje.pdf)";
    patternInputEl.addEventListener("input", updatePatternPreview);

    patternDropEl = document.createElement("select");
    patternDropEl.className = "field-dropdown";
    patternDropEl.addEventListener("change", () => {
      if (!patternDropEl.value) return;
      insertIntoInput(patternInputEl, patternDropEl.value);
      patternDropEl.value = "";
    });

    dirInputEl = document.createElement("input");
    dirInputEl.type = "text";
    dirInputEl.placeholder = "Carpeta donde están los archivos";
    dirInputEl.addEventListener("input", updatePatternPreview);
    const btnPickDir = document.createElement("button");
    btnPickDir.type = "button";
    btnPickDir.textContent = "Carpeta…";
    btnPickDir.addEventListener("click", async () => {
      const dlg = openDialog();
      if (!dlg) return;
      const picked = await dlg({ directory: true });
      if (picked) {
        dirInputEl.value = Array.isArray(picked) ? picked[0] : picked;
        updatePatternPreview();
      }
    });
    const btnAddPattern = document.createElement("button");
    btnAddPattern.type = "button";
    btnAddPattern.className = "btn-primary";
    btnAddPattern.textContent = "+ Añadir patrón";
    btnAddPattern.addEventListener("click", () => {
      if (!patternInputEl.value.trim() || !dirInputEl.value.trim()) {
        window.dbvApp?.showToast(bi("Indica patrón y carpeta base.", "Enter both pattern and base folder."), "error");
        return;
      }
      addPatternRule(patternInputEl.value.trim(), dirInputEl.value.trim());
      patternInputEl.value = "";
      updatePatternPreview();
    });
    ruleForm.append(patternInputEl, patternDropEl, dirInputEl, btnPickDir, btnAddPattern);
    window.dbvFilenameGuard?.attachFilenameGuard?.(patternInputEl, [btnAddPattern]);

    patternPreviewEl = document.createElement("div");
    patternPreviewEl.className = "muted-hint";
    pendingPatternWarnEl = document.createElement("div");
    pendingPatternWarnEl.className = "hidden";
    panePattern.append(ruleForm, patternPreviewEl, pendingPatternWarnEl);

    // Panel B: Archivo común
    const paneCommon = document.createElement("div");
    paneCommon.className = "hidden";
    const commonDesc = document.createElement("p");
    commonDesc.className = "card-desc";
    commonDesc.style.marginBottom = "8px";
    const btnAddCommon = document.createElement("button");
    btnAddCommon.type = "button";
    btnAddCommon.className = "btn-primary";
    btnAddCommon.addEventListener("click", addCommonFiles);
    paneCommon.append(commonDesc, btnAddCommon);

    // Panel C: Columna Excel
    const paneColumn = document.createElement("div");
    paneColumn.className = "hidden";
    const colForm = document.createElement("div");
    colForm.className = "rule-builder";
    colSelectEl = document.createElement("select");
    const colDirInput = document.createElement("input");
    colDirInput.type = "text";
    colDirInput.placeholder = "Carpeta base opcional (si la columna trae solo nombres)";
    const btnAddCol = document.createElement("button");
    btnAddCol.type = "button";
    btnAddCol.className = "btn-primary";
    btnAddCol.textContent = "+ Añadir columna";
    btnAddCol.addEventListener("click", () => {
      if (!colSelectEl.value) {
        window.dbvApp?.showToast(bi("Elige una columna del Excel.", "Pick an Excel column."), "error");
        return;
      }
      state.attachments.rules.push({
        kind: "column",
        column: colSelectEl.value,
        baseDir: colDirInput.value.trim() || null,
      });
      colSelectEl.value = "";
      renderAttachments();
      window.dbvApp?.setDirty(true);
    });
    colForm.append(colSelectEl, colDirInput, btnAddCol);
    paneColumn.append(colForm);

    function switchAddTab(tab) {
      activeAddTab = tab;
      tabPatternBtn.classList.toggle("active", tab === "pattern");
      tabCommonBtn.classList.toggle("active", tab === "common");
      tabColumnBtn.classList.toggle("active", tab === "column");
      panePattern.classList.toggle("hidden", tab !== "pattern");
      paneCommon.classList.toggle("hidden", tab !== "common");
      paneColumn.classList.toggle("hidden", tab !== "column");
    }
    tabPatternBtn.addEventListener("click", () => switchAddTab("pattern"));
    tabCommonBtn.addEventListener("click", () => switchAddTab("common"));
    tabColumnBtn.addEventListener("click", () => switchAddTab("column"));

    builderBox.append(builderHeader, panePattern, paneCommon, paneColumn);

    function applyMailLocale() {
      firstOpt.textContent = bi("Plantillas rápidas de correo…", "Quick email templates…");
      btnInlinePreview.textContent = bi("«ABC» Vista previa de resultados", "«ABC» Preview results");
      btnInlinePreview.title = bi(
        "Muestra el asunto y cuerpo con los datos reales de cada destinatario (solo lectura, como en Word)",
        "Shows subject and body with real recipient data (read-only, like Word)"
      );
      subjectLbl.textContent = bi("Asunto del correo", "Email subject");
      subjectInput.placeholder = bi("Ej.: Calificación final de {{Nombre}}", "e.g. Final grade for {{Name}}");
      extraSummary.textContent = bi("+ Añadir CC, CCO o Responder a (opcional)", "+ Add CC, BCC or Reply-To (optional)");
      ccInput.placeholder = bi("CC (admite {{Campo}})", "CC (supports {{Field}})");
      bccInput.placeholder = bi("CCO / BCC (copia oculta)", "BCC (blind carbon copy)");
      replyToInput.placeholder = bi("Responder a (Reply-To)", "Reply-To");
      attHeading.textContent = bi("Adjuntos del correo", "Email attachments");
      btnAttHelp.textContent = bi("? Ayuda adjuntos", "? Attachments help");
      activeLbl.textContent = bi("Adjuntos activos en este correo", "Active attachments in this email");
      builderTitle.textContent = bi("Añadir nuevo adjunto:", "Add new attachment:");
      tabPatternBtn.textContent = bi("Por patrón {{Campo}}", "By {{Field}} pattern");
      tabCommonBtn.textContent = bi("Archivo común (a todos)", "Common file (to all)");
      tabColumnBtn.textContent = bi("Desde columna Excel", "From Excel column");
      commonDesc.textContent = bi(
        "Selecciona uno o varios archivos que se enviarán a todos los destinatarios del lote.",
        "Pick one or more files that will be attached to every recipient in the batch."
      );
      btnAddCommon.textContent = bi("+ Elegir archivos comunes…", "+ Choose common files…");
      patternInputEl.placeholder = bi("Patrón (ej. {{Usuario}}.zip o {{Usuario}}-viaje.pdf)", "Pattern (e.g. {{Ref}}.pdf or {{User}}-report.zip)");
      dirInputEl.placeholder = bi("Carpeta donde están los archivos", "Folder containing the files");
      btnPickDir.textContent = bi("Carpeta…", "Folder…");
      btnAddPattern.textContent = bi("+ Añadir patrón", "+ Add pattern");
      colDirInput.placeholder = bi("Carpeta base opcional (si la columna trae solo nombres)", "Optional base folder (if column holds filenames only)");
      btnAddCol.textContent = bi("+ Añadir columna", "+ Add column");
      refreshDynamicFieldPickers();
      renderAttachments();
    }

    attSection.append(attHeader, activeBox, builderBox);
    rootEl.append(projectBar, subjectRow, extraDetails, editorHost, attSection);
    document.addEventListener("dbv-lang-changed", applyMailLocale);
    applyMailLocale();
  }

  function reset() {
    state.mailTemplate = {
      subject: EMAIL_STARTERS[0].subject,
      bodyHtml: EMAIL_STARTERS[0].bodyHtml,
      bodyText: "Estimado/a {{Nombre}},\n\nTe comunicamos que tu nota final es {{Nota}}.",
      isHtml: true,
      cc: "",
      bcc: "",
      replyTo: "",
    };
    state.attachments = { commonFiles: [], rules: [] };
    if (subjectInput) subjectInput.value = state.mailTemplate.subject;
    if (ccInput) ccInput.value = "";
    if (bccInput) bccInput.value = "";
    if (replyToInput) replyToInput.value = "";
    if (patternInputEl) patternInputEl.value = "";
    if (dirInputEl) dirInputEl.value = "";
    if (editor) editor.setValue(state.mailTemplate);
    updatePatternPreview();
    renderAttachments();
  }

  window.dbvMailView = {
    init,
    setHeaders,
    getState,
    applyProject,
    reset,
    addPatternRule,
    hasPendingPattern,
    commitPendingPattern,
    saveProjectAction,
    loadProjectAction,
    loadProjectFromPath,
  };
})();
