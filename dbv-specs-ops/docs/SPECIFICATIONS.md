# 📋 Especificaciones: DBV Combinar Correspondencia (v3.1)

> **Fase:** `/spec` (Especificación v3.1.0)
> **Estado:** Actualizado para `v3.1.0` (listo para `/plan`)
> **Última Revisión:** 2026-12-07

---

## 🎯 1. Contexto y Objetivos

- **Problema:** La versión clásica de DBV Combinar Correspondencia (`v2.x`, Word + VBA + Outlook COM + PDFCreator) depende de Microsoft Office en Windows, sufre errores COM opacos, exige PDFCreator para cifrar PDFs y provoca bloqueos en servidores universitarios/corporativos (como `@uma.es`) al enviar ráfagas rápidas sin control de velocidad. Además, carece de soporte nativo para cuentas de Google, generación moderna con Typst, consola de progreso en vivo o integración nativa con IA.
- **Objetivo (Éxito):** Una aplicación de escritorio nativa multiplataforma (Windows, macOS, Linux) en **Rust + Tauri v2 + Vanilla JS**, con licencia **MIT**, que:
  1. Lea directamente Excel/CSV, genere documentos con **Typst**, divida y cifre PDFs de forma nativa, y soporte firma electrónica en 2 fases (AutoFirma).
  2. Envíe correos personalizados de forma fiable por **Google (Gmail)**, **Microsoft 365 (Graph)**, **SMTP genérico** y opcionalmente **Outlook clásico (Windows)**, con **control de velocidad configurable**, **modo Solo Borradores** y **consola en tiempo real**.
  3. Sea **IA-nativa**: incluya el subsistema de IA de escritorio (`Local / Cloud API / ACP`) y un **servidor MCP interno** empaquetado como **Agent Plugin 1.0.0** para que tanto la IA integrada como agentes externos puedan operar sobre lotes, plantillas y documentos.

---

## 👥 2. Usuarios y Escenarios

- **Perfil de Usuario:** Docentes universitarios, personal administrativo, departamentos de RRHH/facturación y profesionales que envían comunicaciones personalizadas con adjuntos individuales (correcciones de exámenes, certificados, nóminas, convocatorias, facturas).
- **Escenarios Clave:**
  - *Escenario A (Adjuntos ya generados + patrones Excel):* El usuario carga un Excel con columnas `Email`, `Nombre`, `Usuario` (ej. `dabuva`), configura reglas de adjuntos como `{{Usuario}}.zip` y `{{Usuario}}-viaje.pdf` más un PDF genérico común, valida en vista previa y envía con pausa de 4 segundos entre correos para evitar bloqueos en `@uma.es`.
  - *Escenario B (Generación Typst + Firma en 2 fases + Cifrado):* El usuario diseña o genera con IA una plantilla `.typ`, genera los PDFs individuales desde el Excel en Fase 1, los firma en lote con AutoFirma, y en Fase 2 la app recoge los `_signed.pdf`, los cifra si procede con contraseña individual y los guarda en Borradores o los envía.
  - *Escenario C (Flujo asistido por IA / MCP):* El usuario pide al asistente integrado (o a Claude/Gemini/Cursor conectado vía MCP) que revise el Excel en busca de correos mal formados o adjuntos faltantes, redacte el cuerpo HTML y una plantilla Typst, y deje el lote listo para revisión y envío.

---

## ✨ 3. Funcionalidades Principales (Requisitos)

### 3.1. Datos, Plantillas y Documentos

- [ ] **REQ-01 — Carga, filtrado y validación de fuentes de datos (Excel / CSV):** Lectura nativa en Rust de `.xlsx`, `.xls`, `.ods` (con selector de hoja) y `.csv` (detección automática de separador `,`/`;`/`\t` y codificación UTF-8/Windows-1252). Muestra tabla interactiva con selección de filas y validación en tiempo real de direcciones de correo y campos vacíos.
  - *Aceptación:* Cargar un `.xlsx` y un `.csv` con caracteres españoles (tildes, `ñ`) muestra todas las columnas, permite desmarcar filas concretas y señala filas con email inválido antes de continuar.

- [ ] **REQ-02 — Editor visual de correo enriquecido (WYSIWYG) con campos combinados (`{{Campo}}`) y plantillas reutilizables:**
  - **Editor visual (WYSIWYG):** barra de herramientas clásica de formato para el cuerpo del correo (negrita, cursiva, subrayado, tachado, tamaño y color de fuente, alineación, listas con viñetas/numeradas, enlaces, línea divisoria, limpiar formato y deshacer/rehacer), más conmutador opcional a código HTML o Texto plano.
  - **Inserción visual de campos de Excel/CSV en Asunto y Cuerpo:** desplegable/barra de fichas (*chips*) con todas las columnas del Excel/CSV cargado para insertar parámetros en la posición exacta del cursor con un clic (p. ej. *«Estimado `{{Nombre}}`, tu nota es `{{Nota}}` y en el documento adjunto encontrarás el detalle»*), mostrándolos destacados visualmente para evitar errores tipográficos. Incluye campos opcionales `CC`, `CCO` y `Responder a` (que también admiten variables `{{Campo}}`).
  - **Plantillas y proyectos reutilizables:** guardar, cargar y duplicar plantillas de correo y proyectos completos (`.dbvmail.json` con asunto, cuerpo, formato, mapeo de columnas y reglas de adjuntos — nunca credenciales).
  - *Aceptación:* El usuario formatea un correo con negrita/tamaño/lista desde la barra visual, inserta `{{Nombre}}` y `{{Nota}}` con un clic en asunto y cuerpo, y al previsualizar o enviar para la fila `{Nombre: "Pepito", Nota: "8,7"}` se renderiza *«Estimado Pepito, tu nota es 8,7…»* conservando el formato HTML limpio; guardar y recargar el proyecto restaura exactamente la plantilla sin mutar el Excel origen.

- [ ] **REQ-03 — Adjuntos genéricos y personalizados por destinatario (patrones y rutas):** Soporta simultáneamente:
  1. Múltiples **adjuntos genéricos** (comunes a todo el lote).
  2. Múltiples **adjuntos personalizados** definidos bien por **columna con ruta/nombre completo** (uno o varios separados por `;`) o bien por **patrones con atributos del Excel** sobre una carpeta base (p. ej. si `Ref = dabuva`, las reglas `{{Ref}}.zip` y `{{Ref}}-viaje.pdf` adjuntan ambos archivos).
  - *Aceptación:* Antes de enviar, la app resuelve y verifica en disco todos los adjuntos de cada fila, reportando el tamaño total por correo y marcando claramente los archivos faltantes.

- [ ] **REQ-04 — Generación de documentos base con Typst:** Integración con **Typst** como motor de generación de documentos a partir de plantillas `.typ` alimentadas con los datos de cada fila del Excel/CSV (inyectados vía JSON/`sys.inputs`). Incluye plantillas iniciales (carta, certificado, informe de notas), editor con previsualización rápida del PDF del registro seleccionado y generación en lote con nombre parametrizable (`{{Campo}}.pdf`).
  - *Aceptación:* A partir de una plantilla `.typ` y un Excel de prueba de 5 filas, genera 5 PDFs personalizados válidos en la carpeta de salida y los deja disponibles como adjuntos del lote.

- [ ] **REQ-05 — División de PDF multipágina:** Divide un PDF maestro en archivos individuales (cada $N$ páginas fijas o por rangos indicados en columna) nombrándolos mediante patrón `{{Campo}}.pdf`.
  - *Aceptación:* Un PDF de 6 páginas dividido de 2 en 2 con 3 filas del Excel genera 3 PDFs de 2 páginas correctamente nombrados.

- [ ] **REQ-06 — Cifrado nativo de PDFs (sin PDFCreator):** Cifrado nativo en Rust (AES-256) de PDFs individuales con contraseña común o leída de una columna del Excel/CSV, con permisos configurables (imprimir, copiar, modificar). Nunca sobrescribe destructivamente los PDFs originales (escribe en carpeta de salida separada).
  - *Aceptación:* Un PDF cifrado requiere la contraseña exacta de esa fila al abrirse en un visor estándar y el archivo original permanece intacto.

- [ ] **REQ-07 — Flujo de firma electrónica en 2 fases (compatible con AutoFirma):**
  - *Fase 1:* Genera/divide los PDFs en una carpeta de trabajo y ofrece abrirla directamente en el explorador del SO para firmar en lote con AutoFirma.
  - *Fase 2:* Escanea la carpeta de firmados (o detecta el sufijo configurable, p. ej. `_signed.pdf`), verifica correspondencia 1-a-1 con las filas del Excel y vincula los PDFs firmados al envío (avisando si el usuario solicita cifrar después de firmar).
  - *Aceptación:* El flujo completo Fase 1 → colocación de ficheros `_signed.pdf` → Fase 2 empareja cada destinatario con su documento firmado y señala si falta alguna firma.

### 3.2. Envío Multi-Proveedor, Seguridad y Consola

- [ ] **REQ-08 — Envío masivo multi-proveedor independiente de Office (Google, Microsoft, SMTP, Outlook opcional):**
  - **Google (Gmail API vía OAuth2 PKCE + alternativa SMTP con contraseña de aplicación):** envío directo y creación nativa de borradores en Gmail (`drafts.create`).
  - **Microsoft 365 (Microsoft Graph API vía OAuth2 PKCE):** envío directo, creación nativa de borradores en Outlook y envío diferido, multiplataforma.
  - **SMTP genérico (TLS/STARTTLS):** compatible con cualquier servidor institucional/corporativo, con modo Borradores vía **IMAP `APPEND`** (si se configura IMAP) o exportación local `.eml`.
  - **Outlook clásico (COM, solo Windows, opcional):** canal heredado opcional bajo `cfg(windows)` para cuentas locales de Outlook clásico (envío, borradores y `DeferredDeliveryTime`).
  - Múltiples perfiles de cuenta gestionados con secretos/tokens exclusivamente en el llavero del SO (`keyring`).
  - *Aceptación:* Cada proveedor permite probar conexión antes de enviar, opera con credenciales en `keyring` y ejecuta un envío de prueba o creación de borrador correctamente.

- [ ] **REQ-09 — Control de velocidad (Throttling), modo «Solo Borradores» y envío diferido:**
  - **Throttling configurable:** retraso fijo o rango aleatorio entre envíos (p. ej. 3–7 s), límite por minuto/hora y pausa larga cada $N$ correos (p. ej. 60 s cada 25 correos) para evitar bloqueos antispam (como en `@uma.es`).
  - **Modo «Solo Borradores»:** activable como modo por defecto seguro, con banner/badge visual inequívoco diferenciando *Borradores* de *Envío Real* y modal de confirmación explícita antes de iniciar un envío real.
  - **Envío diferido:** fecha/hora común o columna del Excel (nativo en Graph/Outlook COM, o en cola programada local).
  - **Control de lote:** Pausar, Reanudar, Cancelar y «Reintentar solo fallidos» con backoff ante errores transitorios.
  - *Aceptación:* Al configurar 2 s entre correos y pausa de 5 s cada 3 correos, la consola refleja los intervalos respetados; pulsar Pausar detiene el siguiente envío sin duplicar correos.

- [ ] **REQ-10 — Vista previa por destinatario y validación previa (Preflight):** Visor interactivo registro a registro que muestra el correo resuelto (asunto, `Para`/`CC`/`CCO`, cuerpo HTML sanitizado o texto, lista y peso total de adjuntos) junto a un resumen *preflight* de errores bloqueantes, advertencias (tamaño > 25 MB, adjuntos faltantes) y tiempo estimado total.
  - *Aceptación:* El cuerpo HTML se sanitiza en la vista previa (sin ejecución de scripts) y un adjunto faltante o email inválido aparece listado antes de habilitar el envío.

- [ ] **REQ-11 — Consola de progreso en tiempo real e informe exportable:** Panel de consola en vivo visible durante todo el proceso (generación Typst, cifrado, esperas de throttling, envíos/borradores, errores) con timestamps, filtros por nivel (`INFO`/`OK`/`WARN`/`ERROR`), barra de progreso, contador y tiempo restante estimado (ETA). Exportación del log final a **CSV** y **JSON**.
  - *Aceptación:* Cada paso del backend emite eventos en tiempo real visibles en la consola sin congelar la UI, y el botón de exportar genera un CSV/JSON con el estado exacto de cada destinatario.

### 3.3. IA Nativa, Servidor MCP y Agent Plugin

- [ ] **REQ-12 — Servidor MCP interno y empaquetado Agent Plugin 1.0.0:**
  - Expone un servidor MCP local (accesible por la IA integrada y opcionalmente por clientes externos vía **Streamable HTTP en `127.0.0.1`** y/o modo `stdio` mediante `--mcp`).
  - Herramientas MCP: inspeccionar/cargar lote Excel/CSV, validar destinatarios y adjuntos, listar/leer/editar plantillas de correo y plantillas Typst, compilar vista previa Typst, configurar reglas de adjuntos/cifrado/throttling, previsualizar correos resueltos y leer estado/log de la consola.
  - **Salvaguarda crítica:** ninguna llamada MCP puede disparar un envío masivo real sin confirmación explícita del usuario en la UI (puede preparar todo el lote y, si el usuario lo autoriza, generar borradores o abrir la confirmación de envío).
  - Empaquetado **Agent Plugins 1.0.0** en `agent-plugin/` con `plugin.json`, `mcp.json` (con `${PLUGIN_ROOT}` y `${PLUGIN_DATA}`) y `skills/combinar-correspondencia/SKILL.md`.
  - *Aceptación:* `plugin.json` y `mcp.json` validan contra los esquemas 1.0.0; un cliente MCP puede listar y ejecutar las herramientas de inspección/plantillas y recibe denegación si intenta enviar sin confirmación de UI.

### 3.4. Experiencia de Escritorio Nativa (Ecosistema DBV)

- [ ] **REQ-13 — Acabado nativo multiplataforma (Menús macOS, Selector de colores, i18n, Zoom):**
  - **Menús nativos en macOS:** módulo `#[cfg(target_os = "macos")] mod macos_menu` (`tauri::menu::*` + `sys-locale`) localizado automáticamente al idioma del sistema (Archivo, Edición, Ver, Lote, Ventana, Ayuda) conectado al frontend por eventos.
  - **Selector de temas y colores inmediato:** modo Claro / Oscuro / Sistema + selector de paleta de color de acento con aplicación instantánea vía CSS custom properties y persistencia en `localStorage`.
  - **Utilidades estándar DBV:** barra superior con Asistente IA (`Ctrl+Mayús+I`), Always on Top, selector de tema/color, idioma ES/EN (`src/i18n.js`), Acerca de con versión dinámica, `zoomHotkeysEnabled: true` y modal propio de confirmación al cerrar con cambios sin guardar o lote en curso.
  - *Aceptación:* Cambiar color de acento o tema actualiza toda la interfaz al instante sin recargar; en macOS la barra de menú nativa responde a `Cmd+O`, `Cmd+S`, `Cmd+Q` y acciones de edición.

### 3.4bis. Evolución UX, Robustez Typst/PDF y Ayuda Integrada (`v3.1.0`)

- [ ] **REQ-14 — Comprobación de número de páginas por PDF en Preflight (Paso 4) y generación por lotes (Paso 2):**
  - Usar `lopdf` (`doc.get_pages().len()`) en el backend Rust para contar las páginas de cada PDF generado o adjuntado (Typst, Word `.docx`→PDF o PDFs externos).
  - Calcular la moda (número de páginas más frecuente del lote) y emitir una advertencia específica en Preflight (Paso 4) y en el resumen de generación (Paso 2) para cada destinatario cuyo PDF se desvíe de la moda (p. ej. un nombre o dirección largos que empujan la firma a una segunda página).
  - *Aceptación:* En un lote donde 4 PDFs tienen 1 página y 1 PDF tiene 2 páginas, Preflight reporta el recuento de páginas por destinatario y destaca una advertencia clara para el PDF de 2 páginas.

- [ ] **REQ-15 — Plantillas Typst modulares (`style.typ`) con inyección silenciosa del preámbulo y modo estricto (`panic()`):**
  - **Solución híbrida para `row` / `campo(k)`:** en el editor interno de la app (Modo Visual y Modo Typst rápido), el preámbulo de lectura de JSON se oculta al usuario y el backend Rust lo inyecta silenciosamente al compilar; en modo lote (`"data" in sys.inputs`), `#campo(k)` invoca `panic("Missing column in data: " + k)` si la columna `k` no existe en los datos, evitando silenciosamente PDFs con `[Nombre]`.
  - **Plantillas externas modulares:** si el usuario carga un `.typ` externo (p. ej. un diploma con `#import "style.typ": *` y `#image("logo.png")`), la UI deja claro que se resuelven automáticamente los estilos e imágenes de esa carpeta (`--root`); si el `.typ` ya define `sys.inputs` o importa `campo`, Rust respeta el código del usuario sin duplicar definiciones. Se incluye un ejemplo modular (`diploma.typ` + `style.typ` + `dbv.typ`) compatible con edición externa (Tinymist/VS Code) y compilación estricta en la app.
  - *Aceptación:* Compilar una plantilla con `#campo("ColumnaInexistente")` desde la app falla con un error claro indicando la columna faltante; compilar un `.typ` externo que hace `#import "style.typ": *` y no declara `sys.inputs` funciona correctamente con el preámbulo inyectado.

- [ ] **REQ-16 — Paso 2: Herramientas PDF en 3 pestañas guiadas, prueba con fila #1 y feedback inmediato:**
  - Reorganizar *Herramientas PDF opcionales* en 3 pestañas independientes (*Dividir PDF multipágina* · *Cifrar AES-256* · *Firma en 2 fases AutoFirma*), cada una con mini-guía de 1–2 líneas, etiquetas visibles en todos los campos, selectores `Carpeta…` también en Cifrado y herencia automática de la carpeta de salida recién utilizada por el generador.
  - Añadir botón **«Probar con fila #1»** (en Typst y Word) que compila y abre solo el primer PDF para validar diseño antes de generar todo el lote.
  - Mostrar feedback visual inmediato al pulsar generar/dividir/cifrar (botón ocupado `Generando…` + barra/resumen inline con contadores, avisos de páginas y botón «Abrir carpeta») y evitar duplicar reglas de adjuntos en el Paso 3 al regenerar un lote o re-escanear firmados.
  - *Aceptación:* Cada pestaña muestra etiquetas claras y botones de carpeta; pulsar «Probar con fila #1» genera solo el primer PDF; regenerar un lote dos veces con el mismo patrón y carpeta no duplica la regla de adjunto.

- [ ] **REQ-17 — Paso 3: Separación visual de adjuntos activos vs. añadir nuevo y prevención de olvidos:**
  - Dividir el bloque de adjuntos en dos zonas diferenciadas: arriba **«Adjuntos activos en este correo (N)»** (con estado vacío explícito, badge de tipo Común/Patrón/Columna, vista previa resuelta de fila #1 y botón `✕`) y abajo **«Añadir adjuntos»** (con pestañas/bloques separados para Archivo común, Patrón `{{Campo}}` y Columna Excel).
  - Si el usuario escribe un patrón o carpeta en el formulario sin pulsar `+ Añadir patrón`, mostrar un aviso inline y advertir si intenta pasar al Paso 4 sin haberlo añadido.
  - *Aceptación:* Con un patrón escrito sin confirmar, el aviso inline es visible y avanzar al Paso 4 alerta al usuario antes de perder el patrón.

- [ ] **REQ-18 — Reorganización de menús, Modal de Cuentas de Correo y Paso 5 simplificado:**
  - **Menú `Herramientas`:** retirar los 5 pasos del flujo y alojar herramientas reales (Dividir PDF multipágina, Cifrar PDFs AES-256, Firma en 2 fases AutoFirma, Servidor MCP HTTP activar/detener, Mostrar/ocultar consola), reflejado automáticamente en la barra nativa de macOS (`nativeMenu.js`).
  - **Modal dedicado de Cuentas de Correo (`Preferencias → Cuentas de correo…`):** accesible desde cualquier paso sin cambiar de pantalla.
  - **Paso 5 (*Envío*) simplificado:** selector desplegable de cuenta guardada + `Probar` + `⚙ Configurar cuentas…` (que abre el modal de Preferencias); controles progresivos según estado del lote (antes / durante / al terminar), tiempo estimado del lote, micro-explicaciones de *Solo Borradores* y *Envío diferido* (indicando disponibilidad según proveedor), y retirada del Servidor MCP del Paso 5.
  - *Aceptación:* Abrir `Preferencias → Cuentas de correo…` desde el Paso 2 abre el modal sin salir del Paso 2; en el Paso 5 antes de enviar no aparecen controles de pausa/reintento vacíos y el menú `Herramientas` no lista los 5 pasos del stepper.

- [ ] **REQ-19 — Gestión global de proyectos e historial de 5 proyectos recientes en Paso 1:**
  - Centralizar `Abrir proyecto…` y `Guardar proyecto…` en el menú `Archivo` y en el Paso 1 (retirándolos de la barra del Paso 3).
  - Mantener en `localStorage` un historial de hasta **5 proyectos recientes** mostrados en el Paso 1 con clic directo para reanudar y botón `✕` para eliminar del historial.
  - *Aceptación:* Abrir o guardar un proyecto lo coloca primero en la lista de recientes (máximo 5, sin duplicados) y pulsar `✕` lo elimina del historial sin borrar el archivo en disco.

- [ ] **REQ-20 — Ayuda integrada por pestañas y enlaces contextuales `?`:**
  - Botón `?` en la barra superior y entrada en el menú `Ayuda` que abren un modal de **Ayuda integrada** (ES/EN) con pestañas: *Paso 1: Datos*, *Paso 2: Documentos*, *Herramientas PDF*, *Paso 3: Correo y Adjuntos*, *Paso 4: Vista previa y Preflight*, *Paso 5: Envío y Cuentas*, y *Guía Typst (`style.typ` y diplomas)*.
  - Botones contextuales `?` en puntos clave de la UI (Herramientas PDF, Typst modular, Adjuntos por patrón, Opciones de envío) que abren el modal directamente en la pestaña correspondiente.
  - *Aceptación:* Pulsar el botón `?` junto a Herramientas PDF abre el modal de ayuda directamente en la pestaña *Herramientas PDF*, y cambiar el idioma ES/EN actualiza el contenido de la ayuda.

---

### 3.5. Requisitos del Subsistema de IA de Escritorio (`Desktop AI Assistant: Yes`)

*Adoptado de `dbv-specs-ops/docs/templates/AI_SPECIFICATIONS.template.md` y compartido con `dbv-tauri-starter` (`scripts/sync-ai.mjs`).*

#### Requisitos No Funcionales (RNF-IA)

- [ ] **RNF-IA.1 — Cero Huella y Activación Opcional:** El subsistema de IA es 100% opcional. Sin ninguna IA configurada, la aplicación arranca y opera igual que sin IA; los módulos de `src/ai/` y su CSS se cargan de forma perezosa (*lazy loading*) solo al abrir la IA.
- [ ] **RNF-IA.2 — Privacidad por Diseño:** Ningún dato del lote (correos, notas, adjuntos) sale del equipo sin consentimiento explícito. Los modelos locales (Ollama, LM Studio, llama.cpp) se comunican estrictamente con `127.0.0.1`/`localhost`. Al usar proveedores en la nube por primera vez, se pide confirmación clara indicando qué contexto se enviará (evitando enviar datos personales masivos del Excel salvo esquema/muestra anónima o autorización expresa).
- [ ] **RNF-IA.3 — Confinamiento en el Espacio de Trabajo:** Las herramientas de lectura, búsqueda y propuestas de cambios están confinadas a la carpeta del proyecto abierto (sin `..`, rutas absolutas ni enlaces simbólicos que escapen).
- [ ] **RNF-IA.4 — Custodia de Credenciales Segura:** Claves API almacenadas exclusivamente en el llavero nativo del SO (`keyring`: Windows Credential Manager, macOS Keychain, Linux Secret Service); nunca en texto plano ni `localStorage`.

#### Requisitos Funcionales (RF-IA)

- [ ] **RF-IA-01 — Conectar una IA (Asistente de Conexión):** Autodetección de servidores locales (Ollama `:11434`, LM Studio `:1234`) y CLIs en `PATH` (`claude`, `gemini`, `codex`, `copilot`, `node`); soporte para proveedores cloud con API key (OpenAI, Anthropic, Gemini, OpenRouter, compatibles OpenAI); botón «Probar conexión» y explicación clara de suscripción vs. API key.
- [ ] **RF-IA-02 — Agentes con Suscripción mediante ACP (Agent Client Protocol):** Conexión por `stdin`/`stdout` JSON-RPC con agentes CLI oficiales autenticados, gestión interactiva de permisos por acción y punto de restauración automático (`Snapshot` / «Deshacer»).
- [ ] **RF-IA-03 — Panel Lateral de Conversación:** Panel colapsable accesible desde la barra superior y `Ctrl+Mayús+I` / `Cmd+Shift+I`, indicador visual de destino (verde local / ámbar nube), selector de contexto con fichas removibles (plantilla correo, plantilla `.typ`, esquema del Excel, consola de errores) y streaming SSE con Markdown seguro.
- [ ] **RF-IA-04 — Revisión Visual y Comprobación en Memoria de Cambios:** Propuestas atómicas con diff visual (`propose_changes`) para editar plantillas de correo HTML/Texto y plantillas `.typ`, con validación previa en memoria (p. ej. sintaxis Typst y verificación de `{{Campos}}` contra las columnas del Excel) antes de aplicar.

---

### 3.6. Requisitos No Funcionales Generales (RNF)

- [ ] **RNF-01 — Multiplataforma real:** Binarios nativos para Windows (NSIS), macOS (`.dmg`/`.app`) y Linux (`.deb`/`.AppImage`) generados mediante GitHub Actions sin dependencias obligatorias de Microsoft Office ni PDFCreator.
- [ ] **RNF-02 — Seguridad y robustez:** Validación estricta en fronteras, sanitización HTML en vistas previas, prohibido `.unwrap()`/`.expect()` en comandos IPC de Rust, y cero secretos en ficheros de proyecto o logs.
- [ ] **RNF-03 — Responsividad durante lotes grandes:** Lectura de Excel, compilación Typst, cifrado PDF y envíos corren en tareas asíncronas en Rust sin bloquear el hilo de UI.
- [ ] **RNF-04 — Tolerancia a fallos parciales:** Un fallo en un destinatario se registra en la consola y en el informe, continuando el resto del lote de forma controlada.

---

## 🏗️ 4. Propuesta de Solución Técnica (Resumen)

- **Enfoque:** Rust + Tauri v2 + Vanilla JS/HTML/CSS (sin bundler, IIFE + `withGlobalTauri: true`), extendiendo la base de `dbv-tauri-starter` y manteniendo sincronizados los ficheros canónicos de IA (`scripts/sync-ai.mjs`).
- **Motor documental:** Typst (CLI embebido o biblioteca `typst` / detección de binario local según análisis en `/plan`) + `calamine` (Excel) + `csv` + librería PDF nativa en Rust (`lopdf` / cifrado AES-256).
- **Motor de correo:** `lettre` (SMTP/TLS), `async-imap` (opcional para borradores IMAP), clientes REST OAuth2 PKCE en Rust (`reqwest` + `keyring`) para **Gmail API** y **Microsoft Graph API**, y módulo opcional `#[cfg(windows)]` para Outlook COM.
- **MCP y Agent Plugin:** Servidor MCP en Rust (JSON-RPC 2.0 sobre Streamable HTTP local y/o `stdio`) + carpeta `agent-plugin/` bajo estándar Agent Plugins 1.0.0.
- **Diseño:** Sistema de diseño definido en `dbv-specs-ops/docs/DESIGN.md` (copiado a `DESIGN.md` en la raíz) preparado para auditoría y pulido con **Impeccable**.

### 4.1. Agent Readiness Checklist (Proyectos Web)
No aplica (`Agent Readiness (Web): Not Applicable` en `project.config.md`), sustituido por el empaquetado local **Agent Plugin 1.0.0** (`REQ-12`).

---

## 🚫 5. Fuera de Alcance (Out of Scope)

- **Firma criptográfica PKCS#11/DNIe integrada directamente en la app:** la firma cualificada se delega en **AutoFirma** mediante el flujo dedicado de 2 fases (`REQ-07`) para no reimplementar almacenes de certificados y políticas XAdES/PAdES complejas.
- **Editor visual WYSIWYG completo de Word (`.docx`):** el motor documental base es **Typst** (`REQ-04`); los `.docx` existentes pueden adjuntarse tal cual o exportarse previamente a PDF.
- **Envío en segundo plano con la aplicación cerrada (demonio/servicio del SO):** el envío diferido local requiere la app abierta; para envío diferido con la app cerrada se usa el diferido nativo del proveedor (Microsoft Graph / Outlook).
- **Campañas de marketing masivo con tracking de aperturas/píxeles:** la app está orientada a correspondencia institucional, docente y profesional legítima, no a email marketing masivo con píxeles espía.

---

## ⚠️ 6. Riesgos y Mitigación

- **Riesgo:** Bloqueo por límites de tasa (*rate limiting*) o filtros antispam institucionales (p. ej. `@uma.es`, Gmail 500/día, Microsoft 365 30/min).
  - **Mitigación:** Throttling configurable por defecto con presets seguros (ej. «Institucional seguro: 4 s + pausa 60 s cada 25 correos»), backoff exponencial en errores 429/4xx temporales y opción de reintentar fallidos (`REQ-09`).
- **Riesgo:** Incompatibilidad al cifrar un PDF ya firmado electrónicamente (añadir cifrado tras la firma puede invalidar la firma PAdES).
  - **Mitigación:** Advertencia explícita en la UI en Fase 2 cuando se combinen firma AutoFirma y cifrado PDF, documentando el orden válido y protegiendo los originales (`REQ-06`, `REQ-07`).
- **Riesgo:** Exposición accidental de datos personales (PII) del Excel a modelos de IA en la nube.
  - **Mitigación:** Por defecto, el contexto enviado a la IA incluye solo los nombres de columnas y 1–2 filas ficticias o anonimizadas, salvo que el usuario incluya datos reales explícitamente (`RNF-IA.2`).
- **Riesgo:** Complejidad de configuración OAuth2 para usuarios finales en Google/Microsoft.
  - **Mitigación:** Flujo OAuth2 PKCE con bucle local (`127.0.0.1`) en un clic + alternativa directa SMTP con contraseña de aplicación documentada paso a paso (`REQ-08`).

---

## 🧪 7. Criterios de Evaluación y Evals

- **Tests unitarios e integración en Rust (`cargo test`):** cobertura trazable (`@spec REQ-XX`) de parseo Excel/CSV, resolución de plantillas `{{Campo}}`, resolución de patrones de adjuntos (`{{Ref}}.zip`, `{{Ref}}-viaje.pdf`), división/cifrado PDF, compilación Typst, lógica de throttling/reintentos, herramientas MCP y salvaguarda de no-envío sin confirmación.
- **Tests de frontend (Vitest):** sanitización HTML de vistas previas, máquina de estados del wizard, selector de temas/colores, i18n ES/EN y validación de formularios.
- **Validación de Agent Plugin:** comprobación de esquemas `plugin.json` y `mcp.json` (1.0.0) sin rutas absolutas.
- **Auditoría visual (Impeccable):** `/impeccable critique` para verificar contraste WCAG AA en todos los temas/paletas, targets interactivos y claridad de estados *Borradores* vs *Envío Real*.
