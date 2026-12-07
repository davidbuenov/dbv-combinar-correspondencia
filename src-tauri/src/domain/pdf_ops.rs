// =============================================================================
// dbv-combinar-correspondencia — División, cifrado AES-256 y flujo AutoFirma de PDFs
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-05, REQ-06, REQ-07, REQ-14

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use lopdf::encryption::crypt_filters::{Aes256CryptFilter, CryptFilter};
use lopdf::encryption::{EncryptionState, EncryptionVersion, Permissions};
use lopdf::{Document, Object, ObjectId};
use rand::RngCore;
use serde::{Deserialize, Serialize};

use super::typst_engine::sanitize_filename;

/// Opciones de cifrado nativo PDF (@spec REQ-06).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfEncryptOptions {
    pub user_password: String,
    pub owner_password: String,
    pub allow_print: bool,
    pub allow_copy: bool,
    pub allow_modify: bool,
    #[serde(default)]
    pub force_if_signed: bool,
}

/// Resultado de escanear PDFs firmados en Fase 2 de AutoFirma (@spec REQ-07).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoFirmaMatch {
    pub row_index: usize,
    pub expected_stem: String,
    pub found_path: Option<String>,
    pub has_signature: bool,
}

/// Cuenta el número de páginas de un PDF usando `lopdf` sin fallar si está cifrado o dañado (@spec REQ-14).
pub fn count_pdf_pages(pdf_path: &Path) -> Option<usize> {
    if !pdf_path.is_file() {
        return None;
    }
    let ext = pdf_path.extension().and_then(|e| e.to_str()).unwrap_or("");
    if !ext.eq_ignore_ascii_case("pdf") {
        return None;
    }
    Document::load(pdf_path).ok().map(|doc| doc.get_pages().len())
}

/// Calcula la moda de páginas de un lote `(row_index, pages)` y devuelve `(moda, filas_desviadas)` (@spec REQ-14).
pub fn detect_page_count_anomalies(items: &[(usize, usize)]) -> (Option<usize>, Vec<(usize, usize)>) {
    if items.is_empty() {
        return (None, Vec::new());
    }
    let mut freq: BTreeMap<usize, usize> = BTreeMap::new();
    for &(_, pages) in items {
        *freq.entry(pages).or_insert(0) += 1;
    }
    // En empate de frecuencia, se prefiere el menor número de páginas (p. ej. 1 pág. vs 2 págs.).
    let expected = freq
        .into_iter()
        .max_by(|(pages_a, count_a), (pages_b, count_b)| {
            count_a.cmp(count_b).then_with(|| pages_b.cmp(pages_a))
        })
        .map(|(pages, _)| pages);

    let anomalies = match expected {
        Some(mode_pages) => items
            .iter()
            .copied()
            .filter(|&(_, p)| p != mode_pages)
            .collect(),
        None => Vec::new(),
    };
    (expected, anomalies)
}

/// Detecta si un PDF contiene un diccionario de firma electrónica PAdES (`/Sig`) (@spec REQ-07).
pub fn has_digital_signature(pdf_path: &Path) -> Result<bool, String> {
    if !pdf_path.exists() {
        return Err(format!("el PDF «{}» no existe", pdf_path.display()));
    }
    let doc = Document::load(pdf_path).map_err(|e| format!("no se pudo leer el PDF: {e}"))?;
    let mut signed = false;
    for object in doc.objects.values() {
        if let Object::Dictionary(dict) = object {
            if let Ok(obj_type) = dict.get(b"Type") {
                if let Ok(name) = obj_type.as_name() {
                    if name == b"Sig" {
                        signed = true;
                        break;
                    }
                }
            }
            if let Ok(ft) = dict.get(b"FT") {
                if let Ok(name) = ft.as_name() {
                    if name == b"Sig" && dict.has(b"V") {
                        signed = true;
                        break;
                    }
                }
            }
        }
    }
    Ok(signed)
}

/// Cifra un PDF con AES-256 sin sobrescribir el original y protegiendo firmas PAdES (@spec REQ-06, REQ-07).
pub fn encrypt_pdf_aes256(
    input_pdf: &Path,
    output_pdf: &Path,
    opts: &PdfEncryptOptions,
) -> Result<(), String> {
    if !input_pdf.exists() {
        return Err(format!("el PDF de entrada «{}» no existe", input_pdf.display()));
    }
    if input_pdf == output_pdf {
        return Err("la salida cifrada debe ir a un fichero distinto para no sobrescribir el original".to_string());
    }
    if opts.user_password.is_empty() {
        return Err("la contraseña de usuario no puede estar vacía".to_string());
    }
    if !opts.force_if_signed && has_digital_signature(input_pdf)? {
        return Err(
            "el PDF contiene una firma electrónica (/Sig): cifrarlo después de firmar invalida la firma PAdES. \
             Desactiva el cifrado o activa la confirmación explícita hacia copia separada."
                .to_string(),
        );
    }

    let mut doc = Document::load(input_pdf)
        .map_err(|e| format!("no se pudo cargar el PDF para cifrar: {e}"))?;
    if doc.is_encrypted() {
        return Err("el PDF de entrada ya está cifrado".to_string());
    }

    let mut perms = Permissions::empty();
    if opts.allow_print {
        perms |= Permissions::PRINTABLE | Permissions::PRINTABLE_IN_HIGH_QUALITY;
    }
    if opts.allow_copy {
        perms |= Permissions::COPYABLE | Permissions::COPYABLE_FOR_ACCESSIBILITY;
    }
    if opts.allow_modify {
        perms |= Permissions::MODIFIABLE | Permissions::ANNOTABLE;
    }

    let owner = if opts.owner_password.is_empty() {
        opts.user_password.as_str()
    } else {
        opts.owner_password.as_str()
    };

    let mut file_key = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut file_key);
    let mut crypt_filters: BTreeMap<Vec<u8>, Arc<dyn CryptFilter>> = BTreeMap::new();
    crypt_filters.insert(b"StdCF".to_vec(), Arc::new(Aes256CryptFilter));

    let version = EncryptionVersion::V5 {
        encrypt_metadata: true,
        crypt_filters,
        file_encryption_key: &file_key,
        stream_filter: b"StdCF".to_vec(),
        string_filter: b"StdCF".to_vec(),
        owner_password: owner,
        user_password: &opts.user_password,
        permissions: perms,
    };
    let state: EncryptionState = version
        .try_into()
        .map_err(|e| format!("no se pudo inicializar cifrado AES-256: {e:?}"))?;

    doc.encrypt(&state)
        .map_err(|e| format!("error al cifrar el PDF con AES-256: {e}"))?;

    if let Some(parent) = output_pdf.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("no se pudo crear carpeta de salida: {e}"))?;
    }
    doc.save(output_pdf)
        .map_err(|e| format!("no se pudo guardar el PDF cifrado: {e}"))?;
    Ok(())
}

/// Divide un PDF multipágina en documentos individuales de `pages_per_doc` páginas (@spec REQ-05).
pub fn split_pdf_fixed(
    input_pdf: &Path,
    pages_per_doc: usize,
    output_dir: &Path,
    filenames: &[String],
) -> Result<Vec<PathBuf>, String> {
    if !input_pdf.exists() {
        return Err(format!("el PDF maestro «{}» no existe", input_pdf.display()));
    }
    if pages_per_doc == 0 {
        return Err("el número de páginas por documento debe ser mayor que 0".to_string());
    }
    std::fs::create_dir_all(output_dir)
        .map_err(|e| format!("no se pudo crear la carpeta de salida: {e}"))?;

    let master = Document::load(input_pdf)
        .map_err(|e| format!("no se pudo abrir el PDF maestro: {e}"))?;
    let pages: BTreeMap<u32, ObjectId> = master.get_pages();
    let total_pages = pages.len();
    if total_pages == 0 {
        return Err("el PDF maestro no tiene páginas".to_string());
    }

    let page_numbers: Vec<u32> = pages.keys().copied().collect();
    let mut created = Vec::new();
    let chunks: Vec<&[u32]> = page_numbers.chunks(pages_per_doc).collect();

    for (idx, keep_pages) in chunks.iter().enumerate() {
        let mut clone_doc = master.clone();
        let delete_pages: Vec<u32> = page_numbers
            .iter()
            .copied()
            .filter(|p| !keep_pages.contains(p))
            .collect();
        if !delete_pages.is_empty() {
            clone_doc.delete_pages(&delete_pages);
        }
        clone_doc.prune_objects();
        let default_name = format!("parte_{:03}.pdf", idx + 1);
        let raw_name = filenames.get(idx).map(String::as_str).unwrap_or(&default_name);
        let out_path = output_dir.join(sanitize_filename(raw_name));
        clone_doc
            .save(&out_path)
            .map_err(|e| format!("no se pudo guardar «{}»: {e}", out_path.display()))?;
        created.push(out_path);
    }

    Ok(created)
}

/// Fase 2 AutoFirma: empareja PDFs firmados en `signed_dir` (por sufijo, p. ej. `_signed.pdf`) con los stems esperados (@spec REQ-07).
pub fn scan_autofirma_signed(
    signed_dir: &Path,
    suffix: &str,
    expected: &[(usize, String)],
) -> Result<Vec<AutoFirmaMatch>, String> {
    if !signed_dir.exists() {
        return Err(format!("la carpeta de firmados «{}» no existe", signed_dir.display()));
    }
    let clean_suffix = if suffix.trim().is_empty() {
        "_signed.pdf"
    } else {
        suffix.trim()
    };

    let mut files_by_lower: HashMap<String, PathBuf> = HashMap::new();
    let entries = std::fs::read_dir(signed_dir)
        .map_err(|e| format!("no se pudo leer la carpeta de firmados: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                files_by_lower.insert(name.to_ascii_lowercase(), path);
            }
        }
    }

    let mut matches = Vec::with_capacity(expected.len());
    for (row_index, stem) in expected {
        let clean_stem = stem
            .trim()
            .trim_end_matches(".pdf")
            .trim_end_matches(".PDF");
        let with_suffix = format!("{clean_stem}{clean_suffix}").to_ascii_lowercase();
        let plain_pdf = format!("{clean_stem}.pdf").to_ascii_lowercase();

        let found = files_by_lower
            .get(&with_suffix)
            .or_else(|| files_by_lower.get(&plain_pdf))
            .cloned();

        let has_signature = found
            .as_deref()
            .and_then(|p| has_digital_signature(p).ok())
            .unwrap_or(false);

        matches.push(AutoFirmaMatch {
            row_index: *row_index,
            expected_stem: clean_stem.to_string(),
            found_path: found.map(|p| p.to_string_lossy().into_owned()),
            has_signature,
        });
    }

    Ok(matches)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{dictionary, content::{Content, Operation}, Stream};

    fn create_sample_pdf(path: &Path, page_count: usize, with_sig: bool) {
        let mut doc = Document::with_version("1.7");
        let pages_id = doc.new_object_id();
        let mut kids = Vec::new();
        for i in 0..page_count {
            let content = Content {
                operations: vec![Operation::new("BT", vec![]), Operation::new("ET", vec![])],
            };
            let content_id = doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
                "Contents" => content_id,
            });
            let _ = i;
            kids.push(page_id.into());
        }
        let pages = dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => page_count as i64,
        };
        doc.objects.insert(pages_id, Object::Dictionary(pages));
        if with_sig {
            doc.add_object(dictionary! { "Type" => "Sig", "Filter" => "Adobe.PPKLite" });
        }
        let catalog_id = doc.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages_id,
        });
        doc.trailer.set("Root", catalog_id);
        doc.save(path).unwrap();
    }

    /// @spec REQ-05
    #[test]
    fn splits_six_page_pdf_into_three_two_page_pdfs() {
        let dir = tempfile::tempdir().unwrap();
        let master = dir.path().join("maestro.pdf");
        let out_dir = dir.path().join("out");
        create_sample_pdf(&master, 6, false);

        let names = vec!["uno.pdf".into(), "dos.pdf".into(), "tres.pdf".into()];
        let parts = split_pdf_fixed(&master, 2, &out_dir, &names).unwrap();
        assert_eq!(parts.len(), 3);
        for part in &parts {
            let loaded = Document::load(part).unwrap();
            assert_eq!(loaded.get_pages().len(), 2);
        }
    }

    /// @spec REQ-06
    #[test]
    fn encrypts_pdf_with_aes256_without_overwriting_original() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("orig.pdf");
        let dst = dir.path().join("cifrado.pdf");
        create_sample_pdf(&src, 1, false);

        let opts = PdfEncryptOptions {
            user_password: "clave-secreta-123".to_string(),
            owner_password: "owner-456".to_string(),
            allow_print: true,
            allow_copy: false,
            allow_modify: false,
            force_if_signed: false,
        };
        encrypt_pdf_aes256(&src, &dst, &opts).unwrap();

        let original = Document::load(&src).unwrap();
        assert!(!original.is_encrypted());
        let encrypted = Document::load(&dst).unwrap();
        assert!(encrypted.is_encrypted());
        assert!(Document::load_with_password(&dst, "clave-secreta-123").is_ok());
    }

    /// @spec REQ-07
    #[test]
    fn guards_autofirma_signed_pdf_against_accidental_post_encryption() {
        let dir = tempfile::tempdir().unwrap();
        let signed = dir.path().join("dabuva_signed.pdf");
        let dst = dir.path().join("dabuva_enc.pdf");
        create_sample_pdf(&signed, 1, true);

        assert!(has_digital_signature(&signed).unwrap());
        let opts = PdfEncryptOptions {
            user_password: "abc".to_string(),
            owner_password: "abc".to_string(),
            allow_print: true,
            allow_copy: false,
            allow_modify: false,
            force_if_signed: false,
        };
        let err = encrypt_pdf_aes256(&signed, &dst, &opts).unwrap_err();
        assert!(err.contains("firma electrónica"));

        let matches = scan_autofirma_signed(dir.path(), "_signed.pdf", &[(1, "dabuva".into())]).unwrap();
        assert_eq!(matches.len(), 1);
        assert!(matches[0].found_path.is_some());
        assert!(matches[0].has_signature);
    }

    /// @spec REQ-14
    #[test]
    fn counts_pdf_pages_and_detects_batch_anomalies() {
        let dir = tempfile::tempdir().unwrap();
        let one = dir.path().join("uno.pdf");
        let two = dir.path().join("dos.pdf");
        create_sample_pdf(&one, 1, false);
        create_sample_pdf(&two, 2, false);

        assert_eq!(count_pdf_pages(&one), Some(1));
        assert_eq!(count_pdf_pages(&two), Some(2));
        assert_eq!(count_pdf_pages(&dir.path().join("missing.pdf")), None);

        let (expected, anomalies) = detect_page_count_anomalies(&[(1, 1), (2, 1), (3, 2), (4, 1)]);
        assert_eq!(expected, Some(1));
        assert_eq!(anomalies, vec![(3, 2)]);
    }
}