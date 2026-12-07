// =============================================================================
// dbv-combinar-correspondencia — Descripción y saneado del menú nativo de macOS
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13
// Parte pura y multiplataforma del menú nativo de macOS, siguiendo el patrón
// estándar de la familia DBV (dbv-md-reader RF-65 / dbv-typst-editor RF-125):
// el frontend describe los menús de cabecera (Archivo, Herramientas, Preferencias)
// desde el DOM y los envía a `set_native_menu`; aquí se sanean los datos y en
// macOS `macos_menu.rs` los pinta en la barra de menús del sistema.

#![deny(clippy::unwrap_used, clippy::expect_used)]

use serde::Deserialize;

/// Topes defensivos para la descripción recibida desde el frontend.
const MAX_MENUS: usize = 8;
const MAX_ITEMS: usize = 80;
const MAX_ID: usize = 96;
const MAX_LABEL: usize = 120;

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct NativeItem {
    pub id: String,
    pub kind: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub accel: Option<String>,
    #[serde(default = "yes")]
    pub enabled: bool,
    #[serde(default)]
    pub checked: bool,
}

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct NativeMenuDef {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub items: Vec<NativeItem>,
}

#[derive(Debug, Clone, Default, Deserialize, PartialEq)]
pub struct NativeMenuSpec {
    #[serde(default)]
    pub menus: Vec<NativeMenuDef>,
}

fn yes() -> bool {
    true
}

/// Texto plano: sin caracteres de control, espacios normalizados y con tope.
fn clean_text(text: &str, max: usize) -> String {
    let plain: String = text.chars().filter(|c| !c.is_control()).collect();
    plain
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(max)
        .collect()
}

/// Un id válido es corto y de caracteres seguros: sirve de clave del evento de vuelta.
fn clean_id(id: &str) -> Option<String> {
    let ok = !id.is_empty()
        && id.chars().count() <= MAX_ID
        && id
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | ':' | '~' | '.'));
    let result = if ok { Some(id.to_string()) } else { None };
    result
}

/// Acelerador de Tauri válido (`CmdOrCtrl+Shift+O`, `F1`…) o `None`.
pub fn clean_accel(accel: Option<&str>) -> Option<String> {
    let text = accel?.trim();
    if text.is_empty() {
        return None;
    }
    let mut parts: Vec<&str> = text.split('+').collect();
    let key = parts.pop().unwrap_or("");
    let key_ok = (key.len() == 1 && key.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()))
        || (key.starts_with('F')
            && key[1..]
                .parse::<u8>()
                .map(|n| (1..=24).contains(&n))
                .unwrap_or(false));
    let mods_ok = parts
        .iter()
        .all(|m| matches!(*m, "CmdOrCtrl" | "Cmd" | "Shift" | "Alt" | "Ctrl"));
    let result = if key_ok && mods_ok {
        Some(text.to_string())
    } else {
        None
    };
    result
}

/// Limpia lo que llega del frontend: ids únicos y seguros, tipos conocidos, textos planos y topes.
///
/// @spec REQ-13
pub fn sanitize(spec: NativeMenuSpec) -> NativeMenuSpec {
    let mut seen: Vec<String> = Vec::new();
    let mut menus: Vec<NativeMenuDef> = Vec::new();
    for def in spec.menus.into_iter().take(MAX_MENUS) {
        let menu_id = match clean_id(&def.id) {
            Some(id) if !seen.contains(&id) => id,
            _ => continue,
        };
        seen.push(menu_id.clone());
        let mut items: Vec<NativeItem> = Vec::new();
        for item in def.items.into_iter().take(MAX_ITEMS) {
            let kind = item.kind.as_str();
            if kind == "sep" {
                items.push(NativeItem {
                    id: String::new(),
                    kind: "sep".into(),
                    label: String::new(),
                    accel: None,
                    enabled: true,
                    checked: false,
                });
                continue;
            }
            let id = match clean_id(&item.id) {
                Some(id) if (kind == "item" || kind == "check") && !seen.contains(&id) => id,
                _ => continue,
            };
            seen.push(id.clone());
            items.push(NativeItem {
                id,
                kind: item.kind.clone(),
                label: clean_text(&item.label, MAX_LABEL),
                accel: clean_accel(item.accel.as_deref()),
                enabled: item.enabled,
                checked: kind == "check" && item.checked,
            });
        }
        menus.push(NativeMenuDef {
            id: menu_id,
            title: clean_text(&def.title, MAX_LABEL),
            items,
        });
    }
    let result = NativeMenuSpec { menus };
    result
}

/// Huella de la estructura (ids, tipos, etiquetas, atajos): si no cambia, el menú se actualiza
/// en sitio (marcado y habilitado) sin reconstruirlo.
pub fn structure_signature(spec: &NativeMenuSpec) -> String {
    let mut out = String::new();
    for menu in &spec.menus {
        out.push_str(&format!("[{}|{}", menu.id, menu.title));
        for item in &menu.items {
            out.push_str(&format!(
                ";{}|{}|{}|{}",
                item.id,
                item.kind,
                item.label,
                item.accel.as_deref().unwrap_or("")
            ));
        }
        out.push(']');
    }
    out
}

/// Último menú publicado: huella de estructura y descripción saneada (para `Ajustes… ⌘,`).
#[derive(Default)]
pub struct NativeMenuState(pub std::sync::Mutex<Option<Published>>);

pub struct Published {
    pub signature: String,
    pub spec: NativeMenuSpec,
}

/// Publica el menú nativo descrito por el frontend. En Windows y Linux no hace nada.
///
/// @spec REQ-13
#[tauri::command]
pub fn set_native_menu(
    app: tauri::AppHandle,
    state: tauri::State<'_, NativeMenuState>,
    spec: NativeMenuSpec,
) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let result = crate::macos_menu::publish(&app, &state, sanitize(spec));
    #[cfg(not(target_os = "macos"))]
    let result = {
        let _ = (&app, &state, &spec);
        Ok(())
    };
    result
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    fn item(id: &str, kind: &str, label: &str) -> NativeItem {
        NativeItem {
            id: id.into(),
            kind: kind.into(),
            label: label.into(),
            accel: None,
            enabled: true,
            checked: false,
        }
    }

    fn one(items: Vec<NativeItem>) -> NativeMenuSpec {
        NativeMenuSpec {
            menus: vec![NativeMenuDef {
                id: "file".into(),
                title: "Archivo".into(),
                items,
            }],
        }
    }

    /// @spec REQ-13
    #[test]
    fn deserializes_defaults_and_sanitizes_invalid_entries() {
        let spec: NativeMenuSpec = serde_json::from_str(
            r#"{"menus":[{"id":"file","title":"Archivo","items":[{"id":"file:a","kind":"item","label":"Abrir"}]}]}"#,
        )
        .unwrap();
        assert!(spec.menus[0].items[0].enabled);
        assert!(!spec.menus[0].items[0].checked);

        let cleaned = sanitize(one(vec![
            item("file:a", "item", "A"),
            item("file:a", "item", "Duplicado"),
            item("", "item", "Vacio"),
            item("file:<b>", "item", "Invalido"),
            item("file:c", "other", "Desconocido"),
            item("file:d", "check", "Check"),
        ]));
        let ids: Vec<&str> = cleaned.menus[0].items.iter().map(|i| i.id.as_str()).collect();
        assert_eq!(ids, vec!["file:a", "file:d"]);
    }

    /// @spec REQ-13
    #[test]
    fn cleans_accelerators_and_signatures() {
        assert_eq!(clean_accel(Some("CmdOrCtrl+O")).as_deref(), Some("CmdOrCtrl+O"));
        assert_eq!(clean_accel(Some("CmdOrCtrl+Shift+O")).as_deref(), Some("CmdOrCtrl+Shift+O"));
        assert_eq!(clean_accel(Some("CmdOrCtrl+1")).as_deref(), Some("CmdOrCtrl+1"));
        assert_eq!(clean_accel(Some("Hyper+K")), None);
        assert_eq!(clean_accel(Some("")), None);

        let a = one(vec![item("file:a", "check", "A")]);
        let mut b = a.clone();
        b.menus[0].items[0].checked = true;
        b.menus[0].items[0].enabled = false;
        assert_eq!(structure_signature(&a), structure_signature(&b));
        b.menus[0].items[0].label = "B".into();
        assert_ne!(structure_signature(&a), structure_signature(&b));
    }
}
