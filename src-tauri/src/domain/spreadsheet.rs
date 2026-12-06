// =============================================================================
// dbv-combinar-correspondencia — Lectura y validación de Excel (.xlsx/.xls/.ods) y CSV
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-01

use std::collections::HashMap;
use std::path::Path;

use calamine::{open_workbook_auto, Data, Reader};
use encoding_rs::WINDOWS_1252;
use serde::{Deserialize, Serialize};

/// Fila individual cargada desde Excel o CSV (@spec REQ-01).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DataRow {
    pub index: usize,
    pub selected: bool,
    pub values: HashMap<String, String>,
    pub email_valid: bool,
}

/// Conjunto de datos tabular cargado en memoria (@spec REQ-01).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DataSet {
    pub source_path: String,
    pub sheets: Vec<String>,
    pub active_sheet: String,
    pub headers: Vec<String>,
    pub email_column: Option<String>,
    pub rows: Vec<DataRow>,
}

/// Comprueba si una cadena tiene formato de dirección de correo válida (@spec REQ-01).
pub fn is_valid_email(value: &str) -> bool {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.contains(char::is_whitespace) {
        return false;
    }
    let parts: Vec<&str> = trimmed.split('@').collect();
    let valid = if parts.len() == 2 {
        let local = parts[0];
        let domain = parts[1];
        !local.is_empty()
            && domain.contains('.')
            && !domain.starts_with('.')
            && !domain.ends_with('.')
            && domain.split('.').all(|seg| !seg.is_empty())
    } else {
        false
    };
    valid
}

/// Detecta automáticamente la columna más probable de correo electrónico (@spec REQ-01).
pub fn detect_email_column(headers: &[String]) -> Option<String> {
    if headers.is_empty() {
        return None;
    }
    let candidates = ["email", "e-mail", "correo", "mail", "destinatario", "to", "para"];
    let mut detected = None;
    for header in headers {
        let lower = header.trim().to_ascii_lowercase();
        if candidates.iter().any(|c| lower == *c || lower.contains(c)) {
            detected = Some(header.clone());
            break;
        }
    }
    detected
}

/// Detecta el separador CSV más probable analizando la primera línea no vacía (@spec REQ-01).
pub fn detect_csv_delimiter(text: &str) -> u8 {
    let first_line = text.lines().find(|line| !line.trim().is_empty()).unwrap_or("");
    let semicolons = first_line.matches(';').count();
    let commas = first_line.matches(',').count();
    let tabs = first_line.matches('\t').count();
    if tabs > semicolons && tabs > commas {
        b'\t'
    } else if semicolons >= commas && semicolons > 0 {
        b';'
    } else {
        b','
    }
}

/// Decodifica bytes CSV aceptando UTF-8 (con o sin BOM) y fallback a Windows-1252 (@spec REQ-01).
pub fn decode_csv_bytes(bytes: &[u8]) -> String {
    let stripped = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    let text = match std::str::from_utf8(stripped) {
        Ok(valid_utf8) => valid_utf8.to_string(),
        Err(_) => {
            let (cow, _, _) = WINDOWS_1252.decode(stripped);
            cow.into_owned()
        }
    };
    text
}

fn cell_to_string(cell: &Data) -> String {
    let text = match cell {
        Data::Empty => String::new(),
        Data::String(s) => s.trim().to_string(),
        Data::Float(f) => {
            if f.fract() == 0.0 && *f >= i64::MIN as f64 && *f <= i64::MAX as f64 {
                format!("{}", *f as i64)
            } else {
                format!("{f}")
            }
        }
        Data::Int(i) => i.to_string(),
        Data::Bool(b) => b.to_string(),
        Data::DateTime(dt) => dt.to_string(),
        Data::DateTimeIso(s) | Data::DurationIso(s) => s.clone(),
        Data::Error(e) => format!("{e:?}"),
    };
    text
}

fn build_rows(headers: &[String], raw_rows: Vec<Vec<String>>, email_col: &Option<String>) -> Vec<DataRow> {
    let mut rows = Vec::with_capacity(raw_rows.len());
    for (idx, record) in raw_rows.into_iter().enumerate() {
        let mut values = HashMap::with_capacity(headers.len());
        let mut has_any_value = false;
        for (col_idx, header) in headers.iter().enumerate() {
            let val = record.get(col_idx).map(|s| s.trim().to_string()).unwrap_or_default();
            if !val.is_empty() {
                has_any_value = true;
            }
            values.insert(header.clone(), val);
        }
        if !has_any_value {
            continue;
        }
        let email_valid = email_col
            .as_ref()
            .and_then(|col| values.get(col))
            .is_some_and(|v| is_valid_email(v));
        rows.push(DataRow {
            index: idx + 1,
            selected: true,
            values,
            email_valid,
        });
    }
    rows
}

/// Carga un archivo CSV o Excel (`.xlsx`, `.xls`, `.ods`) en un `DataSet` (@spec REQ-01).
pub fn load_dataset(path: &Path, sheet_name: Option<&str>) -> Result<DataSet, String> {
    if !path.exists() {
        return Err(format!("el archivo «{}» no existe", path.display()));
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    let dataset = if ext == "csv" || ext == "tsv" || ext == "txt" {
        load_csv(path)?
    } else if matches!(ext.as_str(), "xlsx" | "xls" | "xlsm" | "xlsb" | "ods") {
        load_excel(path, sheet_name)?
    } else {
        return Err(format!("formato no soportado «.{ext}»: usa .xlsx, .xls, .ods o .csv"));
    };
    Ok(dataset)
}

fn load_csv(path: &Path) -> Result<DataSet, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("no se pudo leer el CSV: {e}"))?;
    let text = decode_csv_bytes(&bytes);
    let delimiter = detect_csv_delimiter(&text);

    let mut reader = csv::ReaderBuilder::new()
        .delimiter(delimiter)
        .flexible(true)
        .from_reader(text.as_bytes());

    let headers: Vec<String> = reader
        .headers()
        .map_err(|e| format!("cabecera CSV inválida: {e}"))?
        .iter()
        .enumerate()
        .map(|(i, h)| {
            let trimmed = h.trim();
            if trimmed.is_empty() {
                format!("Columna_{}", i + 1)
            } else {
                trimmed.to_string()
            }
        })
        .collect();

    if headers.is_empty() {
        return Err("el archivo CSV no contiene columnas".to_string());
    }

    let mut raw_rows = Vec::new();
    for record in reader.records() {
        let rec = record.map_err(|e| format!("error al leer fila CSV: {e}"))?;
        raw_rows.push(rec.iter().map(|s| s.to_string()).collect());
    }

    let email_column = detect_email_column(&headers);
    let rows = build_rows(&headers, raw_rows, &email_column);
    let dataset = DataSet {
        source_path: path.to_string_lossy().into_owned(),
        sheets: vec!["CSV".to_string()],
        active_sheet: "CSV".to_string(),
        headers,
        email_column,
        rows,
    };
    Ok(dataset)
}

fn load_excel(path: &Path, sheet_name: Option<&str>) -> Result<DataSet, String> {
    let mut workbook = open_workbook_auto(path)
        .map_err(|e| format!("no se pudo abrir el libro Excel: {e}"))?;
    let sheets = workbook.sheet_names().to_vec();
    if sheets.is_empty() {
        return Err("el libro Excel no contiene hojas".to_string());
    }

    let active_sheet = match sheet_name {
        Some(requested) if sheets.iter().any(|s| s == requested) => requested.to_string(),
        Some(requested) => return Err(format!("la hoja «{requested}» no existe en el libro")),
        None => sheets[0].clone(),
    };

    let range = workbook
        .worksheet_range(&active_sheet)
        .map_err(|e| format!("no se pudo leer la hoja «{active_sheet}»: {e}"))?;

    let mut iter = range.rows();
    let Some(header_row) = iter.next() else {
        return Err(format!("la hoja «{active_sheet}» está vacía"));
    };

    let headers: Vec<String> = header_row
        .iter()
        .enumerate()
        .map(|(i, cell)| {
            let text = cell_to_string(cell);
            if text.is_empty() {
                format!("Columna_{}", i + 1)
            } else {
                text
            }
        })
        .collect();

    let raw_rows: Vec<Vec<String>> = iter
        .map(|row| row.iter().map(cell_to_string).collect())
        .collect();

    let email_column = detect_email_column(&headers);
    let rows = build_rows(&headers, raw_rows, &email_column);
    let dataset = DataSet {
        source_path: path.to_string_lossy().into_owned(),
        sheets,
        active_sheet,
        headers,
        email_column,
        rows,
    };
    Ok(dataset)
}

/// Recalcula `email_valid` de todas las filas al cambiar la columna de correo (@spec REQ-01).
pub fn revalidate_emails(dataset: &mut DataSet, email_column: &str) -> Result<(), String> {
    if !dataset.headers.iter().any(|h| h == email_column) {
        return Err(format!("la columna «{email_column}» no existe en el lote"));
    }
    dataset.email_column = Some(email_column.to_string());
    for row in &mut dataset.rows {
        row.email_valid = row
            .values
            .get(email_column)
            .is_some_and(|v| is_valid_email(v));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-01
    #[test]
    fn validates_emails_correctly() {
        assert!(is_valid_email("alumno@uma.es"));
        assert!(is_valid_email("  david.bueno@gmail.com  "));
        assert!(!is_valid_email(""));
        assert!(!is_valid_email("sin-arroba.es"));
        assert!(!is_valid_email("espacio en@uma.es"));
        assert!(!is_valid_email("a@.es"));
    }

    /// @spec REQ-01
    #[test]
    fn loads_csv_with_semicolon_and_windows_1252_spanish_chars() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("alumnos.csv");
        let (encoded, _, _) = WINDOWS_1252.encode("Nombre;Correo;Nota\nPeñafiel;peña@uma.es;8,7\nAna;invalido;9,5\n");
        std::fs::write(&file, encoded).unwrap();

        let ds = load_dataset(&file, None).unwrap();
        assert_eq!(ds.headers, vec!["Nombre", "Correo", "Nota"]);
        assert_eq!(ds.email_column.as_deref(), Some("Correo"));
        assert_eq!(ds.rows.len(), 2);
        assert_eq!(ds.rows[0].values.get("Nombre").map(String::as_str), Some("Peñafiel"));
        assert!(ds.rows[0].email_valid);
        assert!(!ds.rows[1].email_valid);
    }

    /// @spec REQ-01
    #[test]
    fn rejects_unsupported_extension() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("archivo.docx");
        std::fs::write(&file, b"demo").unwrap();
        assert!(load_dataset(&file, None).is_err());
    }
}
