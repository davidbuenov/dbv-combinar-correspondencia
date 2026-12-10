# Changelog — DBV Combinar Correspondencia

[🇪🇸 Español](./CHANGELOG.md) · **🇬🇧 English**

Changelog exclusively for the **DBV Combinar Correspondencia** application (kept separate from the `dbv-specs-ops/` framework changelog). Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

---

## [3.1.2] — 2026-12-10

### Fixed

- **Typst in Microsoft Store (MSIX — `input file not found`):** SVG live preview and PDF compilation now pipe templates to `typst compile` via `stdin` (`-`) without creating `.dbv-mailmerge-*-tmp.typ` files on disk, resolve real physical paths (`canonicalize` without `\\?\`) to avoid MSIX VFS mismatches, use unique RAII-cleaned temp directories, and discard stale SVG preview responses in the frontend.
- **ACL permission & clean secondary-window shutdown (`File → Quit` & `Close project`):** added `"core:window:allow-close"` to `capabilities/default.json` to fix `Command plugin:window|close not allowed by ACL`, automatically close detached preview windows (`typst-preview`) when the main window is destroyed, and close any open preview when running *File → Close project*.

### Improved

- **Friendly template notices in Step 2 (Typst):** replaced the raw red `stderr` block with calm, actionable notices that detect missing Excel/CSV columns (suggesting available columns), missing data, missing Typst, or missing external files, with a collapsible technical details section for unrecognized errors.
- **«🔄 Refresh» button in Step 1 (`1. Data`):** shown next to «Open Excel / CSV…» whenever a spreadsheet is loaded to reload changes from disk while preserving the active sheet and email column.

---

## [3.1.1] — 2026-12-07

### Fixed

- **Built-in Help modal:** widened default width (`min(860px, 94vw)`) to prevent right-side clipping, made it resizable (`resize: both`), and fixed the conditional syntax example (`if ({{Grade}} >= 5) { ... }`).
- **Instant «About» dialog:** opens immediately (0 ms) while `typst_status` runs asynchronously so Windows Defender scanning `typst --version` never stalls the UI.

---

## [3.1.0] — 2026-12-07

Major UX, Typst/PDF reliability, detachable live preview, and built-in help release.

> **Acknowledgements:** Thanks to **Ignacio Ferro Picón** for his valuable feedback on PDF page-count anomaly detection in Preflight and strict mode (`panic()`) for missing columns in Typst templates.

### Added

- **PDF page-count check (`lopdf`):** Preflight (Step 4) and the Step 2 summary count pages for every personalized PDF and flag any recipient whose page count deviates from the batch mode (e.g. a long name or address pushing a signature onto page 2).
- **Modular Typst templates with silent strict preamble:**
  - In the built-in editor, the `sys.inputs` / `#let campo` boilerplate is hidden and injected silently by the Rust backend in strict mode (`panic()` if an Excel column is missing during batch generation, preventing letters going out with `[Name]`).
  - New modular example [`ejemplos/diploma-modular/`](./ejemplos/diploma-modular/) (`diploma.typ` + `style.typ` + `dbv.typ`) and sample Word template [`ejemplos/curso-demo/plantilla-certificado.docx`](./ejemplos/curso-demo/plantilla-certificado.docx).
  - **«✎ Edit in DBV Typst Editor»** button (auto-detecting Windows Microsoft Store/NSIS, macOS, and Linux installations, auto-generating `dbv.typ` with live row #1 sample data, auto-reloading on window focus, and offering a download prompt if not installed).
- **Fast SVG preview & detachable native window (Step 2):**
  - Live SVG preview enabled automatically in Visual Mode and Typst Mode with **`◀ #1/N ▶`** document navigation, local zoom (`Ctrl + wheel`, `−` / `100%` / `+`), and a **`⧉`** button to detach the preview into an **independent native OS window** (moveable to a second monitor, always-on-top `📌`, with bidirectional `◀ ▶` and `🔄 Refresh` controls).
  - **«👁 Test row #1»** button in Visual, Typst, and Word modes, plus inline generation status with `📂 Open folder`.
- **Step 2 — Optional PDF Tools in 3 guided tabs:** *Split multi-page PDF*, *Encrypt PDFs (AES-256)* (with `Folder…` pickers), and *2-phase Signing (AutoFirma)* with mini-guides, clear labels, folder inheritance, and unified `+ Excel field…` dropdowns.
- **Step 3 — Word-style ««ABC» Preview results» & clear attachments:**
  - Centered toggle button above the email subject to inspect resolved subject and body in read-only mode across recipients (`◀ #1/N ▶`).
  - Clear visual split between **Active attachments (N)** and **Add new attachment** (3 tabs), rule deduplication, and unadded-pattern warning.
- **Step 4 — Click-to-open attachments:** clicking any existing attachment opens it directly with the OS default application.
- **Unified cross-platform filename validation (`filenameGuard.js` + `sanitize_filename`):** checks illegal Windows/macOS/Linux characters, trailing dots/spaces, and Windows reserved names, highlights the field in amber, logs to the console, and disables associated action buttons until fixed.
- **Menu cleanup, 5 recent projects, editable Accounts modal, and Built-in Help:**
  - `Tools` menu now hosts real tools (Split PDF, Encrypt AES-256, AutoFirma, MCP HTTP server, Console) instead of repeating the 5 stepper steps.
  - `File → Close project` (`Ctrl+Shift+W`) and `File → Quit` (`Ctrl+Q`, omitted from File on macOS to avoid duplicating native `Quit ⌘Q`).
  - Up to **5 recent projects** in Step 1 with 1-click resume and `✕` history removal.
  - Dedicated **Preferences → Mail accounts…** modal with inline editing of saved accounts and simplified Step 5 with progressive controls and batch ETA.
  - Bilingual ES/EN **Built-in Help (`?` / `F1`)** with 7 tabs and contextual `?` links.

### Fixed

- **WYSIWYG editor (Step 3):** fixed a bug where switching `Visual → HTML → Plain text → Visual` cleared the email body.
- **Accidental WebView2 zoom:** blocked global `Ctrl + wheel` outside the SVG preview pane so the top bar cannot be distorted.
- **OAuth2 button in Step 5:** hidden automatically when an OAuth2 account has no configured `Client ID`.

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
