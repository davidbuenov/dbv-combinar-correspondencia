// =============================================================================
// dbv-combinar-correspondencia — Regresión: abrir IA / cambiar idioma no borra vistas
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-01, REQ-13, RF-IA-03

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const indexHtml = fs.readFileSync(path.resolve('src/index.html'), 'utf8');
const i18nScript = fs.readFileSync(path.resolve('src/i18n.js'), 'utf8');

describe('Regresión i18n y carga perezosa de IA (@spec REQ-01, RF-IA-03)', () => {
  it('los contenedores de vistas no tienen data-i18n y sobreviven a DBV_I18N.register()', () => {
    document.documentElement.innerHTML = indexHtml;
    const dataRoot = document.querySelector('#data-view-root');
    expect(dataRoot.hasAttribute('data-i18n')).toBe(false);

    // Simula tabla Excel ya cargada antes de abrir la IA
    const table = document.createElement('table');
    table.id = 'loaded-excel';
    dataRoot.append(table);

    window.eval(i18nScript);
    window.DBV_I18N.register({ es: { 'ai.test': 'hola' }, en: { 'ai.test': 'hi' } });
    window.DBV_I18N.setLang('en');

    expect(document.querySelector('#loaded-excel')).not.toBeNull();
  });
});
