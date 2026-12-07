// =============================================================================
// DBV Combinar Correspondencia — Manual de Usuario (Español)
// Copyright (c) 2026 David Bueno Vallejo · Licencia MIT
// Compilar desde la raíz del repositorio con:
//   typst compile --root docs docs/manual/manual-es.typ docs/manual/manual-es.pdf
// =============================================================================

#import "common.typ": *

#show: manual-doc.with(
  lang: "es",
  title: "DBV Combinar Correspondencia",
  subtitle: "Guía práctica de combinación de correspondencia, plantillas Word y Typst, cifrado PDF AES-256, AutoFirma y envío seguro multi-proveedor",
  version: "v3.1.0",
  badge-label: "Manual de Usuario",
  date-text: "Diciembre 2026",
)

= Introducción y filosofía

*DBV Combinar Correspondencia* es una aplicación de escritorio nativa (construida con *Rust + Tauri v2* para Windows, macOS y Linux) diseñada para transformar hojas de cálculo Excel o CSV en correos electrónicos personalizados, documentos Word (`.docx`) o PDFs tipográficos (Typst), con cifrado AES-256 opcional y soporte para firma electrónica por lotes con AutoFirma.

#callout(kind: "note", title: "Origen del proyecto")[
  Esta versión *v3.0* es la evolución nativa y multiplataforma del proyecto original #link("https://github.com/davidbuenov/combinarcorrespondencia")[davidbuenov/CombinarCorrespondencia] (creado originalmente sobre macros VBA de Microsoft Word para generar PDFs con nombre personalizado, firmarlos y enviarlos por correo). Ahora todo funciona de forma independiente en Windows, macOS y Linux, sin depender de macros ni de tener Office instalado.
]

== Lista completa de funcionalidades

#info-table(
  columns: (auto, 1fr),
  headers: ("Área", "Capacidades incluidas en v3.1"),
  rows: (
    ([*Datos y Proyectos*], [Lectura nativa de `.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv` y `.tsv` (UTF-8 / Windows-1252, separador automático), selector de hoja y columna Email, validación por fila, búsqueda, checkbox maestro filtrado e historial de los *5 proyectos recientes*.]),
    ([*Documentos y Vista previa*], [Tres modos en el Paso 2 (saltable en 1 clic): *Modo Visual* sin código, *Plantilla Word (`.docx`)* + exportación PDF opcional, y *Typst (`.typ`)* modular (`style.typ`, preámbulo estricto automático y botón *«Editar en DBV Typst Editor»*). Incluye *vista previa SVG en vivo* con navegación `◀ #1/N ▶`, zoom local, *ventana nativa desacoplable (`⧉`)* y botón *«Probar fila #1»*.]),
    ([*Herramientas PDF*], [Organizadas en *3 pestañas guiadas*: División de PDFs multipágina, Cifrado nativo *AES-256* (clave común o columna del Excel, sin sobrescribir originales) y *AutoFirma* en 2 fases con protección `/Sig`. Validación multiplataforma en vivo de nombres de fichero.]),
    ([*Correo y «ABC»*], [Editor visual WYSIWYG (con `DOMPurify`), píldoras clicables `{{Campo}}`, *bloques condicionales* `if ({{Nota}} >= 5) { ... } else { ... }`, botón *««ABC» Vista previa de resultados»* (estilo Word) y proyectos portables `.dbvmail.json`.]),
    ([*Adjuntos dinámicos*], [Zona separada de *Adjuntos activos* vs. *Añadir nuevo* (comunes, por columna o patrón como `{{Ref}}.pdf`), aviso anti-olvido, vista previa de fila #1, apertura en 1 clic desde Paso 4 y protección *path traversal*.]),
    ([*Vista previa y Preflight*], [Previsualización correo a correo tipo cliente real, 6 KPIs (incluyendo *control automático de número de páginas por PDF*), duración estimada, filtro *Solo con incidencias* y botón *Actualizar*.]),
    ([*Proveedores y Cuentas*], [Modal editable *Preferencias → Cuentas de correo…*: *Microsoft 365* (OAuth2 PKCE + borradores nativos), *Gmail* (Contraseña de aplicación en 3 pasos), *Outlook instalado (Windows)* y cualquier *SMTP* + `.eml`. Modo *Solo Borradores* por defecto, throttling anti-spam, controles progresivos e informe CSV/JSON.]),
    ([*Ayuda, IA y MCP*], [*Ayuda integrada bilingüe (`?` / `F1`)* por pasos y herramientas, 11 temas WCAG 2.1, interfaz bilingüe ES/EN, asistente de IA opcional y servidor MCP interno (*Agent Plugin 1.0.0*, en el menú *Herramientas*) con barrera anti-envío autónomo.]),
  ),
)

#callout(kind: "tip", title: "Privacidad y seguridad por diseño")[
  - *100 % local:* tus hojas Excel, plantillas y documentos nunca se suben a servidores externos.
  - *Modo seguro «Solo Borradores» activado por defecto:* ningún correo real sale hasta que cambias explícitamente a «Envío Real» y confirmas el diálogo de seguridad.
  - *Credenciales protegidas:* todas las contraseñas SMTP, contraseñas de aplicación y tokens OAuth2 se guardan exclusivamente en el llavero cifrado del sistema operativo (`keyring`).
]

== Ejemplo listo para practicar (`ejemplos/curso-demo/`)

El repositorio incluye una carpeta `ejemplos/curso-demo/` con *10 estudiantes ficticios* de un examen parcial de Bases de Datos (`alumnos-demo.csv`), adjuntos PDF generados, una plantilla Typst (`plantilla-certificado.typ`), una plantilla Word (`plantilla-certificado.docx`) y un proyecto listo (`campana-examenes.dbvmail.json`), además de un diploma Typst modular (`ejemplos/diploma-modular/` con `diploma.typ`, `style.typ` y `dbv.typ`).

Todas las direcciones válidas del ejemplo usan buzones desechables de *YOPmail* (`dbv-demo-lucia@yopmail.com`, `dbv-demo-mateo@yopmail.com`, etc.), de modo que puedes probar el flujo completo —incluyendo envíos reales— y verificar el correo recibido en #link("https://yopmail.com/es/")[yopmail.com/es] sin molestar a nadie.

= Paso 1: Fuente de datos (Excel / CSV)

En el *Paso 1* cargas la tabla con tus destinatarios y decides exactamente a qué filas deseas enviar.

- *Formatos admitidos:* `.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv` y `.tsv` (detección automática de separador `;`, `,` o tabulador y codificación UTF-8 / Windows-1252).
- *Selector de hoja y columna Email:* la aplicación detecta automáticamente la columna de correo electrónico y valida cada dirección fila por fila.
- *Búsqueda y selección filtrada:* escribe cualquier término en el buscador (por ejemplo `Grupo A` o `error`). El *checkbox maestro* de la cabecera de la tabla marca o desmarca *únicamente las filas visibles en el filtro actual*, sin alterar el resto del lote.
- *5 proyectos recientes:* el Paso 1 muestra tus últimos 5 proyectos `.dbvmail.json` para retomarlos en un clic o quitarlos del historial con `✕`. Desde el menú *Archivo* puedes abrir, guardar, *Cerrar proyecto* (`Ctrl+Mayús+W`) o *Salir*.

#shot("01-paso1-datos.png", caption: [Paso 1 — Carga de Excel/CSV, validación automática de correos y checkbox maestro filtrado.])

= Paso 2: Documentos personalizados (opcional)

Si ya tienes tus archivos preparados (o solo vas a enviar correos sin documentos generados), pulsa *«Saltar al Paso 3»* en el banner superior.

Cuando necesites generar un documento por fila, dispones de *tres modos*:

#info-table(
  columns: (auto, 1fr),
  headers: ("Modo", "Cuándo usarlo"),
  rows: (
    ([*Modo Visual (sencillo)*], [Genera informes, certificados o cartas en PDF sin escribir código, insertando columnas de tu Excel con botones clicables.]),
    ([*Plantilla Word (`.docx`)*], [Ideal para diplomas y actas ya maquetadas en Word. Sustituye `{{Campo}}` conservando el 100 % de fuentes, bordes e imágenes, con exportación opcional a PDF vía LibreOffice o Word.]),
    ([*Modo Avanzado (Typst `.typ`)*], [Para documentos de alta tipografía y diplomas modulares (`style.typ` + imágenes). El preámbulo `row`/`campo(k)` se inyecta silenciosamente en modo estricto (`panic()` si falta una columna en Excel). Incluye vista previa SVG en vivo con navegación `◀ #1/N ▶`, ventana nativa desacoplada (`⧉`) y botón *«✎ Editar en DBV Typst Editor»* con recarga automática.]),
  ),
)

== Herramientas PDF opcionales (3 pestañas guiadas)

Las tres herramientas se organizan en pestañas independientes (también accesibles desde el menú *Herramientas*) con botones `Carpeta…`, desplegable `+ Campo Excel…` y validación multiplataforma de nombres de archivo:

- *Dividir PDF multipágina:* separa un PDF único (p. ej. actas o exámenes escaneados) en un PDF por destinatario asignando el nombre desde un patrón como `{{Ref}}.pdf`.
- *Cifrado AES-256:* protege cada PDF con una contraseña común o con una columna distinta por fila (como `{{ClavePDF}}`), sin sobrescribir jamás los originales.
- *AutoFirma en 2 fases:* genera los PDFs sin firmar en Fase 1, fírmalos por lotes en AutoFirma y vincula los `*_signed.pdf` en Fase 2. Si un PDF ya contiene una firma PAdES (`/Sig`), el cifrado posterior se bloquea para no invalidar la firma digital.

#shot("02-paso2-documentos.png", caption: [Paso 2 — Generador de documentos en Modo Visual, Plantilla Word (.docx) o Typst (.typ).])

#shot("03-paso2-pdf-tools.png", caption: [Paso 2 — Herramientas PDF opcionales: división multipágina, cifrado AES-256 y AutoFirma en 2 fases.])

= Paso 3: Editor de correo, bloques condicionales y adjuntos

El *Paso 3* combina un editor visual WYSIWYG (con barra clásica de negrita, cursiva, colores, listas y alineación), soporte para código HTML o texto plano, y gestión completa de adjuntos.

== Campos combinados `{{Campo}}` y bloques condicionales `if / else`

Pulsa cualquier columna de tu Excel para insertarla como píldora en el asunto o en el cuerpo. Además, puedes personalizar párrafos enteros según los datos de cada fila usando el botón *«⚡ Si… (if)»* o escribiendo:

```text
if ({{Nota}} >= 5) {
  ¡Enhorabuena {{Nombre}} por haber aprobado!
} else {
  Ánimo {{Nombre}}, todavía puedes sacar bien el curso.
}
```

- *Comparadores disponibles:* `>=`, `<=`, `>`, `<`, `==` (o `=`), `!=` (o `<>`) y `contiene` / `contains`.
- *Números y textos:* reconoce tanto punto decimal (`4.75`) como coma española (`7,5`), y permite comparar dos columnas entre sí (por ejemplo `if ({{Nota}} >= {{Minimo}})`). El bloque `else { ... }` es opcional.

== Adjuntos comunes y por destinatario

- *Adjuntos comunes:* ficheros que reciben todos los destinatarios (p. ej. `solucion-y-rubrica.pdf`).
- *Adjuntos por columna o patrón:* indica una carpeta base y un patrón como `{{Ref}}.pdf` o `{{Ref}}-viaje.zip`. La aplicación muestra al instante el nombre resuelto de la fila #1 y bloquea cualquier intento de salida de carpeta (*path traversal*).

#shot("04-paso3-correo.png", caption: [Paso 3 — Editor visual WYSIWYG con píldoras clicables y bloque condicional `if / else`.])

#shot("05-paso3-adjuntos.png", caption: [Paso 3 — Combinación de adjuntos genéricos y reglas por patrón (`{{Ref}}.pdf`).])

= Paso 4: Vista previa y Preflight

Antes de tocar la bandeja de salida, el *Paso 4* resuelve cada correo exactamente como lo verá el destinatario (con HTML sanitizado por `DOMPurify`) y presenta 5 indicadores clave:

- *Seleccionados*, *Listos*, *Emails inválidos*, *Adjuntos faltantes* y *Duración estimada* del lote.
- *Solo con incidencias (`N`):* filtra la vista previa para revisar únicamente las filas que tengan un correo inválido o algún adjunto ausente en disco.
- *Botón «🔄 Actualizar»:* si corriges un nombre de fichero o un acento en disco, pulsa *Actualizar* para volver a comprobar el Preflight al instante sin perder tu posición.

#shot("06-paso4-preview.png", caption: [Paso 4 — Indicadores de Preflight y correo resuelto con el bloque condicional aplicado.])

#shot("08-paso4-incidencias.png", caption: [Paso 4 — Filtro «Solo con incidencias» mostrando el adjunto faltante detectado antes del envío.])

= Paso 5: Cuentas de correo y envío seguro

En *Preferencias → Cuentas de correo…* (o desde el Paso 5) configuras tu cuenta una sola vez:

#info-table(
  columns: (auto, 1fr),
  headers: ("Proveedor", "Cómo funciona"),
  rows: (
    ([*Microsoft 365 / Outlook*], [Inicio de sesión oficial en el navegador (OAuth2 PKCE) sobre Microsoft Graph. Soporta *Borradores nativos* en tu buzón y envío diferido.]),
    ([*Google / Gmail*], [Asistente guiado en 3 pasos para crear una *Contraseña de aplicación de 16 letras* sobre `smtp.gmail.com:587` (STARTTLS), sin configurar Google Cloud.]),
    ([*Outlook instalado (Windows)*], [Detecta automáticamente las cuentas ya abiertas en tu Outlook clásico y envía desde la dirección exacta elegida (`SendUsingAccount`).]),
    ([*Otro servidor SMTP*], [Compatible con cualquier servidor universitario o corporativo con STARTTLS/TLS y exportación de borradores `.eml`.]),
  ),
)

== Control anti-spam, pausa e informe final

El perfil por defecto (*Seguro institucional*) espera entre 3 y 5 segundos entre mensajes y hace una pausa de 45 segundos cada 25 correos. Durante la ejecución puedes *Pausar*, *Reanudar*, *Cancelar*, *Reintentar solo fallidos* y exportar el informe completo en *CSV* o *JSON*.

#shot("09-paso5-borradores.png", caption: [Paso 5 — Modo seguro «Solo Borradores», opciones de throttling, envío diferido y servidor MCP.])

#shot("10-paso5-envio-vivo.png", caption: [Paso 5 — Ejecución en vivo con control de velocidad anti-bloqueo y consola de actividad en tiempo real.])

= Temas WCAG, Asistente de IA opcional y Servidor MCP

- *11 temas y accesibilidad:* desde *Preferencias → Temas y colores…* puedes elegir entre 11 paletas (Claro, Oscuro, Alto Contraste, etc.) con comprobador de contraste WCAG 2.1, y fijar 3 botones rápidos en la cabecera.
- *Asistente de IA opcional (`✨`):* funciona con modelos locales (Ollama, LM Studio), claves API propias o agentes CLI (Claude Code, Gemini CLI, Codex, Antigravity). Consulta `docs/IA.md` para todos los detalles.
- *Servidor MCP interno (`127.0.0.1` / `--mcp`):* empaquetado como *Agent Plugin 1.0.0* en `agent-plugin/`. Incluye una *barrera dura de seguridad* que impide que cualquier herramienta MCP o agente dispare envíos reales sin intervención humana.

#callout(kind: "note", title: "Dónde encontrar más ayuda y actualizaciones")[
  - *Web oficial y descargas:* #link("https://davidbuenov.github.io/dbv-combinar-correspondencia/")[davidbuenov.github.io/dbv-combinar-correspondencia]
  - *Código fuente e incidencias:* #link("https://github.com/davidbuenov/dbv-combinar-correspondencia")[github.com/davidbuenov/dbv-combinar-correspondencia]
  - *Política de privacidad:* #link("https://davidbuenov.github.io/dbv-combinar-correspondencia/privacidad.html")[privacidad.html]
]
