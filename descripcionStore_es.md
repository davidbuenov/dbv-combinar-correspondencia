# Ficha de Microsoft Store — Español (España)

> Cada campo de Partner Center («Descripción de Store») está en su propio bloque: pulsa **Copiar** en el bloque y pégalo en su casilla. Las características y las palabras clave van una por bloque porque en el formulario cada una es una casilla.

---

## Descripción *

```text
DBV Combinar Correspondencia es una aplicación de escritorio nativa, rápida y privada para combinar hojas de cálculo Excel o CSV en correos electrónicos personalizados, diplomas Word (.docx), PDFs tipográficos con Typst, archivos cifrados en AES-256 y lotes preparados para firma digital con AutoFirma — sin suscripciones, sin publicidad y sin telemetría.

Diseñada para docentes, universidades, administraciones públicas, centros educativos y empresas que necesitan enviar comunicaciones personalizadas con total seguridad. Todo el procesamiento ocurre 100 % en tu ordenador: tus listados Excel/CSV, plantillas y documentos nunca se suben a servidores externos.

La aplicación te guía paso a paso en un flujo claro de 5 pasos (Datos → Documentos → Correo → Vista previa → Envío) y arranca siempre en modo seguro «Solo Borradores» para que puedas revisar todo antes de enviar un solo correo real.

Características principales:
• Lectura nativa de Excel (.xlsx, .xls, .xlsm, .ods) y CSV/TSV (UTF-8 y Windows-1252, separador automático), sin necesitar Excel instalado
• Buscador en vivo y checkbox maestro en la tabla que selecciona o deselecciona únicamente las filas visibles tras filtrar
• Bloques condicionales inteligentes en correos y plantillas: if ({{Nota}} >= 5) { Enhorabuena {{Nombre}} } else { Ánimo {{Nombre}} }, con soporte para decimales con coma o punto y comparadores >=, <=, >, <, ==, != y contiene
• Editor visual WYSIWYG con barra clásica de formato, píldoras clicables {{Campo}} y sanitización automática con DOMPurify
• Generador opcional de documentos por destinatario en 3 modos: Modo Visual sin código, Plantillas Word (.docx) conservando el 100 % del formato + exportación PDF opcional, y Modo Avanzado Typst (.typ)
• División de PDFs multipágina por destinatario y cifrado nativo PDF AES-256 (contraseña común o columna distinta por fila, sin sobrescribir originales)
• Flujo en 2 fases para firma por lotes con AutoFirma, con protección automática frente a firmas digitales /Sig
• Adjuntos comunes y adjuntos personalizados por columna o patrón (como {{Ref}}.pdf o {{DNI}}-viaje.zip) verificados en disco antes de enviar
• Vista previa tipo cliente de correo real, 5 indicadores de Preflight, filtro «Solo con incidencias» (correos inválidos o adjuntos faltantes) y botón «Actualizar»
• Conexión segura con Microsoft 365 / Outlook.com (OAuth2 PKCE con borradores nativos y envío diferido), Gmail (asistente guiado de Contraseña de aplicación), Outlook clásico instalado en Windows y cualquier servidor SMTP
• Control de velocidad anti-spam configurable (perfil Seguro institucional 3–5 s con pausas por bloque), pausa/reanudación/cancelación en vivo, reintento solo de fallidos e informe final en CSV y JSON
• Credenciales y tokens custodiados exclusivamente en el Administrador de credenciales cifrado de Windows
• Proyectos portables .dbvmail.json para guardar y reutilizar campañas completas (sin contraseñas)
• 11 temas visuales con comprobador de contraste WCAG 2.1 e interfaz 100 % bilingüe (Español e Inglés)
• Asistente de IA opcional (modelos locales con Ollama/LM Studio, claves API o agentes CLI) y servidor MCP local con barrera dura que impide envíos reales autónomos
• Código abierto bajo licencia MIT
```

---

## Novedades de esta versión

```text
v3.0.0 — Lanzamiento inicial nativo y multiplataforma:
• Nuevo flujo guiado en 5 pasos (Datos, Documentos, Correo, Vista previa y Envío) construido en Rust + Tauri v2.
• Bloques condicionales if / else en correos y plantillas con botón rápido «⚡ Si… (if)».
• Soporte para plantillas Word (.docx) conservando el 100 % del diseño, Typst (.typ), división PDF, cifrado nativo AES-256 y AutoFirma en 2 fases.
• Conexión directa con Microsoft 365 (OAuth2 PKCE), Gmail (Contraseña de aplicación), Outlook instalado en Windows y SMTP.
• Interfaz 100 % bilingüe (Español / Inglés), 11 temas WCAG, asistente de IA opcional y ejemplo de prueba incluido.
```

---

## Características del producto (hasta 20)

**1.**
```text
Lectura nativa de Excel (.xlsx, .xls, .ods) y CSV sin Office
```

**2.**
```text
Editor visual WYSIWYG con píldoras {{Campo}} en un clic
```

**3.**
```text
Bloques condicionales if / else por nota, grupo o cualquier campo
```

**4.**
```text
Plantillas Word (.docx) conservando el 100 % de fuentes e imágenes
```

**5.**
```text
Generador de PDFs tipográficos con Typst y Modo Visual sin código
```

**6.**
```text
División de PDFs multipágina por destinatario
```

**7.**
```text
Cifrado nativo PDF AES-256 con clave común o por columna Excel
```

**8.**
```text
Flujo AutoFirma en 2 fases con protección de firmas digitales /Sig
```

**9.**
```text
Adjuntos comunes y personalizados por patrón (ej. {{Ref}}.pdf)
```

**10.**
```text
Vista previa correo a correo y Preflight con filtro de incidencias
```

**11.**
```text
Microsoft 365 / Outlook.com con OAuth2 PKCE y borradores nativos
```

**12.**
```text
Gmail con guía de Contraseña de aplicación y cualquier SMTP
```

**13.**
```text
Detección automática de cuentas en Outlook clásico de Windows
```

**14.**
```text
Modo seguro «Solo Borradores» activado por defecto
```

**15.**
```text
Control de velocidad anti-spam, pausa, reintento e informe CSV/JSON
```

**16.**
```text
Credenciales guardadas solo en el llavero cifrado de Windows
```

**17.**
```text
Proyectos portables .dbvmail.json para reutilizar campañas
```

**18.**
```text
11 temas personalizables con comprobador de contraste WCAG 2.1
```

**19.**
```text
Interfaz 100 % bilingüe en Español e Inglés
```

**20.**
```text
Asistente de IA opcional (local, API o agentes CLI) y servidor MCP
```

---

## Términos de búsqueda / Palabras clave (hasta 7)

**1.**
```text
combinar correspondencia
```

**2.**
```text
mail merge
```

**3.**
```text
envio masivo correos
```

**4.**
```text
excel a correo
```

**5.**
```text
diplomas word pdf
```

**6.**
```text
cifrar pdf aes 256
```

**7.**
```text
autofirma lotes
```

---

## Descripción corta (hasta 270 caracteres) *

```text
Combina Excel y CSV en correos HTML personalizados con condicionales if/else, diplomas Word (.docx), PDFs Typst, cifrado AES-256 y AutoFirma. Envío seguro por Microsoft 365, Gmail, Outlook y SMTP. 100 % local, bilingüe y gratis.
```

---

## URLs de Partner Center

- **Sitio web:** `https://davidbuenov.github.io/dbv-combinar-correspondencia/`
- **Política de privacidad:** `https://davidbuenov.github.io/dbv-combinar-correspondencia/privacidad.html`
- **Soporte / Incidencias:** `https://github.com/davidbuenov/dbv-combinar-correspondencia/issues`
- **Copyright:** `© 2026 David Bueno Vallejo (MIT License)`

---

## Notas para la certificación

```text
DBV Combinar Correspondencia es una aplicación de escritorio local para combinación de correspondencia y generación de documentos (Excel/CSV, Word .docx, Typst, PDF).

Funcionamiento y privacidad:
- Todo el procesamiento de hojas de cálculo, plantillas y PDFs ocurre 100 % en local. La aplicación no tiene backend propio ni recopila telemetría.
- Por seguridad, la aplicación arranca en modo «Solo Borradores». El envío real de correos requiere que el usuario cambie explícitamente a «Envío Real» y confirme un diálogo de seguridad.
- Credenciales: todas las contraseñas SMTP, contraseñas de aplicación y tokens OAuth2 se almacenan exclusivamente en el Administrador de credenciales de Windows (keyring), nunca en texto plano en disco.
- Microsoft 365 (opcional): utiliza OAuth2 PKCE (cliente público nativo, sin Client Secret) abriendo el navegador del sistema con redirección a http://localhost sobre un puerto efímero local.
- Outlook clásico (opcional): si el usuario elige esa opción, la aplicación interactúa localmente vía COM con la instancia de Outlook instalada por el usuario en Windows.
- Asistente de IA y servidor MCP (100 % opcionales y desactivados por defecto): la app funciona por completo sin configurar IA ni MCP. El servidor MCP HTTP local escucha únicamente en 127.0.0.1:3847 cuando el usuario lo activa manualmente y bloquea por diseño cualquier envío real autónomo de correos.
```
