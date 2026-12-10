// =============================================================================
// dbv-combinar-correspondencia — Tests frontend v3.1.0 (REQ-16..REQ-20)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-16, REQ-17, REQ-18, REQ-19, REQ-20

import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function loadScript(relPath) {
  const code = fs.readFileSync(path.join(ROOT, relPath), "utf8");
  window.eval(code);
}

describe("v3.1.0 features (REQ-16..REQ-20)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = `
      <button id="btn-reload-data" class="hidden"></button>
      <button id="btn-open-data"></button>
      <div id="data-view-root"></div>
      <div id="mail-view-root"></div>
      <div id="help-modal" class="hidden">
        <button id="help-close"></button>
        <div id="help-modal-body"></div>
      </div>
    `;
    window.dbvApp = { setDirty: () => {}, showToast: () => {} };
    loadScript("src/i18n.js");
    loadScript("src/filenameGuard.js");
    loadScript("src/views/richEditor.js");
    loadScript("src/views/dataView.js");
    loadScript("src/views/docsView.js");
    loadScript("src/views/mailView.js");
    loadScript("src/views/helpDialog.js");
  });

  /** @spec REQ-19 */
  it("stores up to 5 recent projects without duplicates and allows removing entries", () => {
    window.dbvDataView.init();
    for (let i = 1; i <= 7; i += 1) {
      window.dbvDataView.rememberRecentProject(`C:/proj/p${i}.dbvmail.json`);
    }
    expect(window.dbvDataView.getRecentProjects()).toEqual([
      "C:/proj/p7.dbvmail.json",
      "C:/proj/p6.dbvmail.json",
      "C:/proj/p5.dbvmail.json",
      "C:/proj/p4.dbvmail.json",
      "C:/proj/p3.dbvmail.json",
    ]);

    window.dbvDataView.rememberRecentProject("C:/proj/p5.dbvmail.json");
    expect(window.dbvDataView.getRecentProjects()[0]).toBe("C:/proj/p5.dbvmail.json");
    expect(window.dbvDataView.getRecentProjects().length).toBe(5);

    window.dbvDataView.removeRecentProject("C:/proj/p5.dbvmail.json");
    expect(window.dbvDataView.getRecentProjects()).not.toContain("C:/proj/p5.dbvmail.json");
  });

  /** @spec REQ-16, REQ-17 */
  it("deduplicates pattern rules and detects unadded pending pattern in Step 3", () => {
    window.dbvMailView.init();
    expect(window.dbvMailView.addPatternRule("{{Nombre}}.pdf", "C:/out")).toBe(true);
    expect(window.dbvMailView.addPatternRule("{{Nombre}}.pdf", "C:/out")).toBe(false);
    expect(window.dbvMailView.getState().attachments.rules.length).toBe(1);

    expect(window.dbvMailView.hasPendingPattern()).toBe(false);
    const patternInput = document.querySelector('#mail-view-root input[placeholder*="Patrón"], #mail-view-root input[placeholder*="Pattern"]');
    const dirInput = document.querySelector('#mail-view-root input[placeholder*="Carpeta"], #mail-view-root input[placeholder*="Folder"]');
    patternInput.value = "{{Usuario}}.zip";
    patternInput.dispatchEvent(new Event("input"));
    dirInput.value = "C:/zips";
    dirInput.dispatchEvent(new Event("input"));

    expect(window.dbvMailView.hasPendingPattern()).toBe(true);
    expect(window.dbvMailView.commitPendingPattern()).toBe(true);
    expect(window.dbvMailView.getState().attachments.rules.length).toBe(2);
  });

  /** @spec REQ-20 */
  it("opens built-in help modal on the requested contextual tab", () => {
    window.dbvHelpDialog.open("pdf-tools");
    const modal = document.querySelector("#help-modal");
    expect(modal.classList.contains("hidden")).toBe(false);
    const activeBtn = modal.querySelector(".help-nav-btn.active");
    expect(activeBtn?.textContent).toMatch(/Herramientas PDF|PDF Tools/);
    window.dbvHelpDialog.close();
    expect(modal.classList.contains("hidden")).toBe(true);
  });

  /** @spec REQ-18 */
  it("exposes real tools (not steps 1-5) in the Tools menu in index.html", () => {
    const html = fs.readFileSync(path.join(ROOT, "src/index.html"), "utf8");
    const toolsBlock = html.slice(html.indexOf('id="tools-menu"'), html.indexOf('id="btn-prefs-menu"'));
    expect(toolsBlock).toContain('data-menu-cmd="tool-split-pdf"');
    expect(toolsBlock).toContain('data-menu-cmd="tool-encrypt-pdf"');
    expect(toolsBlock).toContain('data-menu-cmd="tool-autofirma"');
    expect(toolsBlock).toContain('data-menu-cmd="tool-toggle-mcp"');
    expect(toolsBlock).not.toContain('data-menu-cmd="step-1"');
  });

  /** @spec REQ-04, REQ-16 */
  it("validates cross-platform filename patterns via single shared guard", () => {
    expect(window.dbvFilenameGuard.validateFilenamePattern("Diploma_{{Nombre}}.pdf").valid).toBe(true);
    expect(window.dbvFilenameGuard.validateFilenamePattern("{{Nombre}}:nota.pdf").valid).toBe(false);
    expect(window.dbvFilenameGuard.validateFilenamePattern("a/b.pdf").valid).toBe(false);
    expect(window.dbvFilenameGuard.validateFilenamePattern("CON.pdf").valid).toBe(false);
    expect(window.dbvFilenameGuard.validateFilenamePattern("archivo.").valid).toBe(false);

    const inp = document.createElement("input");
    const btn1 = document.createElement("button");
    const btn2 = document.createElement("button");
    window.dbvFilenameGuard.attachFilenameGuard(inp, [btn1, btn2]);
    inp.value = "{{Nombre}}///.pdf";
    inp.dispatchEvent(new Event("input"));
    expect(btn1.disabled).toBe(true);
    expect(btn2.disabled).toBe(true);
    inp.value = "{{Nombre}}.pdf";
    inp.dispatchEvent(new Event("input"));
    expect(btn1.disabled).toBe(false);
    expect(btn2.disabled).toBe(false);
  });

  /** @spec REQ-18 */
  it("grants core:window:allow-close in Tauri default capability for File -> Quit", () => {
    const cap = JSON.parse(
      fs.readFileSync(path.join(ROOT, "src-tauri/capabilities/default.json"), "utf8"),
    );
    expect(cap.permissions).toContain("core:window:allow-close");
    expect(cap.permissions).toContain("core:window:allow-destroy");
    expect(cap.permissions).toContain("core:window:allow-set-always-on-top");
  });

  /** @spec REQ-15, REQ-16 */
  it("classifies Step 2 template errors into calm friendly notices for known issues and review guidance for unknown ones", () => {
    const missing = window.dbvDocsView.classifyTemplateError(
      'error de compilación Typst: error: panicked with: "Missing column in data: Nombre"',
      ["Alumno", "Email", "Calificacion"],
    );
    expect(missing.kind).toBe("missing-column");
    expect(missing.tone).toBe("info");
    expect(missing.title).toContain("{{Nombre}}");
    expect(missing.hint).toContain("{{Alumno}}");
    expect(missing.hint).toContain("{{Calificacion}}");

    const fileMissing = window.dbvDocsView.classifyTemplateError(
      "error: file not found (searched at logo.png)",
      ["Alumno"],
    );
    expect(fileMissing.kind).toBe("file-not-found");
    expect(fileMissing.detail).toContain("logo.png");

    const unknown = window.dbvDocsView.classifyTemplateError(
      "error: unclosed delimiter at line 12",
      ["Alumno"],
    );
    expect(unknown.kind).toBe("unknown");
    expect(unknown.tone).toBe("warn");
    expect(unknown.detail).toMatch(/Revisa|Review/i);
    expect(unknown.raw).toContain("unclosed delimiter");
  });

  /** @spec REQ-01 */
  it("shows the reload button only when an Excel/CSV is loaded and refreshes data from disk", async () => {
    const calls = [];
    let callCount = 0;
    window.__TAURI__ = {
      core: {
        invoke: async (cmd, args) => {
          calls.push({ cmd, args });
          if (cmd === "load_data_file") {
            callCount += 1;
            return {
              sourcePath: args.path,
              sheets: ["Hoja1", "Hoja2"],
              activeSheet: args.sheet || "Hoja1",
              headers: ["Nombre", "Email"],
              emailColumn: "Email",
              rows: [
                {
                  index: 1,
                  selected: true,
                  emailValid: true,
                  values: { Nombre: callCount === 1 ? "Ana" : "Ana Actualizada", Email: "ana@example.com" },
                },
              ],
            };
          }
          return null;
        },
      },
    };

    const reloadBtn = document.querySelector("#btn-reload-data");
    window.dbvDataView.init();
    expect(reloadBtn.classList.contains("hidden")).toBe(true);

    await window.dbvDataView.loadFile("C:/datos/alumnos.xlsx", "Hoja2");
    expect(reloadBtn.classList.contains("hidden")).toBe(false);
    expect(window.dbvDataView.getDataset().rows[0].values.Nombre).toBe("Ana");

    await window.dbvDataView.reloadCurrentFile();
    expect(calls.filter((c) => c.cmd === "load_data_file").length).toBe(2);
    expect(calls[1].args).toEqual({ path: "C:/datos/alumnos.xlsx", sheet: "Hoja2" });
    expect(window.dbvDataView.getDataset().rows[0].values.Nombre).toBe("Ana Actualizada");

    await window.dbvDataView.reset();
    expect(reloadBtn.classList.contains("hidden")).toBe(true);
    delete window.__TAURI__;
  });
});
