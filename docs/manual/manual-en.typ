// =============================================================================
// DBV Combinar Correspondencia — User Manual (English)
// Copyright (c) 2026 David Bueno Vallejo · MIT License
// Compile from repository root:
//   typst compile --root docs docs/manual/manual-en.typ docs/manual/manual-en.pdf
// =============================================================================

#import "common.typ": *

#show: manual-doc.with(
  lang: "en",
  title: "DBV Mail Merge",
  subtitle: "Practical guide to native desktop mail merge, Word & Typst templates, AES-256 PDF encryption, AutoFirma batch signing, and multi-provider delivery",
  version: "v3.1.0",
  badge-label: "User Manual",
  author-label: "Author",
  license-label: "License",
  repo-label: "Repository",
  toc-title: "Contents",
  page-word: "Page",
  of-word: "of",
  date-text: "December 2026",
)

= Introduction & Philosophy

*DBV Mail Merge* (*DBV Combinar Correspondencia*) is a native cross-platform desktop application built with *Rust + Tauri v2* (Windows, macOS, and Linux) to turn Excel or CSV spreadsheets into personalized HTML emails, Word (`.docx`) diplomas, or Typst PDFs, with optional AES-256 encryption and 2-phase AutoFirma signing.

#callout(kind: "note", title: "Project Origin")[
  Version *v3.0* is the native cross-platform evolution of #link("https://github.com/davidbuenov/combinarcorrespondencia")[davidbuenov/CombinarCorrespondencia] (originally built with Microsoft Word VBA macros to generate named PDFs, sign them, and email them). Everything now runs natively on Windows, macOS, and Linux with zero macros or mandatory Office dependencies.
]

== Full Feature List

#info-table(
  columns: (auto, 1fr),
  headers: ("Area", "Capabilities in v3.1"),
  rows: (
    ([*Data & Projects*], [Native `.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv`, and `.tsv` reader (UTF-8 / Windows-1252, auto delimiter), sheet and Email column pickers, per-row validation, live search, filtered master checkbox, and a *5 recent projects* list in Step 1.]),
    ([*Documents & Live Preview*], [Optional Step 2 (1-click skip) with three modes: *Visual Mode* (no code), *Word Template (`.docx`)* + optional PDF export, and modular *Advanced Typst (`.typ`)* (`style.typ`, silent strict preamble, and *«Edit in DBV Typst Editor»*). Includes *live SVG preview* with `◀ #1/N ▶` navigation, local zoom, a *detachable native OS window (`⧉`)*, and *«Test row #1»*.]),
    ([*PDF Tools (3 Tabs)*], [Guided tabs for multi-page PDF splitting, native *AES-256* encryption (common password or Excel column, never overwriting originals), and 2-phase *AutoFirma* workflow guarding `/Sig` signatures, with live cross-platform filename validation.]),
    ([*Email & «ABC» Preview*], [WYSIWYG rich editor sanitized with `DOMPurify`, clickable `{{Field}}` pills, *conditional blocks* `if ({{Grade}} >= 5) { ... } else { ... }`, Word-style *««ABC» Preview results»* toggle, and portable `.dbvmail.json` project files.]),
    ([*Dynamic Attachments*], [Dedicated *Active attachments* vs. *Add new* tabs (common, column, or pattern like `{{Ref}}.pdf`), unadded-pattern guard, row #1 preview, 1-click open from Step 4, and *path traversal* protection.]),
    ([*Preview & Preflight*], [Email-client-style rendered preview, 6 KPI cards (including *automatic PDF page-count anomaly check*), estimated duration, *Issues only* filter, and instant *Refresh* button.]),
    ([*Providers & Accounts*], [Editable *Preferences → Mail accounts…* modal: *Microsoft 365* (OAuth2 PKCE + native Graph drafts), *Gmail* (3-step App Password guide), *Installed Outlook (Windows)*, and custom *SMTP* + `.eml`. *Drafts-Only* safety mode, anti-spam throttling, progressive controls, and CSV/JSON reports.]),
    ([*Help, AI & MCP*], [Bilingual *Built-in Help (`?` / `F1`)* by step and tool, 11 WCAG 2.1 themes, ES/EN UI, optional AI assistant, and built-in MCP server (*Agent Plugin 1.0.0*, under *Tools*) with a hard safety barrier blocking autonomous live sending.]),
  ),
)

#callout(kind: "tip", title: "Privacy & Safety by Design")[
  - *100% local:* your spreadsheets, templates, and PDFs never leave your computer until you confirm delivery.
  - *Safe «Drafts-Only» mode enabled by default:* live sending always requires switching modes explicitly and confirming a modal dialog.
  - *OS Keyring storage:* SMTP passwords, App Passwords, and OAuth2 tokens are stored exclusively in your operating system's encrypted credential store.
]

== Ready-to-Test Demo (`ejemplos/curso-demo/`)

The repository ships with `ejemplos/curso-demo/` containing *10 fictitious students* (`alumnos-demo.csv`), sample PDF attachments, a Typst template (`plantilla-certificado.typ`), a Word diploma template (`plantilla-certificado.docx`), and a portable project (`campana-examenes.dbvmail.json`), plus a modular Typst diploma example (`ejemplos/diploma-modular/` with `diploma.typ`, `style.typ`, and `dbv.typ`). Using disposable *YOPmail* addresses (`@yopmail.com`), you can test drafts or real delivery and inspect received emails at #link("https://yopmail.com/")[yopmail.com] without bothering anyone.

= Step 1: Data Source (Excel / CSV)

Load your spreadsheet, verify the Email column, and use the search box together with the master header checkbox to select or deselect *only the currently filtered rows*.

#shot("01-paso1-datos.png", caption: [Step 1 — Native Excel/CSV table with per-row email validation and filtered master checkbox.])

= Step 2: Personalized Documents (Optional)

Already have your attachments ready? Click *«Skip to Step 3 (Email)»*. Otherwise choose between *Visual Mode*, *Word Template (`.docx`)*, or *Advanced Typst (`.typ`)*, and expand the optional PDF tools accordion for splitting, AES-256 encryption, or 2-phase AutoFirma signing.

#shot("02-paso2-documentos.png", caption: [Step 2 — Personalized document generator (Visual, Word .docx, and Typst .typ).])

#shot("03-paso2-pdf-tools.png", caption: [Step 2 — Optional PDF tools: multi-page split, AES-256 encryption, and AutoFirma Phase 2.])

= Step 3: Visual Email Editor, Conditionals & Attachments

Compose rich HTML emails with clickable `{{Field}}` pills and insert dynamic conditional paragraphs using *«⚡ If…»*:

```text
if ({{Grade}} >= 5) {
  Congratulations {{Name}} on passing!
} else {
  Keep going {{Name}}, you can still ace the course.
}
```

Supported comparators: `>=`, `<=`, `>`, `<`, `==` (`=`), `!=` (`<>`), and `contains` (`contiene`). Both dot (`4.75`) and comma (`7,5`) decimals work seamlessly, and `else { ... }` is optional.

#shot("04-paso3-correo.png", caption: [Step 3 — WYSIWYG email editor with merge field pills and conditional `if / else` block.])

#shot("05-paso3-adjuntos.png", caption: [Step 3 — Common attachments and per-recipient pattern rules (`{{Ref}}.pdf`).])

= Step 4: Preview & Preflight

Inspect each resolved email before sending. Use *Issues only* to jump straight to rows with invalid addresses or missing disk attachments, and click *Refresh* after fixing filenames on disk.

#shot("06-paso4-preview.png", caption: [Step 4 — Preflight KPIs and rendered email with conditional text resolved.])

#shot("08-paso4-incidencias.png", caption: [Step 4 — «Issues only» filter pinpointing a missing attachment before dispatch.])

= Step 5: Mail Accounts & Safe Delivery

Connect *Microsoft 365* (OAuth2 PKCE in browser), *Gmail* (guided 16-letter App Password), *Installed Outlook (Windows)*, or any *SMTP* server. Keep *Save as Drafts Only* active to review drafts first, or switch to *Live Send* with anti-spam throttling, live pause/resume/cancel, retry failed, and CSV/JSON export.

#shot("09-paso5-borradores.png", caption: [Step 5 — Drafts-Only safety mode, throttling options, deferred send, and MCP server.])

#shot("10-paso5-envio-vivo.png", caption: [Step 5 — Live execution with anti-spam delays and real-time Activity Console.])
