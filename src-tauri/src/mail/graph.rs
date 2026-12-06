// =============================================================================
// dbv-combinar-correspondencia — Proveedor Microsoft Graph API (envío, borradores y diferido)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08, REQ-09

use std::path::Path;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Value};

use super::OutboundMessage;

fn recipients_json(raw: &str) -> Vec<Value> {
    raw.split([',', ';'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|addr| json!({ "emailAddress": { "address": addr } }))
        .collect()
}

fn build_graph_message(msg: &OutboundMessage) -> Result<Value, String> {
    let mut attachments = Vec::new();
    for att_path in &msg.attachments {
        let path = Path::new(att_path);
        let bytes = std::fs::read(path)
            .map_err(|e| format!("no se pudo leer adjunto «{}»: {e}", path.display()))?;
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "adjunto.bin".to_string());
        attachments.push(json!({
            "@odata.type": "#microsoft.graph.fileAttachment",
            "name": name,
            "contentBytes": STANDARD.encode(bytes),
        }));
    }

    let (content_type, content) = match msg.body_html.as_deref().filter(|s| !s.trim().is_empty()) {
        Some(html) => ("HTML", html),
        None => ("Text", msg.body_text.as_str()),
    };

    let mut message = json!({
        "subject": msg.subject,
        "body": { "contentType": content_type, "content": content },
        "toRecipients": recipients_json(&msg.to),
        "attachments": attachments,
    });

    if let Some(cc) = msg.cc.as_deref().filter(|s| !s.trim().is_empty()) {
        message["ccRecipients"] = Value::Array(recipients_json(cc));
    }
    if let Some(bcc) = msg.bcc.as_deref().filter(|s| !s.trim().is_empty()) {
        message["bccRecipients"] = Value::Array(recipients_json(bcc));
    }
    if let Some(reply_to) = msg.reply_to.as_deref().filter(|s| !s.trim().is_empty()) {
        message["replyTo"] = Value::Array(recipients_json(reply_to));
    }
    if let Some(deferred) = msg.deferred_at_iso.as_deref().filter(|s| !s.trim().is_empty()) {
        // Propiedad MAPI PidTagDeferredSendTime (0x3FEF) en Microsoft Graph
        message["singleValueExtendedProperties"] = json!([{
            "id": "SystemTime 0x3FEF",
            "value": deferred
        }]);
    }

    Ok(message)
}

/// Comprueba la conexión con Microsoft Graph (`/v1.0/me`) (@spec REQ-08).
pub async fn test_graph(access_token: &str) -> Result<String, String> {
    let client = reqwest::Client::new();
    let resp = client
        .get("https://graph.microsoft.com/v1.0/me")
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| format!("error contactando con Microsoft Graph: {e}"))?;

    let result = if resp.status().is_success() {
        "Conexión verificada con Microsoft 365 (Graph API)".to_string()
    } else {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Microsoft Graph devolvió error: {body}"));
    };
    Ok(result)
}

/// Crea un borrador nativo en Microsoft 365 (`POST /v1.0/me/messages`) (@spec REQ-08, REQ-09).
pub async fn create_graph_draft(access_token: &str, msg: &OutboundMessage) -> Result<String, String> {
    let payload = build_graph_message(msg)?;
    let client = reqwest::Client::new();
    let resp = client
        .post("https://graph.microsoft.com/v1.0/me/messages")
        .bearer_auth(access_token)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("error creando borrador en Microsoft Graph: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Microsoft Graph rechazó el borrador: {body}"));
    }
    Ok("Borrador guardado en Microsoft 365".to_string())
}

/// Envía un correo mediante Microsoft Graph (`POST /v1.0/me/sendMail`) (@spec REQ-08).
pub async fn send_graph(access_token: &str, msg: &OutboundMessage) -> Result<String, String> {
    let payload = build_graph_message(msg)?;
    let client = reqwest::Client::new();
    let resp = client
        .post("https://graph.microsoft.com/v1.0/me/sendMail")
        .bearer_auth(access_token)
        .json(&json!({ "message": payload, "saveToSentItems": true }))
        .send()
        .await
        .map_err(|e| format!("error enviando por Microsoft Graph: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Microsoft Graph rechazó el envío: {body}"));
    }
    Ok("Enviado vía Microsoft 365 (Graph API)".to_string())
}
