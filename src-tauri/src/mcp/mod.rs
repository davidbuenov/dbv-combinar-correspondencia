// =============================================================================
// dbv-combinar-correspondencia — Módulo raíz del servidor MCP interno
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-12

pub mod tools;
pub mod transport;

use std::sync::Mutex;

use crate::domain::project::MailMergeProject;
use crate::domain::spreadsheet::DataSet;
use crate::state::AppState;

/// Contexto autocontenido sobre el que operan las herramientas MCP (HTTP local o `--mcp` stdio) (@spec REQ-12).
#[derive(Default)]
pub struct McpContext {
    pub dataset: Mutex<Option<DataSet>>,
    pub project: Mutex<MailMergeProject>,
}

impl McpContext {
    pub fn from_state(state: &AppState) -> Self {
        let ds = state.dataset.lock().unwrap_or_else(|p| p.into_inner()).clone();
        let proj = state.project.lock().unwrap_or_else(|p| p.into_inner()).clone();
        Self {
            dataset: Mutex::new(ds),
            project: Mutex::new(proj),
        }
    }
}
