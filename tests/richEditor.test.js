// =============================================================================
// dbv-combinar-correspondencia — Tests del editor WYSIWYG y píldoras {{Campo}}
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-02, RNF-02

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';

const purifyScript = fs.readFileSync(path.resolve('src/vendor/purify.min.js'), 'utf8');
const editorScript = fs.readFileSync(path.resolve('src/views/richEditor.js'), 'utf8');

function loadEditor() {
  window.eval(purifyScript);
  delete window.dbvRichEditor;
  window.eval(editorScript);
  return window.dbvRichEditor;
}

describe('Editor visual WYSIWYG con campos {{Campo}} (@spec REQ-02, RNF-02)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="host"></div>';
  });

  it('convierte {{Campo}} en píldoras visuales y las serializa de vuelta a {{Campo}} limpio', () => {
    const api = loadEditor();
    const host = document.querySelector('#host');
    const editor = api.createRichEditor(host);
    editor.setFields(['Nombre', 'Nota']);
    editor.setValue({
      isHtml: true,
      bodyHtml: '<p>Estimado <b>{{Nombre}}</b>, tu nota es {{Nota}}.</p>',
    });

    const pills = host.querySelectorAll('.merge-field');
    expect(pills.length).toBe(2);
    expect(pills[0].getAttribute('data-field')).toBe('Nombre');
    expect(pills[1].getAttribute('data-field')).toBe('Nota');

    const serialized = editor.getValue();
    expect(serialized.isHtml).toBe(true);
    expect(serialized.bodyHtml).toContain('{{Nombre}}');
    expect(serialized.bodyHtml).toContain('{{Nota}}');
    expect(serialized.bodyHtml).not.toContain('merge-field');
  });

  it('sanitiza scripts maliciosos en HTML con DOMPurify (@spec RNF-02)', () => {
    const api = loadEditor();
    const clean = api.sanitizeHtml('<p>Hola {{Nombre}}</p><script>alert(1)</script><img src=x onerror=alert(2)>');
    expect(clean).toContain('Hola {{Nombre}}');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
  });

  it('conserva el contenido al cambiar Visual -> HTML -> Texto -> Visual (@spec REQ-02)', () => {
    const api = loadEditor();
    const host = document.querySelector('#host');
    const editor = api.createRichEditor(host);
    editor.setValue({
      isHtml: true,
      bodyHtml: '<p>Hola <strong>{{Nombre}}</strong></p>',
    });
    editor.switchMode('html');
    editor.switchMode('text');
    editor.switchMode('visual');
    const finalVal = editor.getValue();
    expect(finalVal.bodyHtml).toContain('{{Nombre}}');
    expect(finalVal.bodyHtml).toContain('Hola');
  });
});
