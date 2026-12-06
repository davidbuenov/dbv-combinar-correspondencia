# 🏗 Arquitectura Técnica: DBV Combinar Correspondencia (v3.0)

> **Fase:** `/spec` → base para `/plan`
> **Estado:** Propuesto (a validar en `/plan` con Adversarial Architect Review)
> **Última Revisión:** 2026-12-06

---

## 🛠 Stack Tecnológico

| Capa | Tecnología | Justificación |
| --- | --- | --- |
| **Core / Backend** | Rust + Tauri v2 | Binario ligero (~15–20 MB), acceso nativo al sistema de archivos, ejecución asíncrona (`tokio`) y cero dependencia de Office o PDFCreator. |
| **Frontend** | Vanilla JS (IIFE) + HTML5 + CSS Custom Properties (sin bundler) | Mismo patrón probado de `dbv-tauri-starter` (`withGlobalTauri: true`, sin `<script type="module">`), arranque <200 ms y 100% offline. |
| **Lectura de Datos** | Rust (`calamine` + `csv` + `encoding_rs`) | Lectura nativa rápida de `.xlsx`/`.xls`/`.ods` y `.csv` con soporte UTF-8 y Windows-1252. |
| **Motor Documental** | **Typst** (binario/crate) + motor PDF en Rust (`lopdf`) | Generación tipográfica de alta calidad desde `.typ` + división de PDFs multipágina y cifrado nativo AES-256 sin dependencias externas pesadas. |
| **Motores de Correo** | `lettre` (SMTP/TLS), `reqwest` (Gmail API & Microsoft Graph OAuth2 PKCE), `async-imap` (borradores IMAP opcional), módulo `cfg(windows)` opcional para Outlook COM | Cobertura multiplataforma completa para Google, Microsoft 365 y servidores institucionales (ej. `@uma.es`). |
| **Seguridad y Secretos** | `keyring` v4 (llavero nativo del SO) + DOMPurify vendorizado en `src/vendor/` | Cero contraseñas o tokens en disco en texto plano; sanitización segura de vistas previas HTML. |
| **IA Integrada** | Módulo canónico de `dbv-tauri-starter` (`src/ai/` + `src-tauri/src/ai/`) | Carga perezosa, Ollama/LM Studio local, Cloud APIs con `keyring` y agentes ACP; mantenido en sync con `scripts/sync-ai.mjs`. |
| **Servidor MCP Interno** | Servidor JSON-RPC 2.0 en Rust (`src-tauri/src/mcp/`) | Expone las capacidades de la app a la IA integrada y a agentes externos (Streamable HTTP en `127.0.0.1` y/o `stdio` vía `--mcp`). |
| **UX Nativa macOS** | `tauri::menu::*` + `sys-locale` (`#[cfg(target_os = "macos")]`) | Menú nativo de macOS localizado según el idioma del sistema y conectado al frontend vía eventos. |
| **Empaquetado y CI** | `@tauri-apps/cli` v2 + GitHub Actions (`release-{windows,linux,macos}.yml`) | Instaladores automáticos NSIS, `.deb`/`.AppImage`, `.dmg`/`.app` en cada tag `vX.Y.Z`. |
| **Testing** | `cargo test` (Rust) + Vitest (JS) + validación de esquemas Agent Plugin | Cobertura de dominio, IPC, MCP y UI con trazabilidad `@spec REQ-XX`. |

---

## 📂 Estructura de Directorios Propuesta

```text
/
├── src/                                  # Frontend Vanilla JS/HTML/CSS (sin bundler, IIFE)
│   ├── index.html                        # Shell principal: topbar, wizard, consola en vivo, modales
│   ├── styles.css                        # Tokens de DESIGN.md, temas claro/oscuro y paletas de acento
│   ├── i18n.js                           # Internacionalización ES/EN sin librería
│   ├── theme.js                          # Selector instantáneo de tema y color de acento
│   ├── main.js                           # Orquestador del wizard y eventos Tauri/macOS menu
│   ├── views/                            # Módulos IIFE por paso del wizard
│   │   ├── dataView.js                   # Paso 1: Excel/CSV, tabla, filtros y validación
│   │   ├── docsView.js                   # Paso 2: Typst, división PDF, cifrado y 2 fases AutoFirma
│   │   ├── mailView.js                   # Paso 3: Editor visual WYSIWYG (barra formato + chips {{Campo}}), adjuntos genéricos/patrones
│   │   ├── previewView.js                # Paso 4: Vista previa sanitizada y preflight
│   │   ├── sendView.js                   # Paso 5: Cuentas, throttling, Borradores/Envío, informe
│   │   └── consolePanel.js               # Consola de actividad en tiempo real (colapsable)
│   ├── vendor/                           # Librerías vendorizadas UMD/IIFE (DOMPurify, etc.)
│   └── ai/                               # Subsistema de IA (canónico de dbv-tauri-starter)
├── src-tauri/                            # Backend Rust (Tauri v2)
│   ├── src/
│   │   ├── main.rs                       # Arranque + detección opcional de modo --mcp (stdio)
│   │   ├── lib.rs                        # Registro de comandos IPC, estado y setup
│   │   ├── macos_menu.rs                 # #[cfg(target_os = "macos")] menú nativo localizado
│   │   ├── domain/                       # Lógica pura testeable (sin dependencia de Tauri)
│   │   │   ├── spreadsheet.rs            # Lectura Excel/CSV y validación de registros
│   │   │   ├── template.rs               # Motor de sustitución {{Campo}} y validación de variables
│   │   │   ├── attachments.rs            # Resolución de adjuntos genéricos, rutas y patrones
│   │   │   ├── typst_engine.rs           # Compilación de plantillas .typ con datos de fila
│   │   │   ├── pdf_ops.rs                # División multipágina, cifrado AES-256 y detección AutoFirma
│   │   │   ├── throttle.rs               # Motor de pausas, límites por hora/minuto y backoff
│   │   │   └── project.rs                # Serialización de proyectos/plantillas (.dbvmail.json)
│   │   ├── mail/                         # Adaptadores de proveedores de correo
│   │   │   ├── mod.rs                    # Trait común MailProvider (send / create_draft / test)
│   │   │   ├── smtp.rs                   # Envío SMTP (lettre) + borradores IMAP/.eml
│   │   │   ├── gmail.rs                  # Gmail API + OAuth2 PKCE
│   │   │   ├── graph.rs                  # Microsoft Graph API + OAuth2 PKCE
│   │   │   └── outlook_com.rs            # #[cfg(windows)] adaptador opcional Outlook clásico
│   │   ├── mcp/                          # Servidor MCP interno (JSON-RPC 2.0)
│   │   │   ├── mod.rs                    # Registro de herramientas y estado compartido
│   │   │   ├── tools.rs                  # Implementación de herramientas MCP sobre domain/
│   │   │   └── transport.rs              # Streamable HTTP (127.0.0.1) y stdio
│   │   ├── commands/                     # Comandos #[tauri::command] finos (Result<T, String>)
│   │   └── ai/                           # Subsistema de IA (canónico de dbv-tauri-starter)
│   ├── capabilities/default.json         # ACL mínimo necesario (core:*, dialog, etc.)
│   └── tauri.conf.json                   # zoomHotkeysEnabled: true, withGlobalTauri: true
├── agent-plugin/                         # Paquete estándar Agent Plugins 1.0.0
│   ├── plugin.json                       # Manifiesto oficial 1.0.0
│   ├── mcp.json                          # Descriptor MCP con ${PLUGIN_ROOT} y ${PLUGIN_DATA}
│   └── skills/
│       └── combinar-correspondencia/
│           └── SKILL.md                  # Guía operativa para agentes externos
├── docs/                                 # Documentación de usuario (IA.md, IA.en.md, guías)
├── DESIGN.md                             # Copia derivada sincronizada desde dbv-specs-ops/docs/DESIGN.md
└── dbv-specs-ops/                        # Framework SDD
```

---

## 🔑 Decisiones Técnicas Clave

### Arquitectura de Eventos y Consola en Vivo
- Las operaciones de larga duración (generación Typst en lote, cifrado masivo, envío con throttling) se ejecutan en tareas asíncronas de `tokio` gestionadas con un `CancellationToken` y un flag de pausa (`AtomicBool` / `Notify`).
- Cada paso emite un evento Tauri tipado (`batch-log`, `batch-progress`) hacia `consolePanel.js` y `sendView.js`, garantizando trazabilidad en tiempo real sin bloquear la interfaz.

### Seguridad y Custodia de Credenciales
- **Llavero del SO (`keyring`):** contraseñas SMTP/IMAP, tokens OAuth2 (refresh/access tokens de Google y Microsoft) y claves API de IA se almacenan bajo el servicio `dbv-combinar-correspondencia`.
- **Confinamiento de ficheros:** tanto la IA integrada como el servidor MCP solo operan dentro de la carpeta de trabajo / proyecto autorizada por el usuario.
- **Barrera humana para envíos masivos:** el comando de envío masivo real exige un token/confirmación iniciada desde la UI; las herramientas MCP pueden preparar lotes, generar plantillas y previsualizar, pero nunca disparar envíos reales de forma autónoma.
- **Rust estricto:** `#![deny(clippy::unwrap_used, clippy::expect_used)]` en comandos IPC y lógica de runtime; retorno `Result<T, String>` y regla de un solo `return` + guard clauses en lógica de negocio.

### Estrategia de Borradores por Proveedor
| Proveedor | Envío directo | Modo «Solo Borradores» | Envío diferido |
| --- | --- | --- | --- |
| **Google (Gmail API)** | `messages.send` | Nativo (`drafts.create`) | Cola local (app abierta) |
| **Microsoft 365 (Graph)** | `/me/sendMail` | Nativo (`POST /me/messages`) | Nativo (propiedad MAPI/diferido) o cola local |
| **SMTP genérico** | `lettre` (TLS/STARTTLS) | **IMAP `APPEND`** en carpeta `Drafts` (si configurado) o exportación `.eml` local | Cola local (app abierta) |
| **Outlook clásico (Windows, opcional)** | COM `.Send()` | Nativo COM `.Save()` | Nativo COM `DeferredDeliveryTime` |

---

## 🤖 Agent Harness (Arnés del Agente y MCP)

- **IA integrada (`src/ai/`):** se adapta mediante los puntos canónicos (`appInfo.js`, `check.rs`, `buildAiHost`, `SERVICE = "dbv-combinar-correspondencia"`) para conversar con el usuario sobre plantillas de correo, plantillas `.typ`, errores de la consola y validación de lotes, conectándose a las mismas funciones del dominio que expone el servidor MCP.
- **Servidor MCP interno + Agent Plugin 1.0.0 (`agent-plugin/`):** permite que clientes externos (Claude Code, Gemini CLI, Antigravity, Cursor) descubran y usen las herramientas de DBV Combinar Correspondencia de forma portable, usando `${PLUGIN_ROOT}` y `${PLUGIN_DATA}` en `mcp.json`.

---

## ⚠️ Restricciones y Decisiones Pendientes para `/plan`

1. **Integración de Typst:** decidir en `/plan` si empaquetar el compilador de Typst como crate Rust (`typst` + `typst-pdf`) para cero dependencias externas, o invocar un binario `typst` sidecar/detectado en `PATH` (evaluando tamaño del binario y licencia Apache-2.0 compatible con MIT).
2. **Cifrado PDF AES-256 en Rust:** validar en `/plan` el crate concreto (`lopdf` u otro) verificando soporte real de AES-256 y compatibilidad con visores Adobe Acrobat, Edge, Preview (macOS) y Chrome.
3. **OAuth2 Google/Microsoft:** definir el registro de aplicación cliente (Client ID público para Desktop App PKCE + opción de que usuarios institucionales aporten su propio Client ID en configuración avanzada si su tenant lo restringe).
