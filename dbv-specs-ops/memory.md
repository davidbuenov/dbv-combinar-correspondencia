# 🧠 Memory & Context

> *Consulta este archivo al inicio de cada sesión para recuperar el hilo técnico y las decisiones tomadas.*

## 🎯 Contexto Activo
- **Estado actual del desarrollo:** Release **`v3.1.0`** cerrada en `/ship` (`REQ-14`..`REQ-20` completados y verificados).
- **Foco inmediato:** Publicar tag `v3.1.0` en GitHub Actions y validar binarios multiplataforma.

## 🏗️ Log de Decisiones Técnicas (ADR Ligero)
- **2026-12-06 - ADR-01 Repositorio independiente con licencia MIT:** Se crea `dbv-combinar-correspondencia` como repo propio derivado de `dbv-tauri-starter` en lugar de subcarpeta en `CombinarCorrespondencia` (GPL-3.0, Word/VBA v2.1) para mantener licencia MIT limpia, compatibilidad total con los workflows CI/CD y `sync-ai.mjs` del starter, y no romper los enlaces ni GitHub Pages de los 11 videotutoriales clásicos.
- **2026-12-06 - ADR-02 Stack nativo Rust + Tauri v2 + Vanilla JS + MCP:** Se elige la arquitectura de `dbv-tauri-starter` para acceso nativo a disco local, cifrado PDF sin PDFCreator, distribución ligera en Windows/macOS/Linux (y Microsoft Store), IA integrada sin dependencias pesadas y servidor MCP interno.
- **2026-12-06 - ADR-03 Typst como motor documental base y multi-proveedor independiente de Office:** Se adopta **Typst** (`.typ` + Excel/CSV) como generador de documentos base en lugar de Word, y se soportan **Google (Gmail API)**, **Microsoft 365 (Graph)** y **SMTP/IMAP** de forma multiplataforma (manteniendo Outlook COM solo como canal opcional en Windows). Incluye throttling configurable para evitar bloqueos en servidores institucionales (p. ej. `@uma.es`) y consola de actividad en tiempo real.
- **2026-12-06 - ADR-04 IA-nativa con MCP + Agent Plugin 1.0.0 + salvaguarda humana:** El servidor MCP interno expone todas las operaciones de inspección, plantillas, Typst, PDFs y preparación de lotes empaquetado en `agent-plugin/` (estándar 1.0.0), pero ningún cliente MCP puede disparar envíos masivos reales sin confirmación explícita en la UI.
- **2026-12-06 - ADR-05 UX nativa DBV + Impeccable:** Se incorporan menús nativos de macOS (`#[cfg(target_os = "macos")] mod macos_menu` con `sys-locale`), selector instantáneo de paletas de color/tema claro-oscuro, `zoomHotkeysEnabled: true` y preparación para auditoría visual con **Impeccable** (`DESIGN.md` sincronizado en la raíz).
- **2026-12-06 - ADR-06 Typst vía `TypstRunner` (CLI con `--input data=<json>`):** En lugar de compilar los >250 crates internos de `typst` dentro del binario Rust (tiempo de compilación elevado y desfase de versiones), se invoca `typst compile` con resolución escalonada (ruta configurada → `app_data_dir()/bin/typst` → `PATH`), pasando datos JSON por `--input` sin mutar la plantilla ni usar shell. Riesgo aceptado: usuarios sin `typst` en PATH requieren descargarlo o configurar la ruta (guiado desde la UI).
- **2026-12-06 - ADR-07 Guardia de firma PAdES (`/Sig`) ante cifrado PDF AES-256:** Al detectar en Fase 2 (AutoFirma) un PDF ya firmado (`/Sig` vía `lopdf`), la app advierte y evita cifrarlo por defecto para no invalidar la firma electrónica PAdES.
- **2026-12-06 - ADR-08 OAuth2 PKCE loopback + SMTP App Password:** Para Google (Gmail API) y Microsoft 365 (Graph) se usa OAuth2 PKCE con listener efímero en `127.0.0.1:0` y Client ID configurable por institución, manteniendo SMTP + contraseña de aplicación como canal inmediato sin registro OAuth.
- **2026-12-06 - ADR-09 Editor WYSIWYG sin bundler (`contenteditable` + DOMPurify + píldoras `{{Campo}}`):** Coherente con el patrón sin bundler de Tauri v2, se implementa `src/views/richEditor.js` (IIFE) con barra clásica de formato, fichas no editables para `{{Campo}}` serializables a texto limpio y sanitización obligatoria con `DOMPurify` vendorizado.

## ⚠️ Lecciones Aprendidas / Errores Evitados
- En `v2.0` (VBA), los mayores puntos de dolor fueron la dependencia de PDFCreator, los errores COM opacos de Outlook (`-2147467259`), los bloqueos antispam al enviar rápido a dominios universitarios (`@uma.es`), la mutación destructiva de documentos al leer etiquetas y la falta de un modo Borradores / validación previa. En `v3.0` se diseñan de raíz el throttling configurable, modo Borradores por defecto, consola en vivo y salida no destructiva.
- **macOS (2026-12-07):** Al compilar desde Windows es fácil dejar los menús `.header-menu` visibles dentro de la ventana en macOS y olvidar `xattr -cr` en las instrucciones de instalación. Se adopta el patrón completo de `dbv-md-reader` (RF-65) / `dbv-typst-editor` (RF-125): `native_menu.rs` + `macos_menu.rs` + `src/nativeMenu.js` + `body.native-menus .header-menu { display: none !important; }`, y se refuerza la documentación en `NATIVE_DESKTOP_APPS.md` §6 (puntos 10 y 11) y §7.
- **Convención de agradecimientos (2026-12-07):** Los agradecimientos o créditos a colaboradores externos (p. ej. **Ignacio Ferro Picón** en `v3.1.0`) se incluyen **únicamente** en `CHANGELOG.md`/`CHANGELOG.en.md` o en un apartado del `README.md`, **nunca** en el modal «Acerca de» dentro de la aplicación.
- **Tauri v2 Windows / WebView2 (2026-12-07):** Todo comando `#[tauri::command]` que invoque `WebviewWindowBuilder::build()` **DEBE ser `async`**; si es síncrono, se ejecuta en el hilo principal de UI de Windows y produce deadlock en WebView2 (ventana nueva congelada en blanco que no responde a cerrar).
- **Checklist obligatorio de `/ship` en este proyecto (2026-12-07):** antes de hacer commit/tag/push de cualquier nueva versión (Minor/Major o cuando haya cambios visibles para Windows), actualizar y generar **siempre** todo en el mismo `/ship`:
  1. Manifiestos y versión (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src/index.html`, `src/main.js`, `Cargo.lock`).
  2. `CHANGELOG.md`, `CHANGELOG.en.md`, `README.md`, `README.en.md` (créditos a colaboradores solo aquí, nunca en Acerca de).
  3. Fichas de Microsoft Store: `descripcionStore_es.md` y `descripcionStore_en.md`.
  4. Web y manuales PDF: `docs/index.html`, `docs/en/index.html`, `docs/manual/manual-es.typ` → `typst compile --root docs docs/manual/manual-es.typ docs/manual/manual-es.pdf` y `docs/manual/manual-en.typ` → `manual-en.pdf`.
  5. Paquete MSIX (si se sube a Microsoft Store): cargar `$env:DBV_MICROSOFT_OAUTH_CLIENT_ID = [Environment]::GetEnvironmentVariable("DBV_MICROSOFT_OAUTH_CLIENT_ID", "User")`, ejecutar `cargo clean --manifest-path src-tauri/Cargo.toml -p dbv-combinar-correspondencia --release` y `npm run tauri:windows:build`.

## 🚫 Rejection Memory (Caminos Descartados)
- **REJECTED-01** (2026-12-06) · Ámbito: Arquitectura de la aplicación v3.0 — Intento: Construir v3.0 como Microsoft Office Web Add-in (`Office.js`) → Motivo: El sandbox de `Office.js` impide acceder libremente a carpetas locales y adjuntar PDFs existentes (p. ej. generados con Typst/AutoFirma), no permite exportar/cifrar PDFs localmente sin servidor externo, y exige hosting HTTPS permanente + registro en Entra ID con consentimiento IT → En su lugar: App de escritorio nativa en Rust + Tauri v2 derivada de `dbv-tauri-starter`.
- **REJECTED-02** (2026-12-06) · Ámbito: Estructura de repositorio — Intento: Meter v3.0 como subcarpeta dentro de `CombinarCorrespondencia` → Motivo: Conflicto de licencia (GPL-3.0 vs MIT), ruptura de rutas de CI/CD y `sync-ai.mjs` de `dbv-tauri-starter`, y riesgo de colisión de tags con la edición clásica v2.x → En su lugar: Repositorio independiente `dbv-combinar-correspondencia`.
- **REJECTED-03** (2026-12-06) · Ámbito: Autenticación por defecto para Google / Gmail — Intento: Usar OAuth2 centralizado de Google Cloud como vía principal para usuarios finales → Motivo: Los scopes `gmail.send`/`gmail.compose` son *Restricted Scopes* que exigen proceso complejo de verificación y auditoría anual de pago CASA Tier 2 para superar el tope de 100 usuarios → En su lugar: Vía principal guiada con **Contraseña de aplicación de Google (16 letras) + SMTP `smtp.gmail.com:587` (`lettre`) + `keyring`**, manteniendo OAuth2 PKCE como opción avanzada colapsada.
- **REJECTED-04** (2026-12-07) · Ámbito: Previsualización integrada de plantillas Typst en Paso 2 — Intento: Conectar con el servidor MCP de `dbv-typst-editor` como motor de renderizado entre apps → Motivo: Acoplamiento innecesario entre dos apps de escritorio (requiere `dbv-typst-editor` abierto con MCP activo y gestión de puertos/procesos) → En su lugar: Previsualizador SVG ligero nativo con `typst compile --format svg` sobre la fila #1 + botón «Editar en DBV Typst Editor» con recarga automática al recuperar foco.

## 🗺️ Mapa de Relaciones
- **Backend Rust (`src-tauri/src/`):**
  - `domain/`: `spreadsheet.rs` (Excel/CSV), `template.rs` (`{{Campo}}`), `attachments.rs` (genéricos/columnas/patrones + guardia traversal), `project.rs` (`.dbvmail.json`), `typst_engine.rs` (Typst CLI), `pdf_ops.rs` (división + AES-256 + AutoFirma `/Sig`), `throttle.rs` (control de velocidad `@uma.es`).
  - `mail/`: `accounts.rs` (`keyring`), `oauth.rs` (PKCE loopback), `smtp.rs` (`lettre` + `.eml`), `gmail.rs`, `graph.rs`, `outlook_com.rs` (`cfg(windows)`).
  - `mcp/`: `tools.rs` (JSON-RPC 2.0 + barrera anti-envío), `transport.rs` (Streamable HTTP `127.0.0.1` + `--mcp` `stdio`).
  - `commands/mod.rs`, `state.rs`, `macos_menu.rs` (`cfg(target_os = "macos")`), `ai/` (canónico de `dbv-tauri-starter`).
- **Frontend Vanilla JS (`src/`):** `index.html`, `styles.css`, `theme.js`, `i18n.js`, `main.js`, `vendor/purify.min.js`, `views/{dataView,docsView,richEditor,mailView,previewView,sendView,consolePanel}.js`, `ai/`.
- **Agent Plugin 1.0.0 (`agent-plugin/`):** `plugin.json`, `mcp.json`, `skills/combinar-correspondencia/SKILL.md`.

---

## 🧹 Política de Mantenimiento
- Mantener `memory.md` por debajo de ~200 líneas activas (Hot/Warm/Cold). Archivar ADRs antiguos en `memory.archive.md` en cada `/ship` Major.
