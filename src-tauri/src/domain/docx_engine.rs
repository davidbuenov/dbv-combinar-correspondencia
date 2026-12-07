// =============================================================================
// dbv-combinar-correspondencia — Motor de combinación de plantillas Word (.docx)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-04
// Conserva el 100% del formato, tipografías, bordes e imágenes de Word (diplomas,
// certificados, cartas) sustituyendo `{{Campo}}` incluso cuando Word parte los
// placeholders en varios nodos `<w:t>` dentro de un párrafo.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;
use std::process::Command;

use regex::Regex;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

use super::pdf_ops::count_pdf_pages;
use super::template::render_template;
use super::typst_engine::{sanitize_filename, TypstBatchItem};

fn escape_xml(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// Reemplaza `{{Campo}}` en XML de Word gestionando runs partidos (`<w:t>{{</w:t>...<w:t>Nombre</w:t>...`) (@spec REQ-04).
pub fn replace_placeholders_in_word_xml(xml: &str, values: &HashMap<String, String>) -> String {
    let Ok(wt_re) = Regex::new(r"(?s)(<w:t(?:\s[^>]*)?>)(.*?)(</w:t>)") else {
        return xml.to_string();
    };

    // Escapamos los valores una vez para XML válido.
    let xml_values: HashMap<String, String> = values
        .iter()
        .map(|(k, v)| (k.clone(), escape_xml(v)))
        .collect();

    // Paso 1: reunir todos los spans `<w:t>...</w:t>` con sus offsets en el XML.
    struct WtSpan {
        inner_start: usize,
        inner_end: usize,
        text: String,
    }
    let mut spans: Vec<WtSpan> = Vec::new();
    for cap in wt_re.captures_iter(xml) {
        if let Some(inner) = cap.get(2) {
            spans.push(WtSpan {
                inner_start: inner.start(),
                inner_end: inner.end(),
                text: inner.as_str().to_string(),
            });
        }
    }
    if spans.is_empty() {
        return xml.to_string();
    }

    // Paso 2: detectar secuencias de `<w:t>` consecutivos que forman un `{{...}}` partido
    // y consolidar el placeholder completo en el primer `<w:t>` (conservando su formato `<w:rPr>`).
    let mut new_texts: Vec<String> = spans.iter().map(|s| s.text.clone()).collect();
    let mut i = 0;
    while i < new_texts.len() {
        if new_texts[i].contains('{') {
            let mut combined = new_texts[i].clone();
            let mut j = i;
            while (!combined.contains("}}") || combined.matches("{{").count() > combined.matches("}}").count())
                && j + 1 < new_texts.len()
                && (j - i) < 12
            {
                j += 1;
                combined.push_str(&new_texts[j]);
            }
            if j > i && combined.contains("{{") && combined.contains("}}") {
                new_texts[i] = render_template(&combined, &xml_values);
                for slot in new_texts.iter_mut().take(j + 1).skip(i + 1) {
                    slot.clear();
                }
                i = j + 1;
                continue;
            }
        }
        if new_texts[i].contains("{{") && new_texts[i].contains("}}") {
            new_texts[i] = render_template(&new_texts[i], &xml_values);
        }
        i += 1;
    }

    // Paso 3: reconstruir el XML sustituyendo únicamente el interior de cada `<w:t>`.
    let mut out = String::with_capacity(xml.len());
    let mut cursor = 0;
    for (span, updated) in spans.iter().zip(new_texts.iter()) {
        out.push_str(&xml[cursor..span.inner_start]);
        out.push_str(updated);
        cursor = span.inner_end;
    }
    out.push_str(&xml[cursor..]);
    out
}

fn is_word_xml_part(name: &str) -> bool {
    name == "word/document.xml"
        || (name.starts_with("word/header") && name.ends_with(".xml"))
        || (name.starts_with("word/footer") && name.ends_with(".xml"))
}

/// Genera un `.docx` personalizado a partir de una plantilla Word conservando todo su diseño (@spec REQ-04).
pub fn merge_docx_for_row(
    template_docx: &Path,
    row_values: &HashMap<String, String>,
    output_docx: &Path,
) -> Result<(), String> {
    if !template_docx.exists() {
        return Err(format!("la plantilla Word «{}» no existe", template_docx.display()));
    }
    if template_docx == output_docx {
        return Err("la salida no puede sobrescribir la plantilla Word original".to_string());
    }
    if let Some(parent) = output_docx.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("no se pudo crear la carpeta de salida: {e}"))?;
    }

    let in_file = File::open(template_docx)
        .map_err(|e| format!("no se pudo abrir la plantilla .docx: {e}"))?;
    let mut archive = ZipArchive::new(in_file)
        .map_err(|e| format!("el archivo .docx no es un ZIP válido: {e}"))?;

    let out_file = File::create(output_docx)
        .map_err(|e| format!("no se pudo crear el .docx de salida: {e}"))?;
    let mut writer = ZipWriter::new(out_file);

    for idx in 0..archive.len() {
        let mut entry = archive
            .by_index(idx)
            .map_err(|e| format!("error leyendo entrada ZIP del .docx: {e}"))?;
        let name = entry
            .name()
            .map_err(|e| format!("nombre de entrada ZIP inválido en .docx: {e}"))?
            .into_owned();
        let options = SimpleFileOptions::default().compression_method(entry.compression());

        if entry.is_dir() {
            writer
                .add_directory(name, options)
                .map_err(|e| format!("error escribiendo carpeta en .docx: {e}"))?;
            continue;
        }

        let mut buf = Vec::new();
        entry
            .read_to_end(&mut buf)
            .map_err(|e| format!("error leyendo «{name}»: {e}"))?;

        writer
            .start_file(&name, options)
            .map_err(|e| format!("error creando «{name}» en .docx: {e}"))?;

        if is_word_xml_part(&name) {
            let xml = String::from_utf8_lossy(&buf);
            let replaced = replace_placeholders_in_word_xml(&xml, row_values);
            writer
                .write_all(replaced.as_bytes())
                .map_err(|e| format!("error escribiendo XML en «{name}»: {e}"))?;
        } else {
            writer
                .write_all(&buf)
                .map_err(|e| format!("error copiando «{name}»: {e}"))?;
        }
    }

    writer
        .finish()
        .map_err(|e| format!("error cerrando el archivo .docx: {e}"))?;
    Ok(())
}

/// Convierte un `.docx` a `.pdf` usando LibreOffice (`soffice`) o Word COM en Windows (@spec REQ-04).
pub fn convert_docx_to_pdf(docx_path: &Path, output_pdf: &Path) -> Result<(), String> {
    if !docx_path.exists() {
        return Err(format!("no existe «{}» para convertir a PDF", docx_path.display()));
    }

    // 1. Intentar LibreOffice (multiplataforma: Windows, macOS, Linux)
    if let Some(parent) = output_pdf.parent() {
        let soffice_try = Command::new("soffice")
            .args(["--headless", "--convert-to", "pdf", "--outdir"])
            .arg(parent)
            .arg(docx_path)
            .output();
        if let Ok(out) = soffice_try {
            if out.status.success() && output_pdf.exists() {
                return Ok(());
            }
        }
    }

    // 2. En Windows, usar Microsoft Word vía COM si está instalado
    #[cfg(windows)]
    {
        let script = r#"
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
    $doc = $word.Documents.Open($env:DBV_DOCX_IN, $false, $true)
    $doc.ExportAsFixedFormat($env:DBV_PDF_OUT, 17)
    $doc.Close($false)
} finally {
    $word.Quit()
}
"#;
        let out = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .env("DBV_DOCX_IN", docx_path)
            .env("DBV_PDF_OUT", output_pdf)
            .output()
            .map_err(|e| format!("error invocando Word COM: {e}"))?;
        if out.status.success() && output_pdf.exists() {
            return Ok(());
        }
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(format!(
            "no se pudo exportar a PDF (ni LibreOffice `soffice` ni Word COM respondieron): {err}"
        ))
    }

    #[cfg(not(windows))]
    {
        Err("para exportar .docx a PDF en macOS/Linux instala LibreOffice (`soffice` en PATH).".to_string())
    }
}

/// Genera un lote completo de documentos desde una plantilla Word `.docx` (y opcionalmente los exporta a PDF) (@spec REQ-04).
pub fn merge_docx_batch(
    template_docx: &Path,
    rows: &[(usize, HashMap<String, String>)],
    output_pattern: &str,
    output_dir: &Path,
    export_pdf: bool,
) -> Result<Vec<TypstBatchItem>, String> {
    if rows.is_empty() {
        return Err("no hay filas seleccionadas para combinar la plantilla Word".to_string());
    }
    std::fs::create_dir_all(output_dir)
        .map_err(|e| format!("no se pudo crear la carpeta de salida: {e}"))?;

    let mut results = Vec::with_capacity(rows.len());
    for (row_index, values) in rows {
        let rendered = render_template(output_pattern, values);
        let stem = sanitize_filename(&rendered)
            .trim_end_matches(".pdf")
            .trim_end_matches(".PDF")
            .trim_end_matches(".docx")
            .trim_end_matches(".DOCX")
            .to_string();
        let docx_out = output_dir.join(format!("{stem}.docx"));
        let pdf_out = output_dir.join(format!("{stem}.pdf"));

        match merge_docx_for_row(template_docx, values, &docx_out) {
            Ok(()) if export_pdf => match convert_docx_to_pdf(&docx_out, &pdf_out) {
                Ok(()) => results.push(TypstBatchItem {
                    row_index: *row_index,
                    output_path: pdf_out.to_string_lossy().into_owned(),
                    ok: true,
                    error: None,
                    page_count: count_pdf_pages(&pdf_out),
                }),
                Err(err) => results.push(TypstBatchItem {
                    row_index: *row_index,
                    output_path: docx_out.to_string_lossy().into_owned(),
                    ok: false,
                    error: Some(err),
                    page_count: None,
                }),
            },
            Ok(()) => results.push(TypstBatchItem {
                row_index: *row_index,
                output_path: docx_out.to_string_lossy().into_owned(),
                ok: true,
                error: None,
                page_count: None,
            }),
            Err(err) => results.push(TypstBatchItem {
                row_index: *row_index,
                output_path: docx_out.to_string_lossy().into_owned(),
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

    /// @spec REQ-04
    #[test]
    fn replaces_split_word_runs_preserving_formatting_and_escaping_xml() {
        let xml = r#"<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>{{</w:t></w:r><w:r><w:t>Nombre</w:t></w:r><w:r><w:t>}}</w:t></w:r></w:p>"#;
        let mut row = HashMap::new();
        row.insert("Nombre".to_string(), "Ana & Pepe".to_string());

        let merged = replace_placeholders_in_word_xml(xml, &row);
        assert!(merged.contains("<w:b/>"));
        assert!(merged.contains("Ana &amp; Pepe"));
        assert!(!merged.contains("{{"));
    }

    /// @spec REQ-04
    #[test]
    fn merges_real_docx_zip_archive_preserving_media_and_headers() {
        let dir = tempfile::tempdir().unwrap();
        let tpl = dir.path().join("diploma.docx");
        let out = dir.path().join("pepito.docx");

        {
            let file = File::create(&tpl).unwrap();
            let mut zip = ZipWriter::new(file);
            let opts = SimpleFileOptions::default();
            zip.start_file("word/document.xml", opts).unwrap();
            zip.write_all(b"<w:document><w:p><w:r><w:t>Diploma para {{Nombre}} ({{Nota}})</w:t></w:r></w:p></w:document>").unwrap();
            zip.start_file("word/media/logo.png", opts).unwrap();
            zip.write_all(b"PNG-BYTES").unwrap();
            zip.finish().unwrap();
        }

        let mut row = HashMap::new();
        row.insert("Nombre".to_string(), "Pepito".to_string());
        row.insert("Nota".to_string(), "9,5".to_string());

        merge_docx_for_row(&tpl, &row, &out).unwrap();

        let mut check = ZipArchive::new(File::open(&out).unwrap()).unwrap();
        let mut doc_xml = String::new();
        check.by_name("word/document.xml").unwrap().read_to_string(&mut doc_xml).unwrap();
        assert!(doc_xml.contains("Diploma para Pepito (9,5)"));
        let mut logo = Vec::new();
        check.by_name("word/media/logo.png").unwrap().read_to_end(&mut logo).unwrap();
        assert_eq!(logo, b"PNG-BYTES");
    }
}
