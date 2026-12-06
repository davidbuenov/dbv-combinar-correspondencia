// =============================================================================
// dbv-combinar-correspondencia — Paso 2: Documentos Visual (Typst por debajo), PDF y AutoFirma
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-04, REQ-05, REQ-06, REQ-07

(function () {
  const invoke = () => window.__TAURI__?.core?.invoke;
  const openDialog = () => window.__TAURI__?.dialog?.open;
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);

  let rootEl = null;
  let headers = [];
  let starterList = [];
  let editorMode = "visual"; // 'visual' | 'docx' | 'typst'
  let docxState = {
    templatePath: "",
    outputPattern: "{{Nombre}}",
    outputDir: "",
    exportPdf: true,
  };
  let typstStatusInfo = { available: false, message: "Comprobando Typst…" };

  // Estado del diseñador visual (se compila automáticamente a Typst .typ por debajo)
  let visualDoc = {
    preset: "notas",
    orientation: "portrait",
    title: "Informe de Calificación",
    subtitle: "Curso académico 2026/2027",
    body: "Estimado/a {{Nombre}},\n\nTe comunicamos que tu calificación final es {{Nota}}.\n\nSi deseas revisión, responde a este correo.",
    signature: "Equipo Docente",
    outputPattern: "{{Nombre}}.pdf",
    outputDir: "",
  };
  let advancedTypstSource = "";
  let externalTypstPath = "";
  let externalTypstRoot = "";

  function escapeTypstText(str) {
    return String(str ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/#/g, "\\#")
      .replace(/\*/g, "\\*")
      .replace(/_/g, "\\_")
      .replace(/\$/g, "\\$")
      .replace(/\[/g, "\\[")
      .replace(/\]/g, "\\]");
  }

  /** Convierte texto visual con `{{Columna}}` en expresiones Typst `#campo("Columna")` (@spec REQ-04). */
  function visualTextToTypst(text) {
    const tokens = [];
    const placeholder = text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, col) => {
      const idx = tokens.length;
      const safeCol = col.trim().replace(/"/g, '\\"');
      tokens.push(`#campo("${safeCol}")`);
      return `\u0000TOK${idx}\u0000`;
    });
    let escaped = escapeTypstText(placeholder);
    tokens.forEach((typstExpr, idx) => {
      escaped = escaped.replace(`\u0000TOK${idx}\u0000`, typstExpr);
    });
    return escaped;
  }

  /** Genera código Typst (.typ) limpio a partir del formulario visual (@spec REQ-04). */
  function buildTypstFromVisual() {
    const flipped = visualDoc.orientation === "landscape" ? ", flipped: true" : "";
    const titleTyp = visualTextToTypst(visualDoc.title);
    const subTyp = visualTextToTypst(visualDoc.subtitle);
    const bodyTyp = visualTextToTypst(visualDoc.body);
    const sigTyp = visualTextToTypst(visualDoc.signature);

    if (visualDoc.preset === "certificado") {
      return `#let row = json(bytes(sys.inputs.at("data", default: "{}")))
#let campo(k) = row.at(k, default: "[" + k + "]")

#set page(paper: "a4", flipped: true, margin: 2.4cm)
#set text(size: 13pt, lang: "es")

#align(center)[
  #text(size: 24pt, weight: "bold")[${titleTyp}]
  #v(0.5em)
  #text(size: 12pt, fill: luma(90))[${subTyp}]
  #v(1.2em)
  ${bodyTyp}
  #v(2em)
  *${sigTyp}*
]
`;
    }

    return `#let row = json(bytes(sys.inputs.at("data", default: "{}")))
#let campo(k) = row.at(k, default: "[" + k + "]")

#set page(paper: "a4"${flipped}, margin: 2.2cm)
#set text(size: 11pt, lang: "es")

= ${titleTyp}
${subTyp ? `#text(fill: luma(100))[${subTyp}]\n` : ""}#line(length: 100%, stroke: 0.5pt + luma(180))
#v(0.8em)

${bodyTyp}

#v(2em)
*${sigTyp}*
`;
  }

  function getTypstSource() {
    return editorMode === "visual" ? buildTypstFromVisual() : advancedTypstSource;
  }

  function setTypstSource(source) {
    if (typeof source === "string" && source.trim()) {
      advancedTypstSource = source;
    }
  }

  function getMode() {
    return editorMode;
  }

  function setHeaders(cols) {
    headers = Array.isArray(cols) ? cols.slice() : [];
    render();
  }

  function insertTextAtCursor(el, text) {
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    el.focus();
    el.setSelectionRange(start + text.length, start + text.length);
    el.dispatchEvent(new Event("input"));
  }

  /** Crea un desplegable «+ Insertar campo Excel ▼» reutilizable para cualquier input/textarea. */
  function createFieldDropdown(targetEl, formatFn, labelText) {
    const select = document.createElement("select");
    select.className = "field-dropdown";
    const first = document.createElement("option");
    first.value = "";
    first.textContent = headers.length
      ? (labelText || bi("+ Insertar campo del Excel…", "+ Insert Excel field…"))
      : bi("(Carga un Excel en el Paso 1 para ver campos)", "(Load an Excel file in Step 1 to see fields)");
    select.append(first);
    for (const h of headers) {
      const opt = document.createElement("option");
      opt.value = h;
      opt.textContent = h;
      select.append(opt);
    }
    select.disabled = headers.length === 0;
    select.addEventListener("change", () => {
      if (!select.value) return;
      insertTextAtCursor(targetEl, formatFn(select.value));
      select.value = "";
    });
    return select;
  }

  async function pickDir(targetInput, onPicked) {
    const dlg = openDialog();
    if (!dlg) return;
    const picked = await dlg({ directory: true });
    if (picked) {
      const val = Array.isArray(picked) ? picked[0] : picked;
      if (targetInput) targetInput.value = val;
      if (onPicked) onPicked(val);
    }
  }

  async function pickPdf(targetInput) {
    const dlg = openDialog();
    if (!dlg) return;
    const picked = await dlg({ multiple: false, filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (picked && targetInput) targetInput.value = Array.isArray(picked) ? picked[0] : picked;
  }

  async function refreshTypstStatus() {
    const inv = invoke();
    if (!inv) return;
    try {
      typstStatusInfo = await inv("typst_status", { customPath: null });
    } catch (err) {
      typstStatusInfo = { available: false, message: String(err) };
    }
    const badge = rootEl?.querySelector("#typst-status-badge");
    if (badge) {
      badge.className = typstStatusInfo.available ? "pill-ok" : "pill-err";
      badge.textContent = typstStatusInfo.message;
    }
  }

  function render() {
    if (!rootEl) return;
    rootEl.className = "docs-view";
    rootEl.replaceChildren();

    const inv = invoke();

    // ─── Banner opcional: saltar este paso si ya tienes los PDFs ──────
    const skipBanner = document.createElement("div");
    skipBanner.className = "skip-banner";
    const skipText = document.createElement("div");
    const skipStrong = document.createElement("strong");
    skipStrong.textContent = bi("¿Ya tienes tus PDFs o archivos generados? ", "Already have your PDFs or files ready? ");
    skipText.append(
      skipStrong,
      document.createTextNode(bi(
        "Este paso es 100% opcional: si ya tienes los documentos listos (de Typst, Word, facturas, nóminas…), puedes saltar directamente al Paso 3.",
        "This step is 100% optional: if your documents are already prepared (from Typst, Word, invoices, payslips…), you can skip straight to Step 3."
      ))
    );
    const btnSkip = document.createElement("button");
    btnSkip.type = "button";
    btnSkip.className = "btn-primary";
    btnSkip.textContent = bi("Saltar al Paso 3 (Correo) →", "Skip to Step 3 (Email) →");
    btnSkip.addEventListener("click", () => window.dbvApp?.goToStep(3));
    skipBanner.append(skipText, btnSkip);

    // ─── Tarjeta principal: Generador de Documentos (Visual / Typst) ──
    const docCard = document.createElement("div");
    docCard.className = "sub-card";

    const headerRow = document.createElement("div");
    headerRow.className = "view-toolbar";
    const titleEl = document.createElement("h3");
    titleEl.style.marginBottom = "0";
    titleEl.textContent = bi("Generar un PDF personalizado por destinatario", "Generate a personalized PDF per recipient");

    const modeTabs = document.createElement("div");
    modeTabs.className = "segmented-control";
    const btnVisual = document.createElement("button");
    btnVisual.type = "button";
    btnVisual.className = "segmented-btn" + (editorMode === "visual" ? " active" : "");
    btnVisual.textContent = bi("Modo Visual (sencillo)", "Visual Mode (simple)");
    btnVisual.addEventListener("click", () => {
      editorMode = "visual";
      render();
    });
    const btnDocx = document.createElement("button");
    btnDocx.type = "button";
    btnDocx.className = "segmented-btn" + (editorMode === "docx" ? " active" : "");
    btnDocx.textContent = bi("Plantilla Word (.docx · Diplomas)", "Word Template (.docx · Diplomas)");
    btnDocx.addEventListener("click", () => {
      editorMode = "docx";
      render();
    });
    const btnAdv = document.createElement("button");
    btnAdv.type = "button";
    btnAdv.className = "segmented-btn" + (editorMode === "typst" ? " active" : "");
    btnAdv.textContent = bi("Modo Avanzado (Typst .typ)", "Advanced Mode (Typst .typ)");
    btnAdv.addEventListener("click", () => {
      if (!advancedTypstSource.trim()) {
        advancedTypstSource = buildTypstFromVisual();
      }
      editorMode = "typst";
      render();
    });
    modeTabs.append(btnVisual, btnDocx, btnAdv);

    const statusBadge = document.createElement("span");
    statusBadge.id = "typst-status-badge";
    statusBadge.className = typstStatusInfo.available ? "pill-ok" : "stats-pill";
    statusBadge.textContent = typstStatusInfo.message;

    headerRow.append(titleEl, modeTabs, statusBadge);
    docCard.append(headerRow);

    if (editorMode === "visual") {
      const presetRow = document.createElement("div");
      presetRow.className = "view-toolbar";
      const presetLbl = document.createElement("label");
      presetLbl.className = "inline-field";
      presetLbl.textContent = bi("Diseño base: ", "Base layout: ");
      const presetSel = document.createElement("select");
      for (const [val, lbl] of [
        ["notas", bi("Informe / Notificación (A4 Vertical)", "Report / Notice (A4 Portrait)")],
        ["certificado", bi("Certificado de asistencia (A4 Apaisado)", "Attendance Certificate (A4 Landscape)")],
        ["carta", bi("Carta formal (A4 Vertical)", "Formal Letter (A4 Portrait)")],
      ]) {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = lbl;
        opt.selected = visualDoc.preset === val;
        presetSel.append(opt);
      }
      presetSel.addEventListener("change", () => {
        visualDoc.preset = presetSel.value;
        visualDoc.orientation = presetSel.value === "certificado" ? "landscape" : "portrait";
        if (presetSel.value === "certificado") {
          visualDoc.title = "CERTIFICADO DE ASISTENCIA";
          visualDoc.body = "Se certifica que {{Nombre}} ha completado satisfactoriamente la actividad formativa.";
        } else if (presetSel.value === "carta") {
          visualDoc.title = "Comunicación Personal";
          visualDoc.body = "Estimado/a {{Nombre}},\n\nLe remitimos la presente comunicación con la información de su expediente.";
        }
        render();
      });
      presetLbl.append(presetSel);
      presetRow.append(presetLbl);
      docCard.append(presetRow);

      // Título + subtítulo
      const metaGrid = document.createElement("div");
      metaGrid.className = "form-grid-2";

      const titleGroup = document.createElement("label");
      titleGroup.className = "form-group";
      titleGroup.textContent = bi("Título del documento", "Document title");
      const titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.value = visualDoc.title;
      titleInput.addEventListener("input", () => { visualDoc.title = titleInput.value; });
      titleGroup.append(titleInput);

      const subGroup = document.createElement("label");
      subGroup.className = "form-group";
      subGroup.textContent = bi("Subtítulo / Cabecera (opcional)", "Subtitle / Header (optional)");
      const subInput = document.createElement("input");
      subInput.type = "text";
      subInput.value = visualDoc.subtitle;
      subInput.addEventListener("input", () => { visualDoc.subtitle = subInput.value; });
      subGroup.append(subInput);

      metaGrid.append(titleGroup, subGroup);
      docCard.append(metaGrid);

      // Cuerpo visual con desplegable y fichas clicables de columnas Excel
      const bodyGroup = document.createElement("div");
      bodyGroup.className = "form-group";
      const bodyHeader = document.createElement("div");
      bodyHeader.className = "view-toolbar";
      bodyHeader.style.marginBottom = "4px";
      const bodyLbl = document.createElement("span");
      bodyLbl.textContent = bi("Contenido del documento (elige campos del Excel para insertarlos)", "Document body (pick Excel fields to insert)");
      const bodyArea = document.createElement("textarea");
      bodyArea.rows = 6;
      bodyArea.value = visualDoc.body;
      bodyArea.addEventListener("input", () => { visualDoc.body = bodyArea.value; });

      const bodyDropdown = createFieldDropdown(bodyArea, (col) => `{{${col}}}`, bi("+ Insertar campo Excel…", "+ Insert Excel field…"));
      bodyHeader.append(bodyLbl, bodyDropdown);

      const chipsBar = document.createElement("div");
      chipsBar.className = "merge-fields-bar merge-fields-bar--compact";
      for (const h of headers) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "field-chip field-chip--sm";
        chip.textContent = `{{${h}}}`;
        chip.addEventListener("mousedown", (e) => e.preventDefault());
        chip.addEventListener("click", () => insertTextAtCursor(bodyArea, `{{${h}}}`));
        chipsBar.append(chip);
      }

      bodyGroup.append(bodyHeader, chipsBar, bodyArea);
      docCard.append(bodyGroup);

      // Firma
      const sigGroup = document.createElement("label");
      sigGroup.className = "form-group";
      sigGroup.textContent = bi("Firma / Pie del documento", "Signature / Footer");
      const sigInput = document.createElement("input");
      sigInput.type = "text";
      sigInput.value = visualDoc.signature;
      sigInput.addEventListener("input", () => { visualDoc.signature = sigInput.value; });
      sigGroup.append(sigInput);
      docCard.append(sigGroup);
    } else if (editorMode === "docx") {
      // Modo Plantilla Word (.docx) conservando 100% del diseño, tipografías, bordes e imágenes (diplomas)
      const infoP = document.createElement("p");
      infoP.className = "card-desc";
      infoP.style.marginBottom = "10px";
      infoP.textContent = bi(
        "Diseña tu diploma, certificado o carta en Microsoft Word escribiendo los campos del Excel entre llaves dobles (ej. {{Nombre}}, {{Curso}}) con la fuente, tamaño y color que quieras. Aquí los combinamos conservando 100% tu diseño.",
        "Design your diploma, certificate, or letter in Microsoft Word using double-brace Excel fields (e.g. {{Name}}, {{Course}}) with your preferred fonts, colors, and borders. We merge them while preserving 100% of your layout."
      );

      const chipsBar = document.createElement("div");
      chipsBar.className = "merge-fields-bar merge-fields-bar--compact";
      const chipsLbl = document.createElement("span");
      chipsLbl.className = "merge-fields-label";
      chipsLbl.textContent = headers.length
        ? bi("Campos de tu Excel (clic para copiar y pegar en Word):", "Excel fields (click to copy and paste into Word):")
        : bi("Carga un Excel en el Paso 1 para ver los campos disponibles.", "Load an Excel file in Step 1 to see available fields.");
      chipsBar.append(chipsLbl);
      for (const h of headers) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "field-chip field-chip--sm";
        chip.textContent = `{{${h}}}`;
        chip.addEventListener("click", () => {
          navigator.clipboard?.writeText(`{{${h}}}`).then(() => {
            window.dbvApp?.showToast(bi(`Copiado {{${h}}} para pegar en Word.`, `Copied {{${h}}} to paste in Word.`));
          });
        });
        chipsBar.append(chip);
      }

      const tplRow = document.createElement("div");
      tplRow.className = "rule-builder";
      const tplInput = document.createElement("input");
      tplInput.type = "text";
      tplInput.value = docxState.templatePath;
      tplInput.placeholder = bi("Plantilla Word (.docx)…", "Word template (.docx)…");
      tplInput.addEventListener("input", () => { docxState.templatePath = tplInput.value; });
      const btnPickDocx = document.createElement("button");
      btnPickDocx.type = "button";
      btnPickDocx.textContent = bi("Elegir .docx…", "Choose .docx…");
      btnPickDocx.addEventListener("click", async () => {
        const dlg = openDialog();
        if (!dlg) return;
        const picked = await dlg({ multiple: false, filters: [{ name: "Word (.docx)", extensions: ["docx"] }] });
        if (picked) {
          docxState.templatePath = Array.isArray(picked) ? picked[0] : picked;
          tplInput.value = docxState.templatePath;
        }
      });
      tplRow.append(tplInput, btnPickDocx);

      const pdfToggle = document.createElement("label");
      pdfToggle.className = "inline-field";
      pdfToggle.style.margin = "6px 0";
      const pdfCb = document.createElement("input");
      pdfCb.type = "checkbox";
      pdfCb.checked = docxState.exportPdf;
      pdfCb.addEventListener("change", () => { docxState.exportPdf = pdfCb.checked; });
      pdfToggle.append(pdfCb, document.createTextNode(bi(" Exportar también a PDF (usa LibreOffice o Word instalado)", " Also export to PDF (uses LibreOffice or installed Word)")));

      const runRow = document.createElement("div");
      runRow.className = "rule-builder";
      const patIn = document.createElement("input");
      patIn.type = "text";
      patIn.value = docxState.outputPattern;
      patIn.placeholder = bi("Nombre salida (ej. Diploma_{{Nombre}})", "Output name (e.g. Diploma_{{Name}})");
      patIn.addEventListener("input", () => { docxState.outputPattern = patIn.value; });
      const patDrop = createFieldDropdown(patIn, (col) => `{{${col}}}`, bi("+ Campo nombre…", "+ Name field…"));
      const outIn = document.createElement("input");
      outIn.type = "text";
      outIn.value = docxState.outputDir;
      outIn.placeholder = bi("Carpeta donde guardar los diplomas…", "Output folder for generated documents…");
      outIn.addEventListener("input", () => { docxState.outputDir = outIn.value; });
      const btnDir = document.createElement("button");
      btnDir.type = "button";
      btnDir.textContent = bi("Carpeta…", "Folder…");
      btnDir.addEventListener("click", () => pickDir(outIn, (v) => { docxState.outputDir = v; }));
      const btnRunDocx = document.createElement("button");
      btnRunDocx.type = "button";
      btnRunDocx.className = "btn-primary";
      btnRunDocx.textContent = bi("Generar lote Word / PDF", "Generate Word / PDF batch");
      btnRunDocx.addEventListener("click", async () => {
        if (!inv) return;
        if (!docxState.templatePath.trim() || !docxState.outputDir.trim()) {
          window.dbvApp?.showToast("Selecciona la plantilla .docx y la carpeta de salida.", "error");
          return;
        }
        try {
          const res = await inv("docx_merge_batch", {
            templateDocx: docxState.templatePath.trim(),
            outputPattern: docxState.outputPattern.trim() || "{{Nombre}}",
            outputDir: docxState.outputDir.trim(),
            exportPdf: docxState.exportPdf,
          });
          const ok = res.filter((r) => r.ok).length;
          const ext = docxState.exportPdf ? ".pdf" : ".docx";
          const stem = (docxState.outputPattern.trim() || "{{Nombre}}").replace(/\.(docx|pdf)$/i, "");
          window.dbvMailView?.addPatternRule(`${stem}${ext}`, docxState.outputDir.trim());
          window.dbvApp?.showToast(`Word: ${ok}/${res.length} documentos generados y vinculados como adjuntos.`);
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      runRow.append(patIn, patDrop, outIn, btnDir, btnRunDocx);
      docCard.append(infoP, chipsBar, tplRow, pdfToggle, runRow);
    } else {
      // Modo Avanzado (Typst .typ) — abrir/guardar tus propios .typ (con imágenes/imports locales) + plantillas base
      const advBar = document.createElement("div");
      advBar.className = "view-toolbar";

      const btnOpenTyp = document.createElement("button");
      btnOpenTyp.type = "button";
      btnOpenTyp.className = "btn-primary";
      btnOpenTyp.textContent = bi("📂 Abrir plantilla .typ…", "📂 Open .typ template…");

      const btnSaveTyp = document.createElement("button");
      btnSaveTyp.type = "button";
      btnSaveTyp.textContent = bi("💾 Guardar .typ…", "💾 Save .typ…");

      const starterSelect = document.createElement("select");
      for (const tpl of starterList) {
        const opt = document.createElement("option");
        opt.value = tpl.id;
        opt.textContent = `${tpl.name} — ${tpl.description}`;
        starterSelect.append(opt);
      }
      const btnLoadStarter = document.createElement("button");
      btnLoadStarter.type = "button";
      btnLoadStarter.textContent = bi("Cargar ejemplo", "Load starter");
      const typstArea = document.createElement("textarea");
      typstArea.className = "code-area";
      typstArea.rows = 11;
      typstArea.value = advancedTypstSource || buildTypstFromVisual();
      typstArea.addEventListener("input", () => { advancedTypstSource = typstArea.value; });

      btnOpenTyp.addEventListener("click", async () => {
        const dlg = openDialog();
        if (!dlg || !inv) return;
        const picked = await dlg({ multiple: false, filters: [{ name: "Typst (.typ)", extensions: ["typ"] }] });
        if (!picked) return;
        const path = Array.isArray(picked) ? picked[0] : picked;
        try {
          const loaded = await inv("typst_load_file", { path });
          externalTypstPath = loaded.path;
          externalTypstRoot = loaded.rootDir || "";
          advancedTypstSource = loaded.content;
          typstArea.value = loaded.content;
          window.dbvConsole?.log("ok", `Plantilla Typst abierta (raíz recursos: ${externalTypstRoot}): ${path}`);
          window.dbvApp?.showToast("Plantilla .typ cargada (las imágenes e imports relativos funcionan automáticamente).");
          render();
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });

      btnSaveTyp.addEventListener("click", async () => {
        const saveDlg = window.__TAURI__?.dialog?.save;
        if (!saveDlg || !inv) return;
        const path = await saveDlg({
          defaultPath: externalTypstPath || "plantilla.typ",
          filters: [{ name: "Typst (.typ)", extensions: ["typ"] }],
        });
        if (!path) return;
        try {
          await inv("typst_save_file", { path, content: typstArea.value });
          externalTypstPath = path;
          window.dbvApp?.showToast("Plantilla .typ guardada.");
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });

      btnLoadStarter.addEventListener("click", () => {
        const found = starterList.find((t) => t.id === starterSelect.value);
        if (found) {
          externalTypstPath = "";
          externalTypstRoot = "";
          advancedTypstSource = found.source;
          typstArea.value = found.source;
        }
      });

      const btnSyncFromVisual = document.createElement("button");
      btnSyncFromVisual.type = "button";
      btnSyncFromVisual.textContent = bi("Desde Modo Visual", "From Visual Mode");
      btnSyncFromVisual.addEventListener("click", () => {
        externalTypstPath = "";
        externalTypstRoot = "";
        advancedTypstSource = buildTypstFromVisual();
        typstArea.value = advancedTypstSource;
      });

      const typstDropdown = createFieldDropdown(typstArea, (col) => `#campo("${col}")`, bi("+ Insertar #campo(…)", "+ Insert #campo(…)"));
      advBar.append(btnOpenTyp, btnSaveTyp, starterSelect, btnLoadStarter, btnSyncFromVisual, typstDropdown);

      if (externalTypstPath) {
        const fileHint = document.createElement("div");
        fileHint.className = "muted-hint";
        fileHint.style.marginBottom = "6px";
        fileHint.textContent = `Plantilla externa activa: ${externalTypstPath} (imágenes e imports resueltos desde ${externalTypstRoot})`;
        docCard.append(advBar, fileHint, typstArea);
      } else {
        docCard.append(advBar, typstArea);
      }
    }

    // Barra de generación de lote (común a Visual y Avanzado, con desplegable de nombre PDF)
    const genRow = document.createElement("div");
    genRow.className = "rule-builder";
    const patternInput = document.createElement("input");
    patternInput.type = "text";
    patternInput.value = visualDoc.outputPattern;
    patternInput.placeholder = bi("Nombre PDF (ej. {{Nombre}}.pdf)", "PDF filename (e.g. {{Name}}.pdf)");
    patternInput.addEventListener("input", () => { visualDoc.outputPattern = patternInput.value; });

    const patternDrop = createFieldDropdown(patternInput, (col) => `{{${col}}}`, bi("+ Campo nombre…", "+ Name field…"));

    const outDirInput = document.createElement("input");
    outDirInput.type = "text";
    outDirInput.value = visualDoc.outputDir;
    outDirInput.placeholder = bi("Carpeta donde guardar los PDFs", "Output folder for generated PDFs");
    outDirInput.addEventListener("input", () => { visualDoc.outputDir = outDirInput.value; });

    const btnOutDir = document.createElement("button");
    btnOutDir.type = "button";
    btnOutDir.textContent = bi("Carpeta…", "Folder…");
    btnOutDir.addEventListener("click", () => pickDir(outDirInput, (val) => { visualDoc.outputDir = val; }));

    const btnGenerate = document.createElement("button");
    btnGenerate.type = "button";
    btnGenerate.className = "btn-primary";
    btnGenerate.textContent = bi("Generar lote PDFs", "Generate PDF batch");
    btnGenerate.addEventListener("click", async () => {
      if (!inv) return;
      if (!visualDoc.outputDir.trim()) {
        window.dbvApp?.showToast("Selecciona primero una carpeta de salida.", "error");
        return;
      }
      try {
        const res = await inv("typst_compile_batch", {
          templateSource: getTypstSource(),
          outputPattern: visualDoc.outputPattern.trim() || "{{Nombre}}.pdf",
          outputDir: visualDoc.outputDir.trim(),
          customPath: null,
          templateRoot: editorMode === "typst" && externalTypstRoot ? externalTypstRoot : null,
        });
        const ok = res.filter((r) => r.ok).length;
        window.dbvApp?.showToast(`Generados ${ok}/${res.length} PDFs y vinculados como adjuntos.`);
        window.dbvMailView?.addPatternRule(visualDoc.outputPattern.trim() || "{{Nombre}}.pdf", visualDoc.outputDir.trim());
      } catch (err) {
        window.dbvApp?.showToast(String(err), "error");
      }
    });
    genRow.append(patternInput, patternDrop, outDirInput, btnOutDir, btnGenerate);
    if (editorMode !== "docx") {
      docCard.append(genRow);
    }

    // ─── Herramientas PDF opcionales en acordeón limpio ───────────────
    const pdfToolsDetails = document.createElement("details");
    pdfToolsDetails.className = "sub-card";
    const pdfSummary = document.createElement("summary");
    pdfSummary.className = "details-summary";
    pdfSummary.textContent = bi(
      "Herramientas PDF opcionales: Dividir PDF multipágina, Cifrado AES-256 y Firma en 2 fases (AutoFirma)",
      "Optional PDF tools: Split multi-page PDF, AES-256 Encryption, and 2-phase Signing (AutoFirma)"
    );
    pdfToolsDetails.append(pdfSummary);

    // 1) Dividir PDF
    const splitRow = document.createElement("div");
    splitRow.className = "rule-builder";
    const masterPdf = document.createElement("input");
    masterPdf.type = "text";
    masterPdf.placeholder = bi("PDF multipágina maestro…", "Master multi-page PDF…");
    const btnMaster = document.createElement("button");
    btnMaster.type = "button";
    btnMaster.textContent = "PDF…";
    btnMaster.addEventListener("click", () => pickPdf(masterPdf));
    const pagesIn = document.createElement("input");
    pagesIn.type = "number";
    pagesIn.min = "1";
    pagesIn.value = "1";
    pagesIn.style.width = "74px";
    pagesIn.title = bi("Páginas por destinatario", "Pages per recipient");
    const splitDir = document.createElement("input");
    splitDir.type = "text";
    splitDir.placeholder = bi("Carpeta salida división…", "Split output folder…");
    const btnSplitDir = document.createElement("button");
    btnSplitDir.type = "button";
    btnSplitDir.textContent = bi("Carpeta…", "Folder…");
    btnSplitDir.addEventListener("click", () => pickDir(splitDir));
    const btnSplit = document.createElement("button");
    btnSplit.type = "button";
    btnSplit.textContent = bi("Dividir PDF", "Split PDF");
    btnSplit.addEventListener("click", async () => {
      if (!inv) return;
      try {
        const files = await inv("split_pdf_batch", {
          inputPdf: masterPdf.value.trim(),
          pagesPerDoc: Number(pagesIn.value) || 1,
          outputDir: splitDir.value.trim(),
          namePattern: visualDoc.outputPattern.trim() || "{{Nombre}}.pdf",
        });
        window.dbvConsole?.log("ok", `PDF dividido en ${files.length} archivos.`);
        window.dbvApp?.showToast(`Generados ${files.length} PDFs individuales.`);
      } catch (err) {
        window.dbvApp?.showToast(String(err), "error");
      }
    });
    splitRow.append(masterPdf, btnMaster, pagesIn, splitDir, btnSplitDir, btnSplit);

    // 2) Cifrado AES-256 con desplegable real de columna de contraseña
    const encRow = document.createElement("div");
    encRow.className = "rule-builder";
    const encInDir = document.createElement("input");
    encInDir.type = "text";
    encInDir.placeholder = bi("Carpeta PDFs a cifrar…", "Folder of PDFs to encrypt…");
    const encOutDir = document.createElement("input");
    encOutDir.type = "text";
    encOutDir.placeholder = bi("Carpeta salida cifrados…", "Encrypted output folder…");
    const encPwd = document.createElement("input");
    encPwd.type = "password";
    encPwd.placeholder = bi("Contraseña común (o elige columna →)", "Common password (or pick column →)");

    const encColSelect = document.createElement("select");
    const optCommon = document.createElement("option");
    optCommon.value = "";
    optCommon.textContent = bi("Usar contraseña común", "Use common password");
    encColSelect.append(optCommon);
    for (const h of headers) {
      const opt = document.createElement("option");
      opt.value = h;
      opt.textContent = bi(`Contraseña desde columna: ${h}`, `Password from column: ${h}`);
      encColSelect.append(opt);
    }

    const btnEnc = document.createElement("button");
    btnEnc.type = "button";
    btnEnc.textContent = bi("Cifrar AES-256", "Encrypt AES-256");
    btnEnc.addEventListener("click", async () => {
      if (!inv) return;
      try {
        const res = await inv("encrypt_pdf_batch", {
          inputDir: encInDir.value.trim(),
          outputDir: encOutDir.value.trim(),
          filePattern: visualDoc.outputPattern.trim() || "{{Nombre}}.pdf",
          commonPassword: encPwd.value || null,
          passwordColumn: encColSelect.value || null,
          allowPrint: true,
          allowCopy: false,
          allowModify: false,
          forceIfSigned: false,
        });
        const ok = res.filter((r) => r.ok).length;
        window.dbvConsole?.log("ok", `Cifrado AES-256: ${ok}/${res.length} PDFs cifrados.`);
        window.dbvApp?.showToast(`Cifrado completado: ${ok}/${res.length}.`);
      } catch (err) {
        window.dbvApp?.showToast(String(err), "error");
      }
    });
    encRow.append(encInDir, encOutDir, encPwd, encColSelect, btnEnc);

    // 3) AutoFirma Fase 2
    const afRow = document.createElement("div");
    afRow.className = "rule-builder";
    const afDir = document.createElement("input");
    afDir.type = "text";
    afDir.placeholder = bi("AutoFirma Fase 2: carpeta de PDFs firmados…", "AutoFirma Phase 2: folder of signed PDFs…");
    const btnAfPick = document.createElement("button");
    btnAfPick.type = "button";
    btnAfPick.textContent = bi("Carpeta…", "Folder…");
    btnAfPick.addEventListener("click", () => pickDir(afDir));
    const afSuffix = document.createElement("input");
    afSuffix.type = "text";
    afSuffix.value = "_signed.pdf";
    afSuffix.style.width = "120px";
    const btnAfScan = document.createElement("button");
    btnAfScan.type = "button";
    btnAfScan.textContent = bi("Detectar firmados Fase 2", "Detect signed PDFs (Phase 2)");
    btnAfScan.addEventListener("click", async () => {
      if (!inv) return;
      try {
        const stem = (visualDoc.outputPattern.trim() || "{{Nombre}}").replace(/\.pdf$/i, "");
        const matches = await inv("scan_signed_pdfs", {
          signedDir: afDir.value.trim(),
          suffix: afSuffix.value.trim(),
          stemPattern: stem,
        });
        const found = matches.filter((m) => m.foundPath).length;
        const signed = matches.filter((m) => m.hasSignature).length;
        window.dbvConsole?.log("ok", `AutoFirma Fase 2: ${found}/${matches.length} encontrados (${signed} con /Sig).`);
        window.dbvApp?.showToast(`Firmados detectados: ${found}/${matches.length} (${signed} con /Sig).`);
        window.dbvMailView?.addPatternRule(`${stem}${afSuffix.value.trim()}`, afDir.value.trim());
      } catch (err) {
        window.dbvApp?.showToast(String(err), "error");
      }
    });
    afRow.append(afDir, btnAfPick, afSuffix, btnAfScan);

    pdfToolsDetails.append(splitRow, encRow, afRow);
    rootEl.append(skipBanner, docCard, pdfToolsDetails);
  }

  async function init() {
    rootEl = document.querySelector("#docs-view-root");
    if (!rootEl) return;
    const inv = invoke();
    if (inv) {
      try {
        starterList = await inv("typst_starter_templates");
      } catch (_) {
        starterList = [];
      }
    }
    document.addEventListener("dbv-lang-changed", () => render());
    render();
    refreshTypstStatus();
  }

  window.dbvDocsView = { init, setHeaders, getTypstSource, setTypstSource, getMode };
})();
