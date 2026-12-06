# Microsoft Store Listing — English (United States)

> Each Partner Center field ("Store listing") is in its own block: click **Copy** on the block and paste it into its box. Features and keywords go one per block because each one is a separate box in the form.

---

## Description *

```text
DBV Mail Merge (DBV Combinar Correspondencia) is a fast, native, privacy-first desktop application for merging Excel or CSV spreadsheets into personalized HTML emails, Word (.docx) diplomas, Typst PDFs, AES-256 encrypted files, and AutoFirma batch-signed documents — with no subscriptions, no ads, and zero telemetry.

Built for educators, universities, public administrations, schools, and teams that need accurate personalized mailings without uploading sensitive recipient data to a cloud SaaS. Everything runs 100% locally on your computer.

A clear 5-step workflow (Data → Documents → Email → Preview → Send) guides you from spreadsheet to inbox, with safe «Drafts-Only» mode enabled by default so you can verify every message before anything is sent.

Key Features:
• Native Excel (.xlsx, .xls, .xlsm, .ods) and CSV/TSV reader (UTF-8 and Windows-1252, automatic delimiter detection) — no Excel installation required
• Live search and master header checkbox that selects or deselects only the currently filtered rows
• Smart conditional blocks in emails and templates: if ({{Grade}} >= 5) { Congratulations {{Name}} } else { Keep going {{Name}} }, supporting dot and comma decimals plus >=, <=, >, <, ==, !=, and contains
• Visual WYSIWYG email editor with classic formatting toolbar, clickable {{Field}} pills, and automatic DOMPurify HTML sanitization
• Optional per-recipient document generator in 3 modes: code-free Visual Mode, Word Templates (.docx) preserving 100% of formatting + optional PDF export, and Advanced Typst (.typ)
• Multi-page PDF splitting per row and native AES-256 PDF encryption (common password or per-row Excel column, never overwriting originals)
• 2-phase AutoFirma batch signing workflow with automatic /Sig digital signature protection
• Common attachments and per-recipient attachments by column or pattern (e.g. {{Ref}}.pdf or {{ID}}-report.zip) verified on disk before sending
• Email-client-style preview, 5 Preflight KPI cards, «Issues only» filter (invalid emails or missing files), and instant «Refresh» button
• Connect Microsoft 365 / Outlook.com (OAuth2 PKCE with native Drafts and deferred send), Gmail (guided 3-step App Password), installed classic Outlook on Windows, or any SMTP server
• Configurable anti-spam throttling (Safe institutional 3–5 s preset with batch pauses), live pause/resume/cancel, retry failed only, and CSV/JSON delivery reports
• Passwords and OAuth2 tokens stored exclusively in Windows Credential Manager (encrypted OS keyring)
• Portable .dbvmail.json project files to save and reuse full campaigns (never storing secrets)
• 11 customizable themes with WCAG 2.1 contrast checker and 100% bilingual UI (English & Spanish)
• Optional AI assistant (local Ollama/LM Studio, cloud API keys, or CLI agents) and local MCP server with a hard safety barrier blocking autonomous live sending
• Open-source under the MIT license
```

---

## What's new in this version

```text
v3.0.0 — Initial native cross-platform release:
• Guided 5-step workflow (Data, Documents, Email, Preview, Send) built with Rust + Tauri v2.
• Conditional if / else blocks in emails and templates with one-click «⚡ If…» toolbar button.
• Word (.docx) template merging preserving 100% of layout, Typst (.typ), PDF split, native AES-256 encryption, and 2-phase AutoFirma support.
• Direct integration with Microsoft 365 (OAuth2 PKCE), Gmail (App Password), local Windows Outlook, and SMTP.
• 100% bilingual UI (English / Spanish), 11 WCAG themes, optional AI assistant, and ready-to-test demo dataset.
```

---

## Product features (up to 20)

**1.**
```text
Native Excel (.xlsx, .xls, .ods) and CSV reader without Office
```

**2.**
```text
Visual WYSIWYG email editor with one-click {{Field}} pills
```

**3.**
```text
Conditional if / else blocks by grade, group, or any field
```

**4.**
```text
Word (.docx) templates preserving 100% of fonts and images
```

**5.**
```text
Typst PDF generator and code-free Visual document builder
```

**6.**
```text
Multi-page PDF splitting per recipient
```

**7.**
```text
Native AES-256 PDF encryption with common or per-row password
```

**8.**
```text
2-phase AutoFirma workflow with /Sig digital signature guard
```

**9.**
```text
Common and pattern-based per-recipient attachments ({{Ref}}.pdf)
```

**10.**
```text
Recipient-by-recipient preview and Preflight issues filter
```

**11.**
```text
Microsoft 365 / Outlook.com OAuth2 PKCE with native Drafts
```

**12.**
```text
Gmail guided App Password setup and custom SMTP support
```

**13.**
```text
Auto-detection of classic Outlook accounts on Windows
```

**14.**
```text
Safe «Drafts-Only» mode enabled by default
```

**15.**
```text
Anti-spam throttling, pause, retry failed, and CSV/JSON reports
```

**16.**
```text
Credentials stored exclusively in Windows Credential Manager
```

**17.**
```text
Portable .dbvmail.json project files for reusable campaigns
```

**18.**
```text
11 customizable themes with WCAG 2.1 contrast checker
```

**19.**
```text
100% bilingual interface in English and Spanish
```

**20.**
```text
Optional AI assistant (local, API, or CLI agents) & MCP server
```

---

## Search terms / Keywords (up to 7)

**1.**
```text
mail merge
```

**2.**
```text
excel to email
```

**3.**
```text
bulk email sender
```

**4.**
```text
word diploma merge
```

**5.**
```text
pdf aes 256 encrypt
```

**6.**
```text
outlook mail merge
```

**7.**
```text
combinar correspondencia
```

---

## Short description (up to 270 characters) *

```text
Merge Excel and CSV into personalized HTML emails with if/else conditionals, Word (.docx) diplomas, Typst PDFs, and AES-256 encryption. Safe delivery via Microsoft 365, Gmail, Outlook, and SMTP. 100% local, bilingual, and free.
```

---

## Partner Center URLs

- **Website:** `https://davidbuenov.github.io/dbv-combinar-correspondencia/en/`
- **Privacy policy:** `https://davidbuenov.github.io/dbv-combinar-correspondencia/privacy.html`
- **Support / Issues:** `https://github.com/davidbuenov/dbv-combinar-correspondencia/issues`
- **Copyright:** `© 2026 David Bueno Vallejo (MIT License)`

---

## Notes for certification

```text
DBV Mail Merge (DBV Combinar Correspondencia) is a local desktop application for mail merge and personalized document generation (Excel/CSV, Word .docx, Typst, PDF).

Operation & privacy:
- All spreadsheet reading, template rendering, and PDF processing occur 100% locally. The app has no developer backend server and collects zero telemetry.
- Safe by default: the app starts in «Drafts-Only» mode. Live email delivery requires the user to explicitly switch to «Live Send» and confirm a modal dialog.
- Credentials: all SMTP passwords, App Passwords, and OAuth2 tokens are stored exclusively in Windows Credential Manager (keyring), never in plain text on disk.
- Microsoft 365 (optional): uses OAuth2 PKCE (native public client, no Client Secret) opening the system browser with a loopback redirect to http://localhost on an ephemeral local port.
- Classic Outlook (optional): when selected by the user, interacts locally via COM with the user's installed Windows Outlook client.
- AI assistant & MCP server (100% optional, disabled by default): the app works completely without AI or MCP. The optional local MCP HTTP server binds strictly to 127.0.0.1:3847 when manually enabled and blocks autonomous live email sending by design.
```
