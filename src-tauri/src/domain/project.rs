// =============================================================================
// dbv-combinar-correspondencia — Serialización de proyectos y plantillas (.dbvmail.json)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-02, RNF-02

use std::path::Path;

use serde::{Deserialize, Serialize};

use super::attachments::{AttachmentConfig, AttachmentRule};
use super::throttle::ThrottleConfig;

/// Configuración de plantilla de correo electrónico (@spec REQ-02).
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MailTemplate {
    pub subject: String,
    pub body_html: String,
    pub body_text: String,
    pub is_html: bool,
    #[serde(default)]
    pub cc: String,
    #[serde(default)]
    pub bcc: String,
    #[serde(default)]
    pub reply_to: String,
}

/// Proyecto completo serializable en `.dbvmail.json` (nunca contiene contraseñas ni tokens) (@spec REQ-02, RNF-02).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MailMergeProject {
    pub schema_version: u32,
    pub name: String,
    pub data_source_path: Option<String>,
    pub active_sheet: Option<String>,
    pub email_column: Option<String>,
    pub mail_template: MailTemplate,
    pub attachments: AttachmentConfig,
    pub typst_template: String,
    pub typst_output_pattern: String,
    pub throttle: ThrottleConfig,
    pub drafts_only: bool,
}

impl Default for MailMergeProject {
    fn default() -> Self {
        Self {
            schema_version: 1,
            name: "Nuevo proyecto".to_string(),
            data_source_path: None,
            active_sheet: None,
            email_column: None,
            mail_template: MailTemplate {
                is_html: true,
                ..MailTemplate::default()
            },
            attachments: AttachmentConfig::default(),
            typst_template: String::new(),
            typst_output_pattern: "{{Nombre}}.pdf".to_string(),
            throttle: ThrottleConfig::default(),
            drafts_only: true,
        }
    }
}

/// Guarda un proyecto `.dbvmail.json` de forma legible en disco (@spec REQ-02).
pub fn save_project(path: &Path, project: &MailMergeProject) -> Result<(), String> {
    if path.as_os_str().is_empty() {
        return Err("la ruta de destino del proyecto está vacía".to_string());
    }
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("no se pudo crear la carpeta del proyecto: {e}"))?;
        }
    }
    let json = serde_json::to_string_pretty(project)
        .map_err(|e| format!("no se pudo serializar el proyecto: {e}"))?;
    std::fs::write(path, json).map_err(|e| format!("no se pudo guardar el proyecto: {e}"))
}

fn resolve_rel(base: &Path, raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let p = Path::new(trimmed);
    if p.is_absolute() {
        trimmed.to_string()
    } else {
        base.join(p).to_string_lossy().into_owned()
    }
}

/// Carga un proyecto `.dbvmail.json` desde disco resolviendo rutas relativas respecto a su carpeta (@spec REQ-02).
pub fn load_project(path: &Path) -> Result<MailMergeProject, String> {
    if !path.exists() {
        return Err(format!("el proyecto «{}» no existe", path.display()));
    }
    let text = std::fs::read_to_string(path)
        .map_err(|e| format!("no se pudo leer el proyecto: {e}"))?;
    let mut project: MailMergeProject = serde_json::from_str(&text)
        .map_err(|e| format!("formato de proyecto inválido: {e}"))?;

    if let Some(base_dir) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        if let Some(src) = project.data_source_path.as_deref() {
            project.data_source_path = Some(resolve_rel(base_dir, src));
        }
        project.attachments.common_files = project
            .attachments
            .common_files
            .iter()
            .map(|f| resolve_rel(base_dir, f))
            .collect();
        for rule in &mut project.attachments.rules {
            match rule {
                AttachmentRule::Column { base_dir: bd, .. } => {
                    if let Some(rel) = bd.as_deref() {
                        *bd = Some(resolve_rel(base_dir, rel));
                    }
                }
                AttachmentRule::Pattern { base_dir: bd, .. } => {
                    *bd = resolve_rel(base_dir, bd);
                }
            }
        }
    }

    Ok(project)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-02
    #[test]
    fn roundtrips_project_file_preserving_drafts_only_and_templates() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("examenes.dbvmail.json");
        let mut proj = MailMergeProject::default();
        proj.name = "Notas Junio".to_string();
        proj.mail_template.subject = "Nota final {{Nombre}}".to_string();
        proj.mail_template.body_html = "<p>Estimado {{Nombre}}, tu nota es <b>{{Nota}}</b>.</p>".to_string();

        save_project(&file, &proj).unwrap();
        let loaded = load_project(&file).unwrap();
        assert_eq!(loaded, proj);
        assert!(loaded.drafts_only);
    }
}
