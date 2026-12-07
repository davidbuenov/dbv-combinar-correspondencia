// =============================================================================
// dbv-combinar-correspondencia — Tests del puente de menús nativos en macOS
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const indexHtml = fs.readFileSync(path.resolve("src/index.html"), "utf8");
const i18nScript = fs.readFileSync(path.resolve("src/i18n.js"), "utf8");
const nativeMenuScript = fs.readFileSync(path.resolve("src/nativeMenu.js"), "utf8");

function bootDom() {
  document.documentElement.innerHTML = indexHtml;
  document.body.classList.remove("native-menus");
  window.eval(i18nScript);
  window.eval(nativeMenuScript);
}

describe("Menús nativos de macOS (@spec REQ-13)", () => {
  it("convierte aceleradores y limpia sufijos (Ctrl+X) para macOS", () => {
    bootDom();
    const api = window.dbvNativeMenu;
    expect(api.toAccelerator("Mod-o")).toBe("CmdOrCtrl+O");
    expect(api.toAccelerator("Mod-Shift-o")).toBe("CmdOrCtrl+Shift+O");
    expect(api.toAccelerator("Mod-1")).toBe("CmdOrCtrl+1");
    expect(api.toAccelerator("Hyper-x")).toBeNull();
    expect(api.cleanNativeLabel("Abrir Excel / CSV… (Ctrl+O)")).toBe("Abrir Excel / CSV…");
  });

  it("no activa body.native-menus cuando enabled es false (Windows/Linux)", () => {
    bootDom();
    const publish = vi.fn();
    const ctrl = window.dbvNativeMenu.initNativeMenu({
      enabled: false,
      publish,
      listen: vi.fn(),
      t: window.dbvI18n.t,
    });
    expect(ctrl).toBeNull();
    expect(document.body.classList.contains("native-menus")).toBe(false);
    expect(publish).not.toHaveBeenCalled();
  });

  it("recoge Archivo, Herramientas y Preferencias del DOM, oculta .header-menu y despacha clics", () => {
    bootDom();
    const published = [];
    let registeredListener = null;
    const clicked = vi.fn();
    document.getElementById("menu-open-themes").addEventListener("click", clicked);

    const ctrl = window.dbvNativeMenu.initNativeMenu({
      enabled: true,
      publish: (spec) => {
        published.push(spec);
        return Promise.resolve();
      },
      listen: (event, cb) => {
        if (event === "menu-item") registeredListener = cb;
      },
      t: window.dbvI18n.t,
    });

    expect(ctrl).not.toBeNull();
    expect(document.body.classList.contains("native-menus")).toBe(true);
    expect(published.length).toBe(1);

    const menuIds = published[0].menus.map((m) => m.id);
    expect(menuIds).toEqual(["file", "tools", "prefs"]);

    const fileOpen = published[0].menus[0].items.find((i) => i.id === "file:menu-open-data");
    expect(fileOpen.accel).toBe("CmdOrCtrl+O");
    expect(fileOpen.label).not.toContain("Ctrl+O");

    expect(typeof registeredListener).toBe("function");
    expect(ctrl.activate("prefs:menu-open-themes")).toBe(true);
    expect(clicked).toHaveBeenCalledTimes(1);
  });
});
