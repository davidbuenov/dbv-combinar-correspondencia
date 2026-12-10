// =============================================================================
// dbv-combinar-correspondencia — Paso 2: Documentos Visual (Typst por debajo), PDF y AutoFirma
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-04, REQ-05, REQ-06, REQ-07, REQ-14, REQ-15, REQ-16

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
  let svgPreviewPages = [];
  let svgBlobUrls = [];
  let svgPreviewError = "";
  let svgPreviewLoading = false;
  let svgPreviewReqId = 0;
  let svgZoom = 100; // porcentaje 50..250 solo para la vista previa SVG
  let previewRowOffset = 0;

  function getSelectedRowCount() {
    const ds = window.dbvDataView?.getDataset?.();
    if (!ds || !Array.isArray(ds.rows)) return 0;
    const sel = ds.rows.filter((r) => r.selected).length;
    return sel > 0 ? sel : ds.rows.length;
  }

  function setSvgZoom(nextZoom, containerEl) {
    svgZoom = Math.max(50, Math.min(250, Math.round(nextZoom)));
    const scope = containerEl || document;
    scope.querySelectorAll(".typst-svg-page").forEach((page) => {
      page.style.width = `${svgZoom}%`;
    });
    scope.querySelectorAll(".typst-zoom-label").forEach((lbl) => {
      lbl.textContent = `${svgZoom}%`;
    });
  }

  function attachWheelZoom(el) {
    el.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        const delta = event.deltaY < 0 ? 15 : -15;
        setSvgZoom(svgZoom + delta);
      },
      { passive: false }
    );
  }

  function buildSvgPagesInto(targetEl) {
    svgPreviewPages.forEach((svgMarkup, idx) => {
      const frame = document.createElement("div");
      frame.className = "typst-svg-page";
      frame.style.width = `${svgZoom}%`;
      frame.title = bi(`Página ${idx + 1} (Ctrl+rueda para zoom)`, `Page ${idx + 1} (Ctrl+wheel to zoom)`);
      const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      svgBlobUrls.push(blobUrl);
      const img = document.createElement("img");
      img.src = blobUrl;
      img.alt = bi(`Vista previa página ${idx + 1}`, `Preview page ${idx + 1}`);
      img.className = "typst-svg-img";
      frame.append(img);
      targetEl.append(frame);
    });
  }

  function clearSvgBlobUrls() {
    for (const url of svgBlobUrls) {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }
    svgBlobUrls = [];
  }
  let activePdfToolTab = "split"; // 'split' | 'encrypt' | 'autofirma'
  let pdfToolsExpanded = false;
  let lastGenSummary = null; // { tone: 'info'|'ok'|'warn'|'error', text: string, folder?: string, file?: string }
  let isGenerating = false;

  // Estado persistente de las 3 herramientas PDF para que no se pierda al cambiar de pestaña
  let pdfToolState = {
    masterPdf: "",
    pagesPerDoc: 1,
    splitDir: "",
    splitPattern: "{{Nombre}}.pdf",
    encInDir: "",
    encOutDir: "",
    encPattern: "{{Nombre}}.pdf",
    encPwd: "",
    encCol: "",
    afDir: "",
    afSuffix: "_signed.pdf",
    afStem: "{{Nombre}}",
  };

  function syncSharedFolderToTools(dir, pattern) {
    if (dir) {
      if (!pdfToolState.encInDir) pdfToolState.encInDir = dir;
      if (!pdfToolState.afDir) pdfToolState.afDir = dir;
    }
    if (pattern) {
      pdfToolState.splitPattern = pattern;
      pdfToolState.encPattern = pattern;
      pdfToolState.afStem = pattern.replace(/\.pdf$/i, "");
    }
  }

  function summarizePageAnomalies(items) {
    const counts = items.filter((r) => r.ok && Number.isInteger(r.pageCount)).map((r) => r.pageCount);
    if (counts.length < 2) return "";
    const freq = new Map();
    for (const p of counts) freq.set(p, (freq.get(p) || 0) + 1);
    let mode = counts[0];
    let best = 0;
    for (const [p, c] of freq.entries()) {
      if (c > best || (c === best && p < mode)) {
        best = c;
        mode = p;
      }
    }
    const diff = items.filter((r) => r.ok && Number.isInteger(r.pageCount) && r.pageCount !== mode);
    if (!diff.length) return "";
    return bi(
      ` · ⚠ ${diff.length} PDF(s) difieren de ${mode} pág. (revisa en Paso 4)`,
      ` · ⚠ ${diff.length} PDF(s) differ from ${mode} page(s) (check Step 4)`
    );
  }

  async function openInOs(path) {
    const inv = invoke();
    if (!inv || !path) return;
    try {
      await inv("open_path_in_os", { path });
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  const DBV_TYPST_EDITOR_URL = "https://github.com/davidbuenov/dbv-typst-editor/releases";

  /**
   * Clasifica errores técnicos de compilación/vista previa en avisos calmados y accionables (@spec REQ-15, REQ-16).
   * @param {unknown} rawError
   * @param {string[]} [availableHeaders]
   */
  function classifyTemplateError(rawError, availableHeaders = headers) {
    const raw = String(rawError || "").trim();
    const cols = Array.isArray(availableHeaders) ? availableHeaders.filter(Boolean) : [];
    const colsPreview = cols.length
      ? cols.slice(0, 8).map((c) => `{{${c}}}`).join(", ") + (cols.length > 8 ? "…" : "")
      : "";

    let result = {
      kind: "unknown",
      tone: "warn",
      title: bi(
        "No se pudo generar la vista previa con la plantilla actual",
        "Could not generate the preview with the current template"
      ),
      detail: bi(
        "Revisa el detalle del error para localizar el problema en la plantilla.",
        "Review the error details below to locate the issue in the template."
      ),
      hint: "",
      raw,
    };

    const missingMatch =
      raw.match(/Missing column in data:\s*([^"\r\n]+)/i) ||
      raw.match(/dictionary does not contain key\s+"([^"]+)"/i) ||
      raw.match(/columna\s+[«"']([^»"']+)[»"']\s+no existe/i);

    if (missingMatch) {
      const colName = missingMatch[1].trim();
      result = {
        kind: "missing-column",
        tone: "info",
        title: bi(
          `El campo {{${colName}}} no está en el archivo de datos`,
          `The field {{${colName}}} is not in the opened data file`
        ),
        detail: bi(
          `La plantilla usa «${colName}», pero el Excel/CSV abierto no tiene ninguna columna con ese nombre.`,
          `The template uses "${colName}", but the opened Excel/CSV has no column with that name.`
        ),
        hint: colsPreview
          ? bi(
              `Puedes sustituirlo en la plantilla por alguna de tus columnas disponibles: ${colsPreview}`,
              `You can replace it in the template with one of your available columns: ${colsPreview}`
            )
          : bi(
              "Revisa los nombres de columna en el Paso 1 o ajusta el nombre del campo en la plantilla.",
              "Check the column names in Step 1 or adjust the field name in the template."
            ),
        raw,
      };
    } else if (/no hay datos|sin filas|no data|no rows|dataset vacío/i.test(raw)) {
      result = {
        kind: "no-data",
        tone: "info",
        title: bi(
          "Aún no hay datos cargados para previsualizar",
          "No data loaded yet for preview"
        ),
        detail: bi(
          "Carga un archivo Excel o CSV en el Paso 1 para ver cómo queda tu documento con datos reales.",
          "Load an Excel or CSV file in Step 1 to see how your document looks with real data."
        ),
        hint: "",
        raw,
      };
    } else if (/no se encontró.*typst|typst.*not found|program not found|executable.*typst/i.test(raw)) {
      result = {
        kind: "typst-missing",
        tone: "info",
        title: bi(
          "Typst no está disponible en este equipo",
          "Typst is not available on this computer"
        ),
        detail: bi(
          "Para previsualizar y compilar PDFs desde plantillas Typst necesitas tener Typst instalado o configurado.",
          "To preview and compile PDFs from Typst templates, Typst needs to be installed or configured."
        ),
        hint: bi(
          "Comprueba el indicador de Typst en la parte superior o utiliza una plantilla Word (.docx).",
          "Check the Typst indicator above or use a Word (.docx) template."
        ),
        raw,
      };
    } else if (/file not found|no such file|el sistema no puede encontrar el archivo/i.test(raw)) {
      const fileMatch = raw.match(/file not found\s*\(searched at\s+([^)]+)\)/i);
      const missingFile = fileMatch ? fileMatch[1].trim() : "";
      result = {
        kind: "file-not-found",
        tone: "warn",
        title: bi(
          "Falta un archivo referenciado por la plantilla",
          "A file referenced by the template was not found"
        ),
        detail: missingFile
          ? bi(
              `La plantilla intenta cargar «${missingFile}», pero no se ha encontrado en esa ruta.`,
              `The template tries to load "${missingFile}", but it could not be found at that path.`
            )
          : bi(
              "La plantilla hace referencia a una imagen o módulo auxiliar que no está en la carpeta de la plantilla.",
              "The template references an image or helper module that is not in the template folder."
            ),
        hint: bi(
          "Comprueba que las imágenes y archivos auxiliares estén en la misma carpeta que el .typ principal.",
          "Make sure images and helper files are in the same folder as the main .typ file."
        ),
        raw,
      };
    }

    return result;
  }

  function buildFriendlyErrorBox(rawError) {
    const info = classifyTemplateError(rawError);
    const box = document.createElement("div");
    box.className = `template-notice template-notice--${info.tone}`;
    box.dataset.errorKind = info.kind;

    const title = document.createElement("div");
    title.className = "template-notice-title";
    title.textContent = info.title;
    box.append(title);

    const detail = document.createElement("p");
    detail.className = "template-notice-detail";
    detail.textContent = info.detail;
    box.append(detail);

    if (info.hint) {
      const hint = document.createElement("p");
      hint.className = "template-notice-hint";
      hint.textContent = info.hint;
      box.append(hint);
    }

    if (info.raw) {
      const tech = document.createElement("details");
      tech.className = "template-notice-raw";
      tech.open = info.kind === "unknown";
      const sum = document.createElement("summary");
      sum.textContent = bi("Ver detalle técnico", "Show technical details");
      const pre = document.createElement("pre");
      pre.textContent = info.raw;
      tech.append(sum, pre);
      box.append(tech);
    }

    return box;
  }

  async function refreshSvgPreview() {
    const inv = invoke();
    if (!inv || editorMode === "docx") return;
    const source = getTypstSource();
    if (!source || !source.trim()) return;
    const totalRows = getSelectedRowCount();
    if (totalRows > 0 && previewRowOffset >= totalRows) {
      previewRowOffset = totalRows - 1;
    }
    const reqId = ++svgPreviewReqId;
    svgPreviewLoading = true;
    svgPreviewError = "";
    render();
    try {
      const pages = await inv("typst_preview_svg", {
        templateSource: source,
        customPath: null,
        templateRoot: editorMode === "typst" && externalTypstRoot ? externalTypstRoot : null,
        rowOffset: previewRowOffset,
      });
      if (reqId !== svgPreviewReqId) return;
      svgPreviewPages = pages;
      await inv("sync_typst_preview_window", {
        pages: svgPreviewPages,
        rowOffset: previewRowOffset,
        totalRows: getSelectedRowCount(),
      }).catch(() => {});
    } catch (err) {
      if (reqId !== svgPreviewReqId) return;
      svgPreviewPages = [];
      svgPreviewError = String(err);
    } finally {
      if (reqId === svgPreviewReqId) {
        svgPreviewLoading = false;
        render();
      }
    }
  }

  function onStepEnter() {
    if (editorMode !== "docx" && !svgPreviewLoading) {
      refreshSvgPreview();
    }
  }

  async function reloadExternalTypst(silent = false) {
    const inv = invoke();
    if (!inv || !externalTypstPath) return;
    try {
      const loaded = await inv("typst_load_file", { path: externalTypstPath });
      if (loaded.content !== advancedTypstSource) {
        advancedTypstSource = loaded.content;
        externalTypstRoot = loaded.rootDir || externalTypstRoot;
        if (!silent) {
          window.dbvApp?.showToast(bi("Plantilla .typ recargada desde disco.", ".typ template reloaded from disk."));
        }
        window.dbvConsole?.log("info", `Plantilla .typ recargada desde disco: ${externalTypstPath}`);
        render();
        await refreshSvgPreview();
      } else if (!silent) {
        window.dbvApp?.showToast(bi("La plantilla .typ ya está al día.", ".typ template is already up to date."));
      }
    } catch (err) {
      if (!silent) window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function editInDbvTypstEditor() {
    const inv = invoke();
    if (!inv) return;
    let targetPath = externalTypstPath;
    const currentSource = advancedTypstSource || buildTypstFromVisual();
    if (!targetPath) {
      // Sin diálogo "Guardar como": crea un borrador automático en el espacio de trabajo de la app
      try {
        const ws = await inv("app_workspace");
        const sep = ws.includes("\\") ? "\\" : "/";
        targetPath = `${ws}${sep}plantilla-borrador.typ`;
        externalTypstPath = targetPath;
        externalTypstRoot = ws;
      } catch (err) {
        window.dbvApp?.showToast(String(err), "error");
        return;
      }
    }
    try {
      const res = await inv("open_in_typst_editor", { path: targetPath, source: currentSource });
      if (res?.content) {
        advancedTypstSource = res.content;
        render();
      }
      if (res?.launched) {
        window.dbvApp?.showToast(
          bi(
            "Abierto en DBV Typst Editor (con dbv.typ y datos de la fila #1). Al guardar y volver aquí se recarga solo.",
            "Opened in DBV Typst Editor (with dbv.typ & row #1 sample data). Save and switch back here to auto-reload."
          )
        );
      } else {
        const choice = await window.dbvApp?.confirmDialog?.({
          title: bi("DBV Typst Editor no detectado", "DBV Typst Editor not detected"),
          text: bi(
            "DBV Typst Editor no está instalado en este equipo. Es gratuito y open-source: te permite diseñar diplomas y cartas Typst con vista previa instantánea y autocompletado. ¿Quieres abrir su página de descarga?",
            "DBV Typst Editor is not installed on this computer. It is free and open-source, offering live Typst preview and autocomplete. Would you like to open its download page?"
          ),
          choices: [
            { key: "cancel", label: bi("Ahora no", "Not now"), tone: "secondary" },
            { key: "download", label: bi("Descargar DBV Typst Editor", "Download DBV Typst Editor"), tone: "primary" },
          ],
        });
        if (choice === "download") {
          await openInOs(DBV_TYPST_EDITOR_URL);
        }
      }
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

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

  /** Genera código Typst (.typ) limpio a partir del formulario visual; `row` y `campo(k)` se inyectan en Rust (@spec REQ-04, REQ-15). */
  function buildTypstFromVisual() {
    const flipped = visualDoc.orientation === "landscape" ? ", flipped: true" : "";
    const titleTyp = visualTextToTypst(visualDoc.title);
    const subTyp = visualTextToTypst(visualDoc.subtitle);
    const bodyTyp = visualTextToTypst(visualDoc.body);
    const sigTyp = visualTextToTypst(visualDoc.signature);

    if (visualDoc.preset === "certificado") {
      return `#set page(paper: "a4", flipped: true, margin: 2.4cm)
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

    return `#set page(paper: "a4"${flipped}, margin: 2.2cm)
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
      refreshSvgPreview();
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
      refreshSvgPreview();
    });
    modeTabs.append(btnVisual, btnDocx, btnAdv);

    const statusBadge = document.createElement("span");
    statusBadge.id = "typst-status-badge";
    statusBadge.className = typstStatusInfo.available ? "pill-ok" : "stats-pill";
    statusBadge.textContent = typstStatusInfo.message;

    headerRow.append(titleEl, modeTabs, statusBadge);
    docCard.append(headerRow);

    function buildSvgPreviewPane() {
      const previewCol = document.createElement("div");
      previewCol.className = "typst-svg-preview";
      const previewHead = document.createElement("div");
      previewHead.className = "typst-svg-preview-head";
      const totalRows = getSelectedRowCount();
      if (totalRows > 0 && previewRowOffset >= totalRows) previewRowOffset = totalRows - 1;
      const previewTitle = document.createElement("strong");
      previewTitle.textContent = bi("Vista previa", "Preview");

      const rowNav = document.createElement("div");
      rowNav.className = "typst-row-nav";
      const btnPrevRow = document.createElement("button");
      btnPrevRow.type = "button";
      btnPrevRow.textContent = "◀";
      btnPrevRow.disabled = totalRows <= 1 || previewRowOffset <= 0 || svgPreviewLoading;
      btnPrevRow.title = bi("Documento anterior", "Previous document");
      btnPrevRow.addEventListener("click", () => {
        if (previewRowOffset > 0) {
          previewRowOffset -= 1;
          refreshSvgPreview();
        }
      });
      const rowCounter = document.createElement("span");
      rowCounter.className = "stats-pill";
      rowCounter.textContent = totalRows > 0 ? `#${previewRowOffset + 1}/${totalRows}` : "#1";
      const btnNextRow = document.createElement("button");
      btnNextRow.type = "button";
      btnNextRow.textContent = "▶";
      btnNextRow.disabled = totalRows <= 1 || previewRowOffset >= totalRows - 1 || svgPreviewLoading;
      btnNextRow.title = bi("Documento siguiente", "Next document");
      btnNextRow.addEventListener("click", () => {
        if (previewRowOffset < totalRows - 1) {
          previewRowOffset += 1;
          refreshSvgPreview();
        }
      });
      rowNav.append(btnPrevRow, rowCounter, btnNextRow);

      const pageCountPill = document.createElement("span");
      pageCountPill.className = svgPreviewPages.length > 1 ? "pill-warn" : "stats-pill";
      pageCountPill.textContent = svgPreviewPages.length
        ? bi(`${svgPreviewPages.length} pág.`, `${svgPreviewPages.length} pg.`)
        : bi("Sin renderizar", "Not rendered");

      const zoomControls = document.createElement("div");
      zoomControls.className = "typst-zoom-controls";
      const btnZoomOut = document.createElement("button");
      btnZoomOut.type = "button";
      btnZoomOut.textContent = "−";
      btnZoomOut.title = bi("Alejar vista previa", "Zoom out preview");
      btnZoomOut.addEventListener("click", () => setSvgZoom(svgZoom - 15));
      const btnZoomReset = document.createElement("button");
      btnZoomReset.type = "button";
      btnZoomReset.className = "typst-zoom-label";
      btnZoomReset.textContent = `${svgZoom}%`;
      btnZoomReset.title = bi("Restablecer zoom al 100%", "Reset zoom to 100%");
      btnZoomReset.addEventListener("click", () => setSvgZoom(100));
      const btnZoomIn = document.createElement("button");
      btnZoomIn.type = "button";
      btnZoomIn.textContent = "+";
      btnZoomIn.title = bi("Acercar vista previa", "Zoom in preview");
      btnZoomIn.addEventListener("click", () => setSvgZoom(svgZoom + 15));

      const btnExpand = document.createElement("button");
      btnExpand.type = "button";
      btnExpand.disabled = svgPreviewPages.length === 0;
      btnExpand.textContent = "⧉";
      btnExpand.title = bi(
        "Desacoplar vista previa en ventana independiente (puedes moverla a otro monitor)",
        "Detach preview into a separate window (moveable to another monitor)"
      );
      btnExpand.addEventListener("click", async () => {
        if (!inv) return;
        try {
          await inv("open_typst_preview_window", {
            pages: svgPreviewPages,
            rowOffset: previewRowOffset,
            totalRows: getSelectedRowCount(),
          });
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });

      const btnRenderSvg = document.createElement("button");
      btnRenderSvg.type = "button";
      btnRenderSvg.disabled = svgPreviewLoading;
      btnRenderSvg.textContent = svgPreviewLoading
        ? bi("Compilando…", "Compiling…")
        : bi("👁 Actualizar", "👁 Refresh");
      btnRenderSvg.addEventListener("click", refreshSvgPreview);

      zoomControls.append(btnZoomOut, btnZoomReset, btnZoomIn, btnExpand, btnRenderSvg);
      previewHead.append(previewTitle, rowNav, pageCountPill, zoomControls);

      const previewBody = document.createElement("div");
      previewBody.className = "typst-svg-preview-body";
      attachWheelZoom(previewBody);
      clearSvgBlobUrls();
      if (svgPreviewError) {
        previewBody.append(buildFriendlyErrorBox(svgPreviewError));
      } else if (svgPreviewPages.length) {
        buildSvgPagesInto(previewBody);
      } else {
        const emptyHint = document.createElement("div");
        emptyHint.className = "muted-hint";
        emptyHint.textContent = bi(
          "Pulsa «👁 Actualizar» para renderizar la fila #1 aquí mismo (Ctrl+rueda para zoom, ⧉ para sacar a ventana aparte).",
          "Click «👁 Refresh» to render row #1 here (Ctrl+wheel to zoom, ⧉ to detach into a separate window)."
        );
        previewBody.append(emptyHint);
      }
      previewCol.append(previewHead, previewBody);
      return previewCol;
    }

    if (editorMode === "visual") {
      const visualSplit = document.createElement("div");
      visualSplit.className = "typst-split-pane";
      const visualCol = document.createElement("div");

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
      visualCol.append(presetRow);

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
      visualCol.append(metaGrid);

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

      const bodyDropdown = createFieldDropdown(bodyArea, (col) => `{{${col}}}`, bi("+ Campo Excel…", "+ Excel field…"));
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
      visualCol.append(bodyGroup);

      // Firma
      const sigGroup = document.createElement("label");
      sigGroup.className = "form-group";
      sigGroup.textContent = bi("Firma / Pie del documento", "Signature / Footer");
      const sigInput = document.createElement("input");
      sigInput.type = "text";
      sigInput.value = visualDoc.signature;
      sigInput.addEventListener("input", () => { visualDoc.signature = sigInput.value; });
      sigGroup.append(sigInput);
      visualCol.append(sigGroup);

      visualSplit.append(visualCol, buildSvgPreviewPane());
      docCard.append(visualSplit);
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
      const patDrop = createFieldDropdown(patIn, (col) => `{{${col}}}`, bi("+ Campo Excel…", "+ Excel field…"));
      const outIn = document.createElement("input");
      outIn.type = "text";
      outIn.value = docxState.outputDir;
      outIn.placeholder = bi("Carpeta donde guardar los diplomas…", "Output folder for generated documents…");
      outIn.addEventListener("input", () => { docxState.outputDir = outIn.value; });
      const btnDir = document.createElement("button");
      btnDir.type = "button";
      btnDir.textContent = bi("Carpeta…", "Folder…");
      btnDir.addEventListener("click", () => pickDir(outIn, (v) => { docxState.outputDir = v; }));
      const btnTestDocx = document.createElement("button");
      btnTestDocx.type = "button";
      btnTestDocx.disabled = isGenerating;
      btnTestDocx.textContent = bi("👁 Probar fila #1", "👁 Test row #1");
      btnTestDocx.addEventListener("click", async () => {
        if (!inv) return;
        if (!docxState.templatePath.trim() || !docxState.outputDir.trim()) {
          window.dbvApp?.showToast(bi("Selecciona la plantilla .docx y la carpeta de salida.", "Select the .docx template and output folder."), "error");
          return;
        }
        isGenerating = true;
        lastGenSummary = { tone: "info", text: bi("Generando documento de prueba (fila #1)…", "Generating test document (row #1)…") };
        render();
        try {
          const res = await inv("docx_merge_batch", {
            templateDocx: docxState.templatePath.trim(),
            outputPattern: docxState.outputPattern.trim() || "{{Nombre}}",
            outputDir: docxState.outputDir.trim(),
            exportPdf: docxState.exportPdf,
            onlyFirst: true,
          });
          const first = res[0];
          if (first?.ok) {
            const pTxt = first.pageCount ? ` (${first.pageCount} pág.)` : "";
            lastGenSummary = {
              tone: "ok",
              text: bi(`Prueba fila #1 generada${pTxt}: ${first.outputPath}`, `Row #1 test generated${pTxt}: ${first.outputPath}`),
              folder: docxState.outputDir.trim(),
              file: first.outputPath,
            };
            await openInOs(first.outputPath);
          } else {
            lastGenSummary = { tone: "error", text: first?.error || bi("Error generando fila #1.", "Error generating row #1.") };
          }
        } catch (err) {
          lastGenSummary = { tone: "error", text: String(err) };
          window.dbvApp?.showToast(String(err), "error");
        } finally {
          isGenerating = false;
          render();
        }
      });

      const btnRunDocx = document.createElement("button");
      btnRunDocx.type = "button";
      btnRunDocx.className = "btn-primary";
      btnRunDocx.disabled = isGenerating;
      btnRunDocx.textContent = isGenerating
        ? bi("Generando…", "Generating…")
        : bi("Generar lote Word / PDF", "Generate Word / PDF batch");
      btnRunDocx.addEventListener("click", async () => {
        if (!inv) return;
        if (!docxState.templatePath.trim() || !docxState.outputDir.trim()) {
          window.dbvApp?.showToast(bi("Selecciona la plantilla .docx y la carpeta de salida.", "Select the .docx template and output folder."), "error");
          return;
        }
        isGenerating = true;
        lastGenSummary = { tone: "info", text: bi("Generando lote Word / PDF… (puedes ver el detalle en la consola)", "Generating Word / PDF batch…") };
        render();
        try {
          const res = await inv("docx_merge_batch", {
            templateDocx: docxState.templatePath.trim(),
            outputPattern: docxState.outputPattern.trim() || "{{Nombre}}",
            outputDir: docxState.outputDir.trim(),
            exportPdf: docxState.exportPdf,
            onlyFirst: false,
          });
          const ok = res.filter((r) => r.ok).length;
          const ext = docxState.exportPdf ? ".pdf" : ".docx";
          const stem = (docxState.outputPattern.trim() || "{{Nombre}}").replace(/\.(docx|pdf)$/i, "");
          window.dbvMailView?.addPatternRule(`${stem}${ext}`, docxState.outputDir.trim());
          syncSharedFolderToTools(docxState.outputDir.trim(), `${stem}${ext}`);
          const anomTxt = summarizePageAnomalies(res);
          lastGenSummary = {
            tone: ok < res.length || anomTxt ? "warn" : "ok",
            text: bi(`Word: ${ok}/${res.length} documentos generados y vinculados como adjuntos.${anomTxt}`, `Word: ${ok}/${res.length} documents generated and linked.${anomTxt}`),
            folder: docxState.outputDir.trim(),
          };
          window.dbvApp?.showToast(lastGenSummary.text);
        } catch (err) {
          lastGenSummary = { tone: "error", text: String(err) };
          window.dbvApp?.showToast(String(err), "error");
        } finally {
          isGenerating = false;
          render();
        }
      });
      runRow.append(patIn, patDrop, outIn, btnDir, btnTestDocx, btnRunDocx);
      window.dbvFilenameGuard?.attachFilenameGuard?.(patIn, [btnTestDocx, btnRunDocx]);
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
          refreshSvgPreview();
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

      const btnEditTypstApp = document.createElement("button");
      btnEditTypstApp.type = "button";
      btnEditTypstApp.textContent = bi("✎ Editar en DBV Typst Editor", "✎ Edit in DBV Typst Editor");
      btnEditTypstApp.title = bi(
        "Abre esta plantilla (y su carpeta) en DBV Typst Editor. Al guardar y volver aquí se recarga sola.",
        "Opens this template (and its folder) in DBV Typst Editor. Auto-reloads when you return."
      );
      btnEditTypstApp.addEventListener("click", editInDbvTypstEditor);

      const btnReloadTyp = document.createElement("button");
      btnReloadTyp.type = "button";
      btnReloadTyp.textContent = bi("🔄 Recargar .typ", "🔄 Reload .typ");
      btnReloadTyp.className = externalTypstPath ? "" : "hidden";
      btnReloadTyp.addEventListener("click", () => reloadExternalTypst(false));

      const typstDropdown = createFieldDropdown(typstArea, (col) => `#campo("${col}")`, bi("+ Campo Excel…", "+ Excel field…"));
      const btnTypstHelp = document.createElement("button");
      btnTypstHelp.type = "button";
      btnTypstHelp.className = "btn-help-inline";
      btnTypstHelp.title = bi("Guía de plantillas Typst modulares (style.typ y diplomas)", "Modular Typst templates guide (style.typ & diplomas)");
      btnTypstHelp.textContent = bi("? Guía Typst", "? Typst guide");
      btnTypstHelp.addEventListener("click", () => window.dbvHelpDialog?.open?.("typst"));
      advBar.append(
        btnOpenTyp,
        btnSaveTyp,
        btnEditTypstApp,
        btnReloadTyp,
        starterSelect,
        btnLoadStarter,
        btnSyncFromVisual,
        typstDropdown,
        btnTypstHelp
      );

      const preambleHint = document.createElement("div");
      preambleHint.className = "info-banner-subtle";
      preambleHint.textContent = externalTypstPath
        ? bi(
            `Plantilla externa activa: ${externalTypstPath} — Los #import (ej. "style.typ") e imágenes de "${externalTypstRoot}" se cargan automáticamente. #campo("Columna") se inyecta en modo estricto si la plantilla no lo define.`,
            `External template active: ${externalTypstPath} — #import (e.g. "style.typ") and images inside "${externalTypstRoot}" are resolved automatically. #campo("Column") is injected in strict mode unless defined.`
          )
        : bi(
            `No necesitas declarar sys.inputs ni #let campo: se inyectan automáticamente en modo estricto (falla si falta una columna en Excel). Para diplomas con style.typ e imágenes, pulsa «Abrir plantilla .typ…».`,
            `No need to declare sys.inputs or #let campo: they are injected automatically in strict mode (fails if an Excel column is missing). For diplomas with style.typ & images, click «Open .typ template…».`
          );

      // Panel dividido: código Typst a la izquierda + previsualizador SVG rápido de fila #1 a la derecha (@spec REQ-15)
      const splitPane = document.createElement("div");
      splitPane.className = "typst-split-pane";
      splitPane.append(typstArea, buildSvgPreviewPane());
      docCard.append(advBar, preambleHint, splitPane);
    }

    // Barra de generación de lote (común a Visual y Avanzado, con prueba fila #1)
    const genRow = document.createElement("div");
    genRow.className = "rule-builder";
    const patternInput = document.createElement("input");
    patternInput.type = "text";
    patternInput.value = visualDoc.outputPattern;
    patternInput.placeholder = bi("Nombre PDF (ej. {{Nombre}}.pdf)", "PDF filename (e.g. {{Name}}.pdf)");
    patternInput.addEventListener("input", () => { visualDoc.outputPattern = patternInput.value; });

    const patternDrop = createFieldDropdown(patternInput, (col) => `{{${col}}}`, bi("+ Campo Excel…", "+ Excel field…"));

    const outDirInput = document.createElement("input");
    outDirInput.type = "text";
    outDirInput.value = visualDoc.outputDir;
    outDirInput.placeholder = bi("Carpeta donde guardar los PDFs", "Output folder for generated PDFs");
    outDirInput.addEventListener("input", () => { visualDoc.outputDir = outDirInput.value; });

    const btnOutDir = document.createElement("button");
    btnOutDir.type = "button";
    btnOutDir.textContent = bi("Carpeta…", "Folder…");
    btnOutDir.addEventListener("click", () => pickDir(outDirInput, (val) => { visualDoc.outputDir = val; }));

    const btnTestFirst = document.createElement("button");
    btnTestFirst.type = "button";
    btnTestFirst.disabled = isGenerating;
    btnTestFirst.textContent = bi("👁 Probar fila #1", "👁 Test row #1");
    btnTestFirst.addEventListener("click", async () => {
      if (!inv) return;
      if (!visualDoc.outputDir.trim()) {
        window.dbvApp?.showToast(bi("Selecciona primero una carpeta de salida.", "Select an output folder first."), "error");
        return;
      }
      isGenerating = true;
      lastGenSummary = { tone: "info", text: bi("Compilando PDF de prueba (fila #1)…", "Compiling test PDF (row #1)…") };
      render();
      try {
        const res = await inv("typst_compile_batch", {
          templateSource: getTypstSource(),
          outputPattern: visualDoc.outputPattern.trim() || "{{Nombre}}.pdf",
          outputDir: visualDoc.outputDir.trim(),
          customPath: null,
          templateRoot: editorMode === "typst" && externalTypstRoot ? externalTypstRoot : null,
          onlyFirst: true,
        });
        const first = res[0];
        if (first?.ok) {
          const pTxt = first.pageCount ? ` (${first.pageCount} pág.)` : "";
          lastGenSummary = {
            tone: "ok",
            text: bi(`Prueba fila #1 lista${pTxt}: ${first.outputPath}`, `Row #1 test ready${pTxt}: ${first.outputPath}`),
            folder: visualDoc.outputDir.trim(),
            file: first.outputPath,
          };
          await openInOs(first.outputPath);
        } else {
          const info = classifyTemplateError(first?.error || bi("Error compilando fila #1.", "Error compiling row #1."));
          const friendlyText = info.hint ? `${info.title}. ${info.hint}` : `${info.title}. ${info.detail}`;
          lastGenSummary = { tone: info.kind === "unknown" ? "error" : "warn", text: friendlyText };
          window.dbvApp?.showToast(info.title, info.kind === "unknown" ? "error" : "info");
        }
      } catch (err) {
        const info = classifyTemplateError(err);
        const friendlyText = info.hint ? `${info.title}. ${info.hint}` : `${info.title}. ${info.detail}`;
        lastGenSummary = { tone: info.kind === "unknown" ? "error" : "warn", text: friendlyText };
        window.dbvApp?.showToast(info.title, info.kind === "unknown" ? "error" : "info");
      } finally {
        isGenerating = false;
        render();
      }
    });

    const btnGenerate = document.createElement("button");
    btnGenerate.type = "button";
    btnGenerate.className = "btn-primary";
    btnGenerate.disabled = isGenerating;
    btnGenerate.textContent = isGenerating
      ? bi("Generando…", "Generating…")
      : bi("Generar lote PDFs", "Generate PDF batch");
    btnGenerate.addEventListener("click", async () => {
      if (!inv) return;
      if (!visualDoc.outputDir.trim()) {
        window.dbvApp?.showToast(bi("Selecciona primero una carpeta de salida.", "Select an output folder first."), "error");
        return;
      }
      isGenerating = true;
      lastGenSummary = { tone: "info", text: bi("Generando lote de PDFs con Typst…", "Generating PDF batch with Typst…") };
      render();
      try {
        const pat = visualDoc.outputPattern.trim() || "{{Nombre}}.pdf";
        const res = await inv("typst_compile_batch", {
          templateSource: getTypstSource(),
          outputPattern: pat,
          outputDir: visualDoc.outputDir.trim(),
          customPath: null,
          templateRoot: editorMode === "typst" && externalTypstRoot ? externalTypstRoot : null,
          onlyFirst: false,
        });
        const ok = res.filter((r) => r.ok).length;
        const anomTxt = summarizePageAnomalies(res);
        window.dbvMailView?.addPatternRule(pat, visualDoc.outputDir.trim());
        syncSharedFolderToTools(visualDoc.outputDir.trim(), pat);
        lastGenSummary = {
          tone: ok < res.length || anomTxt ? "warn" : "ok",
          text: bi(
            `Generados ${ok}/${res.length} PDFs y vinculados al Paso 3.${anomTxt}`,
            `Generated ${ok}/${res.length} PDFs and linked to Step 3.${anomTxt}`
          ),
          folder: visualDoc.outputDir.trim(),
        };
        window.dbvApp?.showToast(lastGenSummary.text);
      } catch (err) {
        const info = classifyTemplateError(err);
        const friendlyText = info.hint ? `${info.title}. ${info.hint}` : `${info.title}. ${info.detail}`;
        lastGenSummary = { tone: info.kind === "unknown" ? "error" : "warn", text: friendlyText };
        window.dbvApp?.showToast(info.title, info.kind === "unknown" ? "error" : "info");
      } finally {
        isGenerating = false;
        render();
      }
    });
    genRow.append(patternInput, patternDrop, outDirInput, btnOutDir, btnTestFirst, btnGenerate);
    window.dbvFilenameGuard?.attachFilenameGuard?.(patternInput, [btnTestFirst, btnGenerate]);
    if (editorMode !== "docx") {
      docCard.append(genRow);
    }

    // Banner inline de progreso / resultado de generación (@spec REQ-16)
    if (lastGenSummary) {
      const statusBox = document.createElement("div");
      statusBox.className = `gen-status-banner gen-status-banner--${lastGenSummary.tone}`;
      const txt = document.createElement("span");
      txt.textContent = lastGenSummary.text;
      statusBox.append(txt);
      const actions = document.createElement("div");
      actions.className = "gen-status-actions";
      if (lastGenSummary.file) {
        const btnOpenFile = document.createElement("button");
        btnOpenFile.type = "button";
        btnOpenFile.textContent = bi("Abrir PDF", "Open PDF");
        btnOpenFile.addEventListener("click", () => openInOs(lastGenSummary.file));
        actions.append(btnOpenFile);
      }
      if (lastGenSummary.folder) {
        const btnOpenDir = document.createElement("button");
        btnOpenDir.type = "button";
        btnOpenDir.textContent = bi("📂 Abrir carpeta", "📂 Open folder");
        btnOpenDir.addEventListener("click", () => openInOs(lastGenSummary.folder));
        actions.append(btnOpenDir);
      }
      if (actions.childElementCount) statusBox.append(actions);
      docCard.append(statusBox);
    }

    // ─── Herramientas PDF opcionales en 3 pestañas guiadas (@spec REQ-16) ─
    const pdfToolsDetails = document.createElement("details");
    pdfToolsDetails.className = "sub-card pdf-tools-card";
    pdfToolsDetails.open = pdfToolsExpanded;
    pdfToolsDetails.addEventListener("toggle", () => {
      pdfToolsExpanded = pdfToolsDetails.open;
    });

    const pdfSummary = document.createElement("summary");
    pdfSummary.className = "details-summary";
    pdfSummary.textContent = bi(
      "Herramientas PDF opcionales: Dividir PDF multipágina, Cifrado AES-256 y Firma en 2 fases (AutoFirma)",
      "Optional PDF tools: Split multi-page PDF, AES-256 Encryption, and 2-phase Signing (AutoFirma)"
    );
    pdfToolsDetails.append(pdfSummary);

    const toolsHeader = document.createElement("div");
    toolsHeader.className = "view-toolbar";
    toolsHeader.style.marginTop = "12px";

    const toolsSeg = document.createElement("div");
    toolsSeg.className = "segmented-control";
    for (const [id, label] of [
      ["split", bi("1. Dividir PDF multipágina", "1. Split multi-page PDF")],
      ["encrypt", bi("2. Cifrar PDFs (AES-256)", "2. Encrypt PDFs (AES-256)")],
      ["autofirma", bi("3. Firma en 2 fases (AutoFirma)", "3. 2-phase Signing (AutoFirma)")],
    ]) {
      const tabBtn = document.createElement("button");
      tabBtn.type = "button";
      tabBtn.className = "segmented-btn" + (activePdfToolTab === id ? " active" : "");
      tabBtn.textContent = label;
      tabBtn.addEventListener("click", () => {
        activePdfToolTab = id;
        pdfToolsExpanded = true;
        render();
      });
      toolsSeg.append(tabBtn);
    }

    const btnPdfHelp = document.createElement("button");
    btnPdfHelp.type = "button";
    btnPdfHelp.className = "btn-help-inline";
    btnPdfHelp.textContent = bi("? Cómo funcionan", "? How they work");
    btnPdfHelp.addEventListener("click", () => window.dbvHelpDialog?.open?.("pdf-tools"));

    toolsHeader.append(toolsSeg, btnPdfHelp);
    pdfToolsDetails.append(toolsHeader);

    const toolBody = document.createElement("div");
    toolBody.className = "pdf-tool-pane";

    if (activePdfToolTab === "split") {
      const guide = document.createElement("p");
      guide.className = "card-desc";
      guide.textContent = bi(
        "Úsalo cuando tienes un único PDF grande con todos los destinatarios seguidos (ej. 50 nóminas o boletines en un solo archivo). Lo divide cada N páginas en el orden del Excel.",
        "Use when you have one big multi-page PDF containing all recipients in order (e.g. 50 payslips in one file). Splits every N pages matching your Excel row order."
      );

      const grid = document.createElement("div");
      grid.className = "form-grid-2";

      const grpMaster = document.createElement("div");
      grpMaster.className = "form-group";
      const lblMaster = document.createElement("label");
      lblMaster.textContent = bi("PDF multipágina maestro", "Master multi-page PDF");
      const rowMaster = document.createElement("div");
      rowMaster.className = "input-with-btn";
      const masterPdf = document.createElement("input");
      masterPdf.type = "text";
      masterPdf.value = pdfToolState.masterPdf;
      masterPdf.placeholder = bi("Selecciona el PDF combinado…", "Choose the combined PDF…");
      masterPdf.addEventListener("input", () => { pdfToolState.masterPdf = masterPdf.value; });
      const btnMaster = document.createElement("button");
      btnMaster.type = "button";
      btnMaster.textContent = "PDF…";
      btnMaster.addEventListener("click", () => pickPdf(masterPdf).then(() => { pdfToolState.masterPdf = masterPdf.value; }));
      rowMaster.append(masterPdf, btnMaster);
      grpMaster.append(lblMaster, rowMaster);

      const grpDir = document.createElement("div");
      grpDir.className = "form-group";
      const lblDir = document.createElement("label");
      lblDir.textContent = bi("Carpeta donde guardar los PDFs divididos", "Output folder for split PDFs");
      const rowDir = document.createElement("div");
      rowDir.className = "input-with-btn";
      const splitDir = document.createElement("input");
      splitDir.type = "text";
      splitDir.value = pdfToolState.splitDir;
      splitDir.placeholder = bi("Carpeta de salida…", "Output folder…");
      splitDir.addEventListener("input", () => { pdfToolState.splitDir = splitDir.value; });
      const btnSplitDir = document.createElement("button");
      btnSplitDir.type = "button";
      btnSplitDir.textContent = bi("Carpeta…", "Folder…");
      btnSplitDir.addEventListener("click", () => pickDir(splitDir, (v) => { pdfToolState.splitDir = v; }));
      rowDir.append(splitDir, btnSplitDir);
      grpDir.append(lblDir, rowDir);

      const grpPages = document.createElement("label");
      grpPages.className = "form-group";
      grpPages.textContent = bi("Páginas por destinatario", "Pages per recipient");
      const pagesIn = document.createElement("input");
      pagesIn.type = "number";
      pagesIn.min = "1";
      pagesIn.value = String(pdfToolState.pagesPerDoc || 1);
      pagesIn.addEventListener("input", () => { pdfToolState.pagesPerDoc = Math.max(1, Number(pagesIn.value) || 1); });
      grpPages.append(pagesIn);

      const grpPat = document.createElement("div");
      grpPat.className = "form-group";
      const lblPat = document.createElement("label");
      lblPat.textContent = bi("Patrón de nombre de cada archivo", "Filename pattern for each PDF");
      const rowPat = document.createElement("div");
      rowPat.className = "input-with-btn";
      const patIn = document.createElement("input");
      patIn.type = "text";
      patIn.value = pdfToolState.splitPattern;
      patIn.placeholder = "{{Nombre}}.pdf";
      patIn.addEventListener("input", () => { pdfToolState.splitPattern = patIn.value; });
      const patSplitDrop = createFieldDropdown(patIn, (col) => `{{${col}}}`, bi("+ Campo Excel…", "+ Excel field…"));
      rowPat.append(patIn, patSplitDrop);
      grpPat.append(lblPat, rowPat);

      grid.append(grpMaster, grpDir, grpPages, grpPat);

      const actBar = document.createElement("div");
      actBar.className = "view-toolbar";
      actBar.style.marginTop = "10px";
      actBar.style.marginBottom = "0";
      const btnSplit = document.createElement("button");
      btnSplit.type = "button";
      btnSplit.className = "btn-primary";
      btnSplit.textContent = bi("Dividir PDF y vincular al Paso 3", "Split PDF & link to Step 3");
      btnSplit.addEventListener("click", async () => {
        if (!inv) return;
        try {
          const pat = pdfToolState.splitPattern.trim() || "{{Nombre}}.pdf";
          const files = await inv("split_pdf_batch", {
            inputPdf: pdfToolState.masterPdf.trim(),
            pagesPerDoc: pdfToolState.pagesPerDoc || 1,
            outputDir: pdfToolState.splitDir.trim(),
            namePattern: pat,
          });
          window.dbvMailView?.addPatternRule(pat, pdfToolState.splitDir.trim());
          syncSharedFolderToTools(pdfToolState.splitDir.trim(), pat);
          window.dbvConsole?.log("ok", `PDF dividido en ${files.length} archivos.`);
          window.dbvApp?.showToast(bi(`Generados ${files.length} PDFs individuales y vinculados al Paso 3.`, `Generated ${files.length} split PDFs and linked to Step 3.`));
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      actBar.append(btnSplit);
      window.dbvFilenameGuard?.attachFilenameGuard?.(patIn, [btnSplit]);
      toolBody.append(guide, grid, actBar);
    } else if (activePdfToolTab === "encrypt") {
      const guide = document.createElement("p");
      guide.className = "card-desc";
      guide.textContent = bi(
        "Protege cada PDF con contraseña AES-256 (común o distinta por fila desde una columna del Excel, ej. DNI). Nunca sobrescribe los originales: escribe copias cifradas en la carpeta de salida.",
        "Protects each PDF with AES-256 (common password or per-row from an Excel column, e.g. ID). Originals are never overwritten: encrypted copies go to the output folder."
      );

      const grid = document.createElement("div");
      grid.className = "form-grid-2";

      const grpIn = document.createElement("div");
      grpIn.className = "form-group";
      const lblIn = document.createElement("label");
      lblIn.textContent = bi("Carpeta de PDFs originales a cifrar", "Input folder of PDFs to encrypt");
      const rowIn = document.createElement("div");
      rowIn.className = "input-with-btn";
      const encInDir = document.createElement("input");
      encInDir.type = "text";
      encInDir.value = pdfToolState.encInDir;
      encInDir.placeholder = bi("Carpeta origen…", "Source folder…");
      encInDir.addEventListener("input", () => { pdfToolState.encInDir = encInDir.value; });
      const btnInDir = document.createElement("button");
      btnInDir.type = "button";
      btnInDir.textContent = bi("Carpeta…", "Folder…");
      btnInDir.addEventListener("click", () => pickDir(encInDir, (v) => { pdfToolState.encInDir = v; }));
      rowIn.append(encInDir, btnInDir);
      grpIn.append(lblIn, rowIn);

      const grpOut = document.createElement("div");
      grpOut.className = "form-group";
      const lblOut = document.createElement("label");
      lblOut.textContent = bi("Carpeta de salida (PDFs cifrados)", "Output folder (encrypted PDFs)");
      const rowOut = document.createElement("div");
      rowOut.className = "input-with-btn";
      const encOutDir = document.createElement("input");
      encOutDir.type = "text";
      encOutDir.value = pdfToolState.encOutDir;
      encOutDir.placeholder = bi("Carpeta destino distinta…", "Separate destination folder…");
      encOutDir.addEventListener("input", () => { pdfToolState.encOutDir = encOutDir.value; });
      const btnOutDirEnc = document.createElement("button");
      btnOutDirEnc.type = "button";
      btnOutDirEnc.textContent = bi("Carpeta…", "Folder…");
      btnOutDirEnc.addEventListener("click", () => pickDir(encOutDir, (v) => { pdfToolState.encOutDir = v; }));
      rowOut.append(encOutDir, btnOutDirEnc);
      grpOut.append(lblOut, rowOut);

      const grpPat = document.createElement("div");
      grpPat.className = "form-group";
      const lblEncPat = document.createElement("label");
      lblEncPat.textContent = bi("Patrón de nombre de archivo", "Filename pattern");
      const rowEncPat = document.createElement("div");
      rowEncPat.className = "input-with-btn";
      const encPatIn = document.createElement("input");
      encPatIn.type = "text";
      encPatIn.value = pdfToolState.encPattern;
      encPatIn.placeholder = "{{Nombre}}.pdf";
      encPatIn.addEventListener("input", () => { pdfToolState.encPattern = encPatIn.value; });
      const encPatDrop = createFieldDropdown(encPatIn, (col) => `{{${col}}}`, bi("+ Campo Excel…", "+ Excel field…"));
      rowEncPat.append(encPatIn, encPatDrop);
      grpPat.append(lblEncPat, rowEncPat);

      const grpCol = document.createElement("label");
      grpCol.className = "form-group";
      grpCol.textContent = bi("Origen de la contraseña", "Password source");
      const encColSelect = document.createElement("select");
      const optCommon = document.createElement("option");
      optCommon.value = "";
      optCommon.textContent = bi("Usar contraseña común (escribir abajo)", "Use common password (enter below)");
      encColSelect.append(optCommon);
      for (const h of headers) {
        const opt = document.createElement("option");
        opt.value = h;
        opt.textContent = bi(`Columna del Excel: ${h}`, `Excel column: ${h}`);
        opt.selected = pdfToolState.encCol === h;
        encColSelect.append(opt);
      }
      encColSelect.addEventListener("change", () => {
        pdfToolState.encCol = encColSelect.value;
        render();
      });
      grpCol.append(encColSelect);

      grid.append(grpIn, grpOut, grpPat, grpCol);
      toolBody.append(guide, grid);

      if (!pdfToolState.encCol) {
        const grpPwd = document.createElement("label");
        grpPwd.className = "form-group";
        grpPwd.style.marginTop = "8px";
        grpPwd.textContent = bi("Contraseña común para abrir los PDFs", "Common password to open PDFs");
        const encPwd = document.createElement("input");
        encPwd.type = "password";
        encPwd.value = pdfToolState.encPwd;
        encPwd.placeholder = bi("Introduce la contraseña…", "Enter password…");
        encPwd.addEventListener("input", () => { pdfToolState.encPwd = encPwd.value; });
        grpPwd.append(encPwd);
        toolBody.append(grpPwd);
      }

      const actBar = document.createElement("div");
      actBar.className = "view-toolbar";
      actBar.style.marginTop = "10px";
      actBar.style.marginBottom = "0";
      const btnEnc = document.createElement("button");
      btnEnc.type = "button";
      btnEnc.className = "btn-primary";
      btnEnc.textContent = bi("Cifrar AES-256 y vincular al Paso 3", "Encrypt AES-256 & link to Step 3");
      btnEnc.addEventListener("click", async () => {
        if (!inv) return;
        try {
          const pat = pdfToolState.encPattern.trim() || "{{Nombre}}.pdf";
          const res = await inv("encrypt_pdf_batch", {
            inputDir: pdfToolState.encInDir.trim(),
            outputDir: pdfToolState.encOutDir.trim(),
            filePattern: pat,
            commonPassword: pdfToolState.encCol ? null : (pdfToolState.encPwd || null),
            passwordColumn: pdfToolState.encCol || null,
            allowPrint: true,
            allowCopy: false,
            allowModify: false,
            forceIfSigned: false,
          });
          const ok = res.filter((r) => r.ok).length;
          if (ok > 0) {
            window.dbvMailView?.addPatternRule(pat, pdfToolState.encOutDir.trim());
          }
          window.dbvConsole?.log("ok", `Cifrado AES-256: ${ok}/${res.length} PDFs cifrados.`);
          window.dbvApp?.showToast(bi(`Cifrado completado: ${ok}/${res.length}.`, `Encryption complete: ${ok}/${res.length}.`));
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      actBar.append(btnEnc);
      window.dbvFilenameGuard?.attachFilenameGuard?.(encPatIn, [btnEnc]);
      toolBody.append(actBar);
    } else {
      // AutoFirma 2 fases
      const guide = document.createElement("p");
      guide.className = "card-desc";
      guide.textContent = bi(
        "Flujo en 2 fases: (1) Genera o divide tus PDFs arriba y fírmalos en lote con AutoFirma fuera de la app. (2) Indica aquí la carpeta con los PDFs firmados (*_signed.pdf) para verificar la firma /Sig y vincularlos automáticamente al Paso 3.",
        "2-phase workflow: (1) Generate or split your PDFs above and batch-sign them in AutoFirma outside the app. (2) Point to the signed PDFs folder (*_signed.pdf) here to verify /Sig signatures and link them to Step 3."
      );

      const grid = document.createElement("div");
      grid.className = "form-grid-2";

      const grpAfDir = document.createElement("div");
      grpAfDir.className = "form-group";
      const lblAfDir = document.createElement("label");
      lblAfDir.textContent = bi("Carpeta con los PDFs ya firmados", "Folder containing signed PDFs");
      const rowAf = document.createElement("div");
      rowAf.className = "input-with-btn";
      const afDir = document.createElement("input");
      afDir.type = "text";
      afDir.value = pdfToolState.afDir;
      afDir.placeholder = bi("Carpeta de salida de AutoFirma…", "AutoFirma output folder…");
      afDir.addEventListener("input", () => { pdfToolState.afDir = afDir.value; });
      const btnAfPick = document.createElement("button");
      btnAfPick.type = "button";
      btnAfPick.textContent = bi("Carpeta…", "Folder…");
      btnAfPick.addEventListener("click", () => pickDir(afDir, (v) => { pdfToolState.afDir = v; }));
      rowAf.append(afDir, btnAfPick);
      grpAfDir.append(lblAfDir, rowAf);

      const grpStem = document.createElement("div");
      grpStem.className = "form-group";
      const lblStem = document.createElement("label");
      lblStem.textContent = bi("Nombre base (sin .pdf)", "Base name pattern (without .pdf)");
      const rowStem = document.createElement("div");
      rowStem.className = "input-with-btn";
      const afStem = document.createElement("input");
      afStem.type = "text";
      afStem.value = pdfToolState.afStem;
      afStem.placeholder = "{{Nombre}}";
      afStem.addEventListener("input", () => { pdfToolState.afStem = afStem.value; });
      const afStemDrop = createFieldDropdown(afStem, (col) => `{{${col}}}`, bi("+ Campo Excel…", "+ Excel field…"));
      rowStem.append(afStem, afStemDrop);
      grpStem.append(lblStem, rowStem);

      const grpSuf = document.createElement("label");
      grpSuf.className = "form-group";
      grpSuf.textContent = bi("Sufijo añadido por AutoFirma", "Suffix added by AutoFirma");
      const afSuffix = document.createElement("input");
      afSuffix.type = "text";
      afSuffix.value = pdfToolState.afSuffix;
      afSuffix.placeholder = "_signed.pdf";
      afSuffix.addEventListener("input", () => { pdfToolState.afSuffix = afSuffix.value; });
      grpSuf.append(afSuffix);

      grid.append(grpAfDir, grpStem, grpSuf);

      const actBar = document.createElement("div");
      actBar.className = "view-toolbar";
      actBar.style.marginTop = "10px";
      actBar.style.marginBottom = "0";
      const btnAfScan = document.createElement("button");
      btnAfScan.type = "button";
      btnAfScan.className = "btn-primary";
      btnAfScan.textContent = bi("Detectar firmados y vincular al Paso 3", "Detect signed PDFs & link to Step 3");
      btnAfScan.addEventListener("click", async () => {
        if (!inv) return;
        try {
          const stem = (pdfToolState.afStem.trim() || "{{Nombre}}").replace(/\.pdf$/i, "");
          const suf = pdfToolState.afSuffix.trim() || "_signed.pdf";
          const matches = await inv("scan_signed_pdfs", {
            signedDir: pdfToolState.afDir.trim(),
            suffix: suf,
            stemPattern: stem,
          });
          const found = matches.filter((m) => m.foundPath).length;
          const signed = matches.filter((m) => m.hasSignature).length;
          window.dbvConsole?.log("ok", `AutoFirma Fase 2: ${found}/${matches.length} encontrados (${signed} con /Sig).`);
          window.dbvApp?.showToast(bi(`Firmados detectados: ${found}/${matches.length} (${signed} con firma /Sig).`, `Signed PDFs found: ${found}/${matches.length} (${signed} with /Sig).`));
          window.dbvMailView?.addPatternRule(`${stem}${suf}`, pdfToolState.afDir.trim());
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      actBar.append(btnAfScan);
      window.dbvFilenameGuard?.attachFilenameGuard?.(afStem, [btnAfScan]);
      toolBody.append(guide, grid, actBar);
    }

    pdfToolsDetails.append(toolBody);
    rootEl.append(skipBanner, docCard, pdfToolsDetails);
  }

  function openPdfToolTab(tabId) {
    if (["split", "encrypt", "autofirma"].includes(tabId)) {
      activePdfToolTab = tabId;
    }
    pdfToolsExpanded = true;
    render();
    rootEl?.querySelector(".pdf-tools-card")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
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
    window.addEventListener("focus", () => {
      if (editorMode === "typst" && externalTypstPath) {
        reloadExternalTypst(true);
      }
    });
    const tauriListen = window.__TAURI__?.event?.listen;
    if (typeof tauriListen === "function") {
      tauriListen("typst-preview-control", (ev) => {
        const action = String(ev.payload || "");
        const total = getSelectedRowCount();
        if (action === "prev" && previewRowOffset > 0) {
          previewRowOffset -= 1;
          refreshSvgPreview();
        } else if (action === "next" && previewRowOffset < total - 1) {
          previewRowOffset += 1;
          refreshSvgPreview();
        } else if (action === "refresh") {
          refreshSvgPreview();
        }
      });
    }
    render();
    refreshTypstStatus();
  }

  window.dbvDocsView = {
    init,
    setHeaders,
    getTypstSource,
    setTypstSource,
    getMode,
    openPdfToolTab,
    onStepEnter,
    classifyTemplateError,
  };
})();
