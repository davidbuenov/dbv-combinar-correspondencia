// =============================================================================
// dbv-combinar-correspondencia — Perfiles de cuentas de correo y custodia en keyring
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08, RNF-02

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

const MAIL_KEYRING_SERVICE: &str = "dbv-combinar-correspondencia-mail";

/// Tipo de proveedor de correo electrónico (@spec REQ-08).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AccountKind {
    Smtp,
    Gmail,
    MicrosoftGraph,
    OutlookCom,
}

/// Perfil de cuenta persistido sin secretos en `app_data_dir()/mail_accounts.json` (@spec REQ-08, RNF-02).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MailAccount {
    pub id: String,
    pub label: String,
    pub kind: AccountKind,
    pub email: String,
    #[serde(default)]
    pub smtp_host: String,
    #[serde(default = "default_smtp_port")]
    pub smtp_port: u16,
    #[serde(default)]
    pub smtp_username: String,
    #[serde(default = "default_true")]
    pub smtp_starttls: bool,
    #[serde(default)]
    pub oauth_client_id: String,
    #[serde(default)]
    pub oauth_tenant: String,
}

fn default_smtp_port() -> u16 {
    587
}

fn default_true() -> bool {
    true
}

impl MailAccount {
    pub fn secret_key(&self) -> String {
        format!("account:{}:secret", self.id)
    }

    pub fn oauth_token_key(&self) -> String {
        format!("account:{}:oauth", self.id)
    }
}

/// Almacén seguro de credenciales de correo en `keyring` con respaldo en sesión (@spec RNF-02).
#[derive(Default)]
pub struct MailSecrets {
    session: Mutex<HashMap<String, String>>,
}

impl MailSecrets {
    pub fn set(&self, key: &str, secret: &str) -> bool {
        let saved_in_os = keyring::Entry::new(MAIL_KEYRING_SERVICE, key)
            .and_then(|entry| entry.set_password(secret))
            .is_ok();
        let mut map = self.session.lock().unwrap_or_else(|p| p.into_inner());
        if saved_in_os {
            map.remove(key);
        } else {
            map.insert(key.to_string(), secret.to_string());
        }
        saved_in_os
    }

    pub fn get(&self, key: &str) -> Option<String> {
        let from_session = self
            .session
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .get(key)
            .cloned();
        from_session.or_else(|| {
            keyring::Entry::new(MAIL_KEYRING_SERVICE, key)
                .and_then(|entry| entry.get_password())
                .ok()
        })
    }

    pub fn delete(&self, key: &str) {
        self.session
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .remove(key);
        let _ = keyring::Entry::new(MAIL_KEYRING_SERVICE, key)
            .and_then(|entry| entry.delete_credential());
    }
}

fn accounts_file(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("mail_accounts.json")
}

/// Carga todos los perfiles de cuenta desde disco (@spec REQ-08).
pub fn load_accounts(app_data_dir: &Path) -> Result<Vec<MailAccount>, String> {
    let path = accounts_file(app_data_dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let text = std::fs::read_to_string(&path)
        .map_err(|e| format!("no se pudieron leer las cuentas de correo: {e}"))?;
    let accounts: Vec<MailAccount> = serde_json::from_str(&text)
        .map_err(|e| format!("fichero de cuentas corrupto: {e}"))?;
    Ok(accounts)
}

/// Guarda la lista de perfiles de cuenta en disco (nunca incluye secretos) (@spec REQ-08, RNF-02).
pub fn save_accounts(app_data_dir: &Path, accounts: &[MailAccount]) -> Result<(), String> {
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("no se pudo crear carpeta de datos: {e}"))?;
    let json = serde_json::to_string_pretty(accounts)
        .map_err(|e| format!("no se pudieron serializar las cuentas: {e}"))?;
    std::fs::write(accounts_file(app_data_dir), json)
        .map_err(|e| format!("no se pudieron guardar las cuentas: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-08, RNF-02
    #[test]
    fn persists_account_profiles_without_secrets() {
        let dir = tempfile::tempdir().unwrap();
        let acc = MailAccount {
            id: "uma-smtp".to_string(),
            label: "Universidad de Málaga".to_string(),
            kind: AccountKind::Smtp,
            email: "docente@uma.es".to_string(),
            smtp_host: "smtp.uma.es".to_string(),
            smtp_port: 587,
            smtp_username: "docente@uma.es".to_string(),
            smtp_starttls: true,
            oauth_client_id: String::new(),
            oauth_tenant: String::new(),
        };
        save_accounts(dir.path(), &[acc.clone()]).unwrap();
        let loaded = load_accounts(dir.path()).unwrap();
        assert_eq!(loaded, vec![acc]);
        let raw = std::fs::read_to_string(dir.path().join("mail_accounts.json")).unwrap();
        assert!(!raw.contains("password"));
    }
}
