# Backlog - DBV Combinar Correspondencia

## Contexto del Proyecto (Context Snapshot)
* **Objetivo**: Evolución moderna (v3.0) de DBV Combinar Correspondencia como aplicación de escritorio nativa multiplataforma (Rust + Tauri v2 + Vanilla JS) con editor WYSIWYG + `{{Campo}}`, Typst, cifrado PDF AES-256, firma en 2 fases (AutoFirma), envío multi-proveedor (Google, Microsoft 365, SMTP, Outlook opcional), throttling configurable, consola en vivo, IA integrada y servidor MCP interno empaquetado como Agent Plugin 1.0.0.
* **Estado actual**: Fase **`/plan` completada** (`dbv-specs-ops/implementation_plan.md` generado con Frontmatter YAML, matriz CI multiplataforma y 6 verticales). **Pendiente aprobación explícita del usuario para iniciar `/build`.**
* **Última decisión técnica**: Typst invocado vía `TypstRunner` (CLI configurable/`PATH`/sidecar opcional sin mutar plantillas), detección de `/Sig` antes de cifrar PDFs firmados con AutoFirma, OAuth2 PKCE loopback + SMTP App Password, editor WYSIWYG con DOMPurify y píldoras `{{Campo}}`.
* **Próximo paso**: Tras aprobación del usuario, arrancar `/build` con la **Vertical 0** (identidad, permisos, menús macOS, selector de colores y shell visual).

## Checklist de Tareas

- [x] **Fase `/spec`** — Definidos `REQ-01`..`REQ-13`, `RNF-01`..`RNF-04`, `RNF-IA.1..4`, `RF-IA-01..04`, `ARCHITECTURE.md`, `DESIGN.md` y copia raíz `DESIGN.md`.
- [x] **Fase `/plan`** — Adversarial Architect Review completado y `dbv-specs-ops/implementation_plan.md` creado (6 verticales + matriz CI Windows/macOS/Linux).
- [x] **V0 — Identidad, Permisos, Menús macOS y Shell UX** (`REQ-13`, `REQ-11`, `RNF-01`, `RNF-02`, `RNF-IA.1..4`, `RF-IA-01..04`)
  - [x] V0.1 Renombrar identificadores (`package.json`, `Cargo.toml`, `tauri.conf.json` con `zoomHotkeysEnabled: true` y `label: "main"`) + `tauri-plugin-dialog` y ACL (`capabilities/default.json`).
  - [x] V0.2 Adaptar puntos oficiales de IA (`secrets.rs`, `files.rs`, `appInfo.js`, `docs/IA*.md`, `guideContent.js`) sin tocar ficheros canónicos.
  - [x] V0.3 Menús nativos macOS (`src-tauri/src/macos_menu.rs` bajo `cfg(target_os = "macos")` + `sys-locale`).
  - [x] V0.4 Shell visual `DESIGN.md`, `src/theme.js` (6 paletas + Claro/Oscuro/Sistema), `src/views/consolePanel.js`, stepper 5 pasos e `i18n.js` ES/EN.
- [x] **V1 — Datos Excel/CSV, Editor WYSIWYG `{{Campo}}` y Adjuntos** (`REQ-01`, `REQ-02`, `REQ-03`)
  - [x] V1.1 Lector Excel/CSV en Rust (`domain/spreadsheet.rs`) + comandos IPC.
  - [x] V1.2 Motor `{{Campo}}` y proyectos `.dbvmail.json` (`domain/template.rs`, `domain/project.rs`).
  - [x] V1.3 Resolución de adjuntos genéricos, por columna y por patrón `{{Ref}}-viaje.pdf` (`domain/attachments.rs`).
  - [x] V1.4 Vendorizar DOMPurify + UI Paso 1 (`dataView.js`) y Paso 3 (`richEditor.js`, `mailView.js`).
- [x] **V2 — Typst, División PDF, Cifrado AES-256 y AutoFirma (2 fases)** (`REQ-04`, `REQ-05`, `REQ-06`, `REQ-07`)
  - [x] V2.1 Motor Typst (`domain/typst_engine.rs`) + plantillas `.typ` de ejemplo.
  - [x] V2.2 División multipágina y cifrado AES-256 no destructivo (`domain/pdf_ops.rs`).
  - [x] V2.3 Flujo AutoFirma Fase 1 / Fase 2 con detección de firmas `/Sig`.
  - [x] V2.4 UI Paso 2 (`docsView.js`).
- [x] **V3 — Vista Previa Sanitizada y Preflight** (`REQ-10`, `RNF-02`)
  - [x] V3.1 Comandos IPC `preview_recipient` y `run_preflight`.
  - [x] V3.2 UI Paso 4 (`previewView.js`).
- [x] **V4 — Proveedores (Google, Microsoft, SMTP, Outlook), Throttling y Lotes** (`REQ-08`, `REQ-09`, `REQ-11`, `RNF-03`, `RNF-04`)
  - [x] V4.1 Perfiles de cuenta con secretos en `keyring` (`mail/accounts.rs`).
  - [x] V4.2 Proveedor SMTP (`lettre`) + Borradores `.eml` (`mail/smtp.rs`).
  - [x] V4.3 OAuth2 PKCE loopback + Gmail API (`mail/gmail.rs`) + Microsoft Graph (`mail/graph.rs`).
  - [x] V4.4 Adaptador opcional Outlook clásico Windows (`mail/outlook_com.rs`, `cfg(windows)`).
  - [x] V4.5 Motor de throttling, pausa/cancelar/reintentar fallidos y exportación CSV/JSON (`domain/throttle.rs`, `commands/mod.rs`).
  - [x] V4.6 UI Paso 5 (`sendView.js`).
- [x] **V5 — Servidor MCP Interno, Agent Plugin 1.0.0 y Contexto IA** (`REQ-12`, `RF-IA-03`, `RF-IA-04`)
  - [x] V5.1 Herramientas MCP sobre dominio con salvaguarda de no-envío (`mcp/tools.rs`).
  - [x] V5.2 Transporte MCP Streamable HTTP (`127.0.0.1`) y `--mcp` (`stdio`) (`mcp/transport.rs`).
  - [x] V5.3 Paquete Agent Plugin 1.0.0 (`agent-plugin/plugin.json`, `mcp.json`, `skills/combinar-correspondencia/SKILL.md`).
  - [x] V5.4 Validación en memoria `{{Campos}}` en `ai/check.rs`.
- [x] **V6 — Pruebas Integrales, Impeccable y Hardening** (`/test`, `/code-simplify` y `/ship`)
  - [x] V6.1 `cargo test` trazado `@spec REQ-XX` + `vitest` (191/191 tests) + validación de esquemas Agent Plugin + `sync-ai.mjs --check` + `dbv-lint.py`.
  - [x] V6.2 Auditoría de 3 pases (`REVIEW.md`), pulido visual Impeccable (`DESIGN.md`), ejemplo `ejemplos/curso-demo/`, manual Typst (`manual-es.pdf`), web `github.io` con 10 capturas anonimizadas y cierre `/ship` (`v3.0.0`).

## Pendientes de Infraestructura y Publicación
- [x] Crear repositorio remoto en GitHub (`davidbuenov/dbv-combinar-correspondencia`) y configurar `origin`.
- [x] Añadir el *Repository Secret* `DBV_MICROSOFT_OAUTH_CLIENT_ID` en GitHub (**Settings → Secrets and variables → Actions**) — **valor guardado en KeePass**.
- [ ] *(Recordatorio para cualquier otro equipo de desarrollo)* Configurar la variable de entorno de usuario `DBV_MICROSOFT_OAUTH_CLIENT_ID` con el valor guardado en **KeePass** (ver `docs/OAUTH_SETUP.md` §3).
- [ ] Publicación en Microsoft Store / Publisher Verification (MPN ID en Partner Center) — ver `dbv-specs-ops/docs/MARKETPLACE_PUBLISHING.md`.

## Deuda Técnica
*Mejoras detectadas fuera del foco de la tarea actual, para abordarlas después.*

- Ninguna por ahora.

---

## 🔄 Context Snapshot / Snapshot de Contexto

> **Last update / Última actualización:** 2026-12-06
> **Exact point / Punto exacto:** Verticales V0..V6.1 implementadas y verificadas en pruebas en vivo (Excel/CSV, Word `.docx` + Typst `.typ`, editor WYSIWYG, Gmail por Contraseña de aplicación de 16 letras, Microsoft 365 OAuth2 PKCE vía `DBV_MICROSOFT_OAUTH_CLIENT_ID` fuera del repo, Outlook local Windows, IA integrada y Agent Plugin MCP).
> **Pending / Pendiente:** Pruebas en vivo de Microsoft 365 OAuth2, `/code-simplify` (revisión 3 pasadas + Impeccable), crear repositorio en GitHub + Secret `DBV_MICROSOFT_OAUTH_CLIENT_ID` (en KeePass) y `/ship`.
> **Next step / Próximo paso:** Probar login de Microsoft 365 y luego ejecutar `/code-simplify` y `/ship`.
