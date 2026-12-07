// =============================================================================
// dbv-combinar-correspondencia — Resolución segura de adjuntos genéricos y personalizados
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-03, REQ-14

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::pdf_ops::count_pdf_pages;
use super::template::render_template;

/// Regla de adjunto personalizado por destinatario (@spec REQ-03).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum AttachmentRule {
    /// Una columna del Excel/CSV contiene rutas o nombres de archivo (separados por `;`).
    Column {
        column: String,
        #[serde(default)]
        base_dir: Option<String>,
    },
    /// Patrón basado en atributos del Excel dentro de una carpeta base (p. ej. `{{Ref}}-viaje.pdf`).
    Pattern {
        pattern: String,
        base_dir: String,
    },
}

/// Configuración completa de adjuntos del lote (@spec REQ-03).
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentConfig {
    pub common_files: Vec<String>,
    pub rules: Vec<AttachmentRule>,
}

/// Adjunto concreto resuelto para una fila (@spec REQ-03, REQ-14).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedAttachment {
    pub path: String,
    pub filename: String,
    pub exists: bool,
    pub size_bytes: u64,
    pub source: String,
    pub error: Option<String>,
    #[serde(default)]
    pub page_count: Option<usize>,
}

fn inspect_file(path: &Path, source: &str) -> ResolvedAttachment {
    let filename = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned());
    let (exists, size_bytes, error) = match std::fs::metadata(path) {
        Ok(meta) if meta.is_file() => (true, meta.len(), None),
        Ok(_) => (false, 0, Some("la ruta no es un archivo regular".to_string())),
        Err(_) => (false, 0, Some("archivo no encontrado".to_string())),
    };
    let page_count = if exists { count_pdf_pages(path) } else { None };
    ResolvedAttachment {
        path: path.to_string_lossy().into_owned(),
        filename,
        exists,
        size_bytes,
        source: source.to_string(),
        error,
        page_count,
    }
}

/// Resuelve un nombre relativo dentro de `base_dir` bloqueando path traversal (`..`, rutas absolutas) (@spec REQ-03).
fn resolve_pattern_inside(base_dir: &str, rendered_rel: &str) -> Result<PathBuf, String> {
    let clean = rendered_rel.trim().replace('\\', "/");
    if clean.is_empty() {
        return Err("el patrón generó un nombre vacío".to_string());
    }
    if clean.starts_with('/') || clean.contains(':') || clean.contains('\0') {
        return Err(format!("el patrón «{rendered_rel}» contiene una ruta absoluta no permitida"));
    }
    if clean.split('/').any(|seg| seg == "..") {
        return Err(format!("el patrón «{rendered_rel}» intenta salir de la carpeta base"));
    }
    let base = Path::new(base_dir);
    let mut candidate = base.to_path_buf();
    for seg in clean.split('/').filter(|s| !s.is_empty() && *s != ".") {
        candidate.push(seg);
    }
    if base.exists() && candidate.exists() {
        let base_can = base.canonicalize().map_err(|e| format!("carpeta base inaccesible: {e}"))?;
        let cand_can = candidate.canonicalize().map_err(|e| format!("archivo inaccesible: {e}"))?;
        if !cand_can.starts_with(&base_can) {
            return Err(format!("el archivo «{rendered_rel}» escapa de la carpeta base"));
        }
    }
    Ok(candidate)
}

/// Resuelve todos los adjuntos (genéricos + columnas + patrones) para una fila (@spec REQ-03).
pub fn resolve_attachments_for_row(
    config: &AttachmentConfig,
    row_values: &HashMap<String, String>,
) -> Vec<ResolvedAttachment> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();

    for common in &config.common_files {
        let trimmed = common.trim();
        if trimmed.is_empty() {
            continue;
        }
        if seen.insert(trimmed.to_string()) {
            out.push(inspect_file(Path::new(trimmed), "common"));
        }
    }

    for rule in &config.rules {
        match rule {
            AttachmentRule::Column { column, base_dir } => {
                let raw = row_values.get(column).map(String::as_str).unwrap_or("");
                for item in raw.split(';').map(str::trim).filter(|s| !s.is_empty()) {
                    let candidate = Path::new(item);
                    let resolved = if candidate.is_absolute() {
                        candidate.to_path_buf()
                    } else if let Some(base) = base_dir.as_deref().filter(|b| !b.trim().is_empty()) {
                        Path::new(base).join(candidate)
                    } else {
                        candidate.to_path_buf()
                    };
                    let key = resolved.to_string_lossy().into_owned();
                    if seen.insert(key) {
                        out.push(inspect_file(&resolved, &format!("column:{column}")));
                    }
                }
            }
            AttachmentRule::Pattern { pattern, base_dir } => {
                let rendered = render_template(pattern, row_values);
                if rendered.contains("{{") && rendered.contains("}}") {
                    out.push(ResolvedAttachment {
                        path: rendered.clone(),
                        filename: rendered,
                        exists: false,
                        size_bytes: 0,
                        source: format!("pattern:{pattern}"),
                        error: Some("campo sin resolver en el patrón".to_string()),
                        page_count: None,
                    });
                    continue;
                }
                match resolve_pattern_inside(base_dir, &rendered) {
                    Ok(path) => {
                        let key = path.to_string_lossy().into_owned();
                        if seen.insert(key) {
                            out.push(inspect_file(&path, &format!("pattern:{pattern}")));
                        }
                    }
                    Err(err) => {
                        out.push(ResolvedAttachment {
                            path: rendered.clone(),
                            filename: rendered,
                            exists: false,
                            size_bytes: 0,
                            source: format!("pattern:{pattern}"),
                            error: Some(err),
                            page_count: None,
                        });
                    }
                }
            }
        }
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-03, REQ-14
    #[test]
    fn resolves_common_and_pattern_attachments_like_dabuva_example() {
        let dir = tempfile::tempdir().unwrap();
        let common = dir.path().join("instrucciones.pdf");
        let zip = dir.path().join("dabuva.zip");
        let viaje = dir.path().join("dabuva-viaje.pdf");
        std::fs::write(&common, b"PDF-COMMON").unwrap();
        std::fs::write(&zip, b"ZIP-DATA").unwrap();
        std::fs::write(&viaje, b"PDF-VIAJE").unwrap();

        let config = AttachmentConfig {
            common_files: vec![common.to_string_lossy().into_owned()],
            rules: vec![
                AttachmentRule::Pattern {
                    pattern: "{{Ref}}.zip".to_string(),
                    base_dir: dir.path().to_string_lossy().into_owned(),
                },
                AttachmentRule::Pattern {
                    pattern: "{{Ref}}-viaje.pdf".to_string(),
                    base_dir: dir.path().to_string_lossy().into_owned(),
                },
            ],
        };

        let mut row = HashMap::new();
        row.insert("Ref".to_string(), "dabuva".to_string());

        let resolved = resolve_attachments_for_row(&config, &row);
        assert_eq!(resolved.len(), 3);
        assert!(resolved.iter().all(|a| a.exists));
        assert!(resolved.iter().any(|a| a.filename == "dabuva.zip"));
        assert!(resolved.iter().any(|a| a.filename == "dabuva-viaje.pdf"));
    }

    /// @spec REQ-03, REQ-14
    #[test]
    fn blocks_path_traversal_in_pattern_rules() {
        let dir = tempfile::tempdir().unwrap();
        let config = AttachmentConfig {
            common_files: vec![],
            rules: vec![AttachmentRule::Pattern {
                pattern: "{{Ref}}.pdf".to_string(),
                base_dir: dir.path().to_string_lossy().into_owned(),
            }],
        };
        let mut row = HashMap::new();
        row.insert("Ref".to_string(), "../../secreto".to_string());

        let resolved = resolve_attachments_for_row(&config, &row);
        assert_eq!(resolved.len(), 1);
        assert!(!resolved[0].exists);
        assert!(resolved[0].error.as_deref().unwrap_or("").contains("salir"));
    }

    /// @spec REQ-03, REQ-14
    #[test]
    fn deserializes_camel_case_attachment_rules_from_frontend() {
        let json = r#"{
            "commonFiles": [],
            "rules": [
                { "kind": "pattern", "pattern": "{{Nombre}}.pdf", "baseDir": "C:\\pdfs" },
                { "kind": "column", "column": "Adjunto", "baseDir": null }
            ]
        }"#;
        let parsed: AttachmentConfig = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.rules.len(), 2);
    }
}
