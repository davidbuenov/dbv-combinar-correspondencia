// =============================================================================
// dbv-combinar-correspondencia — Punto de entrada de la aplicación Tauri
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================

#[cfg(desktop)]
pub mod ai;
pub mod commands;
pub mod domain;
pub mod mail;
pub mod mcp;
pub mod native_menu;
pub mod state;

#[cfg(target_os = "macos")]
mod macos_menu;

use std::path::{Path, PathBuf};

use tauri::Manager;

/// Plantilla inicial de bienvenida para el espacio de trabajo de la IA (@spec RF-IA-03).
const DEFAULT_WORKSPACE_README: &str = "# Espacio de trabajo — DBV Combinar Correspondencia\n\n\
Esta carpeta almacena tus plantillas de correo, plantillas Typst (.typ) y configuraciones de proyecto.\n";

/// Crea (si no existe) la carpeta de trabajo por defecto y la devuelve (@spec RNF-IA.3).
fn ensure_app_workspace(dir: &Path) -> Result<PathBuf, String> {
    if dir.as_os_str().is_empty() {
        return Err("la ruta de la carpeta de trabajo está vacía".to_string());
    }
    std::fs::create_dir_all(dir)
        .map_err(|e| format!("no se pudo crear la carpeta de trabajo: {e}"))?;
    let readme = dir.join("plantilla-ejemplo.md");
    if !readme.exists() {
        std::fs::write(&readme, DEFAULT_WORKSPACE_README)
            .map_err(|e| format!("no se pudo crear plantilla-ejemplo.md: {e}"))?;
    }
    let result = dir.to_path_buf();
    Ok(result)
}

/// Devuelve la carpeta de trabajo por defecto en `app_data_dir()` (@spec RNF-IA.3, REQ-13).
#[tauri::command]
fn app_workspace(app: tauri::AppHandle) -> Result<String, String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let dir = ensure_app_workspace(&base.join("workspace"))?;
    let result = dir.to_string_lossy().into_owned();
    Ok(result)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
#[allow(clippy::expect_used)]
pub fn run() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(state::AppState::default())
        .manage(native_menu::NativeMenuState::default())
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                for (label, secondary) in window.app_handle().webview_windows() {
                    if label != "main" {
                        let _ = secondary.destroy();
                    }
                }
            }
        });

    #[cfg(desktop)]
    {
        builder = builder
            .manage(ai::AiState::default())
            .manage(ai::acp::AcpState::default());
    }

    #[cfg(target_os = "macos")]
    {
        builder = builder
            .setup(|app| {
                macos_menu::install(app.handle())?;
                Ok(())
            })
            .on_menu_event(|app, event| {
                macos_menu::handle_event(app, event.id().as_ref());
            });
    }

    builder
        .invoke_handler(tauri::generate_handler![
            app_workspace,
            commands::load_data_file,
            commands::set_email_column,
            commands::set_row_selection,
            commands::clear_dataset,
            commands::sync_project_state,
            commands::save_project_file,
            commands::load_project_file,
            commands::typst_status,
            commands::typst_starter_templates,
            commands::typst_load_file,
            commands::typst_save_file,
            commands::typst_compile_single,
            commands::typst_compile_batch,
            commands::typst_preview_svg,
            commands::open_typst_preview_window,
            commands::sync_typst_preview_window,
            commands::close_typst_preview_window,
            commands::get_typst_preview_pages,
            commands::typst_preview_command,
            commands::open_in_typst_editor,
            commands::docx_merge_batch,
            commands::open_path_in_os,
            commands::split_pdf_batch,
            commands::encrypt_pdf_batch,
            commands::scan_signed_pdfs,
            commands::preview_recipient,
            commands::run_preflight,
            commands::mail_oauth_defaults,
            commands::mail_detect_outlook_accounts,
            commands::mail_list_accounts,
            commands::mail_save_account,
            commands::mail_delete_account,
            commands::mail_oauth_login,
            commands::mail_test_account,
            commands::run_mail_batch,
            commands::batch_control_action,
            commands::export_batch_report,
            commands::mcp_toggle_http_server,
            native_menu::set_native_menu,
            #[cfg(desktop)]
            ai::commands::ai_connections,
            #[cfg(desktop)]
            ai::commands::ai_save_connection,
            #[cfg(desktop)]
            ai::commands::ai_delete_connection,
            #[cfg(desktop)]
            ai::commands::ai_set_preferences,
            #[cfg(desktop)]
            ai::commands::ai_providers,
            #[cfg(desktop)]
            ai::commands::ai_detect,
            #[cfg(desktop)]
            ai::commands::ai_list_models,
            #[cfg(desktop)]
            ai::commands::ai_list_agent_models,
            #[cfg(desktop)]
            ai::commands::ai_model_info,
            #[cfg(desktop)]
            ai::commands::ai_chat,
            #[cfg(desktop)]
            ai::commands::ai_cancel,
            #[cfg(desktop)]
            ai::commands::ai_check_proposal,
            #[cfg(desktop)]
            ai::commands::ai_project_state_load,
            #[cfg(desktop)]
            ai::commands::ai_project_state_save,
            #[cfg(desktop)]
            ai::files::ai_list_files,
            #[cfg(desktop)]
            ai::files::ai_read_file,
            #[cfg(desktop)]
            ai::files::ai_search_files,
            #[cfg(desktop)]
            ai::files::ai_write_file,
            #[cfg(desktop)]
            ai::files::ai_delete_created,
            #[cfg(desktop)]
            ai::acp::acp_start,
            #[cfg(desktop)]
            ai::acp::acp_request,
            #[cfg(desktop)]
            ai::acp::acp_notify,
            #[cfg(desktop)]
            ai::acp::acp_respond,
            #[cfg(desktop)]
            ai::acp::acp_stop,
            #[cfg(desktop)]
            ai::acp::acp_snapshot,
            #[cfg(desktop)]
            ai::acp::acp_changes,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec RNF-IA.3
    #[test]
    fn app_workspace_creates_sample_once_without_overwriting() {
        let base = tempfile::tempdir().unwrap();
        let dir = base.path().join("workspace");
        ensure_app_workspace(&dir).unwrap();
        let sample = dir.join("plantilla-ejemplo.md");
        assert!(sample.exists());
        std::fs::write(&sample, "personalizado").unwrap();
        ensure_app_workspace(&dir).unwrap();
        assert_eq!(std::fs::read_to_string(&sample).unwrap(), "personalizado");
    }

    /// @spec RNF-IA.3
    #[test]
    fn app_workspace_rejects_empty_path() {
        let result = ensure_app_workspace(Path::new(""));
        assert!(result.is_err());
    }
}