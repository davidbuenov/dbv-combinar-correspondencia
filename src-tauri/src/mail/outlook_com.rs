// =============================================================================
// dbv-combinar-correspondencia — Adaptador opcional Outlook clásico (COM en Windows)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08

use std::io::Write;
use std::process::{Command, Stdio};

use serde::{Deserialize, Serialize};
use serde_json::json;

use super::OutboundMessage;

/// Cuenta detectada automáticamente desde el Outlook clásico instalado en Windows (@spec REQ-08).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedOutlookAccount {
    pub display_name: String,
    pub smtp_address: String,
}

/// Detecta todas las direcciones de correo ya configuradas en el Outlook clásico local (@spec REQ-08).
pub fn list_outlook_accounts() -> Result<Vec<DetectedOutlookAccount>, String> {
    let script = r#"
$ErrorActionPreference = 'Stop'
$ol = New-Object -ComObject Outlook.Application
$list = @()
foreach ($acc in $ol.Session.Accounts) {
    $list += [PSCustomObject]@{
        displayName = [string]$acc.DisplayName
        smtpAddress = [string]$acc.SmtpAddress
    }
}
if ($list.Count -eq 0) {
    Write-Output '[]'
} else {
    ConvertTo-Json -InputObject @($list) -Compress
}
"#;
    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output()
        .map_err(|e| format!("no se pudo consultar Outlook vía PowerShell: {e}"))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(format!("no se pudo acceder a las cuentas de Outlook clásico: {err}"));
    }

    let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if raw.is_empty() || raw == "[]" {
        return Ok(Vec::new());
    }
    let parsed: Vec<DetectedOutlookAccount> = serde_json::from_str(&raw)
        .map_err(|e| format!("respuesta inesperada de Outlook al listar cuentas: {e}"))?;
    Ok(parsed)
}

/// Verifica si Outlook clásico responde vía COM en Windows (@spec REQ-08).
pub fn test_outlook_com() -> Result<String, String> {
    let script = "$ol = New-Object -ComObject Outlook.Application; Write-Output $ol.Version";
    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output()
        .map_err(|e| format!("no se pudo invocar PowerShell para Outlook COM: {e}"))?;

    let result = if output.status.success() {
        let ver = String::from_utf8_lossy(&output.stdout).trim().to_string();
        format!("Outlook clásico disponible (versión {ver})")
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(format!("Outlook clásico no disponible vía COM: {err}"));
    };
    Ok(result)
}

/// Envía o guarda borrador en Outlook clásico seleccionando la cuenta remitente exacta (`SendUsingAccount`) (@spec REQ-08, REQ-09).
pub fn dispatch_outlook_com(msg: &OutboundMessage, drafts_only: bool) -> Result<String, String> {
    let payload = json!({
        "from": msg.from,
        "to": msg.to,
        "cc": msg.cc.as_deref().unwrap_or(""),
        "bcc": msg.bcc.as_deref().unwrap_or(""),
        "subject": msg.subject,
        "bodyHtml": msg.body_html.as_deref().unwrap_or(""),
        "bodyText": msg.body_text,
        "attachments": msg.attachments,
        "deferredAt": msg.deferred_at_iso.as_deref().unwrap_or(""),
        "draftsOnly": drafts_only,
    })
    .to_string();

    let script = r#"
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$raw = [Console]::In.ReadToEnd()
$data = $raw | ConvertFrom-Json
$ol = New-Object -ComObject Outlook.Application
$mail = $ol.CreateItem(0)
if ($data.from) {
    foreach ($acc in $ol.Session.Accounts) {
        if ($acc.SmtpAddress -ieq $data.from) {
            $mail.SendUsingAccount = $acc
            break
        }
    }
}
$mail.To = $data.to
if ($data.cc) { $mail.CC = $data.cc }
if ($data.bcc) { $mail.BCC = $data.bcc }
$mail.Subject = $data.subject
if ($data.bodyHtml) { $mail.HTMLBody = $data.bodyHtml } else { $mail.Body = $data.bodyText }
foreach ($att in $data.attachments) {
    if ($att -and (Test-Path -LiteralPath $att)) { [void]$mail.Attachments.Add($att) }
}
if ($data.deferredAt) {
    $mail.DeferredDeliveryTime = [DateTime]::Parse($data.deferredAt)
}
if ($data.draftsOnly) { $mail.Save() } else { $mail.Send() }
"#;

    let mut child = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("error lanzando Outlook COM: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(payload.as_bytes())
            .map_err(|e| format!("error enviando datos a Outlook COM: {e}"))?;
    }

    let output = child
        .wait_with_output()
        .map_err(|e| format!("error esperando respuesta de Outlook COM: {e}"))?;

    let result = if output.status.success() {
        if drafts_only {
            "Borrador guardado en Outlook clásico".to_string()
        } else {
            "Enviado vía Outlook clásico (COM)".to_string()
        }
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(format!("error de Outlook COM: {err}"));
    };
    Ok(result)
}
