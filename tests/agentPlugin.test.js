// =============================================================================
// dbv-combinar-correspondencia — Validación del paquete Agent Plugin 1.0.0
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-12

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Empaquetado Agent Plugins 1.0.0 (@spec REQ-12)', () => {
  it('plugin.json y mcp.json cumplen el esquema 1.0.0 sin rutas absolutas', () => {
    const pluginJson = JSON.parse(fs.readFileSync(path.resolve('agent-plugin/plugin.json'), 'utf8'));
    const mcpJson = JSON.parse(fs.readFileSync(path.resolve('agent-plugin/mcp.json'), 'utf8'));
    const skillMd = fs.readFileSync(
      path.resolve('agent-plugin/skills/combinar-correspondencia/SKILL.md'),
      'utf8'
    );

    expect(pluginJson.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
    expect(pluginJson.name).toBe('dbv-combinar-correspondencia-plugin');
    expect(pluginJson.license).toBe('MIT');

    expect(mcpJson.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/mcp.schema.json');
    const stdio = mcpJson.mcpServers['dbv-combinar-correspondencia-stdio'];
    expect(stdio.type).toBe('stdio');
    expect(stdio.command).toContain('${PLUGIN_ROOT}');
    expect(stdio.env.DBV_PLUGIN_DATA).toContain('${PLUGIN_DATA}');
    expect(JSON.stringify(mcpJson)).not.toMatch(/[A-Z]:\\\\|\/Users\/|\/home\//);

    expect(skillMd).toContain('combinar-correspondencia');
    expect(skillMd).toContain('Solo Borradores');
  });
});
