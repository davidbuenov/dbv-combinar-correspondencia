// =============================================================================
// dbv-combinar-correspondencia — Estado compartido de la aplicación (UI + MCP + Lotes)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-09, REQ-11, REQ-12, RNF-03

use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tokio::sync::oneshot;

use crate::domain::project::MailMergeProject;
use crate::domain::spreadsheet::DataSet;
use crate::mail::accounts::MailSecrets;
use crate::mail::DeliveryOutcome;

/// Estado compartido de la ventana nativa desacoplada de vista previa Typst (@spec REQ-15).
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TypstPreviewPayload {
    pub pages: Vec<String>,
    pub row_offset: usize,
    pub total_rows: usize,
}

/// Control de ejecución en vivo para pausar o cancelar un lote (@spec REQ-09, RNF-03).
#[derive(Default)]
pub struct BatchControl {
    pub running: AtomicBool,
    pub paused: AtomicBool,
    pub cancelled: AtomicBool,
}

/// Estado del servidor MCP HTTP embebido (@spec REQ-12).
#[derive(Default)]
pub struct McpServerSlot {
    pub port: Option<u16>,
    pub shutdown: Option<oneshot::Sender<()>>,
}

/// Estado global compartido entre comandos IPC de Tauri y el servidor MCP interno (@spec REQ-12).
#[derive(Default)]
pub struct AppState {
    pub dataset: Mutex<Option<DataSet>>,
    pub project: Mutex<MailMergeProject>,
    pub mail_secrets: MailSecrets,
    pub batch_control: Arc<BatchControl>,
    pub last_report: Mutex<Vec<DeliveryOutcome>>,
    pub mcp_http: Mutex<McpServerSlot>,
    pub preview_svg: Mutex<TypstPreviewPayload>,
}
