// =============================================================================
// dbv-combinar-correspondencia — Proveedor SMTP (lettre) y borradores .eml locales
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08

use std::path::Path;

use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Tokio1Executor};

use super::accounts::MailAccount;
use super::{build_rfc2822_message, OutboundMessage};

fn build_transport(account: &MailAccount, password: &str) -> Result<AsyncSmtpTransport<Tokio1Executor>, String> {
    if account.smtp_host.trim().is_empty() {
        return Err("el servidor SMTP no puede estar vacío".to_string());
    }
    let username = if account.smtp_username.trim().is_empty() {
        account.email.trim()
    } else {
        account.smtp_username.trim()
    };
    let creds = Credentials::new(username.to_string(), password.to_string());
    let builder = if account.smtp_starttls {
        AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(account.smtp_host.trim())
            .map_err(|e| format!("error configurando STARTTLS SMTP: {e}"))?
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::relay(account.smtp_host.trim())
            .map_err(|e| format!("error configurando TLS SMTP: {e}"))?
    };
    let transport = builder.port(account.smtp_port).credentials(creds).build();
    Ok(transport)
}

/// Comprueba conexión y credenciales SMTP (@spec REQ-08).
pub async fn test_smtp(account: &MailAccount, password: &str) -> Result<String, String> {
    let transport = build_transport(account, password)?;
    let ok = transport
        .test_connection()
        .await
        .map_err(|e| format!("error conectando a SMTP «{}»: {e}", account.smtp_host))?;
    let result = if ok {
        format!("Conexión SMTP verificada con {}:{}", account.smtp_host, account.smtp_port)
    } else {
        return Err("el servidor SMTP no respondió positivamente al test de conexión".to_string());
    };
    Ok(result)
}

/// Envía un mensaje vía SMTP (@spec REQ-08).
pub async fn send_smtp(
    account: &MailAccount,
    password: &str,
    msg: &OutboundMessage,
) -> Result<(), String> {
    let transport = build_transport(account, password)?;
    let mime = build_rfc2822_message(msg)?;
    transport
        .send(mime)
        .await
        .map_err(|e| format!("error enviando por SMTP a «{}»: {e}", msg.to))?;
    Ok(())
}

/// Guarda un borrador `.eml` local para cuentas SMTP en modo Solo Borradores (@spec REQ-08, REQ-09).
pub fn save_eml_draft(msg: &OutboundMessage, drafts_dir: &Path) -> Result<String, String> {
    std::fs::create_dir_all(drafts_dir)
        .map_err(|e| format!("no se pudo crear carpeta de borradores .eml: {e}"))?;
    let mime = build_rfc2822_message(msg)?;
    let safe_to: String = msg
        .to
        .trim()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '@' || c == '.' || c == '-' { c } else { '_' })
        .collect();
    let stamp = chrono::Utc::now().format("%Y%m%d_%H%M%S_%3f");
    let path = drafts_dir.join(format!("borrador_{safe_to}_{stamp}.eml"));
    std::fs::write(&path, mime.formatted())
        .map_err(|e| format!("no se pudo escribir el borrador .eml: {e}"))?;
    Ok(format!("Borrador .eml guardado en {}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-08, REQ-09
    #[test]
    fn saves_valid_eml_draft_locally() {
        let dir = tempfile::tempdir().unwrap();
        let msg = OutboundMessage {
            from: "docente@uma.es".to_string(),
            to: "alumno@uma.es".to_string(),
            cc: None,
            bcc: None,
            reply_to: None,
            subject: "Prueba borrador".to_string(),
            body_html: Some("<p>Contenido</p>".to_string()),
            body_text: "Contenido".to_string(),
            attachments: vec![],
            deferred_at_iso: None,
        };
        let detail = save_eml_draft(&msg, dir.path()).unwrap();
        assert!(detail.contains(".eml"));
        let count = std::fs::read_dir(dir.path()).unwrap().count();
        assert_eq!(count, 1);
    }
}
