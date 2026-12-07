# Registro de cambios — DBV Combinar Correspondencia

**🇪🇸 Español** · [🇬🇧 English](./CHANGELOG.en.md)

Registro de cambios exclusivo de la aplicación **DBV Combinar Correspondencia** (independiente del historial del framework `dbv-specs-ops/`). Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico](https://semver.org/lang/es/).

---

## [Sin publicar]

---

## [3.0.1] — 2026-12-07

Actualización centrada en la experiencia nativa de **macOS** *(sin cambios necesarios para el paquete de Microsoft Store en Windows)*.

### Corregido

- **Menús nativos en la barra del sistema de macOS:** los menús *Archivo*, *Herramientas* y *Preferencias* se publican ahora dinámicamente desde el DOM hacia la barra superior de macOS (`native_menu.rs`, `macos_menu.rs`, `src/nativeMenu.js`, con `Ajustes… ⌘,` incluido) y se ocultan dentro de la ventana (`body.native-menus .header-menu`) siguiendo el patrón de `dbv-md-reader` y `dbv-typst-editor`.
- **Instrucciones de instalación en macOS:** añadido el comando `xattr -cr "/Applications/DBV Combinar Correspondencia.app"` (Homebrew y `.dmg` manual) en `README.md`, `README.en.md` y la web de descarga para evitar el aviso de cuarentena de Gatekeeper.

---

## [3.0.0] — 2026-12-06

Primera versión nativa y multiplataforma (**Windows, macOS y Linux**) construida con **Rust + Tauri v2**, evolución completa de la herramienta original en Word/VBA.

### Añadido

- **Flujo guiado en 5 pasos** (*Datos → Documentos → Correo → Vista previa y Preflight → Envío*) con interfaz bilingüe (**Español / Inglés**), 6 paletas de color y modo Claro / Oscuro / Sistema.
- **Paso 1 — Datos Excel y CSV:** lectura nativa de `.xlsx`, `.xls`, `.ods` y `.csv` con detección de columnas, validación instantánea de direcciones de correo, filtrado por columna y selección parcial sobre los resultados filtrados.
- **Paso 2 — Documentos (opcional):**
  - Combinación de plantillas **Word (`.docx`)** conservando fuentes, bordes e imágenes, con exportación opcional a PDF.
  - Generación de PDFs desde **Modo Visual** o plantillas **Typst (`.typ`)**.
  - **División de PDFs multipágina** por destinatario y **cifrado PDF AES-256** con contraseña individual tomada de una columna del Excel.
  - **Firma digital con AutoFirma en 2 fases**, detectando firmas digitales (`/Sig`) para no romper nunca un PDF ya firmado.
- **Paso 3 — Editor de correo WYSIWYG y adjuntos:**
  - Editor visual sanitizado con inserción de píldoras `{{Campo}}` y **bloques condicionales `if / else`** sobre cualquier columna.
  - Adjuntos comunes y adjuntos por destinatario mediante columna o patrón (p. ej. `{{Ref}}-diploma.pdf`).
  - Guardado y apertura de proyectos reutilizables `.dbvmail.json`.
- **Paso 4 — Vista previa y Preflight:** inspección destinatario a destinatario del correo resuelto, comprobación en disco y tamaño de adjuntos, y filtro en un clic de filas con advertencias o errores.
- **Paso 5 — Envío multi-proveedor y seguridad:**
  - **Microsoft 365 / Outlook.com** (OAuth2 PKCE en navegador con soporte nativo de *Borradores*).
  - **Gmail** (asistente guiado con contraseña de aplicación / SMTP) y cualquier servidor **SMTP** genérico.
  - **Outlook clásico en Windows** (detección automática COM, opcional) y exportación de borradores `.eml`.
  - Arranque siempre en modo **«Solo Borradores»**, pausas anti-spam configurables (*Seguro institucional 3–5 s*), pausa/reanudación, cancelación, reintento de fallidos, consola en vivo e informe descargable CSV/JSON.
  - Custodia de credenciales exclusivamente en el **llavero cifrado del sistema operativo** y funcionamiento **100 % local sin telemetría**.
- **IA integrada opcional y Servidor MCP:** asistente opcional (Ollama, LM Studio, API keys propias o agentes CLI vía ACP) y servidor MCP interno empaquetado como **Agent Plugin 1.0.0** con salvaguarda de no-envío automático.
- **Documentación y ejemplo listo para probar:** manual ilustrado en PDF (ES/EN), web en GitHub Pages, proyecto de demostración `ejemplos/curso-demo/` con buzones `@yopmail.com` y configuración MSIX para Microsoft Store.
