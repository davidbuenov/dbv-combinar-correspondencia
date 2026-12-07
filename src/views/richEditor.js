// =============================================================================
// dbv-combinar-correspondencia — Editor visual WYSIWYG con píldoras {{Campo}}
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-02, RNF-02

(function () {
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);

  function sanitizeHtml(html) {
    if (window.DOMPurify && typeof window.DOMPurify.sanitize === "function") {
      return window.DOMPurify.sanitize(html, {
        ADD_ATTR: ["data-field", "contenteditable", "style", "target"],
      });
    }
    return String(html ?? "").replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  }

  /** Convierte `{{Campo}}` en píldoras visuales no editables para el editor WYSIWYG (@spec REQ-02). */
  function tokensToPills(html) {
    return String(html ?? "").replace(/\{\{\s*([^{}<>]+?)\s*\}\}/g, (_, name) => {
      const safe = name.trim().replace(/"/g, "&quot;");
      return `<span class="merge-field" contenteditable="false" data-field="${safe}">{{${safe}}}</span>`;
    });
  }

  /** Serializa el HTML del editor convirtiendo cada píldora `.merge-field` en `{{Campo}}` limpio (@spec REQ-02). */
  function serializeEditorHtml(editorEl) {
    const clone = editorEl.cloneNode(true);
    clone.querySelectorAll(".merge-field").forEach((pill) => {
      const field = pill.getAttribute("data-field") || pill.textContent.replace(/^\{+|\}+$/g, "").trim();
      const textNode = document.createTextNode(`{{${field}}}`);
      pill.replaceWith(textNode);
    });
    return sanitizeHtml(clone.innerHTML);
  }

  function plainTextToHtml(text) {
    const escaped = String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return escaped
      .split(/\r?\n\r?\n/)
      .map((b) => `<p>${b.replace(/\r?\n/g, "<br/>")}</p>`)
      .join("");
  }

  /** Crea una instancia del editor visual de correo con barra clásica e inserción de campos (@spec REQ-02). */
  function createRichEditor(container, options) {
    const onChange = options?.onChange || (() => {});
    let mode = "visual"; // 'visual' | 'html' | 'text'
    let lastRichHtml = "";
    let lastTextSnapshot = "";
    let currentFields = [];

    const wrapper = document.createElement("div");
    wrapper.className = "rich-editor";

    const toolbar = document.createElement("div");
    toolbar.className = "rich-toolbar";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "Formato de correo");

    function execCmd(cmd, value) {
      if (mode !== "visual") return;
      surface.focus();
      document.execCommand(cmd, false, value ?? null);
      emitChange();
    }

    function addBtn(label, title, onClick, extraClass) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rich-btn" + (extraClass ? ` ${extraClass}` : "");
      btn.textContent = label;
      btn.title = title;
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", onClick);
      toolbar.append(btn);
      return btn;
    }

    addBtn("B", "Negrita (Ctrl+B)", () => execCmd("bold"), "rich-btn--bold");
    addBtn("I", "Cursiva (Ctrl+I)", () => execCmd("italic"), "rich-btn--italic");
    addBtn("U", "Subrayado (Ctrl+U)", () => execCmd("underline"), "rich-btn--underline");
    addBtn("S", "Tachado", () => execCmd("strikeThrough"));

    const sizeSelect = document.createElement("select");
    sizeSelect.className = "rich-select";
    sizeSelect.title = "Tamaño de texto";
    const sizeLabels = [
      ["2", () => bi("Pequeño", "Small")],
      ["3", () => bi("Normal", "Normal")],
      ["4", () => bi("Mediano", "Medium")],
      ["5", () => bi("Grande", "Large")],
      ["6", () => bi("Título", "Heading")],
    ];
    for (const [val, lblFn] of sizeLabels) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = lblFn();
      if (val === "3") opt.selected = true;
      sizeSelect.append(opt);
    }
    sizeSelect.addEventListener("change", () => execCmd("fontSize", sizeSelect.value));
    toolbar.append(sizeSelect);

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.className = "rich-color";
    colorInput.title = "Color de texto";
    colorInput.value = "#0f172a";
    colorInput.addEventListener("input", () => execCmd("foreColor", colorInput.value));
    toolbar.append(colorInput);

    addBtn("≡", "Alinear izquierda", () => execCmd("justifyLeft"));
    addBtn("☰", "Centrar", () => execCmd("justifyCenter"));
    addBtn("≣", "Alinear derecha", () => execCmd("justifyRight"));
    addBtn("•", "Lista con viñetas", () => execCmd("insertUnorderedList"));
    addBtn("1.", "Lista numerada", () => execCmd("insertOrderedList"));
    addBtn("―", "Línea divisoria", () => execCmd("insertHorizontalRule"));
    addBtn("Tx", "Limpiar formato", () => execCmd("removeFormat"));
    addBtn("↶", "Deshacer", () => execCmd("undo"));
    addBtn("↷", "Rehacer", () => execCmd("redo"));
    const btnCond = addBtn(
      bi("⚡ Si… (if)", "⚡ If…"),
      bi(
        "Insertar bloque condicional: if ({{Campo}} >= 5) { Texto si cumple } else { Texto alternativo } (soporta >=, <=, >, <, ==, !=, contiene)",
        "Insert conditional block: if ({{Field}} >= 5) { True text } else { Alternative text } (supports >=, <=, >, <, ==, !=, contains)"
      ),
      () => insertConditionalBlock()
    );

    const modeToggle = document.createElement("select");
    modeToggle.className = "rich-select rich-mode-select";
    modeToggle.title = bi("Modo de edición", "Editing mode");
    const modeLabels = [
      ["visual", () => bi("Visual (WYSIWYG)", "Visual (WYSIWYG)")],
      ["html", () => bi("Código HTML", "HTML Source")],
      ["text", () => bi("Texto plano", "Plain Text")],
    ];
    for (const [val, lblFn] of modeLabels) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = lblFn();
      modeToggle.append(opt);
    }
    modeToggle.addEventListener("change", () => switchMode(modeToggle.value));
    toolbar.append(modeToggle);

    // Barra de fichas clicables de campos combinados {{Columna}} (@spec REQ-02)
    const fieldsBar = document.createElement("div");
    fieldsBar.className = "merge-fields-bar";

    const surface = document.createElement("div");
    surface.className = "rich-surface";
    surface.contentEditable = "true";
    surface.setAttribute("role", "textbox");
    surface.setAttribute("aria-multiline", "true");
    surface.setAttribute("data-placeholder", "Escribe tu correo aquí e inserta campos como {{Nombre}} o {{Nota}}…");

    const sourceArea = document.createElement("textarea");
    sourceArea.className = "rich-source hidden";
    sourceArea.spellcheck = false;

    function emitChange() {
      onChange(getValue());
    }

    surface.addEventListener("input", emitChange);
    sourceArea.addEventListener("input", emitChange);

    function insertConditionalBlock() {
      const condField =
        currentFields.find((f) => /nota|calif|punt|score|grade/i.test(f)) ||
        currentFields[0] ||
        "Nota";
      const nameField =
        currentFields.find((f) => /nombre|alum|name/i.test(f)) ||
        currentFields[0] ||
        "Nombre";
      const rawSnippet = `if ({{${condField}}} >= 5) { Enhorabuena {{${nameField}}} } else { Ánimo {{${nameField}}} }`;
      if (mode === "visual") {
        surface.focus();
        document.execCommand("insertHTML", false, tokensToPills(rawSnippet) + "&nbsp;");
      } else {
        const start = sourceArea.selectionStart ?? sourceArea.value.length;
        const end = sourceArea.selectionEnd ?? sourceArea.value.length;
        sourceArea.value = sourceArea.value.slice(0, start) + rawSnippet + sourceArea.value.slice(end);
        sourceArea.focus();
        sourceArea.setSelectionRange(start + rawSnippet.length, start + rawSnippet.length);
      }
      emitChange();
    }

    function insertField(fieldName) {
      if (!fieldName) return;
      if (mode === "visual") {
        surface.focus();
        const escaped = String(fieldName)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
        const pillHtml = sanitizeHtml(
          `<span class="merge-field" contenteditable="false" data-field="${escaped}">{{${escaped}}}</span>`
        ) + "&nbsp;";
        document.execCommand("insertHTML", false, pillHtml);
      } else {
        const start = sourceArea.selectionStart ?? sourceArea.value.length;
        const end = sourceArea.selectionEnd ?? sourceArea.value.length;
        const token = `{{${fieldName}}}`;
        sourceArea.value = sourceArea.value.slice(0, start) + token + sourceArea.value.slice(end);
        sourceArea.focus();
        sourceArea.setSelectionRange(start + token.length, start + token.length);
      }
      emitChange();
    }

    function refreshEditorLocale() {
      btnCond.textContent = bi("⚡ Si… (if)", "⚡ If…");
      Array.from(sizeSelect.options).forEach((opt, i) => {
        if (sizeLabels[i]) opt.textContent = sizeLabels[i][1]();
      });
      Array.from(modeToggle.options).forEach((opt, i) => {
        if (modeLabels[i]) opt.textContent = modeLabels[i][1]();
      });
      surface.setAttribute(
        "data-placeholder",
        bi(
          "Escribe tu correo aquí e inserta campos como {{Nombre}} o {{Nota}}…",
          "Write your email here and insert fields like {{Name}} or {{Grade}}…"
        )
      );
      setFields(currentFields);
    }
    document.addEventListener("dbv-lang-changed", refreshEditorLocale);

    function setFields(headers) {
      currentFields = Array.isArray(headers) ? headers.slice() : [];
      fieldsBar.replaceChildren();
      const label = document.createElement("span");
      label.className = "merge-fields-label";
      label.textContent = currentFields.length
        ? bi("Insertar campo en el cuerpo:", "Insert field in body:")
        : bi("Carga un Excel/CSV en el Paso 1 para insertar campos {{Columna}} aquí.", "Load an Excel/CSV in Step 1 to insert {{Column}} fields here.");
      fieldsBar.append(label);
      for (const h of currentFields) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "field-chip";
        chip.textContent = `{{${h}}}`;
        chip.addEventListener("mousedown", (e) => e.preventDefault());
        chip.addEventListener("click", () => insertField(h));
        fieldsBar.append(chip);
      }
    }

    function switchMode(nextMode) {
      if (nextMode === mode) return;
      const current = getValue();
      const prevMode = mode;
      if (prevMode === "visual" || prevMode === "html") {
        lastRichHtml = current.bodyHtml;
        lastTextSnapshot = current.bodyText;
      }
      mode = nextMode;
      modeToggle.value = mode;
      if (mode === "visual") {
        const htmlToShow =
          prevMode === "text"
            ? (current.bodyText === lastTextSnapshot && lastRichHtml ? lastRichHtml : plainTextToHtml(current.bodyText))
            : current.bodyHtml;
        surface.innerHTML = sanitizeHtml(tokensToPills(htmlToShow));
        surface.classList.remove("hidden");
        sourceArea.classList.add("hidden");
      } else if (mode === "html") {
        const htmlToShow =
          prevMode === "text"
            ? (current.bodyText === lastTextSnapshot && lastRichHtml ? lastRichHtml : plainTextToHtml(current.bodyText))
            : current.bodyHtml;
        sourceArea.value = htmlToShow;
        surface.classList.add("hidden");
        sourceArea.classList.remove("hidden");
      } else {
        sourceArea.value = current.bodyText;
        surface.classList.add("hidden");
        sourceArea.classList.remove("hidden");
      }
      emitChange();
    }

    function getValue() {
      let bodyHtml = "";
      let bodyText = "";
      if (mode === "visual") {
        bodyHtml = serializeEditorHtml(surface);
        bodyText = surface.innerText || surface.textContent || "";
      } else if (mode === "html") {
        bodyHtml = sanitizeHtml(sourceArea.value);
        const tmp = document.createElement("div");
        tmp.innerHTML = bodyHtml;
        bodyText = tmp.textContent || "";
      } else {
        bodyText = sourceArea.value;
        bodyHtml =
          bodyText === lastTextSnapshot && lastRichHtml
            ? lastRichHtml
            : plainTextToHtml(bodyText);
      }
      return { bodyHtml, bodyText, isHtml: mode !== "text" };
    }

    function setValue(template) {
      const isHtml = template?.isHtml !== false;
      const html = template?.bodyHtml || "";
      const text = template?.bodyText || "";
      lastRichHtml = html;
      lastTextSnapshot = text;
      mode = isHtml ? "visual" : "text";
      modeToggle.value = mode;
      if (isHtml) {
        surface.innerHTML = sanitizeHtml(tokensToPills(html));
        surface.classList.remove("hidden");
        sourceArea.classList.add("hidden");
      } else {
        sourceArea.value = text;
        surface.classList.add("hidden");
        sourceArea.classList.remove("hidden");
      }
    }

    // Capa de solo lectura para «ABC» Vista previa de resultados (estilo Word)
    const previewOverlay = document.createElement("div");
    previewOverlay.className = "rich-editor-preview-surface hidden";
    previewOverlay.setAttribute("aria-readonly", "true");

    function setPreviewMode(active, renderedHtml, renderedText, isHtmlMode) {
      toolbar.classList.toggle("hidden", active);
      fieldsBar.classList.toggle("hidden", active);
      if (active) {
        surface.classList.add("hidden");
        sourceArea.classList.add("hidden");
        previewOverlay.classList.remove("hidden");
        if (isHtmlMode !== false) {
          previewOverlay.innerHTML = sanitizeHtml(renderedHtml || "");
        } else {
          const pre = document.createElement("pre");
          pre.style.margin = "0";
          pre.style.whiteSpace = "pre-wrap";
          pre.textContent = renderedText || "";
          previewOverlay.replaceChildren(pre);
        }
      } else {
        previewOverlay.classList.add("hidden");
        if (mode === "visual") {
          surface.classList.remove("hidden");
          sourceArea.classList.add("hidden");
        } else {
          surface.classList.add("hidden");
          sourceArea.classList.remove("hidden");
        }
      }
    }

    wrapper.append(toolbar, fieldsBar, surface, sourceArea, previewOverlay);
    container.replaceChildren(wrapper);
    setFields([]);

    return {
      setFields,
      insertField,
      getValue,
      setValue,
      switchMode,
      setPreviewMode,
      focus: () => (mode === "visual" ? surface.focus() : sourceArea.focus()),
    };
  }

  window.dbvRichEditor = { createRichEditor, sanitizeHtml, tokensToPills, serializeEditorHtml };
})();
