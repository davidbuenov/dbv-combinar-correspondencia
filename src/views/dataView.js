// =============================================================================
// dbv-combinar-correspondencia — Paso 1: Carga, filtrado y validación Excel/CSV
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-01

(function () {
  const invoke = () => window.__TAURI__?.core?.invoke;
  const openDialog = () => window.__TAURI__?.dialog?.open;
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);

  let dataset = null;
  let searchTerm = "";
  let rootEl = null;
  let onDataChanged = () => {};

  function getDataset() {
    return dataset;
  }

  async function pickAndLoadFile() {
    const dlg = openDialog();
    const inv = invoke();
    if (!dlg || !inv) return;
    try {
      const selected = await dlg({
        multiple: false,
        filters: [{ name: "Excel / CSV", extensions: ["xlsx", "xls", "xlsm", "ods", "csv", "tsv"] }],
      });
      if (!selected) return;
      const path = Array.isArray(selected) ? selected[0] : selected;
      await loadFile(path, null);
    } catch (err) {
      window.dbvConsole?.log("error", `Error cargando datos: ${err}`);
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function loadFile(path, sheet) {
    const inv = invoke();
    if (!inv) return;
    const ds = await inv("load_data_file", { path, sheet });
    dataset = ds;
    window.dbvConsole?.log(
      "ok",
      `Lote cargado (${ds.rows.length} filas, ${ds.headers.length} columnas): ${ds.sourcePath}`
    );
    render();
    onDataChanged(dataset);
  }

  async function changeSheet(sheet) {
    if (!dataset) return;
    try {
      await loadFile(dataset.sourcePath, sheet);
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function changeEmailColumn(column) {
    const inv = invoke();
    if (!inv || !dataset) return;
    try {
      dataset = await inv("set_email_column", { column });
      render();
      onDataChanged(dataset);
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  function getVisibleRows() {
    if (!dataset) return [];
    if (!searchTerm) return dataset.rows;
    return dataset.rows.filter((row) =>
      Object.values(row.values).some((v) => String(v).toLowerCase().includes(searchTerm))
    );
  }

  async function toggleSelection(rowIndex, selected, rowIndices = null) {
    const inv = invoke();
    if (!inv || !dataset) return;
    try {
      dataset = await inv("set_row_selection", { rowIndex, rowIndices, selected });
      render();
      onDataChanged(dataset);
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  function render() {
    if (!rootEl) return;
    if (!dataset) {
      rootEl.className = "staged-note";
      rootEl.replaceChildren();
      const msg = document.createElement("span");
      msg.textContent = bi(
        "Todavía no has cargado ningún archivo Excel o CSV. Pulsa «Abrir Excel / CSV…» arriba, o abre un proyecto guardado (.dbvmail.json) para continuar donde lo dejaste.",
        "You haven't loaded an Excel or CSV file yet. Click «Open Excel / CSV…» above, or open a saved project (.dbvmail.json) to continue where you left off."
      );
      rootEl.append(msg);
      let lastProj = "";
      try { lastProj = localStorage.getItem("dbv-combinar:lastProject") || ""; } catch (_) {}
      if (lastProj) {
        const bar = document.createElement("div");
        bar.className = "view-toolbar";
        bar.style.marginTop = "10px";
        bar.style.marginBottom = "0";
        const btnResume = document.createElement("button");
        btnResume.type = "button";
        btnResume.className = "btn-primary";
        const projFile = lastProj.split(/[\\/]/).pop();
        btnResume.textContent = bi(`Reanudar último proyecto (${projFile})`, `Resume last project (${projFile})`);
        btnResume.addEventListener("click", () => window.dbvMailView?.loadProjectFromPath?.(lastProj));
        bar.append(btnResume);
        rootEl.append(bar);
      }
      return;
    }

    rootEl.className = "data-view";
    const selectedCount = dataset.rows.filter((r) => r.selected).length;
    const invalidCount = dataset.rows.filter((r) => r.selected && !r.emailValid).length;

    const controls = document.createElement("div");
    controls.className = "view-toolbar";

    const sheetLabel = document.createElement("label");
    sheetLabel.className = "inline-field";
    sheetLabel.textContent = bi("Hoja: ", "Sheet: ");
    const sheetSelect = document.createElement("select");
    for (const s of dataset.sheets) {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      opt.selected = s === dataset.activeSheet;
      sheetSelect.append(opt);
    }
    sheetSelect.addEventListener("change", () => changeSheet(sheetSelect.value));
    sheetLabel.append(sheetSelect);

    const emailLabel = document.createElement("label");
    emailLabel.className = "inline-field";
    emailLabel.textContent = bi("Columna Email: ", "Email Column: ");
    const emailSelect = document.createElement("select");
    for (const h of dataset.headers) {
      const opt = document.createElement("option");
      opt.value = h;
      opt.textContent = h;
      opt.selected = h === dataset.emailColumn;
      emailSelect.append(opt);
    }
    emailSelect.addEventListener("change", () => changeEmailColumn(emailSelect.value));
    emailLabel.append(emailSelect);

    const searchWrap = document.createElement("label");
    searchWrap.className = "inline-field search-field";
    searchWrap.textContent = bi("Buscar: ", "Search: ");
    const sampleVal = dataset.rows[0]?.values?.[dataset.headers[0]] || "example@domain.com";
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.placeholder = bi(
      `Texto en cualquier columna (ej. ${String(sampleVal).slice(0, 18)})…`,
      `Text in any column (e.g. ${String(sampleVal).slice(0, 18)})…`
    );
    searchInput.title = bi(
      "Filtra visualmente la tabla buscando en cualquier columna del Excel/CSV",
      "Visually filters the table searching across every Excel/CSV column"
    );
    searchInput.value = searchTerm;
    const filterCount = document.createElement("span");
    filterCount.className = "muted-hint";

    const stats = document.createElement("span");
    stats.className = "stats-pill";
    stats.textContent =
      bi(`${selectedCount}/${dataset.rows.length} seleccionadas`, `${selectedCount}/${dataset.rows.length} selected`) +
      (invalidCount > 0
        ? bi(` · ${invalidCount} email(s) inválidos`, ` · ${invalidCount} invalid email(s)`)
        : bi(" · Todos válidos", " · All valid"));

    controls.append(sheetLabel, emailLabel, searchWrap, stats);

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap";
    const table = document.createElement("table");
    table.className = "data-table";

    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    const thSel = document.createElement("th");
    const headerCb = document.createElement("input");
    headerCb.type = "checkbox";
    headerCb.setAttribute("aria-label", bi("Seleccionar o deseleccionar todas las filas visibles", "Select or deselect all visible rows"));
    headerCb.addEventListener("change", () => {
      const visible = getVisibleRows();
      if (!visible.length) return;
      toggleSelection(null, headerCb.checked, visible.map((r) => r.index));
    });
    thSel.append(headerCb);
    const thIdx = document.createElement("th");
    thIdx.textContent = "#";
    const thVal = document.createElement("th");
    thVal.textContent = bi("Estado", "Status");
    trHead.append(thSel, thIdx, thVal);
    for (const h of dataset.headers) {
      const th = document.createElement("th");
      th.textContent = h;
      trHead.append(th);
    }
    thead.append(trHead);

    const tbody = document.createElement("tbody");

    function syncHeaderCheckbox(visible) {
      if (!visible.length) {
        headerCb.checked = false;
        headerCb.indeterminate = false;
        headerCb.disabled = true;
        headerCb.title = bi("No hay filas visibles", "No visible rows");
        return;
      }
      headerCb.disabled = false;
      const selInView = visible.filter((r) => r.selected).length;
      headerCb.checked = selInView === visible.length;
      headerCb.indeterminate = selInView > 0 && selInView < visible.length;
      headerCb.title = searchTerm
        ? bi(
            `Seleccionar/deseleccionar las ${visible.length} filas filtradas (${selInView} marcadas)`,
            `Select/deselect the ${visible.length} filtered rows (${selInView} checked)`
          )
        : bi(
            `Seleccionar/deseleccionar todas las filas (${selInView}/${visible.length})`,
            `Select/deselect all rows (${selInView}/${visible.length})`
          );
    }

    const initialVisible = renderTableBody(tbody);
    syncHeaderCheckbox(initialVisible);
    filterCount.textContent = searchTerm
      ? bi(`Mostrando ${initialVisible.length} de ${dataset.rows.length}`, `Showing ${initialVisible.length} of ${dataset.rows.length}`)
      : "";

    searchInput.addEventListener("input", () => {
      searchTerm = searchInput.value.toLowerCase();
      const visible = renderTableBody(tbody);
      syncHeaderCheckbox(visible);
      filterCount.textContent = searchTerm
        ? bi(`Mostrando ${visible.length} de ${dataset.rows.length}`, `Showing ${visible.length} of ${dataset.rows.length}`)
        : "";
    });
    searchWrap.append(searchInput, filterCount);

    table.append(thead, tbody);
    tableWrap.append(table);
    rootEl.replaceChildren(controls, tableWrap);
  }

  function renderTableBody(tbody) {
    if (!dataset) return [];
    const frag = document.createDocumentFragment();
    const visible = getVisibleRows();

    for (const row of visible.slice(0, 500)) {
      const tr = document.createElement("tr");
      if (!row.emailValid) tr.className = "row-invalid";

      const tdCheck = document.createElement("td");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = row.selected;
      cb.addEventListener("change", () => toggleSelection(row.index, cb.checked));
      tdCheck.append(cb);

      const tdIdx = document.createElement("td");
      tdIdx.textContent = String(row.index);

      const tdStatus = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = row.emailValid ? "pill-ok" : "pill-err";
      badge.textContent = row.emailValid ? "OK" : bi("Email inválido", "Invalid email");
      tdStatus.append(badge);

      tr.append(tdCheck, tdIdx, tdStatus);
      for (const h of dataset.headers) {
        const td = document.createElement("td");
        td.textContent = row.values[h] ?? "";
        tr.append(td);
      }
      frag.append(tr);
    }
    tbody.replaceChildren(frag);
    return visible;
  }

  function init(options) {
    rootEl = document.querySelector("#data-view-root");
    onDataChanged = options?.onDataChanged || (() => {});
    const openBtn = document.querySelector("#btn-open-data");
    if (openBtn) {
      openBtn.addEventListener("click", pickAndLoadFile);
    }
    document.addEventListener("dbv-lang-changed", () => render());
    render();
  }

  window.dbvDataView = { init, pickAndLoadFile, loadFile, getDataset };
})();
