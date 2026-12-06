// =============================================================================
// dbv-combinar-correspondencia — Proveedor Google Gmail API (envío y borradores)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde_json::json;

use super::{build_rfc2822_message, OutboundMessage};

/// Comprueba el acceso a la cuenta de Gmail mediante el endpoint de perfil (@spec REQ-08).
pub async fn test_gmail(access_token: &str) -> Result<String, String> {
    let client = reqwest::Client::new();
    let resp = client
        .get("https://gmail.googleapis.com/gmail/v1/users/me/profile")
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| format!("error contactando con Gmail API: {e}"))?;

    let result = if resp.status().is_success() {
        "Conexión verificada con Google Gmail API".to_string()
    } else {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Gmail API devolvió error: {body}"));
    };
    Ok(result)
}

/// Crea un borrador nativo en Gmail (`users/me/drafts`) (@spec REQ-08, REQ-09).
pub async fn create_gmail_draft(access_token: &str, msg: &OutboundMessage) -> Result<String, String> {
    let mime = build_rfc2822_message(msg)?;
    let raw = URL_SAFE_NO_PAD.encode(mime.formatted());
    let client = reqwest::Client::new();
    let resp = client
        .post("https://gmail.googleapis.com/gmail/v1/users/me/drafts")
        .bearer_auth(access_token)
        .json(&json!({ "message": { "raw": raw } }))
        .send()
        .await
        .map_err(|e| format!("error creando borrador en Gmail: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Gmail API rechazó el borrador: {body}"));
    }
    Ok("Borrador guardado en Gmail".to_string())
}

/// Envía un correo directamente mediante Gmail API (`users/me/messages/send`) (@spec REQ-08).
pub async fn send_gmail(access_token: &str, msg: &OutboundMessage) -> Result<String, String> {
    let mime = build_rfc2822_message(msg)?;
    let raw = URL_SAFE_NO_PAD.encode(mime.formatted());
    let client = reqwest::Client::new();
    let resp = client
        .post("https://gmail.googleapis.com/gmail/v1/users/me/messages/send")
        .bearer_auth(access_token)
        .json(&json!({ "raw": raw }))
        .send()
        .await
        .map_err(|e| format!("error enviando correo por Gmail: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Gmail API rechazó el envío: {body}"));
    }
    Ok("Enviado vía Google Gmail API".to_string())
}
