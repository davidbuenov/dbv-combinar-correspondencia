// =============================================================================
// dbv-combinar-correspondencia — Tests de la consola de actividad en tiempo real
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-11

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';

const consoleScript = fs.readFileSync(path.resolve('src/views/consolePanel.js'), 'utf8');

function mountConsoleDom() {
  document.body.innerHTML = `
    <section id="console-drawer" class="console-drawer console-drawer--collapsed">
      <button id="btn-console-toggle" aria-expanded="false"></button>
      <span id="console-count">0</span>
      <div id="console-progress-fill"></div>
      <span id="console-progress-label"></span>
      <button data-console-filter="all" class="active"></button>
      <button data-console-filter="error"></button>
      <button id="btn-console-clear"></button>
      <div id="console-entries"></div>
    </section>
  `;
  delete window.dbvConsole;
  window.eval(consoleScript);
  window.dbvConsole.init();
  return window.dbvConsole;
}

describe('Consola de actividad en tiempo real (@spec REQ-11)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('registra eventos, filtra por nivel y actualiza progreso/ETA', () => {
    const api = mountConsoleDom();
    api.log('info', 'Inicio del lote');
    api.log('ok', 'Enviado a alumno@uma.es');
    api.log('error', 'Fallo SMTP temporal');

    expect(api.getEntries().length).toBe(3);
    expect(document.querySelectorAll('.console-entry').length).toBe(3);
    expect(document.querySelector('#console-count').textContent).toContain('3');
    expect(document.querySelector('#console-count').textContent).toContain('1 err');

    api.setFilter('error');
    expect(document.querySelectorAll('.console-entry').length).toBe(1);

    api.setProgress(5, 20, '00:45');
    expect(document.querySelector('#console-progress-fill').style.width).toBe('25%');
    expect(document.querySelector('#console-progress-label').textContent).toBe('5/20 (25%) · 00:45');

    api.clear();
    expect(api.getEntries().length).toBe(0);
    expect(document.querySelectorAll('.console-entry').length).toBe(0);
  });
});
