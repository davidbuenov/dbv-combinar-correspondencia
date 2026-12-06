// =============================================================================
// dbv-combinar-correspondencia — Paso 3: Editor de correo, {{Campo}} y adjuntos
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-02, REQ-03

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
  let colSelectEl;
  let commonListEl;
  let rulesListEl;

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
    if (!pattern || !baseDir) return;
    state.attachments.rules.push({ kind: "pattern", pattern, baseDir });
    renderAttachments();
    window.dbvApp?.setDirty(true);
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
    populateColumnSelect(subjectDropEl, bi("+ Insertar campo en asunto…", "+ Insert field in subject…"));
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

  function renderAttachments() {
    if (commonListEl) {
      commonListEl.replaceChildren();
      if (!state.attachments.commonFiles.length) {
        const empty = document.createElement("span");
        empty.className = "muted-hint";
        empty.textContent = bi(
          "Sin adjuntos comunes (se enviarían los mismos a todos los destinatarios).",
          "No common attachments (these are sent to every recipient)."
        );
        commonListEl.append(empty);
      } else {
        state.attachments.commonFiles.forEach((filePath, idx) => {
          const item = document.createElement("div");
          item.className = "att-item";
          const name = document.createElement("span");
          name.textContent = filePath;
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "btn-icon";
          rm.textContent = "✕";
          rm.addEventListener("click", () => {
            state.attachments.commonFiles.splice(idx, 1);
            renderAttachments();
          });
          item.append(name, rm);
          commonListEl.append(item);
        });
      }
    }

    if (rulesListEl) {
      rulesListEl.replaceChildren();
      if (!state.attachments.rules.length) {
        const empty = document.createElement("span");
        empty.className = "muted-hint";
        empty.textContent = bi(
          "Sin reglas personalizadas todavía. Ejemplo: elige la columna «Usuario» y escribe «{{Usuario}}-viaje.pdf».",
          "No per-recipient rules yet. Example: pick column «Ref» and enter «{{Ref}}.pdf»."
        );
        rulesListEl.append(empty);
      } else {
        state.attachments.rules.forEach((rule, idx) => {
          const item = document.createElement("div");
          item.className = "att-item";
          const desc = document.createElement("span");
          desc.textContent =
            rule.kind === "pattern"
              ? bi(`Patrón «${rule.pattern}» en ${rule.baseDir}`, `Pattern «${rule.pattern}» in ${rule.baseDir}`)
              : bi(`Columna «${rule.column}»`, `Column «${rule.column}»`) +
                (rule.baseDir ? bi(` (carpeta ${rule.baseDir})`, ` (folder ${rule.baseDir})`) : "");
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "btn-icon";
          rm.textContent = "✕";
          rm.addEventListener("click", () => {
            state.attachments.rules.splice(idx, 1);
            renderAttachments();
          });
          item.append(desc, rm);
          rulesListEl.append(item);
        });
      }
    }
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
      try { localStorage.setItem("dbv-combinar:lastProject", path); } catch (_) {}
      window.dbvApp?.setDirty(false);
      window.dbvApp?.showToast("Proyecto y plantilla guardados correctamente.");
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
      try { localStorage.setItem("dbv-combinar:lastProject", path); } catch (_) {}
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

    // ─── Barra superior: plantillas rápidas + guardar/abrir proyecto ──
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
      state.mailTemplate.subject = found.subject;
      state.mailTemplate.bodyHtml = found.bodyHtml;
      state.mailTemplate.isHtml = true;
      subjectInput.value = found.subject;
      editor.setValue(state.mailTemplate);
      starterSel.value = "";
    });

    const btnLoadProj = document.createElement("button");
    btnLoadProj.type = "button";
    btnLoadProj.textContent = "Abrir proyecto (.dbvmail.json)…";
    btnLoadProj.addEventListener("click", loadProjectAction);

    const btnSaveProj = document.createElement("button");
    btnSaveProj.type = "button";
    btnSaveProj.textContent = "Guardar proyecto…";
    btnSaveProj.addEventListener("click", saveProjectAction);

    projectBar.append(starterSel, btnLoadProj, btnSaveProj);

    // ─── Asunto con desplegable y fichas rápidas ──────────────────────
    const subjectRow = document.createElement("div");
    subjectRow.className = "form-group";
    const subjectTop = document.createElement("div");
    subjectTop.className = "view-toolbar";
    subjectTop.style.marginBottom = "4px";
    const subjectLbl = document.createElement("label");
    subjectLbl.textContent = "Asunto del correo";
    subjectDropEl = document.createElement("select");
    subjectDropEl.className = "field-dropdown";
    subjectDropEl.addEventListener("change", () => {
      if (!subjectDropEl.value) return;
      insertIntoInput(subjectInput, subjectDropEl.value);
      subjectDropEl.value = "";
    });
    subjectTop.append(subjectLbl, subjectDropEl);

    subjectInput = document.createElement("input");
    subjectInput.type = "text";
    subjectInput.placeholder = "Ej.: Calificación final de {{Nombre}}";
    subjectInput.value = state.mailTemplate.subject;
    subjectInput.addEventListener("input", () => {
      state.mailTemplate.subject = subjectInput.value;
      window.dbvApp?.setDirty(true);
    });
    subjectChipsEl = document.createElement("div");
    subjectChipsEl.className = "merge-fields-bar merge-fields-bar--compact";
    subjectRow.append(subjectTop, subjectInput, subjectChipsEl);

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

    // ─── Adjuntos comunes y personalizados con desplegables ───────────
    const attSection = document.createElement("div");
    attSection.className = "sub-card";
    const attHeading = document.createElement("h3");
    attHeading.textContent = "Adjuntos genéricos y personalizados por destinatario";

    const commonBar = document.createElement("div");
    commonBar.className = "view-toolbar";
    const btnAddCommon = document.createElement("button");
    btnAddCommon.type = "button";
    btnAddCommon.textContent = "+ Añadir adjuntos genéricos (comunes a todos)…";
    btnAddCommon.addEventListener("click", addCommonFiles);
    commonBar.append(btnAddCommon);
    commonListEl = document.createElement("div");
    commonListEl.className = "att-list";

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

    const dirInput = document.createElement("input");
    dirInput.type = "text";
    dirInput.placeholder = "Carpeta donde están los archivos";
    const btnPickDir = document.createElement("button");
    btnPickDir.type = "button";
    btnPickDir.textContent = "Carpeta…";
    btnPickDir.addEventListener("click", async () => {
      const dlg = openDialog();
      if (!dlg) return;
      const picked = await dlg({ directory: true });
      if (picked) dirInput.value = Array.isArray(picked) ? picked[0] : picked;
    });
    const btnAddPattern = document.createElement("button");
    btnAddPattern.type = "button";
    btnAddPattern.className = "btn-primary";
    btnAddPattern.textContent = "+ Añadir patrón";
    btnAddPattern.addEventListener("click", () => {
      if (!patternInputEl.value.trim() || !dirInput.value.trim()) {
        window.dbvApp?.showToast("Indica patrón y carpeta base.", "error");
        return;
      }
      addPatternRule(patternInputEl.value.trim(), dirInput.value.trim());
      patternInputEl.value = "";
      updatePatternPreview();
    });
    ruleForm.append(patternInputEl, patternDropEl, dirInput, btnPickDir, btnAddPattern);

    patternPreviewEl = document.createElement("div");
    patternPreviewEl.className = "muted-hint";

    const colForm = document.createElement("div");
    colForm.className = "rule-builder";
    colSelectEl = document.createElement("select");
    const colDirInput = document.createElement("input");
    colDirInput.type = "text";
    colDirInput.placeholder = "Carpeta base opcional (si la columna trae solo nombres)";
    const btnAddCol = document.createElement("button");
    btnAddCol.type = "button";
    btnAddCol.textContent = "+ Añadir columna de adjuntos";
    btnAddCol.addEventListener("click", () => {
      if (!colSelectEl.value) {
        window.dbvApp?.showToast("Elige una columna del Excel.", "error");
        return;
      }
      state.attachments.rules.push({
        kind: "column",
        column: colSelectEl.value,
        baseDir: colDirInput.value.trim() || null,
      });
      colSelectEl.value = "";
      renderAttachments();
    });
    colForm.append(colSelectEl, colDirInput, btnAddCol);

    rulesListEl = document.createElement("div");
    rulesListEl.className = "att-list";

    function applyMailLocale() {
      firstOpt.textContent = bi("Plantillas rápidas de correo…", "Quick email templates…");
      btnLoadProj.textContent = bi("Abrir proyecto (.dbvmail.json)…", "Open project (.dbvmail.json)…");
      btnSaveProj.textContent = bi("Guardar proyecto…", "Save project…");
      subjectLbl.textContent = bi("Asunto del correo", "Email subject");
      subjectInput.placeholder = bi("Ej.: Calificación final de {{Nombre}}", "e.g. Final grade for {{Name}}");
      extraSummary.textContent = bi("+ Añadir CC, CCO o Responder a (opcional)", "+ Add CC, BCC or Reply-To (optional)");
      ccInput.placeholder = bi("CC (admite {{Campo}})", "CC (supports {{Field}})");
      bccInput.placeholder = bi("CCO / BCC (copia oculta)", "BCC (blind carbon copy)");
      replyToInput.placeholder = bi("Responder a (Reply-To)", "Reply-To");
      attHeading.textContent = bi("Adjuntos genéricos y personalizados por destinatario", "Common and per-recipient attachments");
      btnAddCommon.textContent = bi("+ Añadir adjuntos genéricos (comunes a todos)…", "+ Add common attachments (sent to all)…");
      patternInputEl.placeholder = bi("Patrón (ej. {{Usuario}}.zip o {{Usuario}}-viaje.pdf)", "Pattern (e.g. {{Ref}}.pdf or {{User}}-report.zip)");
      dirInput.placeholder = bi("Carpeta donde están los archivos", "Folder containing the files");
      btnPickDir.textContent = bi("Carpeta…", "Folder…");
      btnAddPattern.textContent = bi("+ Añadir patrón", "+ Add pattern");
      colDirInput.placeholder = bi("Carpeta base opcional (si la columna trae solo nombres)", "Optional base folder (if column holds filenames only)");
      btnAddCol.textContent = bi("+ Añadir columna de adjuntos", "+ Add attachment column");
      refreshDynamicFieldPickers();
      renderAttachments();
    }

    attSection.append(attHeading, commonBar, commonListEl, ruleForm, patternPreviewEl, colForm, rulesListEl);
    rootEl.append(projectBar, subjectRow, extraDetails, editorHost, attSection);
    document.addEventListener("dbv-lang-changed", applyMailLocale);
    applyMailLocale();
  }

  window.dbvMailView = { init, setHeaders, getState, applyProject, addPatternRule, saveProjectAction, loadProjectAction, loadProjectFromPath };
})();
