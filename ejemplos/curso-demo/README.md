# 🧪 Ejemplo listo para probar — Campaña de Notas (Datos simulados)

Esta carpeta contiene un lote completo de **10 estudiantes ficticios** para probar todas las funciones de **DBV Combinar Correspondencia** sin usar datos reales ni molestar a nadie.

## Qué incluye
- **`alumnos-demo.csv`**: 10 filas ficticias (7 aprobados, 2 suspensos y 1 correo inválido a propósito en la fila #10 para probar las validaciones).
- **`plantilla-certificado.typ`**: plantilla Typst lista para compilar informes PDF personalizados en el Paso 2.
- **`campana-examenes.dbvmail.json`**: proyecto guardado con asunto, cuerpo HTML y bloque condicional `if ({{Nota}} >= 5) { ... } else { ... }`.
- **`adjuntos/`**:
  - `solucion-y-rubrica.pdf` (adjunto común para todo el alumnado).
  - `EXP-001.pdf` .. `EXP-008.pdf` (adjuntos individuales por patrón `{{Ref}}.pdf`; falta `EXP-009.pdf` a propósito para comprobar el aviso de *Adjuntos faltantes* y el filtro *Solo con incidencias* en el Paso 4).

## Direcciones temporales `@yopmail.com`
Todos los correos válidos de este ejemplo terminan en **`@yopmail.com`** (buzón público y desechable):
1. Puedes probar el flujo completo en modo **Solo Borradores** (recomendado) o incluso hacer un envío real de prueba sin molestar a ninguna persona real.
2. Si envías un correo real a `dbv-demo-lucia@yopmail.com`, entra en [yopmail.com/es](https://yopmail.com/es/), escribe `dbv-demo-lucia` y verás el correo recibido al instante con el texto condicional resuelto y los adjuntos.
