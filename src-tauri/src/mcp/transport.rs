// =============================================================================
// dbv-combinar-correspondencia — Transportes MCP (Streamable HTTP 127.0.0.1 y stdio)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-12

use std::io::{self, BufRead, Write};
use std::sync::Arc;

use serde_json::Value;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::oneshot;

use super::tools::handle_jsonrpc;
use super::McpContext;

/// Ejecuta el servidor MCP en modo `stdio` (invocado mediante `--mcp`) (@spec REQ-12).
pub fn run_stdio_server() -> Result<(), String> {
    let ctx = McpContext::default();
    let stdin = io::stdin();
    let mut stdout = io::stdout();

    for line in stdin.lock().lines() {
        let raw = line.map_err(|e| format!("error leyendo stdin MCP: {e}"))?;
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let req: Value = match serde_json::from_str(trimmed) {
            Ok(v) => v,
            Err(_) => continue,
        };
        let resp = handle_jsonrpc(&ctx, &req);
        let serialized = serde_json::to_string(&resp)
            .map_err(|e| format!("error serializando respuesta MCP: {e}"))?;
        writeln!(stdout, "{serialized}")
            .map_err(|e| format!("error escribiendo stdout MCP: {e}"))?;
        stdout
            .flush()
            .map_err(|e| format!("error vaciando stdout MCP: {e}"))?;
    }
    Ok(())
}

/// Arranca un servidor MCP Streamable HTTP en `127.0.0.1:<port>` (nunca expuesto a la red) (@spec REQ-12).
pub async fn start_http_server(
    port: u16,
    ctx: Arc<McpContext>,
) -> Result<(u16, oneshot::Sender<()>), String> {
    let listener = TcpListener::bind(("127.0.0.1", port))
        .await
        .map_err(|e| format!("no se pudo iniciar el servidor MCP en 127.0.0.1:{port}: {e}"))?;
    let bound_port = listener
        .local_addr()
        .map_err(|e| format!("no se pudo leer el puerto MCP: {e}"))?
        .port();
    let (shutdown_tx, mut shutdown_rx) = oneshot::channel::<()>();

    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = &mut shutdown_rx => break,
                accepted = listener.accept() => {
                    let Ok((mut stream, _)) = accepted else { continue };
                    let ctx_clone = Arc::clone(&ctx);
                    tokio::spawn(async move {
                        let mut buf = Vec::with_capacity(8192);
                        let mut chunk = [0u8; 4096];
                        let max_bytes = 256 * 1024;
                        let mut expected_total: Option<usize> = None;
                        while buf.len() < max_bytes {
                            let Ok(n) = stream.read(&mut chunk).await else { return };
                            if n == 0 {
                                break;
                            }
                            buf.extend_from_slice(&chunk[..n]);
                            if expected_total.is_none() {
                                if let Some(hdr_end) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                                    let hdr_str = String::from_utf8_lossy(&buf[..hdr_end]);
                                    let content_len = hdr_str
                                        .lines()
                                        .find_map(|line| {
                                            let (k, v) = line.split_once(':')?;
                                            if k.trim().eq_ignore_ascii_case("content-length") {
                                                v.trim().parse::<usize>().ok()
                                            } else {
                                                None
                                            }
                                        })
                                        .unwrap_or(0);
                                    expected_total = Some(hdr_end + 4 + content_len);
                                }
                            }
                            if let Some(total) = expected_total {
                                if buf.len() >= total {
                                    break;
                                }
                            }
                        }

                        let req_str = String::from_utf8_lossy(&buf);
                        let (headers_part, body_part) = req_str
                            .split_once("\r\n\r\n")
                            .unwrap_or((req_str.as_ref(), ""));

                        // Defensa contra DNS rebinding: solo aceptar Host local y sin Origin externo.
                        let host_ok = headers_part
                            .lines()
                            .find_map(|line| {
                                let (k, v) = line.split_once(':')?;
                                if k.trim().eq_ignore_ascii_case("host") {
                                    let h = v.trim().to_lowercase();
                                    Some(h.starts_with("127.0.0.1") || h.starts_with("localhost"))
                                } else {
                                    None
                                }
                            })
                            .unwrap_or(true);
                        let origin_ok = headers_part
                            .lines()
                            .find_map(|line| {
                                let (k, v) = line.split_once(':')?;
                                if k.trim().eq_ignore_ascii_case("origin") {
                                    let o = v.trim().to_lowercase();
                                    Some(o.starts_with("http://127.0.0.1") || o.starts_with("http://localhost"))
                                } else {
                                    None
                                }
                            })
                            .unwrap_or(true);

                        if !host_ok || !origin_ok {
                            let forbidden = "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                            let _ = stream.write_all(forbidden.as_bytes()).await;
                            return;
                        }

                        let body = body_part.trim();
                        let reply = match serde_json::from_str::<Value>(body) {
                            Ok(json_req) => handle_jsonrpc(&ctx_clone, &json_req),
                            Err(_) => serde_json::json!({
                                "jsonrpc": "2.0",
                                "id": null,
                                "error": { "code": -32700, "message": "JSON-RPC inválido" }
                            }),
                        };
                        let payload = serde_json::to_string(&reply).unwrap_or_default();
                        let http = format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            payload.len(),
                            payload
                        );
                        let _ = stream.write_all(http.as_bytes()).await;
                    });
                }
            }
        }
    });

    Ok((bound_port, shutdown_tx))
}
