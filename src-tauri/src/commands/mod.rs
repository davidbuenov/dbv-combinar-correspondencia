// =============================================================================
// dbv-combinar-correspondencia — Comandos Tauri IPC (Datos, Docs, Preview, Correo, Lotes, MCP)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-01, REQ-02, REQ-03, REQ-04, REQ-05, REQ-06, REQ-07, REQ-08, REQ-09, REQ-10, REQ-11, REQ-12, REQ-14, REQ-15, REQ-16

use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::Ordering;
use std::sync::Arc;

use chrono::Utc;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::domain::attachments::{resolve_attachments_for_row, AttachmentConfig, ResolvedAttachment};
use crate::domain::docx_engine::merge_docx_batch;
use crate::domain::pdf_ops::{
    detect_page_count_anomalies, encrypt_pdf_aes256, scan_autofirma_signed, split_pdf_fixed,
    AutoFirmaMatch, PdfEncryptOptions,
};
use crate::domain::project::{load_project, save_project, MailMergeProject, MailTemplate};
use crate::domain::spreadsheet::{load_dataset, revalidate_emails, DataSet};
use crate::domain::template::{find_missing_fields, render_template};
use crate::domain::throttle::{backoff_delay_ms, estimate_total_seconds, next_delay_ms, ThrottleConfig};
use crate::domain::typst_engine::{
    check_typst_status, compile_batch_to_pdfs, compile_row_to_pdf, compile_row_to_svg_pages,
    launch_in_dbv_typst_editor, prepare_typst_for_external_editor, resolve_typst_binary,
    starter_templates, TypstBatchItem, TypstStarterTemplate, TypstStatus,
};
use crate::mail::accounts::{load_accounts, save_accounts, MailAccount};
use crate::mail::{dispatch_message, oauth, test_account, DeliveryOutcome, OutboundMessage};
use crate::mcp::transport;
use crate::state::{AppState, TypstPreviewPayload};

const MAX_ATTACHMENT_WARN_BYTES: u64 = 25 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecipientPreview {
    pub row_index: usize,
    pub to: String,
    pub email_valid: bool,
    pub cc: String,
    pub bcc: String,
    pub subject: String,
    pub body_html: String,
    pub body_text: String,
    pub attachments: Vec<ResolvedAttachment>,
    pub total_attachment_bytes: u64,
    pub missing_attachments: usize,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreflightSummary {
    pub total_selected: usize,
    pub valid_recipients: usize,
    pub invalid_emails: usize,
    pub rows_with_missing_attachments: usize,
    pub rows_over_size_limit: usize,
    pub expected_pdf_pages: Option<usize>,
    pub page_count_anomalies: usize,
    pub missing_template_fields: Vec<String>,
    pub problem_row_indices: Vec<usize>,
    pub estimated_seconds: u64,
    pub blocking_errors: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LogEvent {
    level: String,
    message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressEvent {
    current: usize,
    total: usize,
    eta: String,
}

fn emit_log(app: &AppHandle, level: &str, message: impl Into<String>) {
    let _ = app.emit(
        "batch-log",
        LogEvent {
            level: level.to_string(),
            message: message.into(),
        },
    );
}

fn emit_progress(app: &AppHandle, current: usize, total: usize, eta: String) {
    let _ = app.emit("batch-progress", ProgressEvent { current, total, eta });
}

fn strip_html_tags(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for ch in html.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

/// Carga un Excel o CSV en el estado compartido (@spec REQ-01).
#[tauri::command]
pub fn load_data_file(
    path: String,
    sheet: Option<String>,
    state: State<'_, AppState>,
) -> Result<DataSet, String> {
    let ds = load_dataset(Path::new(&path), sheet.as_deref())?;
    *state.dataset.lock().unwrap_or_else(|p| p.into_inner()) = Some(ds.clone());
    Ok(ds)
}

/// Cambia la columna de correo electrónico y revalida todas las filas (@spec REQ-01).
#[tauri::command]
pub fn set_email_column(column: String, state: State<'_, AppState>) -> Result<DataSet, String> {
    let mut guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
    let Some(ds) = guard.as_mut() else {
        return Err("no hay ningún archivo Excel/CSV cargado".to_string());
    };
    revalidate_emails(ds, &column)?;
    Ok(ds.clone())
}

/// Actualiza el estado seleccionado de una fila, un subconjunto filtrado o de todas (@spec REQ-01).
#[tauri::command]
pub fn set_row_selection(
    row_index: Option<usize>,
    row_indices: Option<Vec<usize>>,
    selected: bool,
    state: State<'_, AppState>,
) -> Result<DataSet, String> {
    let mut guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
    let Some(ds) = guard.as_mut() else {
        return Err("no hay ningún archivo Excel/CSV cargado".to_string());
    };
    if let Some(indices) = row_indices {
        let set: std::collections::HashSet<usize> = indices.into_iter().collect();
        for row in &mut ds.rows {
            if set.contains(&row.index) {
                row.selected = selected;
            }
        }
    } else {
        for row in &mut ds.rows {
            if row_index.is_none() || row_index == Some(row.index) {
                row.selected = selected;
            }
        }
    }
    Ok(ds.clone())
}

/// Limpia el dataset y proyecto cargados al cerrar proyecto (@spec REQ-19).
#[tauri::command]
pub fn clear_dataset(state: State<'_, AppState>) -> Result<(), String> {
    *state.dataset.lock().unwrap_or_else(|p| p.into_inner()) = None;
    *state.project.lock().unwrap_or_else(|p| p.into_inner()) = MailMergeProject::default();
    Ok(())
}

/// Sincroniza el proyecto activo en el estado compartido (@spec REQ-02).
#[tauri::command]
pub fn sync_project_state(
    project: MailMergeProject,
    state: State<'_, AppState>,
) -> Result<(), String> {
    *state.project.lock().unwrap_or_else(|p| p.into_inner()) = project;
    Ok(())
}

/// Guarda el proyecto `.dbvmail.json` en disco (@spec REQ-02).
#[tauri::command]
pub fn save_project_file(path: String, project: MailMergeProject) -> Result<(), String> {
    save_project(Path::new(&path), &project)
}

/// Carga un proyecto `.dbvmail.json` desde disco (@spec REQ-02).
#[tauri::command]
pub fn load_project_file(
    path: String,
    state: State<'_, AppState>,
) -> Result<MailMergeProject, String> {
    let project = load_project(Path::new(&path))?;
    *state.project.lock().unwrap_or_else(|p| p.into_inner()) = project.clone();
    Ok(project)
}

/// Comprueba disponibilidad de Typst en hilo asíncrono para no bloquear la UI en Windows (@spec REQ-04).
#[tauri::command]
pub async fn typst_status(app: AppHandle, custom_path: Option<String>) -> TypstStatus {
    let data_dir = app.path().app_data_dir().ok();
    check_typst_status(custom_path.as_deref(), data_dir.as_deref())
}

/// Devuelve plantillas Typst de ejemplo (@spec REQ-04).
#[tauri::command]
pub fn typst_starter_templates() -> Vec<TypstStarterTemplate> {
    starter_templates()
}

/// Lee una plantilla Typst (`.typ`) desde disco y devuelve su contenido y carpeta raíz (@spec REQ-04).
#[tauri::command]
pub fn typst_load_file(path: String) -> Result<serde_json::Value, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("el archivo «{path}» no existe"));
    }
    let content = std::fs::read_to_string(p)
        .map_err(|e| format!("no se pudo leer la plantilla .typ: {e}"))?;
    let root_dir = p
        .parent()
        .map(|d| d.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(serde_json::json!({ "path": path, "rootDir": root_dir, "content": content }))
}

/// Guarda una plantilla Typst (`.typ`) en disco (@spec REQ-04).
#[tauri::command]
pub fn typst_save_file(path: String, content: String) -> Result<String, String> {
    std::fs::write(&path, content)
        .map_err(|e| format!("no se pudo guardar la plantilla .typ: {e}"))?;
    Ok(path)
}

/// Compila un único PDF de vista previa con Typst para una fila concreta (@spec REQ-04).
#[tauri::command]
pub fn typst_compile_single(
    app: AppHandle,
    template_source: String,
    row_values: HashMap<String, String>,
    output_pdf: String,
    custom_path: Option<String>,
    template_root: Option<String>,
) -> Result<String, String> {
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let bin = resolve_typst_binary(custom_path.as_deref(), Some(&data_dir));
    let work_dir = data_dir.join("typst-work");
    let root_path = template_root.as_deref().filter(|s| !s.trim().is_empty()).map(Path::new);
    compile_row_to_pdf(
        &bin,
        &template_source,
        &row_values,
        Path::new(&output_pdf),
        &work_dir,
        root_path,
    )?;
    Ok(output_pdf)
}

/// Abre un archivo o carpeta local (o URL https://) en el visor/navegador nativo del SO (@spec REQ-15, REQ-16).
#[tauri::command]
pub fn open_path_in_os(app: AppHandle, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
        return app
            .opener()
            .open_url(trimmed, None::<&str>)
            .map_err(|e| format!("no se pudo abrir la URL «{trimmed}»: {e}"));
    }
    if trimmed.is_empty() || !Path::new(trimmed).exists() {
        return Err(format!("la ruta «{trimmed}» no existe en disco"));
    }
    app.opener()
        .open_path(trimmed, None::<&str>)
        .map_err(|e| format!("no se pudo abrir «{trimmed}»: {e}"))
}

/// Prepara `dbv.typ` (con datos de muestra de fila #1) y abre la plantilla en `DBV Typst Editor` (@spec REQ-15).
#[tauri::command]
pub fn open_in_typst_editor(
    path: String,
    source: Option<String>,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let sample_row: Option<HashMap<String, String>> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        guard
            .as_ref()
            .and_then(|ds| ds.rows.iter().find(|r| r.selected).or_else(|| ds.rows.first()))
            .map(|r| r.values.clone())
    };
    let typ_path = Path::new(&path);
    let content = match source {
        Some(src) => prepare_typst_for_external_editor(typ_path, &src, sample_row.as_ref())?,
        None => {
            let existing = std::fs::read_to_string(typ_path)
                .map_err(|e| format!("no se pudo leer la plantilla .typ: {e}"))?;
            prepare_typst_for_external_editor(typ_path, &existing, sample_row.as_ref())?
        }
    };
    let launched = launch_in_dbv_typst_editor(typ_path)?;
    Ok(serde_json::json!({ "launched": launched, "content": content }))
}

/// Compila la fila seleccionada en `row_offset` (0 = primera) o diseño vacío sin Excel a páginas SVG (@spec REQ-15).
#[tauri::command]
pub fn typst_preview_svg(
    app: AppHandle,
    template_source: String,
    custom_path: Option<String>,
    template_root: Option<String>,
    row_offset: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    let target_row: Option<HashMap<String, String>> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        guard.as_ref().and_then(|ds| {
            let selected: Vec<_> = ds.rows.iter().filter(|r| r.selected).collect();
            let list = if selected.is_empty() {
                ds.rows.iter().collect::<Vec<_>>()
            } else {
                selected
            };
            let idx = row_offset.unwrap_or(0).min(list.len().saturating_sub(1));
            list.get(idx).map(|r| r.values.clone())
        })
    };
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let bin = resolve_typst_binary(custom_path.as_deref(), Some(&data_dir));
    let work_dir = data_dir.join("typst-work");
    let root_path = template_root
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(Path::new);
    compile_row_to_svg_pages(&bin, &template_source, target_row.as_ref(), &work_dir, root_path)
}

/// Abre (o enfoca y actualiza) una ventana nativa desacoplada para la vista previa Typst (@spec REQ-15).
/// IMPORTANTE: debe ser `async` para no ejecutarse en el hilo principal de WebView2 en Windows (evita deadlock al crear ventanas).
#[tauri::command]
pub async fn open_typst_preview_window(
    app: AppHandle,
    pages: Vec<String>,
    row_offset: Option<usize>,
    total_rows: Option<usize>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let payload = TypstPreviewPayload {
        pages,
        row_offset: row_offset.unwrap_or(0),
        total_rows: total_rows.unwrap_or(0),
    };
    *state.preview_svg.lock().unwrap_or_else(|p| p.into_inner()) = payload.clone();
    if let Some(win) = app.get_webview_window("typst-preview") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        let _ = app.emit_to("typst-preview", "typst-preview-update", &payload);
        return Ok(());
    }
    tauri::WebviewWindowBuilder::new(
        &app,
        "typst-preview",
        tauri::WebviewUrl::App("typst-preview.html".into()),
    )
    .title("Vista previa Typst — DBV Combinar Correspondencia")
    .inner_size(760.0, 820.0)
    .min_inner_size(380.0, 320.0)
    .resizable(true)
    .build()
    .map_err(|e| format!("no se pudo abrir la ventana de vista previa: {e}"))?;
    Ok(())
}

/// Actualiza en vivo la ventana desacoplada de vista previa Typst si está abierta (@spec REQ-15).
#[tauri::command]
pub fn sync_typst_preview_window(
    app: AppHandle,
    pages: Vec<String>,
    row_offset: Option<usize>,
    total_rows: Option<usize>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let payload = TypstPreviewPayload {
        pages,
        row_offset: row_offset.unwrap_or(0),
        total_rows: total_rows.unwrap_or(0),
    };
    *state.preview_svg.lock().unwrap_or_else(|p| p.into_inner()) = payload.clone();
    if app.get_webview_window("typst-preview").is_some() {
        let _ = app.emit_to("typst-preview", "typst-preview-update", &payload);
    }
    Ok(())
}

/// Cierra la ventana desacoplada de vista previa Typst si está abierta y limpia su estado (@spec REQ-15).
#[tauri::command]
pub fn close_typst_preview_window(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    *state.preview_svg.lock().unwrap_or_else(|p| p.into_inner()) = TypstPreviewPayload::default();
    if let Some(win) = app.get_webview_window("typst-preview") {
        let _ = win.destroy();
    }
    Ok(())
}

/// Devuelve el estado actual de la vista previa a la ventana desacoplada al cargar (@spec REQ-15).
#[tauri::command]
pub fn get_typst_preview_pages(state: State<'_, AppState>) -> TypstPreviewPayload {
    state
        .preview_svg
        .lock()
        .unwrap_or_else(|p| p.into_inner())
        .clone()
}

/// Reenvía una acción (`prev` | `next` | `refresh`) desde la ventana desacoplada a la ventana principal (@spec REQ-15).
#[tauri::command]
pub fn typst_preview_command(app: AppHandle, action: String) -> Result<(), String> {
    let _ = app.emit_to("main", "typst-preview-control", action);
    Ok(())
}

/// Compila un lote completo de PDFs con Typst para las filas seleccionadas (o solo la primera si `only_first` es true) (@spec REQ-04, REQ-14, REQ-16).
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn typst_compile_batch(
    app: AppHandle,
    template_source: String,
    output_pattern: String,
    output_dir: String,
    custom_path: Option<String>,
    template_root: Option<String>,
    only_first: Option<bool>,
    state: State<'_, AppState>,
) -> Result<Vec<TypstBatchItem>, String> {
    let mut rows: Vec<(usize, HashMap<String, String>)> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        let Some(ds) = guard.as_ref() else {
            return Err("carga primero un archivo Excel/CSV".to_string());
        };
        ds.rows
            .iter()
            .filter(|r| r.selected)
            .map(|r| (r.index, r.values.clone()))
            .collect()
    };
    if only_first.unwrap_or(false) && rows.len() > 1 {
        rows.truncate(1);
    }

    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let bin = resolve_typst_binary(custom_path.as_deref(), Some(&data_dir));
    let work_dir = data_dir.join("typst-work");
    let root_path = template_root.as_deref().filter(|s| !s.trim().is_empty()).map(Path::new);
    emit_log(&app, "info", format!("Generando {} PDFs con Typst…", rows.len()));
    let results = compile_batch_to_pdfs(
        &bin,
        &template_source,
        &rows,
        &output_pattern,
        Path::new(&output_dir),
        &work_dir,
        root_path,
    )?;
    let ok_count = results.iter().filter(|r| r.ok).count();
    emit_log(&app, "ok", format!("Typst finalizado: {ok_count}/{} PDFs generados.", results.len()));
    Ok(results)
}

/// Combina una plantilla Word (.docx) conservando todo su formato y opcionalmente exporta a PDF (@spec REQ-04, REQ-14, REQ-16).
#[tauri::command]
pub fn docx_merge_batch(
    app: AppHandle,
    template_docx: String,
    output_pattern: String,
    output_dir: String,
    export_pdf: bool,
    only_first: Option<bool>,
    state: State<'_, AppState>,
) -> Result<Vec<TypstBatchItem>, String> {
    let mut rows: Vec<(usize, HashMap<String, String>)> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        let Some(ds) = guard.as_ref() else {
            return Err("carga primero un archivo Excel/CSV".to_string());
        };
        ds.rows
            .iter()
            .filter(|r| r.selected)
            .map(|r| (r.index, r.values.clone()))
            .collect()
    };
    if only_first.unwrap_or(false) && rows.len() > 1 {
        rows.truncate(1);
    }

    emit_log(
        &app,
        "info",
        format!(
            "Combinando plantilla Word (.docx) para {} filas{}…",
            rows.len(),
            if export_pdf { " + exportando a PDF" } else { "" }
        ),
    );
    let results = merge_docx_batch(
        Path::new(&template_docx),
        &rows,
        &output_pattern,
        Path::new(&output_dir),
        export_pdf,
    )?;
    let ok_count = results.iter().filter(|r| r.ok).count();
    emit_log(&app, "ok", format!("Word (.docx) finalizado: {ok_count}/{} documentos generados.", results.len()));
    Ok(results)
}

/// Divide un PDF multipágina cada `pages_per_doc` páginas (@spec REQ-05).
#[tauri::command]
pub fn split_pdf_batch(
    input_pdf: String,
    pages_per_doc: usize,
    output_dir: String,
    name_pattern: String,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    let filenames: Vec<String> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        match guard.as_ref() {
            Some(ds) => ds
                .rows
                .iter()
                .filter(|r| r.selected)
                .map(|r| render_template(&name_pattern, &r.values))
                .collect(),
            None => Vec::new(),
        }
    };
    let created = split_pdf_fixed(
        Path::new(&input_pdf),
        pages_per_doc,
        Path::new(&output_dir),
        &filenames,
    )?;
    let paths = created
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    Ok(paths)
}

/// Cifra un lote de PDFs con AES-256 usando contraseña común o columna del Excel (@spec REQ-06, REQ-07).
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub fn encrypt_pdf_batch(
    input_dir: String,
    output_dir: String,
    file_pattern: String,
    common_password: Option<String>,
    password_column: Option<String>,
    allow_print: bool,
    allow_copy: bool,
    allow_modify: bool,
    force_if_signed: bool,
    state: State<'_, AppState>,
) -> Result<Vec<TypstBatchItem>, String> {
    let rows: Vec<(usize, HashMap<String, String>)> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        let Some(ds) = guard.as_ref() else {
            return Err("carga primero un archivo Excel/CSV".to_string());
        };
        ds.rows
            .iter()
            .filter(|r| r.selected)
            .map(|r| (r.index, r.values.clone()))
            .collect()
    };

    let mut items = Vec::with_capacity(rows.len());
    for (row_index, values) in rows {
        let name = render_template(&file_pattern, &values);
        let src = Path::new(&input_dir).join(&name);
        let dst = Path::new(&output_dir).join(&name);
        let pwd = if let Some(col) = password_column.as_deref().filter(|c| !c.trim().is_empty()) {
            values.get(col).cloned().unwrap_or_default()
        } else {
            common_password.clone().unwrap_or_default()
        };
        let opts = PdfEncryptOptions {
            user_password: pwd.clone(),
            owner_password: pwd,
            allow_print,
            allow_copy,
            allow_modify,
            force_if_signed,
        };
        match encrypt_pdf_aes256(&src, &dst, &opts) {
            Ok(()) => items.push(TypstBatchItem {
                row_index,
                output_path: dst.to_string_lossy().into_owned(),
                ok: true,
                error: None,
                page_count: None,
            }),
            Err(err) => items.push(TypstBatchItem {
                row_index,
                output_path: dst.to_string_lossy().into_owned(),
                ok: false,
                error: Some(err),
                page_count: None,
            }),
        }
    }
    Ok(items)
}

/// Escanea PDFs firmados por AutoFirma en Fase 2 (@spec REQ-07).
#[tauri::command]
pub fn scan_signed_pdfs(
    signed_dir: String,
    suffix: String,
    stem_pattern: String,
    state: State<'_, AppState>,
) -> Result<Vec<AutoFirmaMatch>, String> {
    let expected: Vec<(usize, String)> = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        let Some(ds) = guard.as_ref() else {
            return Err("carga primero un archivo Excel/CSV".to_string());
        };
        ds.rows
            .iter()
            .filter(|r| r.selected)
            .map(|r| (r.index, render_template(&stem_pattern, &r.values)))
            .collect()
    };
    scan_autofirma_signed(Path::new(&signed_dir), &suffix, &expected)
}

/// Genera la vista previa resuelta de un destinatario concreto (@spec REQ-10).
#[tauri::command]
pub fn preview_recipient(
    row_index: usize,
    mail_template: MailTemplate,
    attachments: AttachmentConfig,
    state: State<'_, AppState>,
) -> Result<RecipientPreview, String> {
    let (email_col, row) = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        let Some(ds) = guard.as_ref() else {
            return Err("no hay datos cargados".to_string());
        };
        let found = ds
            .rows
            .iter()
            .find(|r| r.index == row_index)
            .cloned()
            .ok_or_else(|| format!("fila #{row_index} no encontrada"))?;
        (ds.email_column.clone(), found)
    };

    let to = email_col
        .as_deref()
        .and_then(|c| row.values.get(c))
        .cloned()
        .unwrap_or_default();
    let subject = render_template(&mail_template.subject, &row.values);
    let body_html = render_template(&mail_template.body_html, &row.values);
    let body_text = if mail_template.is_html {
        strip_html_tags(&body_html)
    } else {
        render_template(&mail_template.body_text, &row.values)
    };
    let cc = render_template(&mail_template.cc, &row.values);
    let bcc = render_template(&mail_template.bcc, &row.values);
    let resolved = resolve_attachments_for_row(&attachments, &row.values);
    let total_bytes: u64 = resolved.iter().filter(|a| a.exists).map(|a| a.size_bytes).sum();
    let missing = resolved.iter().filter(|a| !a.exists).count();

    let mut warnings = Vec::new();
    if !row.email_valid {
        warnings.push("Dirección de correo inválida o vacía".to_string());
    }
    if missing > 0 {
        warnings.push(format!("Faltan {missing} adjunto(s) en disco"));
    }
    if total_bytes > MAX_ATTACHMENT_WARN_BYTES {
        warnings.push("El tamaño total de adjuntos supera 25 MB (límite habitual de Gmail/M365)".to_string());
    }

    Ok(RecipientPreview {
        row_index,
        to,
        email_valid: row.email_valid,
        cc,
        bcc,
        subject,
        body_html,
        body_text,
        attachments: resolved,
        total_attachment_bytes: total_bytes,
        missing_attachments: missing,
        warnings,
    })
}

/// Ejecuta la validación previa (Preflight) de todo el lote seleccionado (@spec REQ-10).
#[tauri::command]
pub fn run_preflight(
    mail_template: MailTemplate,
    attachments: AttachmentConfig,
    throttle: ThrottleConfig,
    state: State<'_, AppState>,
) -> Result<PreflightSummary, String> {
    let ds = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        guard
            .clone()
            .ok_or_else(|| "no hay ningún archivo Excel/CSV cargado".to_string())?
    };

    let selected_rows: Vec<_> = ds.rows.iter().filter(|r| r.selected).collect();
    let mut invalid_emails = 0usize;
    let mut rows_missing_att = 0usize;
    let mut rows_over_size = 0usize;
    let mut problem_row_indices = Vec::new();
    let mut per_source_pages: HashMap<String, Vec<(usize, usize)>> = HashMap::new();

    for row in &selected_rows {
        let mut has_problem = false;
        if !row.email_valid {
            invalid_emails += 1;
            has_problem = true;
        }
        let resolved = resolve_attachments_for_row(&attachments, &row.values);
        if resolved.iter().any(|a| !a.exists) {
            rows_missing_att += 1;
            has_problem = true;
        }
        let bytes: u64 = resolved.iter().filter(|a| a.exists).map(|a| a.size_bytes).sum();
        if bytes > MAX_ATTACHMENT_WARN_BYTES {
            rows_over_size += 1;
        }
        // Conteo de páginas solo para PDFs personalizados (excluye adjuntos comunes idénticos) (@spec REQ-14).
        for att in resolved.iter().filter(|a| a.exists && a.source != "common") {
            if let Some(pages) = att.page_count {
                per_source_pages
                    .entry(att.source.clone())
                    .or_default()
                    .push((row.index, pages));
            }
        }
        if has_problem {
            problem_row_indices.push(row.index);
        }
    }

    let mut expected_pdf_pages: Option<usize> = None;
    let mut anomaly_rows: Vec<(usize, usize)> = Vec::new();
    for entries in per_source_pages.values() {
        let (mode_pages, anomalies) = detect_page_count_anomalies(entries);
        if expected_pdf_pages.is_none() {
            expected_pdf_pages = mode_pages;
        }
        for (idx, pages) in anomalies {
            anomaly_rows.push((idx, pages));
            if !problem_row_indices.contains(&idx) {
                problem_row_indices.push(idx);
            }
        }
    }
    problem_row_indices.sort_unstable();
    let page_count_anomalies = anomaly_rows.len();

    let mut missing_fields = find_missing_fields(&mail_template.subject, &ds.headers);
    let body_src = if mail_template.is_html {
        &mail_template.body_html
    } else {
        &mail_template.body_text
    };
    for f in find_missing_fields(body_src, &ds.headers) {
        if !missing_fields.contains(&f) {
            missing_fields.push(f);
        }
    }

    let mut blocking_errors = Vec::new();
    let mut warnings = Vec::new();
    if selected_rows.is_empty() {
        blocking_errors.push("No hay filas seleccionadas para enviar".to_string());
    }
    if mail_template.subject.trim().is_empty() {
        blocking_errors.push("El asunto del correo está vacío".to_string());
    }
    if invalid_emails > 0 {
        warnings.push(format!("{invalid_emails} fila(s) tienen correo inválido y se omitirán"));
    }
    if rows_missing_att > 0 {
        warnings.push(format!("{rows_missing_att} fila(s) tienen adjuntos faltantes en disco"));
    }
    if rows_over_size > 0 {
        warnings.push(format!("{rows_over_size} fila(s) superan los 25 MB en adjuntos"));
    }
    if page_count_anomalies > 0 {
        let mode_txt = expected_pdf_pages
            .map(|p| format!("{p} pág."))
            .unwrap_or_else(|| "la moda".to_string());
        let sample_rows: String = anomaly_rows
            .iter()
            .take(5)
            .map(|(idx, p)| format!("#{idx} ({p} págs.)"))
            .collect::<Vec<_>>()
            .join(", ");
        warnings.push(format!(
            "{page_count_anomalies} PDF(s) tienen distinto número de páginas respecto a {mode_txt}: {sample_rows}"
        ));
    }
    if !missing_fields.is_empty() {
        warnings.push(format!("Campos no encontrados en el Excel: {}", missing_fields.join(", ")));
    }

    let valid_recipients = selected_rows.len().saturating_sub(invalid_emails);
    let estimated_seconds = estimate_total_seconds(&throttle, valid_recipients);

    Ok(PreflightSummary {
        total_selected: selected_rows.len(),
        valid_recipients,
        invalid_emails,
        rows_with_missing_attachments: rows_missing_att,
        rows_over_size_limit: rows_over_size,
        expected_pdf_pages,
        page_count_anomalies,
        missing_template_fields: missing_fields,
        problem_row_indices,
        estimated_seconds,
        blocking_errors,
        warnings,
    })
}

/// Indica al frontend si el binario trae Client IDs OAuth2 integrados en compilación (@spec REQ-08).
#[tauri::command]
pub fn mail_oauth_defaults() -> serde_json::Value {
    let has_google = !oauth::built_in_google_client_id().is_empty();
    let has_microsoft = !oauth::built_in_microsoft_client_id().is_empty();
    serde_json::json!({
        "hasGoogleClientId": has_google,
        "hasMicrosoftClientId": has_microsoft
    })
}

/// Detecta las cuentas ya configuradas en el Outlook clásico instalado en Windows (@spec REQ-08).
#[tauri::command]
pub fn mail_detect_outlook_accounts() -> Result<Vec<serde_json::Value>, String> {
    #[cfg(windows)]
    {
        let accounts = crate::mail::outlook_com::list_outlook_accounts()?;
        let out = accounts
            .into_iter()
            .map(|a| serde_json::json!({ "displayName": a.display_name, "smtpAddress": a.smtp_address }))
            .collect();
        Ok(out)
    }
    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
}

/// Lista los perfiles de cuenta de correo guardados (@spec REQ-08).
#[tauri::command]
pub fn mail_list_accounts(app: AppHandle) -> Result<Vec<MailAccount>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    load_accounts(&dir)
}

/// Guarda o actualiza una cuenta de correo y custodia su contraseña en `keyring` (@spec REQ-08, RNF-02).
#[tauri::command]
pub fn mail_save_account(
    app: AppHandle,
    account: MailAccount,
    secret: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<MailAccount>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let mut accounts = load_accounts(&dir)?;
    if let Some(pwd) = secret.filter(|s| !s.is_empty()) {
        state.mail_secrets.set(&account.secret_key(), &pwd);
    }
    if let Some(existing) = accounts.iter_mut().find(|a| a.id == account.id) {
        *existing = account;
    } else {
        accounts.push(account);
    }
    save_accounts(&dir, &accounts)?;
    Ok(accounts)
}

/// Elimina una cuenta de correo y sus credenciales del llavero (@spec REQ-08).
#[tauri::command]
pub fn mail_delete_account(
    app: AppHandle,
    account_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<MailAccount>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let mut accounts = load_accounts(&dir)?;
    if let Some(acc) = accounts.iter().find(|a| a.id == account_id) {
        state.mail_secrets.delete(&acc.secret_key());
        state.mail_secrets.delete(&acc.oauth_token_key());
    }
    accounts.retain(|a| a.id != account_id);
    save_accounts(&dir, &accounts)?;
    Ok(accounts)
}

/// Inicia sesión OAuth2 PKCE abriendo el navegador del sistema (@spec REQ-08).
#[tauri::command]
pub async fn mail_oauth_login(
    app: AppHandle,
    account_id: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let accounts = load_accounts(&dir)?;
    let account = accounts
        .into_iter()
        .find(|a| a.id == account_id)
        .ok_or_else(|| "cuenta no encontrada".to_string())?;

    let opener = app.clone();
    oauth::authorize_interactive(&account, &state.mail_secrets, move |url| {
        tauri_plugin_opener::OpenerExt::opener(&opener)
            .open_url(url, None::<&str>)
            .map_err(|e| format!("no se pudo abrir el navegador para OAuth2: {e}"))
    })
    .await?;
    Ok("Sesión OAuth2 completada y guardada en el llavero del sistema.".to_string())
}

/// Prueba la conexión de una cuenta de correo (@spec REQ-08).
#[tauri::command]
pub async fn mail_test_account(
    app: AppHandle,
    account_id: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let accounts = load_accounts(&dir)?;
    let account = accounts
        .into_iter()
        .find(|a| a.id == account_id)
        .ok_or_else(|| "cuenta no encontrada".to_string())?;
    test_account(&account, &state.mail_secrets).await
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchRunRequest {
    pub account_id: String,
    pub mail_template: MailTemplate,
    pub attachments: AttachmentConfig,
    pub throttle: ThrottleConfig,
    pub drafts_only: bool,
    pub deferred_at_iso: Option<String>,
    pub only_rows: Option<Vec<usize>>,
}

/// Ejecuta el envío masivo o guardado de borradores con throttling, pausa/cancelación y consola en vivo (@spec REQ-08, REQ-09, REQ-11, RNF-03, RNF-04).
#[tauri::command]
pub async fn run_mail_batch(
    app: AppHandle,
    request: BatchRunRequest,
    state: State<'_, AppState>,
) -> Result<Vec<DeliveryOutcome>, String> {
    if state.batch_control.running.swap(true, Ordering::SeqCst) {
        return Err("ya hay un lote en ejecución".to_string());
    }
    state.batch_control.paused.store(false, Ordering::SeqCst);
    state.batch_control.cancelled.store(false, Ordering::SeqCst);

    let dir = app.path().app_data_dir().map_err(|e| {
        state.batch_control.running.store(false, Ordering::SeqCst);
        e.to_string()
    })?;
    let accounts = load_accounts(&dir).inspect_err(|_| {
        state.batch_control.running.store(false, Ordering::SeqCst);
    })?;
    let account = match accounts.into_iter().find(|a| a.id == request.account_id) {
        Some(acc) => acc,
        None => {
            state.batch_control.running.store(false, Ordering::SeqCst);
            return Err("selecciona una cuenta de correo válida".to_string());
        }
    };

    let ds = {
        let guard = state.dataset.lock().unwrap_or_else(|p| p.into_inner());
        match guard.clone() {
            Some(d) => d,
            None => {
                state.batch_control.running.store(false, Ordering::SeqCst);
                return Err("no hay ningún archivo Excel/CSV cargado".to_string());
            }
        }
    };

    let email_col = match ds.email_column.clone() {
        Some(c) => c,
        None => {
            state.batch_control.running.store(false, Ordering::SeqCst);
            return Err("selecciona la columna de correo electrónico".to_string());
        }
    };

    let targets: Vec<_> = ds
        .rows
        .into_iter()
        .filter(|r| {
            r.selected
                && request
                    .only_rows
                    .as_ref()
                    .is_none_or(|subset| subset.contains(&r.index))
        })
        .collect();

    let total = targets.len();
    let drafts_dir = dir.join("drafts-eml");
    let mode_label = if request.drafts_only { "SOLO BORRADORES" } else { "ENVÍO REAL" };
    emit_log(&app, "info", format!("Iniciando lote ({mode_label}) para {total} destinatario(s)…"));
    emit_progress(&app, 0, total, String::new());

    let mut outcomes = Vec::with_capacity(total);
    let mut processed = 0usize;

    for (idx, row) in targets.into_iter().enumerate() {
        while state.batch_control.paused.load(Ordering::SeqCst)
            && !state.batch_control.cancelled.load(Ordering::SeqCst)
        {
            tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        }
        if state.batch_control.cancelled.load(Ordering::SeqCst) {
            emit_log(&app, "warn", "Lote cancelado por el usuario.");
            break;
        }

        let to = row.values.get(&email_col).cloned().unwrap_or_default();
        if !row.email_valid {
            emit_log(&app, "warn", format!("Fila #{}: correo inválido «{to}», omitida.", row.index));
            outcomes.push(DeliveryOutcome {
                row_index: row.index,
                email: to,
                status: "skipped".to_string(),
                detail: "Correo inválido".to_string(),
                timestamp: Utc::now().to_rfc3339(),
            });
            processed += 1;
            emit_progress(&app, processed, total, String::new());
            continue;
        }

        let subject = render_template(&request.mail_template.subject, &row.values);
        let body_html = if request.mail_template.is_html {
            Some(render_template(&request.mail_template.body_html, &row.values))
        } else {
            None
        };
        let body_text = match &body_html {
            Some(h) => strip_html_tags(h),
            None => render_template(&request.mail_template.body_text, &row.values),
        };
        let resolved_att = resolve_attachments_for_row(&request.attachments, &row.values);
        let att_paths: Vec<String> = resolved_att
            .into_iter()
            .filter(|a| a.exists)
            .map(|a| a.path)
            .collect();

        let msg = OutboundMessage {
            from: account.email.clone(),
            to: to.clone(),
            cc: Some(render_template(&request.mail_template.cc, &row.values)),
            bcc: Some(render_template(&request.mail_template.bcc, &row.values)),
            reply_to: Some(render_template(&request.mail_template.reply_to, &row.values)),
            subject,
            body_html,
            body_text,
            attachments: att_paths,
            deferred_at_iso: request.deferred_at_iso.clone(),
        };

        let mut attempt = 0u32;
        let mut final_res = Err("sin intentar".to_string());
        while attempt <= request.throttle.max_retries {
            match dispatch_message(&account, &state.mail_secrets, &msg, request.drafts_only, &drafts_dir).await {
                Ok(detail) => {
                    final_res = Ok(detail);
                    break;
                }
                Err(err) => {
                    final_res = Err(err.clone());
                    if attempt < request.throttle.max_retries && !state.batch_control.cancelled.load(Ordering::SeqCst) {
                        let wait_ms = backoff_delay_ms(attempt);
                        emit_log(
                            &app,
                            "warn",
                            format!("Fila #{} ({to}): fallo transitorio ({err}). Reintentando en {} s…", row.index, wait_ms / 1000),
                        );
                        tokio::time::sleep(std::time::Duration::from_millis(wait_ms)).await;
                    }
                    attempt += 1;
                }
            }
        }

        match final_res {
            Ok(detail) => {
                emit_log(&app, "ok", format!("Fila #{} ({to}): {detail}", row.index));
                outcomes.push(DeliveryOutcome {
                    row_index: row.index,
                    email: to,
                    status: if request.drafts_only { "draft".to_string() } else { "sent".to_string() },
                    detail,
                    timestamp: Utc::now().to_rfc3339(),
                });
            }
            Err(err) => {
                emit_log(&app, "error", format!("Fila #{} ({to}): {err}", row.index));
                outcomes.push(DeliveryOutcome {
                    row_index: row.index,
                    email: to,
                    status: "error".to_string(),
                    detail: err,
                    timestamp: Utc::now().to_rfc3339(),
                });
            }
        }

        processed += 1;
        let remaining = total.saturating_sub(processed);
        let eta_secs = estimate_total_seconds(&request.throttle, remaining + 1);
        emit_progress(&app, processed, total, format!("ETA ~{}s", eta_secs));

        if idx + 1 < total && !state.batch_control.cancelled.load(Ordering::SeqCst) {
            let delay_ms = next_delay_ms(&request.throttle, processed);
            if delay_ms > 0 {
                emit_log(&app, "info", format!("Control de velocidad: esperando {} s antes del siguiente correo…", delay_ms / 1000));
                let mut waited = 0u64;
                while waited < delay_ms && !state.batch_control.cancelled.load(Ordering::SeqCst) {
                    let step = (delay_ms - waited).min(250);
                    tokio::time::sleep(std::time::Duration::from_millis(step)).await;
                    waited += step;
                }
            }
        }
    }

    state.batch_control.running.store(false, Ordering::SeqCst);
    *state.last_report.lock().unwrap_or_else(|p| p.into_inner()) = outcomes.clone();
    emit_log(&app, "ok", format!("Lote finalizado: {} registro(s) procesado(s).", outcomes.len()));
    Ok(outcomes)
}

/// Pausa, reanuda o cancela el lote en curso (@spec REQ-09).
#[tauri::command]
pub fn batch_control_action(action: String, state: State<'_, AppState>) -> Result<(), String> {
    match action.as_str() {
        "pause" => state.batch_control.paused.store(true, Ordering::SeqCst),
        "resume" => state.batch_control.paused.store(false, Ordering::SeqCst),
        "cancel" => state.batch_control.cancelled.store(true, Ordering::SeqCst),
        other => return Err(format!("acción de control desconocida: {other}")),
    }
    Ok(())
}

/// Exporta el último informe de ejecución a CSV o JSON (@spec REQ-11).
#[tauri::command]
pub fn export_batch_report(
    path: String,
    format: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let report = state.last_report.lock().unwrap_or_else(|p| p.into_inner()).clone();
    if format.eq_ignore_ascii_case("json") {
        let json = serde_json::to_string_pretty(&report)
            .map_err(|e| format!("error serializando JSON: {e}"))?;
        std::fs::write(&path, json).map_err(|e| format!("no se pudo guardar informe JSON: {e}"))?;
    } else {
        let mut wtr = csv::Writer::from_path(&path)
            .map_err(|e| format!("no se pudo crear informe CSV: {e}"))?;
        for item in &report {
            wtr.serialize(item)
                .map_err(|e| format!("error escribiendo fila CSV: {e}"))?;
        }
        wtr.flush().map_err(|e| format!("error cerrando CSV: {e}"))?;
    }
    Ok(path)
}

/// Arranca o detiene el servidor MCP Streamable HTTP en `127.0.0.1` (@spec REQ-12).
#[tauri::command]
pub async fn mcp_toggle_http_server(
    enable: bool,
    port: Option<u16>,
    state: State<'_, AppState>,
) -> Result<Option<u16>, String> {
    if !enable {
        let mut slot = state.mcp_http.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(tx) = slot.shutdown.take() {
            let _ = tx.send(());
        }
        slot.port = None;
        return Ok(None);
    }

    {
        let slot = state.mcp_http.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(running_port) = slot.port {
            return Ok(Some(running_port));
        }
    }

    let shared_state = Arc::new(crate::mcp::McpContext::from_state(&state));
    let requested_port = port.unwrap_or(3847);
    let (bound_port, shutdown_tx) = transport::start_http_server(requested_port, shared_state).await?;
    let mut slot = state.mcp_http.lock().unwrap_or_else(|p| p.into_inner());
    slot.port = Some(bound_port);
    slot.shutdown = Some(shutdown_tx);
    Ok(Some(bound_port))
}
