# Registro de cambios — DBV Combinar Correspondencia

**🇪🇸 Español** · [🇬🇧 English](./CHANGELOG.en.md)

Registro de cambios exclusivo de la aplicación **DBV Combinar Correspondencia** (independiente del historial del framework `dbv-specs-ops/`). Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico](https://semver.org/lang/es/).

---

## [Sin publicar]

---

## [3.1.2] — 2026-12-10

### Corregido

- **Typst en Microsoft Store (MSIX — `input file not found`):** la vista previa SVG y la compilación de PDFs ahora alimentan a `typst compile` por `stdin` (`-`) sin crear ficheros temporales `.dbv-mailmerge-*-tmp.typ`, resuelven la ruta física real en disco (`canonicalize` sin prefijo `\\?\`) para evitar desajustes con la virtualización VFS de MSIX, usan carpetas temporales únicas con limpieza RAII y descartan respuestas SVG obsoletas en el frontend.
- **Permiso ACL y cierre limpio de ventanas secundarias (`Archivo → Salir` y `Cerrar proyecto`):** añadido `"core:window:allow-close"` en `capabilities/default.json` para eliminar el error `Command plugin:window|close not allowed by ACL`, cierre automático de la ventana desacoplada de previsualización (`typst-preview`) al cerrar la ventana principal y cierre limpio al ejecutar *Archivo → Cerrar proyecto*.

### Mejorado

- **Avisos amigables en Paso 2 (plantillas Typst):** sustituido el bloque rojo con `stderr` crudo por avisos calmados y accionables que identifican campos inexistentes en el Excel/CSV abierto (sugiriendo las columnas disponibles), falta de datos, falta de Typst o archivos externos no encontrados, y muestran un desplegable técnico para revisar errores no identificados.
- **Botón «🔄 Actualizar» en Paso 1 (`1. Datos`):** visible junto a «Abrir Excel / CSV…» cuando hay un archivo cargado para recargar los datos desde disco conservando la hoja activa y la columna de correo sin volver a seleccionar el fichero.

---

## [3.1.1] — 2026-12-07

### Corregido

- **Modal de Ayuda integrada:** ampliado el ancho por defecto (`min(860px, 94vw)`) para evitar el recorte horizontal, hecho redimensionable (`resize: both`) y corregido el ejemplo de sintaxis condicional (`if ({{Nota}} >= 5) { ... }`).
- **Apertura instantánea de «Acerca de»:** el modal se muestra en 0 ms y `typst_status` pasa a ejecutarse de forma asíncrona para evitar pausas de Windows Defender al lanzar `typst --version`.

---

## [3.1.0] — 2026-12-07

Gran mejora de experiencia de usuario, robustez de plantillas Typst/PDF, vista previa desacoplable y ayuda integrada.

> **Agradecimientos:** Gracias a **Ignacio Ferro Picón** por sus aportaciones clave sobre el control de número de páginas por PDF en Preflight y el modo estricto (`panic()`) ante columnas faltantes en plantillas Typst.

### Añadido

- **Control de número de páginas por PDF (`lopdf`):** Preflight (Paso 4) y el resumen del Paso 2 cuentan las páginas de cada PDF personalizado y avisan cuando un destinatario se desvía de la moda del lote (p. ej., un nombre o dirección largos que empujan la firma a una segunda página).
- **Plantillas Typst modulares con inyección silenciosa y modo estricto:**
  - En el editor interno ya no aparece el preámbulo `sys.inputs` / `#let campo`: el backend Rust lo inyecta silenciosamente y dispara `panic()` si falta una columna del Excel en modo lote, evitando PDFs enviados con `[Nombre]`.
  - Nuevo ejemplo modular [`ejemplos/diploma-modular/`](./ejemplos/diploma-modular/) (`diploma.typ` + `style.typ` + `dbv.typ`) y plantilla Word de ejemplo [`ejemplos/curso-demo/plantilla-certificado.docx`](./ejemplos/curso-demo/plantilla-certificado.docx).
  - Botón **«✎ Editar en DBV Typst Editor»** (con detección automática en Windows Microsoft Store/NSIS, macOS y Linux, generación automática de `dbv.typ` con datos reales de muestra de la fila #1, recarga automática al volver el foco e invitación a descarga si no está instalado).
- **Vista previa SVG rápida y ventana nativa desacoplada (Paso 2):**
  - Vista previa SVG en vivo de los documentos (activada automáticamente en Modo Visual y Modo Typst) con navegación **`◀ #1/N ▶`**, zoom local (`Ctrl + rueda`, `−` / `100%` / `+`) y botón **`⧉`** para sacar la vista previa a una **ventana nativa independiente** (movible a otro monitor, siempre visible `📌` y con control bidireccional `◀ ▶` / `🔄 Actualizar`).
  - Botón **«👁 Probar fila #1»** en Visual, Typst y Word, más progreso/resumen inline con acceso directo `📂 Abrir carpeta`.
- **Paso 2 — Herramientas PDF en 3 pestañas guiadas:** *Dividir PDF multipágina*, *Cifrar PDFs (AES-256)* (con botones `Carpeta…`) y *Firma en 2 fases (AutoFirma)* con mini-guías, etiquetas claras, herencia de carpeta y desplegable unificado `+ Campo Excel…`.
- **Paso 3 — ««ABC» Vista previa de resultados» (estilo Word) y adjuntos claros:**
  - Botón toggle centrado junto a *Asunto del correo* para ver asunto y cuerpo resueltos en solo lectura recorriendo los destinatarios (`◀ #1/N ▶`).
  - Separación visual entre **Adjuntos activos (N)** y **Añadir nuevo adjunto** (3 pestañas), deduplicación de reglas y aviso anti-olvido si hay patrón escrito sin pulsar `+ Añadir patrón`.
- **Paso 4 — Abrir adjuntos con un clic:** pulsar sobre cualquier adjunto existente lo abre directamente con la aplicación asociada del sistema operativo.
- **Validación única multiplataforma de nombres de fichero (`filenameGuard.js` + `sanitize_filename`):** detecta caracteres prohibidos en Windows/macOS/Linux, puntos finales y nombres reservados de Windows, resalta el campo en ámbar, registra el aviso en la consola y deshabilita los botones asociados hasta corregirlo.
- **Reorganización de menús, 5 proyectos recientes, modal de Cuentas editable y Ayuda integrada:**
  - Menú `Herramientas` con herramientas reales (Dividir PDF, Cifrar AES-256, AutoFirma, Servidor MCP HTTP, Consola), retirando los 5 pasos del stepper.
  - `Archivo → Cerrar proyecto` (`Ctrl+Mayús+W`) y `Archivo → Salir` (`Ctrl+Q`, omitido del menú Archivo en macOS para no duplicar `Salir ⌘Q`).
  - Historial de los **5 proyectos recientes** en el Paso 1 con apertura en 1 clic y borrado del historial (`✕`).
  - Modal dedicado **Preferencias → Cuentas de correo…** con edición inline de cuentas guardadas y Paso 5 simplificado con controles progresivos y tiempo estimado del lote.
  - **Ayuda integrada (`?` / `F1`)** bilingüe ES/EN con 7 pestañas y enlaces contextuales `?`.

### Corregido

- **Editor WYSIWYG (Paso 3):** corregido el bug por el que cambiar `Visual → HTML → Texto → Visual` dejaba el cuerpo en blanco.
- **Zoom accidental en WebView2:** bloqueado `Ctrl + rueda` fuera de la vista previa SVG para evitar que escale y descuadre la barra superior.
- **Botón OAuth2 en Paso 5:** ocultado automáticamente si la cuenta OAuth2 no tiene un `Client ID` configurado.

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
