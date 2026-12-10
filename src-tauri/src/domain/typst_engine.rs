// =============================================================================
// dbv-combinar-correspondencia — Motor de generación de documentos con Typst
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-04, REQ-14, REQ-15

use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};

use serde::{Deserialize, Serialize};

use super::pdf_ops::count_pdf_pages;
use super::template::render_template;

static PREVIEW_DIR_SEQ: AtomicU64 = AtomicU64::new(1);

/// Limpieza RAII de carpetas temporales únicas de compilación Typst (@spec REQ-15).
struct TempDirGuard(PathBuf);

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Elimina el prefijo verbatim `\\?\` de Windows para pasar rutas limpias a procesos externos como `typst` (@spec REQ-15).
#[cfg(windows)]
fn strip_windows_verbatim_prefix(path: PathBuf) -> PathBuf {
    let raw = path.to_string_lossy();
    let result = if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
        PathBuf::from(format!(r"\\{unc}"))
    } else if let Some(rest) = raw.strip_prefix(r"\\?\") {
        PathBuf::from(rest)
    } else {
        path
    };
    result
}

#[cfg(not(windows))]
fn strip_windows_verbatim_prefix(path: PathBuf) -> PathBuf {
    path
}

/// Resuelve la ruta física real en disco para evitar desajustes VFS de MSIX (`AppData\Roaming` vs `LocalCache\Roaming`)
/// al invocar `typst` como proceso externo (@spec REQ-04, REQ-15).
fn resolve_physical_path(path: &Path) -> PathBuf {
    let result = match std::fs::canonicalize(path) {
        Ok(canon) => strip_windows_verbatim_prefix(canon),
        Err(_) => path.to_path_buf(),
    };
    result
}

/// Ejecuta `typst` alimentando el código fuente por `stdin` (`-`), eliminando ficheros `.typ` temporales en disco
/// vulnerables a la virtualización VFS de MSIX y a carreras entre compilaciones concurrentes (@spec REQ-04, REQ-15).
fn run_typst_with_stdin(mut cmd: Command, source: &str) -> Result<std::process::Output, String> {
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("no se pudo ejecutar typst: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(source.as_bytes())
            .map_err(|e| format!("no se pudo enviar la plantilla a typst por stdin: {e}"))?;
    }
    let output = child
        .wait_with_output()
        .map_err(|e| format!("error esperando a typst: {e}"))?;
    Ok(output)
}

/// Preámbulo Typst inyectado silenciosamente en modo lote estricto (@spec REQ-15).
/// Cuando la app pasa `--input data=<json>`, una clave faltante dispara `panic(...)`
/// para impedir que salgan PDFs con `[Nombre]` tras renombrar una columna del Excel.
const STRICT_TYPST_PREAMBLE: &str = r#"#let __dbv_has_data = "data" in sys.inputs
#let row = if __dbv_has_data { json(bytes(sys.inputs.data)) } else { (:) }
#let campo(k) = if __dbv_has_data {
  if k in row { row.at(k) } else { panic("Missing column in data: " + k) }
} else {
  "[" + k + "]"
}
"#;

/// Inyecta el preámbulo estricto `row`/`campo(k)` si la plantilla no lee `sys.inputs` ni define/importa `campo` (@spec REQ-15).
pub fn inject_strict_preamble_if_needed(source: &str) -> String {
    let mut has_custom_binding = false;
    for line in source.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("//") {
            continue;
        }
        if trimmed.contains("sys.inputs")
            || trimmed.contains("#let campo")
            || trimmed.contains("let campo(")
            || (trimmed.contains("#import") && trimmed.contains("campo"))
        {
            has_custom_binding = true;
            break;
        }
    }
    let result = if has_custom_binding {
        source.to_string()
    } else {
        format!("{STRICT_TYPST_PREAMBLE}\n{source}")
    };
    result
}

/// Plantilla Typst inicial incluida en la aplicación (@spec REQ-04).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TypstStarterTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub source: String,
}

/// Resultado de comprobar la disponibilidad de `typst` (@spec REQ-04).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TypstStatus {
    pub available: bool,
    pub binary_path: String,
    pub version: Option<String>,
    pub message: String,
}

/// Resultado de compilar un lote de documentos Typst (@spec REQ-04, REQ-14).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TypstBatchItem {
    pub row_index: usize,
    pub output_path: String,
    pub ok: bool,
    pub error: Option<String>,
    #[serde(default)]
    pub page_count: Option<usize>,
}

/// Devuelve plantillas `.typ` de partida limpias; `row` y `campo(k)` se inyectan silenciosamente al compilar (@spec REQ-04, REQ-15).
pub fn starter_templates() -> Vec<TypstStarterTemplate> {
    vec![
        TypstStarterTemplate {
            id: "notas".to_string(),
            name: "Informe de calificaciones".to_string(),
            description: "Notificación individual de nota (campos inyectados automáticamente)".to_string(),
            source: r#"#set page(paper: "a4", margin: 2.2cm)
#set text(font: "New Computer Modern", size: 11pt, lang: "es")

= Informe de Calificación
#v(0.6em)
*Estudiante:* #campo("Nombre") \
*Correo:* #campo("Email") \
*Calificación:* *#campo("Nota")*

#line(length: 100%, stroke: 0.5pt + luma(180))
#v(0.6em)
Estimado/a #campo("Nombre"),

Le comunicamos el resultado obtenido en la evaluación correspondiente. Si desea revisión, responda a este correo indicando su disponibilidad.

#v(2em)
Atentamente, \
*Equipo Docente*
"#
            .to_string(),
        },
        TypstStarterTemplate {
            id: "certificado".to_string(),
            name: "Certificado de asistencia".to_string(),
            description: "Certificado formal en formato apaisado".to_string(),
            source: r#"#set page(paper: "a4", flipped: true, margin: 2.5cm)
#set text(size: 13pt, lang: "es")

#align(center)[
  #text(size: 26pt, weight: "bold")[CERTIFICADO DE ASISTENCIA]
  #v(1.2em)
  Se certifica que
  #v(0.8em)
  #text(size: 20pt, weight: "bold")[#campo("Nombre")]
  #v(0.8em)
  ha completado satisfactoriamente la actividad formativa.
]
"#
            .to_string(),
        },
        TypstStarterTemplate {
            id: "carta".to_string(),
            name: "Carta formal personalizada".to_string(),
            description: "Carta estándar A4 con cabecera y despedida".to_string(),
            source: r#"#set page(paper: "a4", margin: 2.5cm)
#set text(size: 11pt, lang: "es")

Estimado/a *#campo("Nombre")*:

Le remitimos la presente comunicación con la información correspondiente a su expediente.

Un cordial saludo, \
*Administración*
"#
            .to_string(),
        },
    ]
}

/// Busca una instalación local de `DBV Typst Editor` en las rutas estándar del SO (@spec REQ-15).
pub fn find_dbv_typst_editor() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    {
        if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
            let base = PathBuf::from(&local_app);
            // Microsoft Store (MSIX AppExecutionAlias)
            candidates.push(base.join("Microsoft").join("WindowsApps").join("dbv-typst-editor.exe"));
            // Instalador NSIS por usuario
            candidates.push(base.join("DBV Typst Editor").join("dbv-typst-editor.exe"));
            candidates.push(base.join("DBV Typst Editor").join("DBV Typst Editor.exe"));
            candidates.push(base.join("Programs").join("DBV Typst Editor").join("dbv-typst-editor.exe"));
            candidates.push(base.join("Programs").join("DBV Typst Editor").join("DBV Typst Editor.exe"));
        }
        if let Ok(pf) = std::env::var("ProgramFiles") {
            let base = PathBuf::from(&pf).join("DBV Typst Editor");
            candidates.push(base.join("dbv-typst-editor.exe"));
            candidates.push(base.join("DBV Typst Editor.exe"));
        }
        if let Ok(pf86) = std::env::var("ProgramFiles(x86)") {
            let base = PathBuf::from(&pf86).join("DBV Typst Editor");
            candidates.push(base.join("dbv-typst-editor.exe"));
            candidates.push(base.join("DBV Typst Editor.exe"));
        }
    }
    #[cfg(target_os = "macos")]
    {
        candidates.push(PathBuf::from("/Applications/DBV Typst Editor.app"));
        if let Ok(home) = std::env::var("HOME") {
            candidates.push(PathBuf::from(home).join("Applications/DBV Typst Editor.app"));
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        candidates.push(PathBuf::from("/usr/bin/dbv-typst-editor"));
        candidates.push(PathBuf::from("/usr/local/bin/dbv-typst-editor"));
        if let Ok(home) = std::env::var("HOME") {
            candidates.push(PathBuf::from(home).join(".local/bin/dbv-typst-editor"));
        }
    }
    candidates.into_iter().find(|p| p.exists())
}

/// Genera `dbv.typ` junto a la plantilla y añade `#import "dbv.typ": campo` si hace falta,
/// para que `DBV Typst Editor` compile sin errores rojos y muestre datos reales de muestra (@spec REQ-15).
pub fn prepare_typst_for_external_editor(
    typ_file: &Path,
    source: &str,
    sample_row: Option<&HashMap<String, String>>,
) -> Result<String, String> {
    let parent = typ_file
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or_else(|| "la plantilla no tiene carpeta contenedora válida".to_string())?;
    std::fs::create_dir_all(parent)
        .map_err(|e| format!("no se pudo crear la carpeta de la plantilla: {e}"))?;

    let sample_json = match sample_row {
        Some(row) => serde_json::to_string(row).unwrap_or_else(|_| "{}".to_string()),
        None => "{}".to_string(),
    };
    let escaped_json = sample_json.replace('\\', "\\\\").replace('"', "\\\"");
    let dbv_helper = format!(
        "// Generado automáticamente por DBV Combinar Correspondencia (no editar a mano)\n\
         // En DBV Typst Editor muestra los datos de muestra de la fila #1;\n\
         // al generar el lote usa --input data=<json> en modo estricto (panic si falta una columna).\n\
         #let __dbv_has_data = \"data\" in sys.inputs\n\
         #let __dbv_sample = json(bytes(\"{escaped_json}\"))\n\
         #let row = if __dbv_has_data {{ json(bytes(sys.inputs.data)) }} else {{ __dbv_sample }}\n\
         #let campo(k) = if __dbv_has_data {{\n\
           if k in row {{ row.at(k) }} else {{ panic(\"Missing column in data: \" + k) }}\n\
         }} else {{\n\
           row.at(k, default: \"[\" + k + \"]\")\n\
         }}\n"
    );
    std::fs::write(parent.join("dbv.typ"), dbv_helper)
        .map_err(|e| format!("no se pudo escribir dbv.typ: {e}"))?;

    let needs_import = !source.lines().any(|line| {
        let t = line.trim();
        !t.starts_with("//")
            && (t.contains("sys.inputs")
                || t.contains("#let campo")
                || t.contains("let campo(")
                || (t.contains("#import") && t.contains("campo")))
    });

    let updated = if needs_import {
        format!("#import \"dbv.typ\": campo\n\n{source}")
    } else {
        source.to_string()
    };
    std::fs::write(typ_file, &updated)
        .map_err(|e| format!("no se pudo guardar la plantilla .typ: {e}"))?;
    Ok(updated)
}

/// Abre un archivo `.typ` en `DBV Typst Editor` si está instalado; devuelve `Ok(false)` si no está instalado (@spec REQ-15).
pub fn launch_in_dbv_typst_editor(typ_file: &Path) -> Result<bool, String> {
    if !typ_file.exists() {
        return Err(format!("la plantilla «{}» no existe en disco", typ_file.display()));
    }
    let Some(editor_path) = find_dbv_typst_editor() else {
        return Ok(false);
    };

    #[cfg(target_os = "macos")]
    let spawn_res = Command::new("open")
        .arg("-a")
        .arg(&editor_path)
        .arg(typ_file)
        .spawn();

    #[cfg(not(target_os = "macos"))]
    let spawn_res = Command::new(&editor_path).arg(typ_file).spawn();

    spawn_res.map_err(|e| format!("no se pudo abrir DBV Typst Editor: {e}"))?;
    Ok(true)
}

/// Compila una plantilla Typst a páginas SVG en memoria (para vista previa ligera en Paso 2) (@spec REQ-15).
pub fn compile_row_to_svg_pages(
    binary: &Path,
    template_source: &str,
    row_values: Option<&HashMap<String, String>>,
    work_dir: &Path,
    template_root: Option<&Path>,
) -> Result<Vec<String>, String> {
    if template_source.trim().is_empty() {
        return Err("la plantilla Typst está vacía".to_string());
    }

    let seq = PREVIEW_DIR_SEQ.fetch_add(1, Ordering::Relaxed);
    let svg_dir = work_dir.join(format!("svg-preview-{}-{seq}", std::process::id()));
    std::fs::create_dir_all(&svg_dir)
        .map_err(|e| format!("no se pudo crear la carpeta temporal SVG: {e}"))?;
    let real_svg_dir = resolve_physical_path(&svg_dir);
    let _svg_guard = TempDirGuard(real_svg_dir.clone());

    let real_root = template_root
        .filter(|p| p.is_dir())
        .map(resolve_physical_path);
    let effective_source = inject_strict_preamble_if_needed(template_source);

    let out_pattern = real_svg_dir.join("page-{0p}.svg");
    let mut cmd = Command::new(binary);
    cmd.arg("compile").arg("--format").arg("svg");
    if let Some(ref root) = real_root {
        cmd.arg("--root").arg(root).current_dir(root);
    }
    if let Some(values) = row_values {
        let json_data = serde_json::to_string(values)
            .map_err(|e| format!("no se pudo serializar la fila para Typst: {e}"))?;
        cmd.arg("--input").arg(format!("data={json_data}"));
    }
    cmd.arg("-").arg(&out_pattern);
    let output = run_typst_with_stdin(cmd, &effective_source)?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(format!("error de compilación Typst: {stderr}"));
    }

    let mut files: Vec<PathBuf> = std::fs::read_dir(&real_svg_dir)
        .map_err(|e| format!("no se pudo leer los SVG generados: {e}"))?
        .filter_map(|e| e.ok().map(|x| x.path()))
        .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("svg"))
        .collect();
    files.sort();

    let mut pages = Vec::with_capacity(files.len());
    for file in files {
        if let Ok(svg) = std::fs::read_to_string(&file) {
            pages.push(svg);
        }
    }
    Ok(pages)
}

/// Resuelve la ruta del ejecutable `typst` siguiendo el orden: ruta configurada → `app_data_dir/bin` → `PATH` (@spec REQ-04).
pub fn resolve_typst_binary(custom_path: Option<&str>, app_data_dir: Option<&Path>) -> PathBuf {
    if let Some(custom) = custom_path.map(str::trim).filter(|s| !s.is_empty()) {
        return PathBuf::from(custom);
    }
    if let Some(base) = app_data_dir {
        let exe_name = if cfg!(windows) { "typst.exe" } else { "typst" };
        let bundled = base.join("bin").join(exe_name);
        if bundled.exists() {
            return bundled;
        }
    }
    PathBuf::from(if cfg!(windows) { "typst.exe" } else { "typst" })
}

/// Comprueba si el binario `typst` responde y devuelve su versión (@spec REQ-04).
pub fn check_typst_status(custom_path: Option<&str>, app_data_dir: Option<&Path>) -> TypstStatus {
    let bin = resolve_typst_binary(custom_path, app_data_dir);
    let bin_str = bin.to_string_lossy().into_owned();
    let status = match Command::new(&bin).arg("--version").output() {
        Ok(out) if out.status.success() => {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            TypstStatus {
                available: true,
                binary_path: bin_str,
                version: Some(ver.clone()),
                message: format!("Typst disponible ({ver})"),
            }
        }
        Ok(out) => TypstStatus {
            available: false,
            binary_path: bin_str,
            version: None,
            message: format!(
                "Typst devolvió error: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ),
        },
        Err(_) => TypstStatus {
            available: false,
            binary_path: bin_str,
            version: None,
            message: "No se encontró `typst` en PATH ni en la ruta configurada. Instálalo o indica su ruta.".to_string(),
        },
    };
    status
}

const WINDOWS_RESERVED_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL",
    "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
    "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Sanitiza un nombre de archivo generado desde campos del Excel para Windows, macOS y Linux (@spec REQ-04).
pub fn sanitize_filename(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim_end_matches(['.', ' ']);
    let base = if trimmed.is_empty() {
        "documento".to_string()
    } else {
        trimmed.to_string()
    };
    let stem_upper = base
        .strip_suffix(".pdf")
        .or_else(|| base.strip_suffix(".PDF"))
        .unwrap_or(&base)
        .to_ascii_uppercase();
    let safe_base = if WINDOWS_RESERVED_NAMES.contains(&stem_upper.as_str()) {
        format!("_{base}")
    } else {
        base
    };
    let final_name = if safe_base.to_ascii_lowercase().ends_with(".pdf") {
        safe_base
    } else {
        format!("{safe_base}.pdf")
    };
    final_name
}

/// Compila una plantilla Typst en un PDF individual inyectando los datos de la fila vía `--input data=<json>` (@spec REQ-04).
/// Si se indica `template_root` (carpeta de un `.typ` externo), Typst resuelve imágenes/imports relativos desde ahí.
pub fn compile_row_to_pdf(
    binary: &Path,
    template_source: &str,
    row_values: &HashMap<String, String>,
    output_pdf: &Path,
    _work_dir: &Path,
    template_root: Option<&Path>,
) -> Result<(), String> {
    if template_source.trim().is_empty() {
        return Err("la plantilla Typst está vacía".to_string());
    }
    if let Some(parent) = output_pdf.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("no se pudo crear la carpeta de salida PDF: {e}"))?;
    }

    let real_output_pdf = match (output_pdf.parent(), output_pdf.file_name()) {
        (Some(parent), Some(name)) => resolve_physical_path(parent).join(name),
        _ => output_pdf.to_path_buf(),
    };
    let real_root = template_root
        .filter(|p| p.is_dir())
        .map(resolve_physical_path);
    let effective_source = inject_strict_preamble_if_needed(template_source);

    let json_data = serde_json::to_string(row_values)
        .map_err(|e| format!("no se pudo serializar la fila para Typst: {e}"))?;

    let mut cmd = Command::new(binary);
    cmd.arg("compile");
    if let Some(ref root) = real_root {
        cmd.arg("--root").arg(root).current_dir(root);
    }
    cmd.arg("--input")
        .arg(format!("data={json_data}"))
        .arg("-")
        .arg(&real_output_pdf);
    let output = run_typst_with_stdin(cmd, &effective_source)?;

    let result = if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(format!("error de compilación Typst: {stderr}"))
    };
    result
}

/// Compila un lote completo de filas a PDFs individuales nombrados por `output_pattern` (@spec REQ-04).
pub fn compile_batch_to_pdfs(
    binary: &Path,
    template_source: &str,
    rows: &[(usize, HashMap<String, String>)],
    output_pattern: &str,
    output_dir: &Path,
    work_dir: &Path,
    template_root: Option<&Path>,
) -> Result<Vec<TypstBatchItem>, String> {
    if rows.is_empty() {
        return Err("no hay filas seleccionadas para generar documentos Typst".to_string());
    }
    std::fs::create_dir_all(output_dir)
        .map_err(|e| format!("no se pudo crear la carpeta de salida: {e}"))?;

    let mut results = Vec::with_capacity(rows.len());
    for (row_index, values) in rows {
        let rendered_name = render_template(output_pattern, values);
        let safe_name = sanitize_filename(&rendered_name);
        let target_pdf = output_dir.join(&safe_name);
        match compile_row_to_pdf(binary, template_source, values, &target_pdf, work_dir, template_root) {
            Ok(()) => results.push(TypstBatchItem {
                row_index: *row_index,
                output_path: target_pdf.to_string_lossy().into_owned(),
                ok: true,
                error: None,
                page_count: count_pdf_pages(&target_pdf),
            }),
            Err(err) => results.push(TypstBatchItem {
                row_index: *row_index,
                output_path: target_pdf.to_string_lossy().into_owned(),
                ok: false,
                error: Some(err),
                page_count: None,
            }),
        }
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-04, REQ-14, REQ-15
    #[test]
    fn sanitizes_pdf_filenames_safely() {
        assert_eq!(sanitize_filename("Pepito / Pérez"), "Pepito _ Pérez.pdf");
        assert_eq!(sanitize_filename("doc.pdf"), "doc.pdf");
        assert_eq!(sanitize_filename("   "), "documento.pdf");
        assert_eq!(sanitize_filename("CON.pdf"), "_CON.pdf");
        assert_eq!(sanitize_filename("nota."), "nota.pdf");
    }

    /// @spec REQ-04, REQ-14, REQ-15
    #[test]
    fn compiles_starter_template_when_typst_is_installed() {
        let status = check_typst_status(None, None);
        if !status.available {
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let out_pdf = dir.path().join("pepito.pdf");
        let work = dir.path().join("work");
        let mut row = HashMap::new();
        row.insert("Nombre".to_string(), "Pepito".to_string());
        row.insert("Email".to_string(), "pepito@uma.es".to_string());
        row.insert("Nota".to_string(), "8,7".to_string());

        let tpl = &starter_templates()[0].source;
        compile_row_to_pdf(Path::new(&status.binary_path), tpl, &row, &out_pdf, &work, None).unwrap();
        let bytes = std::fs::read(&out_pdf).unwrap();
        assert!(bytes.starts_with(b"%PDF-"));
    }

    /// @spec REQ-15
    #[test]
    fn injects_strict_preamble_only_when_template_lacks_custom_binding() {
        let plain = "#import \"style.typ\": *\nHola #campo(\"Nombre\")";
        let injected = inject_strict_preamble_if_needed(plain);
        assert!(injected.contains("panic(\"Missing column in data: \" + k)"));
        assert!(injected.contains("#import \"style.typ\": *"));

        let custom = "#import \"dbv.typ\": campo\nHola #campo(\"Nombre\")";
        assert_eq!(inject_strict_preamble_if_needed(custom), custom);

        let manual = "#let row = json(bytes(sys.inputs.at(\"data\", default: \"{}\")))\n#row.at(\"Nombre\")";
        assert_eq!(inject_strict_preamble_if_needed(manual), manual);
    }

    /// @spec REQ-15
    #[test]
    fn fails_strict_compilation_on_missing_column_when_typst_is_installed() {
        let status = check_typst_status(None, None);
        if !status.available {
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let out_pdf = dir.path().join("fail.pdf");
        let work = dir.path().join("work");
        let mut row = HashMap::new();
        row.insert("Nombre".to_string(), "Pepito".to_string());

        let tpl = "Hola #campo(\"ColumnaRenombrada\")";
        let err = compile_row_to_pdf(Path::new(&status.binary_path), tpl, &row, &out_pdf, &work, None)
            .unwrap_err();
        assert!(err.contains("ColumnaRenombrada"));
    }

    /// @spec REQ-15
    #[test]
    fn renders_svg_preview_pages_when_typst_is_installed() {
        let status = check_typst_status(None, None);
        if !status.available {
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let mut row = HashMap::new();
        row.insert("Nombre".to_string(), "Ana".to_string());
        let pages = compile_row_to_svg_pages(
            Path::new(&status.binary_path),
            "Hola *#campo(\"Nombre\")*",
            Some(&row),
            dir.path(),
            None,
        )
        .unwrap();
        assert_eq!(pages.len(), 1);
        assert!(pages[0].contains("<svg"));
    }

    /// @spec REQ-15
    #[test]
    fn compiles_modular_template_via_stdin_without_temp_typ_files_and_supports_concurrency() {
        let status = check_typst_status(None, None);
        if !status.available {
            return;
        }
        let root_dir = tempfile::tempdir().unwrap();
        let work_dir = tempfile::tempdir().unwrap();
        std::fs::write(
            root_dir.path().join("style.typ"),
            "#let saludar(n) = [Hola *#n*]",
        )
        .unwrap();
        let tpl = "#import \"style.typ\": saludar\n#saludar(campo(\"Nombre\"))";

        let bin = PathBuf::from(&status.binary_path);
        let root_a = root_dir.path().to_path_buf();
        let work_a = work_dir.path().to_path_buf();
        let bin_a = bin.clone();
        let handle_a = std::thread::spawn(move || {
            let mut row = HashMap::new();
            row.insert("Nombre".to_string(), "Ana".to_string());
            compile_row_to_svg_pages(&bin_a, tpl, Some(&row), &work_a, Some(&root_a))
        });

        let mut row_b = HashMap::new();
        row_b.insert("Nombre".to_string(), "Luis".to_string());
        let pages_b =
            compile_row_to_svg_pages(&bin, tpl, Some(&row_b), work_dir.path(), Some(root_dir.path()))
                .unwrap();
        let pages_a = handle_a.join().unwrap().unwrap();

        assert_eq!(pages_a.len(), 1);
        assert_eq!(pages_b.len(), 1);
        assert!(pages_a[0].contains("<svg"));
        assert!(pages_b[0].contains("<svg"));
        assert!(!root_dir.path().join(".dbv-mailmerge-preview-tmp.typ").exists());
        assert!(!work_dir.path().join(".dbv-mailmerge-preview-tmp.typ").exists());
        assert_eq!(std::fs::read_dir(work_dir.path()).unwrap().count(), 0);
    }

    /// @spec REQ-15
    #[cfg(windows)]
    #[test]
    fn strips_windows_verbatim_prefix_cleanly() {
        assert_eq!(
            strip_windows_verbatim_prefix(PathBuf::from(r"\\?\C:\Users\demo\work")),
            PathBuf::from(r"C:\Users\demo\work")
        );
        assert_eq!(
            strip_windows_verbatim_prefix(PathBuf::from(r"\\?\UNC\server\share\doc")),
            PathBuf::from(r"\\server\share\doc")
        );
    }
}