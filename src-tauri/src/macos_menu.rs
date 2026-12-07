// =============================================================================
// dbv-combinar-correspondencia — Menú nativo de aplicación para macOS
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13

#![deny(clippy::unwrap_used, clippy::expect_used)]

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, Runtime};

/// Etiquetas localizadas del menú nativo de macOS según `sys-locale`.
struct MenuLabels {
    file: &'static str,
    open_data: &'static str,
    save_project: &'static str,
    load_project: &'static str,
    edit: &'static str,
    view: &'static str,
    toggle_console: &'static str,
    toggle_ai: &'static str,
    step_data: &'static str,
    step_docs: &'static str,
    step_mail: &'static str,
    step_preview: &'static str,
    step_send: &'static str,
    batch: &'static str,
    window: &'static str,
    help: &'static str,
    about: &'static str,
}

fn labels_for_locale(locale: &str) -> MenuLabels {
    let is_spanish = locale.to_ascii_lowercase().starts_with("es");
    let labels = if is_spanish {
        MenuLabels {
            file: "Archivo",
            open_data: "Abrir Excel / CSV…",
            save_project: "Guardar proyecto…",
            load_project: "Abrir proyecto…",
            edit: "Edición",
            view: "Ver",
            toggle_console: "Mostrar / ocultar consola",
            toggle_ai: "Asistente de IA",
            step_data: "1. Datos",
            step_docs: "2. Documentos y PDFs",
            step_mail: "3. Correo y plantilla",
            step_preview: "4. Vista previa",
            step_send: "5. Envío y registro",
            batch: "Lote",
            window: "Ventana",
            help: "Ayuda",
            about: "Acerca de DBV Combinar Correspondencia",
        }
    } else {
        MenuLabels {
            file: "File",
            open_data: "Open Excel / CSV…",
            save_project: "Save Project…",
            load_project: "Open Project…",
            edit: "Edit",
            view: "View",
            toggle_console: "Toggle Console",
            toggle_ai: "AI Assistant",
            step_data: "1. Data",
            step_docs: "2. Documents & PDFs",
            step_mail: "3. Email & Template",
            step_preview: "4. Preview",
            step_send: "5. Send & Log",
            batch: "Batch",
            window: "Window",
            help: "Help",
            about: "About DBV Combinar Correspondencia",
        }
    };
    labels
}

/// Construye e instala la barra de menú nativa en macOS (@spec REQ-13).
pub fn install<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let locale = sys_locale::get_locale().unwrap_or_else(|| "es".to_string());
    let l = labels_for_locale(&locale);

    let app_submenu = Submenu::with_items(
        app,
        "DBV Combinar Correspondencia",
        true,
        &[
            &MenuItem::with_id(app, "menu:about", l.about, true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::services(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;

    let file_submenu = Submenu::with_items(
        app,
        l.file,
        true,
        &[
            &MenuItem::with_id(app, "menu:open-data", l.open_data, true, Some("CmdOrCtrl+O"))?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "menu:load-project", l.load_project, true, Some("CmdOrCtrl+Shift+O"))?,
            &MenuItem::with_id(app, "menu:save-project", l.save_project, true, Some("CmdOrCtrl+S"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;

    let edit_submenu = Submenu::with_items(
        app,
        l.edit,
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let view_submenu = Submenu::with_items(
        app,
        l.view,
        true,
        &[
            &MenuItem::with_id(app, "menu:toggle-console", l.toggle_console, true, Some("CmdOrCtrl+J"))?,
            &MenuItem::with_id(app, "menu:toggle-ai", l.toggle_ai, true, Some("CmdOrCtrl+Shift+I"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::fullscreen(app, None)?,
        ],
    )?;

    let batch_submenu = Submenu::with_items(
        app,
        l.batch,
        true,
        &[
            &MenuItem::with_id(app, "menu:step-1", l.step_data, true, Some("CmdOrCtrl+1"))?,
            &MenuItem::with_id(app, "menu:step-2", l.step_docs, true, Some("CmdOrCtrl+2"))?,
            &MenuItem::with_id(app, "menu:step-3", l.step_mail, true, Some("CmdOrCtrl+3"))?,
            &MenuItem::with_id(app, "menu:step-4", l.step_preview, true, Some("CmdOrCtrl+4"))?,
            &MenuItem::with_id(app, "menu:step-5", l.step_send, true, Some("CmdOrCtrl+5"))?,
        ],
    )?;

    let window_submenu = Submenu::with_items(
        app,
        l.window,
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
        ],
    )?;

    let help_submenu = Submenu::with_items(
        app,
        l.help,
        true,
        &[&MenuItem::with_id(app, "menu:about", l.about, true, None::<&str>)?],
    )?;

    let menu = Menu::with_items(
        app,
        &[
            &app_submenu,
            &file_submenu,
            &edit_submenu,
            &view_submenu,
            &batch_submenu,
            &window_submenu,
            &help_submenu,
        ],
    )?;

    app.set_menu(menu)?;
    Ok(())
}

/// Reenvía las acciones del menú nativo al frontend como evento `menu-action` (@spec REQ-13).
pub fn handle_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if !id.starts_with("menu:") {
        return;
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("menu-action", id.to_string());
    }
}
