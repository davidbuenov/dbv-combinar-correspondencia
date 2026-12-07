# Changelog — DBV Combinar Correspondencia

[🇪🇸 Español](./CHANGELOG.md) · **🇬🇧 English**

Changelog exclusively for the **DBV Combinar Correspondencia** application (kept separate from the `dbv-specs-ops/` framework changelog). Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

---

## [3.0.1] — 2026-12-07

Maintenance release focused on the native **macOS** experience *(no Microsoft Store Windows update required)*.

### Fixed

- **Native macOS system menu bar:** *File*, *Tools*, and *Preferences* are now mirrored dynamically from the DOM into the macOS system menu bar (`native_menu.rs`, `macos_menu.rs`, `src/nativeMenu.js`, including `Settings… ⌘,`) and hidden inside the app header (`body.native-menus .header-menu`), matching `dbv-md-reader` and `dbv-typst-editor`.
- **macOS installation instructions:** documented `xattr -cr "/Applications/DBV Combinar Correspondencia.app"` (Homebrew and manual `.dmg`) in `README.md`, `README.en.md`, and the GitHub Pages site to clear the Gatekeeper quarantine notice.

---

## [3.0.0] — 2026-12-06

First native cross-platform release (**Windows, macOS, and Linux**) built with **Rust + Tauri v2**, a complete evolution of the original Word/VBA tool.

### Added

- **Guided 5-step workflow** (*Data → Documents → Email → Preview & Preflight → Send*) with full **English / Spanish** UI, 6 color palettes, and Light / Dark / System themes.
- **Step 1 — Excel & CSV data:** native reading of `.xlsx`, `.xls`, `.ods`, and `.csv` files with instant email validation, column filtering, and batch selection on filtered rows.
- **Step 2 — Documents (optional):**
  - **Word (`.docx`)** mail-merge templates preserving fonts, borders, and images, with optional PDF export.
  - PDF generation via **Visual Mode** or **Typst (`.typ`)** templates.
  - **Multi-page PDF splitting** per recipient and **AES-256 PDF encryption** with per-recipient passwords from a spreadsheet column.
  - **2-phase AutoFirma digital signing**, detecting existing `/Sig` signatures so signed PDFs are never corrupted.
- **Step 3 — WYSIWYG email editor & attachments:**
  - Sanitized visual editor with `{{Field}}` merge pills and **conditional `if / else` blocks** evaluated against spreadsheet columns.
  - Shared attachments and per-recipient attachments by column or filename pattern (e.g., `{{Ref}}-certificate.pdf`).
  - Reusable `.dbvmail.json` project files.
- **Step 4 — Preview & Preflight:** recipient-by-recipient inspection of resolved emails, on-disk verification and size check for attachments, and one-click filtering of rows with warnings or errors.
- **Step 5 — Multi-provider sending & safety:**
  - **Microsoft 365 / Outlook.com** (browser OAuth2 PKCE with native *Drafts* support).
  - **Gmail** (guided App Password / SMTP setup) and any generic **SMTP** server.
  - **Classic Outlook on Windows** (optional COM integration) and `.eml` draft export.
  - Always starts in **«Drafts only»** mode, with configurable anti-spam throttling (*Institutional safe 3–5 s*), pause/resume, cancel, retry failed, live console, and CSV/JSON report export.
  - Credentials stored exclusively in the **OS encrypted keyring** and **100% local execution with zero telemetry**.
- **Optional built-in AI & MCP Server:** optional AI assistant (Ollama, LM Studio, own API keys, or CLI agents over ACP) plus an internal MCP server packaged as an **Agent Plugin 1.0.0** with a non-sending safeguard.
- **Documentation & ready-to-try sample:** illustrated PDF User Manual (EN/ES), GitHub Pages site, `ejemplos/curso-demo/` sample project with `@yopmail.com` inboxes, and MSIX packaging configuration for Microsoft Store.
