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

## Evolución `v3.1.0` (Planificado en `/plan`)
> **Créditos / Colaborador `v3.1.0` (solo CHANGELOG y README, nunca en Acerca de):** **Ignacio Ferro Picón** (control de páginas PDF y validación estricta de campos en plantillas Typst).

- [x] **V7 — Backend Rust: Conteo de páginas PDF y Typst estricto/modular** (`REQ-14`, `REQ-15`)
  - [x] V7.1 `count_pdf_pages` + `detect_page_count_anomalies` en `domain/pdf_ops.rs` y exposición en `run_preflight` / `preview_recipient` / `TypstBatchItem`.
  - [x] V7.2 `inject_strict_preamble_if_needed` en `domain/typst_engine.rs` (solución híbrida con `panic()`), limpieza de `starter_templates()` y comando `open_path_in_os`.
  - [x] V7.3 Ejemplo modular `ejemplos/diploma-modular/` (`diploma.typ` + `style.typ` + `dbv.typ`).
- [x] **V8 — Paso 2: Herramientas PDF en 3 pestañas, Prueba fila #1 y Feedback inmediato** (`REQ-15`, `REQ-16`)
  - [x] V8.1 Reorganizar Herramientas PDF en 3 pestañas (Dividir, Cifrar con botones `Carpeta…`, AutoFirma 2 fases) con etiquetas, mini-guía y herencia de carpeta.
  - [x] V8.2 Botón «Probar con fila #1», progreso/resumen inline con botón «Abrir carpeta», banner de carpeta externa `--root` y deduplicación en `addPatternRule`.
- [x] **V9 — Paso 1 (5 Proyectos Recientes) y Paso 3 (Adjuntos Claros + Anti-Olvido)** (`REQ-17`, `REQ-19`)
  - [x] V9.1 Historial de 5 proyectos recientes en Paso 1 (`localStorage`, abrir y `✕`) y retirada de botones de proyecto del Paso 3.
  - [x] V9.2 Separación visual *Adjuntos activos (N)* vs *Añadir adjuntos* en Paso 3 + aviso anti-olvido inline y al pasar al Paso 4.
- [x] **V10 — Menús Limpios, Modal de Cuentas de Correo, Paso 5 Simplificado y Paso 4 Páginas** (`REQ-14`, `REQ-18`)
  - [x] V10.1 Menú `Herramientas` con herramientas reales + MCP (sin los 5 pasos) y botón `?` de Ayuda en cabecera.
  - [x] V10.2 Modal dedicado `#accounts-modal` desde `Preferencias → Cuentas de correo…` y Paso 5 simplificado (controles progresivos, estimación de tiempo, micro-explicaciones).
  - [x] V10.3 Mostrar páginas por PDF y aviso de desviación en Paso 4 (`previewView.js`).
- [x] **V11 — Ayuda Integrada, Estilos, Tests (`/test`) y Revisión (`/code-simplify`)** (`REQ-20`, `REQ-14..19`)
  - [x] V11.1 Modal `#help-modal` (`src/views/helpDialog.js`) bilingüe ES/EN con pestañas por paso/herramienta/guía Typst + enlaces contextuales `?`.
  - [x] V11.2 Tests `cargo test` y `vitest` trazados `@spec REQ-14..20` + `dbv-lint.py --changed`.

## Deuda Técnica
*Mejoras detectadas fuera del foco de la tarea actual, para abordarlas después.*

- Ninguna por ahora.

---

## 🔄 Context Snapshot / Snapshot de Contexto

> **Last update / Última actualización:** 2026-12-07
> **Exact point / Punto exacto:** Release **`v3.1.0`** completada y etiquetada (`REQ-14`..`REQ-20` verificados: Vitest 200/200 OK, Rust `domain::` 25/25 + `mail::` 4/4 + `mcp::` 1/1 + `native_menu::` 2/2 OK, Clippy 0 warnings en código `v3.1.0`, `dbv-lint.py --changed` 0 errores).
> - Conteo de páginas PDF (`lopdf`) en Preflight y Paso 2 *(Ignacio Ferro Picón)*.
> - Typst modular (`style.typ` + `dbv.typ`) con inyección silenciosa estricta (`panic()`), ejemplo `ejemplos/diploma-modular/`, plantilla Word `ejemplos/curso-demo/plantilla-certificado.docx`, botón «Editar en DBV Typst Editor» y vista previa SVG con ventana nativa desacoplada (`typst-preview.html`) y control bidireccional `◀ ▶` / `🔄`.
> - Herramientas PDF en 3 pestañas, validación multiplataforma única de nombres de fichero (`filenameGuard.js` + `sanitize_filename`), botón ««ABC» Vista previa de resultados» en Paso 3, adjuntos clicables en Paso 4, menús limpios (`Cerrar proyecto`, `Salir`), 5 proyectos recientes, modal editable de Cuentas de correo y Ayuda integrada bilingüe (`?` / `F1`).
> **Next step / Próximo paso:** Ejecutar `git push origin main --tags` y verificar los workflows de Release en GitHub Actions (Windows, macOS + Homebrew Cask, Linux y GitHub Pages).
