// =============================================================================
// dbv-combinar-correspondencia — Despachador JSON-RPC 2.0 y herramientas MCP
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-12

use std::path::Path;

use serde_json::{json, Value};

use crate::domain::attachments::resolve_attachments_for_row;
use crate::domain::project::{load_project, save_project};
use crate::domain::spreadsheet::load_dataset;
use crate::domain::template::{find_missing_fields, render_template};
use crate::domain::typst_engine::{check_typst_status, starter_templates};

use super::McpContext;

/// Lista de herramientas MCP expuestas por la aplicación (@spec REQ-12).
pub fn tool_definitions() -> Value {
    json!([
        {
            "name": "load_spreadsheet",
            "description": "Carga un archivo Excel (.xlsx/.xls/.ods) o CSV en el contexto MCP y devuelve columnas y resumen de validación.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "Ruta al archivo Excel o CSV" },
                    "sheet": { "type": "string", "description": "Nombre opcional de la hoja Excel" }
                },
                "required": ["path"]
            }
        },
        {
            "name": "inspect_batch",
            "description": "Inspecciona el lote cargado: cabeceras, total de filas, correos inválidos y muestra anonimizada.",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "validate_attachments",
            "description": "Verifica en disco los adjuntos genéricos y patrones configurados para las filas seleccionadas.",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "set_email_template",
            "description": "Actualiza el asunto y cuerpo HTML/texto de la plantilla de correo usando campos {{Columna}}.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "subject": { "type": "string" },
                    "bodyHtml": { "type": "string" },
                    "bodyText": { "type": "string" },
                    "isHtml": { "type": "boolean" }
                },
                "required": ["subject"]
            }
        },
        {
            "name": "preview_email",
            "description": "Resuelve la plantilla de correo y adjuntos para una fila concreta (base 1).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "rowIndex": { "type": "integer", "minimum": 1 }
                },
                "required": ["rowIndex"]
            }
        },
        {
            "name": "list_typst_templates",
            "description": "Devuelve las plantillas Typst (.typ) integradas y comprueba si el binario `typst` está disponible.",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "save_project",
            "description": "Guarda la configuración actual del proyecto en un fichero .dbvmail.json (sin credenciales).",
            "inputSchema": {
                "type": "object",
                "properties": { "path": { "type": "string" } },
                "required": ["path"]
            }
        },
        {
            "name": "load_project",
            "description": "Carga un fichero .dbvmail.json en el contexto MCP.",
            "inputSchema": {
                "type": "object",
                "properties": { "path": { "type": "string" } },
                "required": ["path"]
            }
        }
    ])
}

/// Procesa una petición JSON-RPC 2.0 MCP completa (`initialize`, `tools/list`, `tools/call`) (@spec REQ-12).
pub fn handle_jsonrpc(ctx: &McpContext, req: &Value) -> Value {
    let id = req.get("id").cloned().unwrap_or(Value::Null);
    let method = req.get("method").and_then(Value::as_str).unwrap_or("");

    let response = match method {
        "initialize" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": { "tools": {} },
                "serverInfo": {
                    "name": "dbv-combinar-correspondencia",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }
        }),
        "tools/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": { "tools": tool_definitions() }
        }),
        "tools/call" => {
            let name = req
                .pointer("/params/name")
                .and_then(Value::as_str)
                .unwrap_or("");
            let args = req
                .pointer("/params/arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            match execute_tool(ctx, name, &args) {
                Ok(payload) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{
                            "type": "text",
                            "text": serde_json::to_string_pretty(&payload).unwrap_or_default()
                        }],
                        "isError": false
                    }
                }),
                Err(err) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{ "type": "text", "text": err }],
                        "isError": true
                    }
                }),
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("método MCP no soportado: {method}") }
        }),
    };
    response
}

fn execute_tool(ctx: &McpContext, name: &str, args: &Value) -> Result<Value, String> {
    // Barrera dura de seguridad (@spec REQ-12): nunca permitir envío masivo autónomo vía MCP.
    if name.to_ascii_lowercase().contains("send") {
        return Err(
            "Política de seguridad (REQ-12): las herramientas MCP no pueden ejecutar envíos masivos reales \
             sin confirmación explícita del usuario en la interfaz gráfica."
                .to_string(),
        );
    }

    let result = match name {
        "load_spreadsheet" => {
            let path = args
                .get("path")
                .and_then(Value::as_str)
                .ok_or_else(|| "falta el parámetro `path`".to_string())?;
            let sheet = args.get("sheet").and_then(Value::as_str);
            let ds = load_dataset(Path::new(path), sheet)?;
            let summary = json!({
                "sourcePath": ds.source_path,
                "activeSheet": ds.active_sheet,
                "headers": ds.headers,
                "emailColumn": ds.email_column,
                "totalRows": ds.rows.len(),
                "invalidEmails": ds.rows.iter().filter(|r| !r.email_valid).count()
            });
            *ctx.dataset.lock().unwrap_or_else(|p| p.into_inner()) = Some(ds);
            summary
        }
        "inspect_batch" => {
            let guard = ctx.dataset.lock().unwrap_or_else(|p| p.into_inner());
            let Some(ds) = guard.as_ref() else {
                return Err("no hay ningún lote cargado todavía".to_string());
            };
            json!({
                "sourcePath": ds.source_path,
                "headers": ds.headers,
                "emailColumn": ds.email_column,
                "totalRows": ds.rows.len(),
                "selectedRows": ds.rows.iter().filter(|r| r.selected).count(),
                "invalidEmails": ds.rows.iter().filter(|r| !r.email_valid).count()
            })
        }
        "validate_attachments" => {
            let ds = ctx
                .dataset
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .clone()
                .ok_or_else(|| "no hay ningún lote cargado".to_string())?;
            let proj = ctx.project.lock().unwrap_or_else(|p| p.into_inner()).clone();
            let mut missing_total = 0usize;
            for row in ds.rows.iter().filter(|r| r.selected) {
                let resolved = resolve_attachments_for_row(&proj.attachments, &row.values);
                missing_total += resolved.iter().filter(|a| !a.exists).count();
            }
            json!({ "checkedRows": ds.rows.len(), "missingAttachments": missing_total })
        }
        "set_email_template" => {
            let mut proj = ctx.project.lock().unwrap_or_else(|p| p.into_inner());
            if let Some(s) = args.get("subject").and_then(Value::as_str) {
                proj.mail_template.subject = s.to_string();
            }
            if let Some(h) = args.get("bodyHtml").and_then(Value::as_str) {
                proj.mail_template.body_html = h.to_string();
            }
            if let Some(t) = args.get("bodyText").and_then(Value::as_str) {
                proj.mail_template.body_text = t.to_string();
            }
            if let Some(flag) = args.get("isHtml").and_then(Value::as_bool) {
                proj.mail_template.is_html = flag;
            }
            let headers = ctx
                .dataset
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .as_ref()
                .map(|d| d.headers.clone())
                .unwrap_or_default();
            let missing = if headers.is_empty() {
                Vec::new()
            } else {
                find_missing_fields(&proj.mail_template.subject, &headers)
            };
            json!({ "updated": true, "missingSubjectFields": missing })
        }
        "preview_email" => {
            let row_index = args
                .get("rowIndex")
                .and_then(Value::as_u64)
                .ok_or_else(|| "falta `rowIndex`".to_string())? as usize;
            let ds = ctx
                .dataset
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .clone()
                .ok_or_else(|| "no hay ningún lote cargado".to_string())?;
            let row = ds
                .rows
                .iter()
                .find(|r| r.index == row_index)
                .ok_or_else(|| format!("fila #{row_index} no encontrada"))?;
            let proj = ctx.project.lock().unwrap_or_else(|p| p.into_inner()).clone();
            json!({
                "rowIndex": row_index,
                "subject": render_template(&proj.mail_template.subject, &row.values),
                "bodyHtml": render_template(&proj.mail_template.body_html, &row.values),
                "attachments": resolve_attachments_for_row(&proj.attachments, &row.values)
            })
        }
        "list_typst_templates" => {
            json!({
                "typst": check_typst_status(None, None),
                "templates": starter_templates()
            })
        }
        "save_project" => {
            let path = args
                .get("path")
                .and_then(Value::as_str)
                .ok_or_else(|| "falta `path`".to_string())?;
            let proj = ctx.project.lock().unwrap_or_else(|p| p.into_inner()).clone();
            save_project(Path::new(path), &proj)?;
            json!({ "saved": path })
        }
        "load_project" => {
            let path = args
                .get("path")
                .and_then(Value::as_str)
                .ok_or_else(|| "falta `path`".to_string())?;
            let proj = load_project(Path::new(path))?;
            *ctx.project.lock().unwrap_or_else(|p| p.into_inner()) = proj;
            json!({ "loaded": path })
        }
        other => return Err(format!("herramienta MCP desconocida: {other}")),
    };
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-12
    #[test]
    fn mcp_lists_tools_and_blocks_autonomous_sending() {
        let ctx = McpContext::default();
        let list_res = handle_jsonrpc(&ctx, &json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }));
        assert!(list_res.pointer("/result/tools").and_then(Value::as_array).unwrap().len() >= 6);

        let blocked = handle_jsonrpc(
            &ctx,
            &json!({
                "jsonrpc": "2.0",
                "id": 2,
                "method": "tools/call",
                "params": { "name": "send_mail_batch", "arguments": {} }
            }),
        );
        assert_eq!(blocked.pointer("/result/isError"), Some(&Value::Bool(true)));
        let text = blocked.pointer("/result/content/0/text").and_then(Value::as_str).unwrap_or("");
        assert!(text.contains("REQ-12"));
    }
}
