// =============================================================================
// dbv-combinar-correspondencia — Flujo OAuth2 PKCE (RFC 8252) para Google y Microsoft 365
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08, RNF-02

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::Utc;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use url::Url;

use super::accounts::{AccountKind, MailAccount, MailSecrets};

/// Conjunto de tokens OAuth2 almacenado exclusivamente en `keyring` (@spec RNF-02).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthTokenBundle {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at_epoch: i64,
}

#[derive(Debug, Deserialize)]
struct TokenEndpointResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
}

/// Genera un `code_verifier` y su `code_challenge` S256 según RFC 7636 (@spec REQ-08).
pub fn generate_pkce_pair() -> (String, String) {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let verifier = URL_SAFE_NO_PAD.encode(bytes);
    let digest = Sha256::digest(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(digest);
    (verifier, challenge)
}

fn generate_state() -> String {
    let mut bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn endpoints_for(account: &MailAccount) -> Result<(String, String, &'static str), String> {
    let info = match account.kind {
        AccountKind::Gmail => (
            "https://accounts.google.com/o/oauth2/v2/auth".to_string(),
            "https://oauth2.googleapis.com/token".to_string(),
            "https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/gmail.send",
        ),
        AccountKind::MicrosoftGraph => {
            let tenant = if account.oauth_tenant.trim().is_empty() {
                "common"
            } else {
                account.oauth_tenant.trim()
            };
            (
                format!("https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize"),
                format!("https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"),
                "offline_access Mail.Send Mail.ReadWrite User.Read",
            )
        }
        _ => return Err("esta cuenta no utiliza OAuth2".to_string()),
    };
    Ok(info)
}

/// Devuelve el Client ID de Microsoft (compilación `option_env!` o entorno local `std::env::var`).
pub fn built_in_microsoft_client_id() -> String {
    if let Some(v) = option_env!("DBV_MICROSOFT_OAUTH_CLIENT_ID") {
        let trimmed = v.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    std::env::var("DBV_MICROSOFT_OAUTH_CLIENT_ID")
        .map(|v| v.trim().to_string())
        .unwrap_or_default()
}

/// Devuelve el Client ID de Google si fue inyectado al compilar o en el entorno local.
pub fn built_in_google_client_id() -> String {
    if let Some(v) = option_env!("DBV_GOOGLE_OAUTH_CLIENT_ID") {
        let trimmed = v.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    std::env::var("DBV_GOOGLE_OAUTH_CLIENT_ID")
        .map(|v| v.trim().to_string())
        .unwrap_or_default()
}

fn resolved_client_id(account: &MailAccount) -> String {
    let explicit = account.oauth_client_id.trim();
    if !explicit.is_empty() {
        return explicit.to_string();
    }
    match account.kind {
        AccountKind::Gmail => built_in_google_client_id(),
        AccountKind::MicrosoftGraph => built_in_microsoft_client_id(),
        _ => String::new(),
    }
}

/// Inicia sesión interactiva OAuth2 PKCE abriendo el navegador del sistema y esperando callback local (@spec REQ-08).
pub async fn authorize_interactive<F>(
    account: &MailAccount,
    secrets: &MailSecrets,
    open_browser: F,
) -> Result<(), String>
where
    F: FnOnce(&str) -> Result<(), String>,
{
    let client_id = resolved_client_id(account);
    if client_id.is_empty() {
        return Err("introduce el Client ID OAuth2 de tu aplicación (o compila con DBV_GOOGLE_OAUTH_CLIENT_ID / DBV_MICROSOFT_OAUTH_CLIENT_ID)".to_string());
    }
    let (auth_url_base, token_url, scope) = endpoints_for(account)?;
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("no se pudo abrir puerto local OAuth2: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("no se pudo leer puerto local OAuth2: {e}"))?
        .port();
    // Microsoft Entra ID valida exactamente esquema + host + ruta (`http://localhost`) ignorando el puerto.
    let redirect_uri = match account.kind {
        AccountKind::MicrosoftGraph => format!("http://localhost:{port}"),
        _ => format!("http://127.0.0.1:{port}/callback"),
    };

    let (verifier, challenge) = generate_pkce_pair();
    let state = generate_state();

    let mut auth_url = Url::parse(&auth_url_base)
        .map_err(|e| format!("URL OAuth2 inválida: {e}"))?;
    {
        let mut qp = auth_url.query_pairs_mut();
        qp.append_pair("client_id", &client_id)
            .append_pair("redirect_uri", &redirect_uri)
            .append_pair("response_type", "code")
            .append_pair("scope", scope)
            .append_pair("state", &state)
            .append_pair("code_challenge", &challenge)
            .append_pair("code_challenge_method", "S256");
        if matches!(account.kind, AccountKind::Gmail) {
            qp.append_pair("access_type", "offline")
                .append_pair("prompt", "consent");
        } else {
            qp.append_pair("prompt", "select_account");
        }
        if !account.email.trim().is_empty() {
            qp.append_pair("login_hint", account.email.trim());
        }
    }

    open_browser(auth_url.as_str())?;

    let (mut stream, _) = tokio::time::timeout(
        std::time::Duration::from_secs(180),
        listener.accept(),
    )
    .await
    .map_err(|_| "tiempo de espera agotado al autenticar OAuth2 (3 min)".to_string())?
    .map_err(|e| format!("error recibiendo callback OAuth2: {e}"))?;

    let mut buf = [0u8; 4096];
    let n = stream
        .read(&mut buf)
        .await
        .map_err(|e| format!("no se pudo leer el callback OAuth2: {e}"))?;
    let req_text = String::from_utf8_lossy(&buf[..n]);
    let request_path = req_text
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .unwrap_or("/");

    let parsed = Url::parse(&format!("http://127.0.0.1{request_path}"))
        .map_err(|e| format!("callback OAuth2 mal formado: {e}"))?;

    let mut code = None;
    let mut got_state = None;
    let mut got_error = None;
    for (k, v) in parsed.query_pairs() {
        match k.as_ref() {
            "code" => code = Some(v.into_owned()),
            "state" => got_state = Some(v.into_owned()),
            "error" => got_error = Some(v.into_owned()),
            _ => {}
        }
    }

    let html_ok = "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n\
        <html><body style='font-family:system-ui;padding:2rem'><h2>Autenticación completada</h2>\
        <p>Ya puedes cerrar esta pestaña y volver a DBV Combinar Correspondencia.</p></body></html>";
    let _ = stream.write_all(html_ok.as_bytes()).await;

    if let Some(err) = got_error {
        return Err(format!("el proveedor OAuth2 devolvió error: {err}"));
    }
    if got_state.as_deref() != Some(state.as_str()) {
        return Err("el parámetro `state` de OAuth2 no coincide (protección CSRF)".to_string());
    }
    let auth_code = code.ok_or_else(|| "no se recibió el código de autorización OAuth2".to_string())?;

    let client = reqwest::Client::new();
    let resp = client
        .post(&token_url)
        .form(&[
            ("grant_type", "authorization_code"),
            ("code", auth_code.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("client_id", client_id.as_str()),
            ("code_verifier", verifier.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("error al intercambiar el código OAuth2: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("el servidor OAuth2 rechazó el token: {body}"));
    }
    let parsed_tok: TokenEndpointResponse = resp
        .json()
        .await
        .map_err(|e| format!("respuesta de token OAuth2 inválida: {e}"))?;

    let bundle = OAuthTokenBundle {
        access_token: parsed_tok.access_token,
        refresh_token: parsed_tok.refresh_token,
        expires_at_epoch: Utc::now().timestamp() + parsed_tok.expires_in.unwrap_or(3600) - 60,
    };
    let serialized = serde_json::to_string(&bundle)
        .map_err(|e| format!("no se pudo serializar el token OAuth2: {e}"))?;
    secrets.set(&account.oauth_token_key(), &serialized);
    Ok(())
}

/// Devuelve un `access_token` vigente, refrescándolo automáticamente si expiró (@spec REQ-08).
pub async fn ensure_access_token(
    account: &MailAccount,
    secrets: &MailSecrets,
) -> Result<String, String> {
    let raw = secrets
        .get(&account.oauth_token_key())
        .ok_or_else(|| "esta cuenta OAuth2 no ha iniciado sesión todavía".to_string())?;
    let bundle: OAuthTokenBundle = serde_json::from_str(&raw)
        .map_err(|e| format!("token OAuth2 guardado inválido: {e}"))?;

    if Utc::now().timestamp() < bundle.expires_at_epoch {
        return Ok(bundle.access_token);
    }

    let refresh = bundle
        .refresh_token
        .ok_or_else(|| "la sesión OAuth2 expiró y no hay refresh token; inicia sesión de nuevo".to_string())?;
    let (_, token_url, _) = endpoints_for(account)?;
    let client_id = resolved_client_id(account);
    let client = reqwest::Client::new();
    let resp = client
        .post(&token_url)
        .form(&[
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh.as_str()),
            ("client_id", client_id.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("error refrescando token OAuth2: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("no se pudo refrescar el token OAuth2: {body}"));
    }
    let parsed_tok: TokenEndpointResponse = resp
        .json()
        .await
        .map_err(|e| format!("respuesta de refresco OAuth2 inválida: {e}"))?;

    let updated = OAuthTokenBundle {
        access_token: parsed_tok.access_token.clone(),
        refresh_token: parsed_tok.refresh_token.or(Some(refresh)),
        expires_at_epoch: Utc::now().timestamp() + parsed_tok.expires_in.unwrap_or(3600) - 60,
    };
    if let Ok(serialized) = serde_json::to_string(&updated) {
        secrets.set(&account.oauth_token_key(), &serialized);
    }
    Ok(parsed_tok.access_token)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-08
    #[test]
    fn generates_valid_pkce_s256_pair() {
        let (verifier, challenge) = generate_pkce_pair();
        assert!(verifier.len() >= 43);
        assert!(challenge.len() >= 43);
        assert_ne!(verifier, challenge);
    }
}
