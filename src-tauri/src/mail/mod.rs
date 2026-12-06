// =============================================================================
// dbv-combinar-correspondencia — Capa multi-proveedor de correo electrónico
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08

pub mod accounts;
pub mod gmail;
pub mod graph;
pub mod oauth;
#[cfg(windows)]
pub mod outlook_com;
pub mod smtp;

use std::path::Path;

use lettre::message::{Attachment, Mailbox, MultiPart, SinglePart};
use lettre::Message;
use serde::{Deserialize, Serialize};

use accounts::{AccountKind, MailAccount, MailSecrets};

/// Mensaje resuelto listo para enviar o guardar como borrador (@spec REQ-08).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutboundMessage {
    pub from: String,
    pub to: String,
    pub cc: Option<String>,
    pub bcc: Option<String>,
    pub reply_to: Option<String>,
    pub subject: String,
    pub body_html: Option<String>,
    pub body_text: String,
    pub attachments: Vec<String>,
    pub deferred_at_iso: Option<String>,
}

/// Resultado de procesar un destinatario (@spec REQ-08, REQ-11).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryOutcome {
    pub row_index: usize,
    pub email: String,
    pub status: String,
    pub detail: String,
    pub timestamp: String,
}

fn parse_mailbox(raw: &str) -> Result<Mailbox, String> {
    raw.trim()
        .parse::<Mailbox>()
        .map_err(|e| format!("dirección de correo inválida «{raw}»: {e}"))
}

/// Construye un mensaje RFC 2822 MIME válido (HTML + texto + adjuntos) con `lettre` (@spec REQ-08).
pub fn build_rfc2822_message(msg: &OutboundMessage) -> Result<Message, String> {
    if msg.to.trim().is_empty() {
        return Err("el destinatario `Para` está vacío".to_string());
    }
    let mut builder = Message::builder()
        .from(parse_mailbox(&msg.from)?)
        .to(parse_mailbox(&msg.to)?)
        .subject(msg.subject.clone());

    if let Some(cc) = msg.cc.as_deref().filter(|s| !s.trim().is_empty()) {
        for addr in cc.split([',', ';']).map(str::trim).filter(|s| !s.is_empty()) {
            builder = builder.cc(parse_mailbox(addr)?);
        }
    }
    if let Some(bcc) = msg.bcc.as_deref().filter(|s| !s.trim().is_empty()) {
        for addr in bcc.split([',', ';']).map(str::trim).filter(|s| !s.is_empty()) {
            builder = builder.bcc(parse_mailbox(addr)?);
        }
    }
    if let Some(reply_to) = msg.reply_to.as_deref().filter(|s| !s.trim().is_empty()) {
        builder = builder.reply_to(parse_mailbox(reply_to)?);
    }

    let body_part = match msg.body_html.as_deref().filter(|s| !s.trim().is_empty()) {
        Some(html) => MultiPart::alternative()
            .singlepart(SinglePart::plain(msg.body_text.clone()))
            .singlepart(SinglePart::html(html.to_string())),
        None => MultiPart::mixed().singlepart(SinglePart::plain(msg.body_text.clone())),
    };

    let built = if msg.attachments.is_empty() {
        builder
            .multipart(body_part)
            .map_err(|e| format!("no se pudo construir el mensaje MIME: {e}"))?
    } else {
        let mut mixed = MultiPart::mixed().multipart(body_part);
        for att_path in &msg.attachments {
            let path = Path::new(att_path);
            let bytes = std::fs::read(path)
                .map_err(|e| format!("no se pudo leer el adjunto «{}»: {e}", path.display()))?;
            let filename = path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| "adjunto.bin".to_string());
            let content_type = guess_mime_type(path);
            let attachment = Attachment::new(filename).body(bytes, content_type);
            mixed = mixed.singlepart(attachment);
        }
        builder
            .multipart(mixed)
            .map_err(|e| format!("no se pudo construir el mensaje MIME con adjuntos: {e}"))?
    };

    Ok(built)
}

fn guess_mime_type(path: &Path) -> lettre::message::header::ContentType {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "pdf" => "application/pdf",
        "zip" => "application/zip",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "csv" => "text/csv",
        "txt" => "text/plain",
        "html" | "htm" => "text/html",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        _ => "application/octet-stream",
    };
    lettre::message::header::ContentType::parse(mime)
        .unwrap_or(lettre::message::header::ContentType::TEXT_PLAIN)
}

/// Despacha un mensaje (envío real o borrador) según el proveedor de la cuenta (@spec REQ-08).
pub async fn dispatch_message(
    account: &MailAccount,
    secrets: &MailSecrets,
    msg: &OutboundMessage,
    drafts_only: bool,
    drafts_dir: &Path,
) -> Result<String, String> {
    let detail = match account.kind {
        AccountKind::Smtp => {
            if drafts_only {
                smtp::save_eml_draft(msg, drafts_dir)?
            } else {
                let password = secrets
                    .get(&account.secret_key())
                    .ok_or_else(|| "no hay contraseña guardada en el llavero para esta cuenta SMTP".to_string())?;
                smtp::send_smtp(account, &password, msg).await?;
                "Enviado vía SMTP".to_string()
            }
        }
        AccountKind::Gmail => {
            let token = oauth::ensure_access_token(account, secrets).await?;
            if drafts_only {
                gmail::create_gmail_draft(&token, msg).await?
            } else {
                gmail::send_gmail(&token, msg).await?
            }
        }
        AccountKind::MicrosoftGraph => {
            let token = oauth::ensure_access_token(account, secrets).await?;
            if drafts_only {
                graph::create_graph_draft(&token, msg).await?
            } else {
                graph::send_graph(&token, msg).await?
            }
        }
        AccountKind::OutlookCom => {
            #[cfg(windows)]
            {
                outlook_com::dispatch_outlook_com(msg, drafts_only)?
            }
            #[cfg(not(windows))]
            {
                return Err("Outlook COM solo está disponible en Windows; usa Microsoft 365 (Graph) o SMTP.".to_string());
            }
        }
    };
    Ok(detail)
}

/// Prueba la conectividad de una cuenta antes de ejecutar un lote (@spec REQ-08).
pub async fn test_account(account: &MailAccount, secrets: &MailSecrets) -> Result<String, String> {
    let detail = match account.kind {
        AccountKind::Smtp => {
            let password = secrets
                .get(&account.secret_key())
                .ok_or_else(|| "falta la contraseña SMTP en el llavero".to_string())?;
            smtp::test_smtp(account, &password).await?
        }
        AccountKind::Gmail => {
            let token = oauth::ensure_access_token(account, secrets).await?;
            gmail::test_gmail(&token).await?
        }
        AccountKind::MicrosoftGraph => {
            let token = oauth::ensure_access_token(account, secrets).await?;
            graph::test_graph(&token).await?
        }
        AccountKind::OutlookCom => {
            #[cfg(windows)]
            {
                outlook_com::test_outlook_com()?
            }
            #[cfg(not(windows))]
            {
                return Err("Outlook COM solo está disponible en Windows.".to_string());
            }
        }
    };
    Ok(detail)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-08
    #[test]
    fn builds_rfc2822_message_with_html_and_attachment() {
        let dir = tempfile::tempdir().unwrap();
        let pdf = dir.path().join("nota.pdf");
        std::fs::write(&pdf, b"%PDF-1.7 test").unwrap();

        let msg = OutboundMessage {
            from: "profesor@uma.es".to_string(),
            to: "pepito@uma.es".to_string(),
            cc: Some("coordinacion@uma.es".to_string()),
            bcc: None,
            reply_to: None,
            subject: "Nota de Pepito".to_string(),
            body_html: Some("<p>Hola <b>Pepito</b>, tu nota es 8,7.</p>".to_string()),
            body_text: "Hola Pepito, tu nota es 8,7.".to_string(),
            attachments: vec![pdf.to_string_lossy().into_owned()],
            deferred_at_iso: None,
        };

        let raw = String::from_utf8_lossy(&build_rfc2822_message(&msg).unwrap().formatted()).into_owned();
        assert!(raw.contains("pepito@uma.es"));
        assert!(raw.contains("nota.pdf"));
    }
}
