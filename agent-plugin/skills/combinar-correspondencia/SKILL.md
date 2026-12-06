---
name: combinar-correspondencia
description: Asiste al usuario en DBV Combinar Correspondencia para cargar y validar lotes Excel/CSV, redactar plantillas de correo con campos {{Columna}} y plantillas Typst (.typ), verificar adjuntos y preparar proyectos .dbvmail.json de forma segura.
---

# DBV Combinar Correspondencia — Agent Skill

## Cuándo usar esta habilidad
Usa esta habilidad cuando el usuario quiera preparar, revisar o depurar una combinación de correspondencia (notas, certificados, convocatorias, nóminas o facturas) en **DBV Combinar Correspondencia**.

## Flujo recomendado
1. **Cargar e inspeccionar datos:** llama a `load_spreadsheet` o `inspect_batch` para conocer las columnas disponibles y detectar direcciones de correo inválidas.
2. **Redactar plantillas:** usa `set_email_template` empleando exactamente los nombres de columna entre llaves dobles (`{{Nombre}}`, `{{Nota}}`), o `list_typst_templates` para partir de una plantilla `.typ`.
3. **Validar adjuntos y previsualizar:** llama a `validate_attachments` y `preview_email` (con `rowIndex: 1`) para confirmar que los adjuntos genéricos y por patrón (`{{Ref}}.zip`, `{{Ref}}-viaje.pdf`) existen en disco.
4. **Guardar proyecto:** persiste la configuración (sin credenciales) con `save_project` en un archivo `.dbvmail.json`.

## Salvaguarda obligatoria
- Ninguna herramienta MCP puede disparar un envío masivo real de correos. Prepara siempre el lote y deja la confirmación final al usuario en la interfaz de escritorio (por defecto en **Modo Solo Borradores**).
