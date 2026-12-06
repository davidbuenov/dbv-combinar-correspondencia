// =============================================================================
// dbv-combinar-correspondencia — Binario principal (GUI Tauri v2 + modo --mcp stdio)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================

// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/// @spec REQ-12
fn main() {
    if std::env::args().any(|arg| arg == "--mcp") {
        if let Err(err) = tauri_app_lib::mcp::transport::run_stdio_server() {
            eprintln!("[dbv-mcp] {err}");
            std::process::exit(1);
        }
        return;
    }
    tauri_app_lib::run();
}
