// =============================================================================
// dbv-combinar-correspondencia — Tests del motor de 11 temas, slots rápidos y WCAG AA
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';

const themeScript = fs.readFileSync(path.resolve('src/theme.js'), 'utf8');

function loadTheme() {
  delete window.dbvTheme;
  window.eval(themeScript);
  return window.dbvTheme;
}

describe('Motor de temas familia DBV (10 curados + personalizado WCAG AA) (@spec REQ-13)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-id');
  });

  it('cambia inmediatamente entre los 11 temas, actualiza variables CSS y persiste', () => {
    const api = loadTheme();
    expect(api.ALL_THEME_IDS.length).toBe(11);

    api.setTheme('catppuccin-mocha');
    expect(document.documentElement.dataset.themeId).toBe('catppuccin-mocha');
    expect(document.documentElement.style.getPropertyValue('--bg-primary')).toBe('#1e1e2e');
    expect(localStorage.getItem('dbv-combinar:theme-id')).toBe('catppuccin-mocha');

    api.setTheme('sepia');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--bg-primary')).toBe('#faf3e0');

    api.setTheme('no-existe');
    expect(api.getTheme()).toBe('sepia');
  });

  it('personaliza los 3 botones rápidos de cabecera y calcula contraste WCAG 2.1', () => {
    const api = loadTheme();
    api.setThemeSlot(0, 'dracula');
    expect(api.getThemeSlots()[0]).toBe('dracula');

    const ratio = api.contrastRatio('#ffffff', '#000000');
    expect(ratio).toBeCloseTo(21, 0);
  });
});
