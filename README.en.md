<p align="center"><img src="src/assets/logo-dbv-dark.png" alt="DBV — David Bueno Tecnología" width="112" height="112"></p>

<p align="center">
  <a href="./README.md">🇪🇸 Español</a> · <strong>🇬🇧 English</strong> · <a href="./CHANGELOG.en.md">📋 Changelog</a>
</p>

<h1 align="center">DBV Combinar Correspondencia</h1>

<p align="center">
  <strong>Turn any Excel or CSV spreadsheet into personalized emails, Word certificates, AES-256 encrypted PDFs, and AutoFirma-signed batches — in 5 steps, 100% locally on your computer and free.</strong>
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9n26qd2h46zz?hl=en-US&gl=US"><img src="https://img.shields.io/badge/Microsoft_Store-Windows_10_%2F_11-0078D7?style=for-the-badge&logo=windows&logoColor=white" alt="Get it from Microsoft Store"></a>
  <a href="https://github.com/davidbuenov/dbv-combinar-correspondencia/releases/latest"><img src="https://img.shields.io/badge/Download-v3.1.2-2563eb?style=for-the-badge&logo=github&logoColor=white" alt="Download v3.1.2"></a>
  <a href="https://davidbuenov.github.io/dbv-combinar-correspondencia/en/"><img src="https://img.shields.io/badge/Official_Web-github.io-0f172a?style=for-the-badge&logo=github&logoColor=white" alt="Official Website"></a>
  <a href="./docs/manual/manual-en.pdf"><img src="https://img.shields.io/badge/User_Manual-English-059669?style=for-the-badge&logo=adobeacrobatreader&logoColor=white" alt="User Manual English"></a>
  <a href="./docs/manual/manual-es.pdf"><img src="https://img.shields.io/badge/Manual_PDF-Español-1d4ed8?style=for-the-badge&logo=adobeacrobatreader&logoColor=white" alt="Manual PDF Español"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-Microsoft_Store-0078D7?style=flat&logo=windows&logoColor=white" alt="Windows">
  <img src="https://img.shields.io/badge/macOS-Universal_(.dmg)-000000?style=flat&logo=apple&logoColor=white" alt="macOS">
  <img src="https://img.shields.io/badge/Linux-AppImage_%7C_.deb-E95420?style=flat&logo=linux&logoColor=white" alt="Linux">
  <img src="https://img.shields.io/badge/Languages-English_%7C_Español-4f46e5?style=flat" alt="Bilingual EN/ES">
  <img src="https://img.shields.io/badge/License-MIT-green.svg?style=flat" alt="MIT">
</p>

<p align="center">
  <img src="docs/screenshots/04-paso3-correo.png" alt="DBV Combinar Correspondencia v3.0 — Visual WYSIWYG editor with Excel merge pills and conditional if/else blocks" width="900">
</p>

> 💡 **Did you know the original Word version?** This **v3.0** is the native cross-platform evolution of [davidbuenov/CombinarCorrespondencia](https://github.com/davidbuenov/combinarcorrespondencia). Forget broken VBA macros, security warnings, or Windows-only lock-in: you now have a fast, modern, **100% bilingual (EN / ES)** desktop application for **Windows, macOS, and Linux**.

---

## ⬇️ Easy download & installation

| OS | How to install |
| --- | --- |
| 🪟 **Windows** | Free download from **[Microsoft Store](https://apps.microsoft.com/detail/9n26qd2h46zz?hl=en-US&gl=US)** *(1-click install with automatic updates)*. |
| 🍎 **macOS** | Install via **Homebrew** or download the **universal `.dmg`** (Apple Silicon + Intel) from [Releases](https://github.com/davidbuenov/dbv-combinar-correspondencia/releases/latest) *(see Gatekeeper note below)*. |
| 🐧 **Linux** | Download the **`.AppImage`** (run directly without installing) or the **`.deb`** package for Ubuntu/Debian from [Releases](https://github.com/davidbuenov/dbv-combinar-correspondencia/releases/latest). |

#### 🍎 macOS installation (Homebrew or `.dmg`)

```bash
brew tap davidbuenov/dbv-combinar-correspondencia
brew trust davidbuenov/dbv-combinar-correspondencia
brew install --cask dbv-combinar-correspondencia
xattr -cr "/Applications/DBV Combinar Correspondencia.app"   # final step: removes Gatekeeper quarantine
```

The `.dmg` is not signed or notarized with a paid Apple Developer account, so macOS may block it on first launch ("cannot be opened because the developer cannot be verified"). If you install manually by dragging the app from the `.dmg` into **Applications**, run the same Terminal command (`xattr -cr "/Applications/DBV Combinar Correspondencia.app"`) or right-click the app → **Open** the first time.

---

## ✨ Why it will save you hours of work

- 🧠 **Smart emails with conditional `if / else` blocks:** customize entire paragraphs based on grade, group, or any column in your spreadsheet — for example:
  ```text
  if ({{Nota}} >= 5) { Congratulations {{Nombre}} on passing! } else { Keep going {{Nombre}}, you can still ace the course. }
  ```
- 🎓 **Word (`.docx`) certificates & Typst PDFs:** merge your Word templates keeping **100% of your fonts, borders, and images** (with optional PDF export), or build documents from scratch in **Visual Mode** or **Typst (`.typ`)**.
- 🔐 **AES-256 PDF encryption & 2-phase AutoFirma signing:** split multi-page PDFs per recipient, assign a unique password to each file from a spreadsheet column, and run batch digital signing with **AutoFirma** without ever breaking digital signatures (`/Sig`).
- 📎 **Common & per-recipient attachments:** send a shared file alongside individual files matched by pattern (such as `{{Ref}}.pdf` or `{{DNI}}-exam.pdf`), verified on disk before sending.
- 📬 **Your email account, your way:** connect **Microsoft 365 / Outlook.com** in 1 click via browser OAuth2 (with native *Drafts*), **Gmail** in 3 guided steps, your local **classic Outlook on Windows** (auto-detected), or any **SMTP** server.
- 🛡️ **Safety first:** always starts in **«Drafts only»** mode, includes anti-spam throttling presets (*Institutional safe 3–5 s*), stores credentials exclusively in the **OS encrypted keyring**, and runs **100% locally with zero telemetry**.

---

## 📸 See it in action (guided 5-step workflow)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/01-paso1-datos.png" alt="Step 1: Excel and CSV data">
      <p align="center"><strong>1. Data (Excel / CSV)</strong><br/>Instantly validate emails, filter by any column, and select/deselect only filtered rows.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-paso2-documentos.png" alt="Step 2: Word, Typst and PDF documents">
      <p align="center"><strong>2. Documents (optional)</strong><br/>Skip in 1 click if you already have your PDFs, or generate batches in Visual Mode, Word (<code>.docx</code>), Typst, AES-256, and AutoFirma.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/06-paso4-preview.png" alt="Step 4: Preview and Preflight">
      <p align="center"><strong>4. Preview &amp; Preflight</strong><br/>Inspect every resolved email, check attachment sizes, and filter rows with issues in one click.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/10-paso5-envio-vivo.png" alt="Step 5: Safe sending and live console">
      <p align="center"><strong>5. Safe sending &amp; console</strong><br/>Drafts or live sending with anti-throttling delays, pause/resume, retry failed, and CSV/JSON export.</p>
    </td>
  </tr>
</table>

---

## 🧪 Try it in 30 seconds (without emailing anyone)

The repository includes a ready-to-open sample batch in [`ejemplos/curso-demo/`](./ejemplos/curso-demo/README.md) with 10 fictional students using disposable **[YOPmail](https://yopmail.com/en/)** inboxes (`@yopmail.com`):

1. Open the app and click **File → Open project (`.dbvmail.json`)…**
2. Select [`ejemplos/curso-demo/campana-examenes.dbvmail.json`](./ejemplos/curso-demo/campana-examenes.dbvmail.json).
3. You will immediately see all 10 students, the email with the `if ({{Nota}} >= 5)` block, sample PDF attachments, and Preflight in action.

---

## 📘 Documentation & guides

- 📘 **Illustrated User Manual (PDF):** [English (`manual-en.pdf`)](./docs/manual/manual-en.pdf) · [Español (`manual-es.pdf`)](./docs/manual/manual-es.pdf)
- 📋 **Changelog:** [English (`CHANGELOG.en.md`)](./CHANGELOG.en.md) · [Español (`CHANGELOG.md`)](./CHANGELOG.md)
- 🌐 **Official website:** [davidbuenov.github.io/dbv-combinar-correspondencia](https://davidbuenov.github.io/dbv-combinar-correspondencia/)
- 🤖 **Optional AI Assistant & MCP Server:** works 100% without AI; if you enable it (`✨`), connect Ollama, LM Studio, your own API keys, or CLI agents (Claude Code, Gemini CLI, Codex, Antigravity). See [`docs/IA.en.md`](./docs/IA.en.md) · [Español](./docs/IA.md).
- 🔒 **Privacy Policy:** [English](./docs/privacy.html) · [Español](./docs/privacidad.html)

---

## ☕ Did this app save you hours of work?

This app is and will always remain **100% free and open source**. If you found it useful, you help a ton by leaving a **⭐ star on GitHub** or sharing it with someone who could use it.

And if you feel you've found the mail-merge app of your life, it's saving you hours of tedious work, you can't wait to thank the developer… and simply can't resist clicking it 😄:

[![Donate with PayPal](https://img.shields.io/badge/Donate-PayPal-00457C?style=flat&logo=paypal&logoColor=white)](https://www.paypal.com/donate?hosted_button_id=J5DXQN5VCBTVE)

---

<details>
<summary>🛠️ <strong>For developers: building from source, tests, and OAuth2</strong></summary>

<br/>

Requirements: **Node.js 20+**, **Rust 1.85+**, and native [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
# Install dependencies and run in development mode
npm install
npm run tauri dev

# Build native installer for your OS
npm run tauri build

# Run test suites (Vitest frontend + Rust backend)
npm run test:ai
cargo test --manifest-path src-tauri/Cargo.toml --lib

# Verify canonical AI files sync
node scripts/sync-ai.mjs --check .
```

To configure your own Microsoft Entra ID `Client ID` for local builds or forks, see [`docs/OAUTH_SETUP.md`](./docs/OAUTH_SETUP.md). The internal MCP server is packaged as an **Agent Plugin 1.0.0** in [`agent-plugin/`](./agent-plugin/plugin.json).

</details>

---

## ✍️ Author & Credits

### 👤 David Bueno Vallejo

> Original concept, architecture, project direction, and development.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-davidbueno-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/davidbueno/)
[![Web](https://img.shields.io/badge/Web-davidbuenov.com-4F46E5?style=flat&logo=googlechrome&logoColor=white)](https://davidbuenov.com)
[![GitHub](https://img.shields.io/badge/GitHub-davidbuenov-181717?style=flat&logo=github&logoColor=white)](https://github.com/davidbuenov)

### 👥 Contributors

- **Ignacio Ferro Picón** — technical feedback in `v3.1.0` (PDF page-count anomaly check in Preflight and strict `panic()` validation for missing columns in Typst templates).

### 🤖 Built with AI

| Tool | Role |
| --- | --- |
| [**Antigravity (Gemini)**](https://deepmind.google/) · *Google DeepMind* | Full-stack development and pair programming: Rust/Tauri v2 architecture, multi-provider mail engine, Typst, PDF/AES-256/AutoFirma, UI/UX, MCP server, tests, and documentation. |

> 🛠️ Built with the [**dbv-specs-ops**](https://github.com/davidbuenov/dbv-specs-ops) framework — free and open-source Spec-Driven Development.

---

<p align="center">
  <strong>MIT License</strong> · © 2026 <a href="https://davidbuenov.com">David Bueno Vallejo</a> · Built with <a href="https://github.com/davidbuenov/dbv-specs-ops">dbv-specs-ops</a>
</p>
