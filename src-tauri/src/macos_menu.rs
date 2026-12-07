// =============================================================================
// dbv-combinar-correspondencia — Menú nativo de aplicación para macOS
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13
// Patrón estándar de la familia DBV (dbv-md-reader RF-65 / dbv-typst-editor RF-125):
// Archivo, Herramientas y Preferencias se leen del DOM de la cabecera (`nativeMenu.js`
// → `set_native_menu`), se sanean en `native_menu.rs` y se pintan aquí en la barra
// de menús del sistema. Un clic emite `menu-item` con su id y el frontend pulsa el
// botón original, de modo que nada se duplica ni se desincroniza.

#![deny(clippy::unwrap_used, clippy::expect_used)]

use tauri::menu::{
    CheckMenuItem, Menu, MenuItem, MenuItemBuilder, MenuItemKind, PredefinedMenuItem, Submenu,
    SubmenuBuilder,
};
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::native_menu::{NativeItem, NativeMenuDef, NativeMenuSpec, NativeMenuState, Published};

/// Prefijo de las entradas descritas por el DOM.
const DOM_PREFIX: &str = "nm:";
/// «Ajustes… ⌘,» del menú de la aplicación.
const SETTINGS_ID: &str = "menu-settings";
/// Ventana principal de la aplicación.
const MAIN_WINDOW: &str = "main";

/// Etiquetas localizadas del menú de sistema según `sys-locale` o el idioma publicado.
struct MenuLabels {
    file: &'static str,
    open_data: &'static str,
    save_project: &'static str,
    load_project: &'static str,
    edit: &'static str,
    view: &'static str,
    toggle_ai: &'static str,
    window: &'static str,
    help: &'static str,
    about: &'static str,
    settings: &'static str,
}

fn is_spanish_locale() -> bool {
    sys_locale::get_locale()
        .map(|locale| locale.to_ascii_lowercase().starts_with("es"))
        .unwrap_or(true)
}

fn labels_for_lang(is_spanish: bool) -> MenuLabels {
    let labels = if is_spanish {
        MenuLabels {
            file: "Archivo",
            open_data: "Abrir Excel / CSV…",
            save_project: "Guardar proyecto…",
            load_project: "Abrir proyecto…",
            edit: "Edición",
            view: "Ver",
            toggle_ai: "Asistente de IA",
            window: "Ventana",
            help: "Ayuda",
            about: "Acerca de DBV Combinar Correspondencia",
            settings: "Ajustes…",
        }
    } else {
        MenuLabels {
            file: "File",
            open_data: "Open Excel / CSV…",
            save_project: "Save Project…",
            load_project: "Open Project…",
            edit: "Edit",
            view: "View",
            toggle_ai: "AI Assistant",
            window: "Window",
            help: "Help",
            about: "About DBV Mail Merge",
            settings: "Settings…",
        }
    };
    labels
}

/// Destino de un clic del menú nativo.
#[derive(Debug, PartialEq, Eq)]
enum Route<'a> {
    /// Entrada descrita por el DOM (`nm:<menu>:<elemId>`): se devuelve a la webview.
    Dom(&'a str),
    /// «Ajustes… ⌘,»: despliega Preferencias junto al puntero.
    Settings,
    /// Acciones directas (`menu:about`, `menu:toggle-ai`, `menu:open-data` de respaldo…).
    Legacy(&'a str),
    /// Ids predefinidos de Tauri o desconocidos.
    Ignore,
}

fn route(id: &str) -> Route<'_> {
    if let Some(dom_id) = id.strip_prefix(DOM_PREFIX) {
        return if dom_id.is_empty() {
            Route::Ignore
        } else {
            Route::Dom(dom_id)
        };
    }
    if id == SETTINGS_ID {
        return Route::Settings;
    }
    let result = if id.starts_with("menu:") {
        Route::Legacy(id)
    } else {
        Route::Ignore
    };
    result
}

/// Construye una entrada nativa a partir de un `NativeItem`; si el acelerador falla, sale sin él.
fn entry_from<R: Runtime>(
    handle: &AppHandle<R>,
    item: &NativeItem,
) -> tauri::Result<MenuItemKind<R>> {
    if item.kind == "sep" {
        return Ok(MenuItemKind::Predefined(PredefinedMenuItem::separator(
            handle,
        )?));
    }
    let id = format!("{DOM_PREFIX}{}", item.id);
    let accel = item.accel.as_deref();
    let result = if item.kind == "check" {
        MenuItemKind::Check(
            CheckMenuItem::with_id(
                handle,
                id.clone(),
                &item.label,
                item.enabled,
                item.checked,
                accel,
            )
            .or_else(|_| {
                CheckMenuItem::with_id(
                    handle,
                    id,
                    &item.label,
                    item.enabled,
                    item.checked,
                    None::<&str>,
                )
            })?,
        )
    } else {
        MenuItemKind::MenuItem(
            MenuItem::with_id(handle, id.clone(), &item.label, item.enabled, accel)
                .or_else(|_| MenuItem::with_id(handle, id, &item.label, item.enabled, None::<&str>))?,
        )
    };
    Ok(result)
}

/// Construye un submenú `nm:<id>` a partir de la descripción publicada por el DOM.
fn submenu_from<R: Runtime>(
    handle: &AppHandle<R>,
    def: &NativeMenuDef,
) -> tauri::Result<Submenu<R>> {
    let submenu = Submenu::with_id(handle, format!("{DOM_PREFIX}{}", def.id), &def.title, true)?;
    for item in &def.items {
        submenu.append(&entry_from(handle, item)?)?;
    }
    Ok(submenu)
}

/// Actualiza en sitio el estado `enabled`/`checked` sin reconstruir la barra de menús.
fn update_in_place<R: Runtime>(handle: &AppHandle<R>, spec: &NativeMenuSpec) {
    let Some(menu) = handle.menu() else { return };
    for def in &spec.menus {
        let Some(MenuItemKind::Submenu(submenu)) = menu.get(&format!("{DOM_PREFIX}{}", def.id))
        else {
            continue;
        };
        for item in def.items.iter().filter(|i| i.kind != "sep") {
            match submenu.get(&format!("{DOM_PREFIX}{}", item.id)) {
                Some(MenuItemKind::Check(check)) => {
                    let _ = check.set_enabled(item.enabled);
                    let _ = check.set_checked(item.checked);
                }
                Some(MenuItemKind::MenuItem(entry)) => {
                    let _ = entry.set_enabled(item.enabled);
                }
                _ => {}
            }
        }
    }
}

/// «Ajustes… ⌘,»: despliega el menú Preferencias junto al puntero sin reusar el `NSMenu` de la barra.
fn popup_preferences<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<NativeMenuState>();
    let Ok(guard) = state.0.lock() else { return };
    let Some(def) = guard
        .as_ref()
        .and_then(|p| p.spec.menus.iter().find(|m| m.id == "prefs"))
        .cloned()
    else {
        return;
    };
    drop(guard);
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    let Ok(menu) = Menu::new(app) else { return };
    for item in &def.items {
        match entry_from(app, item) {
            Ok(entry) => {
                let _ = menu.append(&entry);
            }
            Err(_) => return,
        }
    }
    let _ = window.popup_menu(&menu);
}

/// Submenú Archivo de arranque (respaldo hasta que el DOM publique su descripción).
fn fallback_file_menu<R: Runtime>(
    handle: &AppHandle<R>,
    l: &MenuLabels,
) -> tauri::Result<Submenu<R>> {
    Submenu::with_items(
        handle,
        l.file,
        true,
        &[
            &MenuItem::with_id(handle, "menu:open-data", l.open_data, true, Some("CmdOrCtrl+O"))?,
            &PredefinedMenuItem::separator(handle)?,
            &MenuItem::with_id(
                handle,
                "menu:load-project",
                l.load_project,
                true,
                Some("CmdOrCtrl+Shift+O"),
            )?,
            &MenuItem::with_id(handle, "menu:save-project", l.save_project, true, Some("CmdOrCtrl+S"))?,
            &PredefinedMenuItem::separator(handle)?,
            &PredefinedMenuItem::close_window(handle, None)?,
        ],
    )
}

/// Construye la barra completa de menús de macOS.
fn build_with<R: Runtime>(
    handle: &AppHandle<R>,
    spec: Option<&NativeMenuSpec>,
) -> tauri::Result<Menu<R>> {
    let def = |id: &str| spec.and_then(|s| s.menus.iter().find(|m| m.id == id));
    // Si el frontend ya publicó «File» / «Archivo», alinea también el resto de menús con ese idioma.
    let is_spanish = match def("file") {
        Some(file) => !file.title.eq_ignore_ascii_case("File"),
        None => is_spanish_locale(),
    };
    let l = labels_for_lang(is_spanish);

    let settings = MenuItemBuilder::with_id(SETTINGS_ID, l.settings)
        .accelerator("Cmd+,")
        .enabled(def("prefs").is_some())
        .build(handle)?;

    let app_submenu = Submenu::with_items(
        handle,
        "DBV Combinar Correspondencia",
        true,
        &[
            &MenuItem::with_id(handle, "menu:about", l.about, true, None::<&str>)?,
            &PredefinedMenuItem::separator(handle)?,
            &settings,
            &PredefinedMenuItem::separator(handle)?,
            &PredefinedMenuItem::services(handle, None)?,
            &PredefinedMenuItem::separator(handle)?,
            &PredefinedMenuItem::hide(handle, None)?,
            &PredefinedMenuItem::hide_others(handle, None)?,
            &PredefinedMenuItem::show_all(handle, None)?,
            &PredefinedMenuItem::separator(handle)?,
            &PredefinedMenuItem::quit(handle, None)?,
        ],
    )?;

    let file_submenu = match def("file") {
        Some(file) => {
            let sub = submenu_from(handle, file)?;
            sub.append(&PredefinedMenuItem::separator(handle)?)?;
            sub.append(&PredefinedMenuItem::close_window(handle, None)?)?;
            sub
        }
        None => fallback_file_menu(handle, &l)?,
    };

    let edit_submenu = SubmenuBuilder::new(handle, l.edit)
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let view_submenu = Submenu::with_items(
        handle,
        l.view,
        true,
        &[
            &MenuItem::with_id(
                handle,
                "menu:toggle-ai",
                l.toggle_ai,
                true,
                Some("CmdOrCtrl+Shift+I"),
            )?,
            &PredefinedMenuItem::separator(handle)?,
            &PredefinedMenuItem::fullscreen(handle, None)?,
        ],
    )?;

    let tools_submenu = def("tools").map(|d| submenu_from(handle, d)).transpose()?;
    let prefs_submenu = def("prefs").map(|d| submenu_from(handle, d)).transpose()?;

    let window_submenu = Submenu::with_items(
        handle,
        l.window,
        true,
        &[
            &PredefinedMenuItem::minimize(handle, None)?,
            &PredefinedMenuItem::maximize(handle, None)?,
        ],
    )?;

    let help_submenu = Submenu::with_items(
        handle,
        l.help,
        true,
        &[&MenuItem::with_id(handle, "menu:about", l.about, true, None::<&str>)?],
    )?;

    let menu = Menu::new(handle)?;
    menu.append_items(&[&app_submenu, &file_submenu, &edit_submenu, &view_submenu])?;
    if let Some(tools) = &tools_submenu {
        menu.append(tools)?;
    }
    if let Some(prefs) = &prefs_submenu {
        menu.append(prefs)?;
    }
    menu.append_items(&[&window_submenu, &help_submenu])?;
    Ok(menu)
}

/// Construye e instala la barra de menú nativa inicial en macOS (@spec REQ-13).
pub fn install<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let menu = build_with(app, None)?;
    app.set_menu(menu)?;
    Ok(())
}

/// Publica el menú descrito por el frontend: si la estructura no cambia, actualiza en sitio.
pub fn publish<R: Runtime>(
    app: &AppHandle<R>,
    state: &NativeMenuState,
    spec: NativeMenuSpec,
) -> Result<(), String> {
    let signature = crate::native_menu::structure_signature(&spec);
    let mut current = state
        .0
        .lock()
        .map_err(|_| "estado del menú no disponible".to_string())?;
    if current.as_ref().is_some_and(|p| p.signature == signature) {
        update_in_place(app, &spec);
    } else {
        let menu = build_with(app, Some(&spec)).map_err(|e| e.to_string())?;
        app.set_menu(menu).map_err(|e| e.to_string())?;
    }
    *current = Some(Published { signature, spec });
    Ok(())
}

/// Reenvía las acciones del menú nativo al frontend (`menu-item` o `menu-action`) (@spec REQ-13).
pub fn handle_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    match route(id) {
        Route::Dom(dom_id) => {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let _ = window.emit("menu-item", dom_id.to_string());
            }
        }
        Route::Settings => popup_preferences(app),
        Route::Legacy(action_id) => {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let _ = window.emit("menu-action", action_id.to_string());
            }
        }
        Route::Ignore => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-13
    #[test]
    fn routes_dom_settings_and_legacy_ids() {
        assert_eq!(route("nm:file:menu-open-data"), Route::Dom("file:menu-open-data"));
        assert_eq!(route("nm:prefs:menu-open-themes"), Route::Dom("prefs:menu-open-themes"));
        assert_eq!(route("nm:"), Route::Ignore);
        assert_eq!(route("menu-settings"), Route::Settings);
        assert_eq!(route("menu:about"), Route::Legacy("menu:about"));
        assert_eq!(route("unknown"), Route::Ignore);
    }
}
