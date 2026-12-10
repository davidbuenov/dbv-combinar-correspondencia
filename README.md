<p align="center"><img src="src/assets/logo-dbv-dark.png" alt="DBV — David Bueno Tecnología" width="112" height="112"></p>

<p align="center">
  <strong>🇪🇸 Español</strong> · <a href="./README.en.md">🇬🇧 English</a> · <a href="./CHANGELOG.md">📋 Registro de cambios</a>
</p>

<h1 align="center">DBV Combinar Correspondencia</h1>

<p align="center">
  <strong>Convierte cualquier Excel o CSV en correos personalizados, diplomas Word, PDFs cifrados en AES-256 y lotes firmados con AutoFirma — en 5 pasos, 100 % en tu ordenador y gratis.</strong>
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9n26qd2h46zz?hl=es-ES&gl=ES"><img src="https://img.shields.io/badge/Microsoft_Store-Windows_10_%2F_11-0078D7?style=for-the-badge&logo=windows&logoColor=white" alt="Descargar en Microsoft Store"></a>
  <a href="https://github.com/davidbuenov/dbv-combinar-correspondencia/releases/latest"><img src="https://img.shields.io/badge/Descargar-v3.1.2-2563eb?style=for-the-badge&logo=github&logoColor=white" alt="Descargar v3.1.2"></a>
  <a href="https://davidbuenov.github.io/dbv-combinar-correspondencia/"><img src="https://img.shields.io/badge/Web_oficial-github.io-0f172a?style=for-the-badge" alt="Web oficial"></a>
  <a href="./docs/manual/manual-es.pdf"><img src="https://img.shields.io/badge/Manual_PDF-Español-1d4ed8?style=for-the-badge" alt="Manual PDF Español"></a>
  <a href="./docs/manual/manual-en.pdf"><img src="https://img.shields.io/badge/User_Manual-English-059669?style=for-the-badge" alt="User Manual English"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-10_%2F_11-0078D7?style=flat&logo=windows&logoColor=white" alt="Windows">
  <img src="https://img.shields.io/badge/macOS-Universal_(.dmg)-000000?style=flat&logo=apple&logoColor=white" alt="macOS">
  <img src="https://img.shields.io/badge/Linux-AppImage_%7C_.deb-E95420?style=flat&logo=linux&logoColor=white" alt="Linux">
  <img src="https://img.shields.io/badge/Idiomas-Español_%7C_English-4f46e5?style=flat" alt="Bilingüe ES/EN">
  <img src="https://img.shields.io/badge/License-MIT-green.svg?style=flat" alt="MIT">
</p>

<p align="center">
  <img src="docs/screenshots/04-paso3-correo.png" alt="DBV Combinar Correspondencia v3.0 — Editor visual WYSIWYG con píldoras de Excel y bloques condicionales if/else" width="900">
</p>

> 💡 **¿Conocías la versión original en Word?** Esta **v3.0** es la evolución nativa y multiplataforma de [davidbuenov/CombinarCorrespondencia](https://github.com/davidbuenov/combinarcorrespondencia). Olvídate de macros VBA rotas, avisos de seguridad o depender de Windows: ahora tienes una aplicación de escritorio rápida, moderna y **100 % bilingüe (ES / EN)** para **Windows, macOS y Linux**.

---

## ⬇️ Descarga e instalación fácil (sin conocimientos técnicos)

Descarga el instalador para tu sistema desde **[Releases (última versión)](https://github.com/davidbuenov/dbv-combinar-correspondencia/releases/latest)**:

| Sistema | Cómo instalar |
| --- | --- |
| 🪟 **Windows** | Descarga gratis desde **[Microsoft Store](https://apps.microsoft.com/detail/9n26qd2h46zz?hl=es-ES&gl=ES)** *(instalación en 1 clic con actualizaciones automáticas)*. |
| 🍎 **macOS** | Instala con **Homebrew** o descarga el **`.dmg` universal** (Apple Silicon + Intel) desde [Releases](https://github.com/davidbuenov/dbv-combinar-correspondencia/releases/latest) *(ver nota de Gatekeeper abajo)*. |
| 🐧 **Linux** | Descarga el **`.AppImage`** (ejecutable directo sin instalar) o el paquete **`.deb`** para Ubuntu/Debian. |

#### 🍎 Instalación en macOS (Homebrew o `.dmg`)

```bash
brew tap davidbuenov/dbv-combinar-correspondencia
brew trust davidbuenov/dbv-combinar-correspondencia
brew install --cask dbv-combinar-correspondencia
xattr -cr "/Applications/DBV Combinar Correspondencia.app"   # último paso: quita la cuarentena de Gatekeeper
```

El `.dmg` no está firmado ni notarizado con una cuenta de pago de Apple Developer, por lo que macOS puede bloquearlo la primera vez («no se puede abrir porque su desarrollador no puede verificarse»). Si instalas manualmente arrastrando la app desde el `.dmg` a **Aplicaciones**, ejecuta el mismo comando en la Terminal (`xattr -cr "/Applications/DBV Combinar Correspondencia.app"`) o haz clic derecho sobre la app → **Abrir** la primera vez.

---

## ✨ ¿Por qué te va a ahorrar horas de trabajo?

- 🧠 **Correos inteligentes con bloques condicionales `if / else`:** personaliza párrafos enteros según la nota, el grupo o cualquier columna de tu Excel — por ejemplo:
  ```text
  if ({{Nota}} >= 5) { ¡Enhorabuena {{Nombre}} por haber aprobado! } else { Ánimo {{Nombre}}, todavía puedes sacar bien el curso. }
  ```
- 🎓 **Diplomas en Word (`.docx`) y PDFs con Typst:** combina tus plantillas Word conservando **el 100 % de tus fuentes, bordes e imágenes** (con exportación a PDF opcional), o crea documentos desde cero en el **Modo Visual** o en **Typst (`.typ`)**.
- 🔐 **Cifrado PDF AES-256 y AutoFirma en 2 fases:** divide PDFs multipágina por destinatario, pon una contraseña distinta a cada archivo desde una columna del Excel y gestiona la firma por lotes con **AutoFirma** sin romper nunca las firmas digitales (`/Sig`).
- 📎 **Adjuntos comunes y por destinatario:** envía un documento común junto a archivos individuales por patrón (como `{{Ref}}.pdf` o `{{DNI}}-examen.pdf`) comprobados en disco antes de enviar.
- 📬 **Tu cuenta de correo, a tu manera:** conecta **Microsoft 365 / Outlook.com** en 1 clic en el navegador (con *Borradores* nativos), **Gmail** en 3 pasos guiados, tu **Outlook instalado en Windows** (detección automática) o cualquier servidor **SMTP**.
- 🛡️ **Seguridad ante todo:** arranca siempre en modo **«Solo Borradores»**, incluye pausas anti-spam configurables (*Seguro institucional 3–5 s*), guarda tus claves exclusivamente en el **llavero cifrado del sistema** y funciona **100 % en local sin telemetría**.

---

## 📸 Mírala en acción (flujo guiado en 5 pasos)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/01-paso1-datos.png" alt="Paso 1: Datos Excel y CSV">
      <p align="center"><strong>1. Datos (Excel / CSV)</strong><br/>Valida emails al instante, filtra por cualquier columna y marca/desmarca solo los resultados filtrados.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-paso2-documentos.png" alt="Paso 2: Documentos Word, Typst y PDF">
      <p align="center"><strong>2. Documentos (opcional)</strong><br/>Sáltalo en 1 clic si ya tienes tus PDFs, o genera lotes en Modo Visual, Word (<code>.docx</code>), Typst, AES-256 y AutoFirma.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/06-paso4-preview.png" alt="Paso 4: Vista previa y Preflight">
      <p align="center"><strong>4. Vista previa y Preflight</strong><br/>Revisa cada correo resuelto, el tamaño de los adjuntos y filtra en un clic las filas con incidencias.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/10-paso5-envio-vivo.png" alt="Paso 5: Envío seguro y consola en vivo">
      <p align="center"><strong>5. Envío seguro y consola</strong><br/>Borradores o envío real con pausas anti-bloqueo, pausa/reanudación, reintento de fallidos e informe CSV/JSON.</p>
    </td>
  </tr>
</table>

---

## 🧪 Pruébala en 30 segundos (sin molestar a nadie)

El repositorio incluye un lote de ejemplo listo para abrir en [`ejemplos/curso-demo/`](./ejemplos/curso-demo/README.md) con 10 alumnos ficticios usando buzones desechables de **[YOPmail](https://yopmail.com/es/)** (`@yopmail.com`):

1. Abre la aplicación y pulsa **Archivo → Abrir proyecto (`.dbvmail.json`)…**
2. Elige [`ejemplos/curso-demo/campana-examenes.dbvmail.json`](./ejemplos/curso-demo/campana-examenes.dbvmail.json).
3. Verás al instante los 10 alumnos, el correo con el bloque `if ({{Nota}} >= 5)`, los adjuntos PDF de ejemplo y el Preflight en acción.

---

## 📘 Documentación y guías

- 📘 **Manual de Usuario ilustrado (PDF):** [Español (`manual-es.pdf`)](./docs/manual/manual-es.pdf) · [English (`manual-en.pdf`)](./docs/manual/manual-en.pdf)
- 🌐 **Web oficial:** [davidbuenov.github.io/dbv-combinar-correspondencia](https://davidbuenov.github.io/dbv-combinar-correspondencia/)
- 🤖 **Asistente de IA opcional y Servidor MCP:** funciona al 100 % sin IA; si la activas (`✨`), conecta Ollama, LM Studio, tus API keys o agentes CLI (Claude Code, Gemini CLI, Codex, Antigravity). Ver [`docs/IA.md`](./docs/IA.md) · [English](./docs/IA.en.md).
- 🔒 **Política de privacidad:** [Español](./docs/privacidad.html) · [English](./docs/privacy.html)

---

## ☕ ¿Te ha ahorrado horas de trabajo?

Esta aplicación es y seguirá siendo **100 % gratuita y de código abierto**. Si te ha resultado útil, ayudas muchísimo dejando una **⭐ estrella en GitHub** o compartiéndola con alguien a quien le venga bien.

Y si sientes que has encontrado la aplicación de tu vida para combinar correspondencia, te está ahorrando muchas horas de trabajo, estás deseando agradecérselo al programador… y no puedes evitar pulsarlo 😄:

[![Donar con PayPal](https://img.shields.io/badge/Donar-PayPal-00457C?style=flat&logo=paypal&logoColor=white)](https://www.paypal.com/donate?hosted_button_id=J5DXQN5VCBTVE)

---

<details>
<summary>🛠️ <strong>Para desarrolladores: compilar desde el código fuente, tests y OAuth2</strong></summary>

<br/>

Requisitos: **Node.js 20+**, **Rust 1.85+** y dependencias nativas de [Tauri v2](https://v2.tauri.app/start/prerequisites/).

```bash
# Instalar dependencias y arrancar en desarrollo
npm install
npm run tauri dev

# Compilar instalador nativo para tu sistema operativo
npm run tauri build

# Ejecutar suites de tests (frontend Vitest + backend Rust)
npm run test:ai
cargo test --manifest-path src-tauri/Cargo.toml --lib

# Verificar sincronización de ficheros canónicos de IA
node scripts/sync-ai.mjs --check .
```

Para configurar un `Client ID` propio de Microsoft Entra ID en compilaciones locales o forks, consulta [`docs/OAUTH_SETUP.md`](./docs/OAUTH_SETUP.md). El servidor MCP interno está empaquetado como **Agent Plugin 1.0.0** en [`agent-plugin/`](./agent-plugin/plugin.json).

</details>

---

## ✍️ Autor y Créditos

### 👤 David Bueno Vallejo

> Idea original, arquitectura, dirección del proyecto y desarrollo.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-davidbueno-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/davidbueno/)
[![Web](https://img.shields.io/badge/Web-davidbuenov.com-4F46E5?style=flat&logo=googlechrome&logoColor=white)](https://davidbuenov.com)
[![GitHub](https://img.shields.io/badge/GitHub-davidbuenov-181717?style=flat&logo=github&logoColor=white)](https://github.com/davidbuenov)

### 👥 Colaboradores

- **Ignacio Ferro Picón** — feedback técnico en `v3.1.0` (control de número de páginas por PDF en Preflight y validación estricta `panic()` ante columnas faltantes en plantillas Typst).

### 🤖 Construido con IA

| Herramienta | Rol |
| --- | --- |
| [**Antigravity (Gemini)**](https://deepmind.google/) · *Google DeepMind* | Desarrollo completo y pair programming: arquitectura Rust/Tauri v2, motor de correo multi-proveedor, Typst, PDF/AES-256/AutoFirma, interfaz/UX, servidor MCP, tests y documentación. |

> 🛠️ Desarrollado con el framework [**dbv-specs-ops**](https://github.com/davidbuenov/dbv-specs-ops) — Spec-Driven Development, libre y gratuito.

---

<p align="center">
  <strong>Licencia MIT</strong> · © 2026 <a href="https://davidbuenov.com">David Bueno Vallejo</a> · Construido con <a href="https://github.com/davidbuenov/dbv-specs-ops">dbv-specs-ops</a>
</p>
