<!--
  ⚠️ ARCHIVO GENERADO AUTOMÁTICAMENTE - NO EDITAR A MANO.
  La fuente de verdad es dbv-specs-ops/docs/DESIGN.md.
  Este archivo se sincroniza automáticamente durante la fase /ship.
-->

# 🎨 Sistema de Diseño: DBV Combinar Correspondencia (v3.0)

> **Fase:** `/spec` (Especificación Visual)
> **Estado:** Validado (preparado para auditoría con Impeccable)
> **Última Revisión:** 2026-12-06
> **Aplica a:** Aplicación de escritorio nativa (Windows, macOS, Linux)

---

> 📐 Basado en el estándar **[design.md](https://github.com/google-labs-code/design.md)** y preparado para auditoría/refinamiento con **Impeccable** (`/impeccable critique`, `/impeccable polish`, `/impeccable harden`).

---

```yaml
# ────────────────────────────────────────────────
# DESIGN TOKENS — Legibles por la IA y por máquina
# ────────────────────────────────────────────────
version: alpha
name: "DBV Combinar Correspondencia"
description: "Estética de taller editorial y herramienta de precisión: superficies limpias, tipografía de alta legibilidad, acento personalizable al instante y señalización inequívoca entre Modo Borrador y Envío Real."

# COLORES BASE (Modo Claro por defecto — Paleta predeterminada: Azul Pizarra)
colors:
  primary:      "#1E3A5F"   # Azul pizarra profundo (autoridad y claridad)
  secondary:    "#475569"   # Pizarra neutra para controles secundarios
  accent:       "#2563EB"   # Acento interactivo (dinámico vía selector de color)
  neutral:      "#F8FAFC"   # Fondo base de la aplicación
  surface:      "#FFFFFF"   # Tarjetas, paneles del wizard y modales
  surface-alt:  "#F1F5F9"   # Cabeceras de tabla, chips y consola clara
  border:       "#E2E8F0"   # Separadores sutiles de 1px
  on-primary:   "#FFFFFF"   # Texto sobre primary/accent
  on-surface:   "#0F172A"   # Texto principal (alto contraste WCAG AAA)
  on-neutral:   "#475569"   # Texto secundario / metadatos
  error:        "#DC2626"   # Errores bloqueantes, adjuntos faltantes, envío fallido
  success:      "#15803D"   # Validado, enviado correctamente, conexión local IA
  warning:      "#D97706"   # Advertencias, Modo Borrador activo, IA en la nube
  info:         "#0284C7"   # Eventos informativos y esperas de throttling

# MODO OSCURO (Dark Mode) — Grises pizarra profundos (sin negro puro)
dark:
  primary:      "#93C5FD"
  secondary:    "#94A3B8"
  accent:       "#3B82F6"   # Dinámico según paleta elegida
  neutral:      "#0F172A"   # Fondo base oscuro
  surface:      "#1E293B"   # Tarjetas y paneles elevados
  surface-alt:  "#162032"   # Consola y cabeceras secundarias
  border:       "#334155"   # Separadores discretos
  on-primary:   "#0B1120"
  on-surface:   "#F1F5F9"
  on-neutral:   "#94A3B8"
  error:        "#F87171"
  success:      "#4ADE80"
  warning:      "#FBBF24"
  info:         "#38BDF8"

# PALETAS DE ACENTO SELECCIONABLES AL INSTANTE (Selector de colores DBV)
accent-presets:
  ocean:        { light: "#2563EB", dark: "#60A5FA", label: "Océano (Por defecto)" }
  emerald:      { light: "#059669", dark: "#34D399", label: "Esmeralda" }
  indigo:       { light: "#4F46E5", dark: "#818CF8", label: "Índigo" }
  amber:        { light: "#B45309", dark: "#FBBF24", label: "Ámbar" }
  rose:         { light: "#BE123C", dark: "#FB7185", label: "Carmesí" }
  teal:         { light: "#0D9488", dark: "#2DD4BF", label: "Turquesa" }

# TIPOGRAFÍA (Fuentes nativas del SO para arranque instantáneo y tacto nativo)
typography:
  heading:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize:   1.5rem
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  subheading:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize:   1.125rem
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize:   0.9375rem
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize:   0.8125rem
    fontWeight: 600
    letterSpacing: "0.01em"
  caption:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize:   0.75rem
    fontWeight: 400
  mono:
    fontFamily: "ui-monospace, 'Cascadia Code', 'SF Mono', Consolas, monospace"
    fontSize:   0.8125rem
    fontWeight: 400
    lineHeight: 1.5

# BORDES Y RADIOS
rounded:
  none: 0px
  sm:   6px
  md:   10px
  lg:   14px
  xl:   20px
  full: 9999px

# ESPACIADO (escala base 4px)
spacing:
  xs:  4px
  sm:  8px
  md:  16px
  lg:  24px
  xl:  36px
  xxl: 56px

# COMPONENTES CLAVE
components:
  topbar:
    height:          "48px"
    backgroundColor: "{colors.surface}"
    borderBottom:    "1px solid {colors.border}"
    padding:         "0 {spacing.md}"
  stepper-pill:
    rounded:         "{rounded.full}"
    padding:         "6px 14px"
    typography:      "{typography.label}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor:       "{colors.on-primary}"
    typography:      "{typography.label}"
    rounded:         "{rounded.md}"
    padding:         "10px 18px"
  button-secondary:
    backgroundColor: "transparent"
    textColor:       "{colors.on-surface}"
    rounded:         "{rounded.md}"
    padding:         "10px 18px"
    border:          "1px solid {colors.border}"
  button-danger:
    backgroundColor: "{colors.error}"
    textColor:       "#FFFFFF"
    rounded:         "{rounded.md}"
    padding:         "10px 18px"
  card:
    backgroundColor: "{colors.surface}"
    border:          "1px solid {colors.border}"
    rounded:         "{rounded.lg}"
    padding:         "{spacing.lg}"
  console-drawer:
    backgroundColor: "{colors.surface-alt}"
    borderTop:       "1px solid {colors.border}"
    typography:      "{typography.mono}"
  badge-draft:
    backgroundColor: "#FEF3C7"
    textColor:       "#92400E"
    border:          "1px solid #F59E0B"
    rounded:         "{rounded.full}"
  badge-live:
    backgroundColor: "#FEE2E2"
    textColor:       "#991B1B"
    border:          "1px solid #EF4444"
    rounded:         "{rounded.full}"
```

---

## Visión General

La interfaz está diseñada como una **herramienta de precisión para operaciones delicadas**: enviar decenas o cientos de correos personalizados con documentos confidenciales exige cero ambigüedad. Frente a asistentes genéricos sobrecargados, combina una estructura limpia de **5 pasos navegables** con retroalimentación constante (contadores de validación, vista previa real y consola en vivo) y una señalización visual inconfundible que evita envíos accidentales.

---

## 🎨 Colores y Selector Inmediato

- **Acento personalizable (`--accent`):** El usuario puede elegir en cualquier momento desde la barra superior entre 6 paletas curadas (Océano, Esmeralda, Índigo, Ámbar, Carmesí, Turquesa) y modo **Claro / Oscuro / Sistema**. El cambio aplica instantáneamente mediante atributos `data-theme` y `data-accent` en `<html>` sin recargar la ventana y se persiste en `localStorage`.
- **Semántica estricta de seguridad:**
  - **Ámbar (`badge-draft`):** *Modo Solo Borradores* (estado seguro por defecto).
  - **Rojo (`badge-live`):** *Envío Real* (requiere conmutación consciente + modal de confirmación con resumen del lote).
  - **Verde (`success`):** validación superada, adjunto encontrado, correo enviado o IA local activa.
  - **Azul informativo (`info`):** pausas activas del limitador de velocidad (*throttling*).
- **Contraste:** Todos los pares texto/fondo cumplen mínimo **WCAG AA (4.5:1)** en ambos modos y en las 6 paletas de acento.

---

## ✍️ Tipografía

- **Interfaz:** Pila de fuentes nativas del sistema (`system-ui`) para tacto nativo inmediato en Windows 11 (Segoe UI), macOS (SF Pro) y Linux, con cero tiempo de descarga y 100% offline.
- **Monoespaciada (`mono`):** Reservada para la **consola de actividad en tiempo real**, variables `{{Campo}}`, patrones de adjuntos (`{{Ref}}-viaje.pdf`) y editor de plantillas **Typst** (`.typ`).

---

## 🧩 Arquitectura Visual y Componentes Clave

### 1. Barra Superior Compacta (`topbar`)
- Izquierda: logotipo e identidad de **DBV Combinar Correspondencia** + badge del proyecto/lote actual y badge de estado (*Modo Borrador* / *Envío Real*).
- Derecha: controles `.btn-icon` coherentes con el ecosistema DBV:
  - **Asistente IA** (`✨`, `Ctrl+Mayús+I`) + indicador discreto de estado del **servidor MCP**.
  - **Selector de color / tema** (popover inmediato con los 6 círculos de color + Claro/Oscuro/Sistema).
  - **Always on Top** (pin).
  - **Selector de idioma** (`ES` / `EN`).
  - **Acerca de**.

### 2. Navegación de 5 Pasos (Stepper Navegable)
1. **Datos:** Carga Excel/CSV, tabla con búsqueda/selección y validación de emails.
2. **Documentos:** Plantilla Typst (`.typ`), división PDF, cifrado AES-256 y flujo en 2 fases AutoFirma.
3. **Correo:** Editor visual enriquecido (**WYSIWYG**) con barra de herramientas clásica (negrita, cursiva, subrayado, tamaño, color, alineación, listas, enlaces, limpiar formato, ver HTML) + selector/chips interactivos de **campos combinados** (`{{Nombre}}`, `{{Nota}}`…) insertables con un clic tanto en el **Asunto** como en el **Cuerpo** (estilizados como píldoras semitransparentes en `--accent` para distinguirlos al instante del texto fijo), más adjuntos genéricos y reglas de adjuntos personalizados.
4. **Vista previa:** Navegador registro a registro (correo renderizado sanitizado + lista de adjuntos con tamaño) + panel *Preflight*.
5. **Envío:** Selección de cuenta (Google / Microsoft / SMTP / Outlook), configuración de velocidad (*throttling*), Borradores vs. Envío Real y exportación de informe.

### 3. Consola de Actividad en Tiempo Real (`console-drawer`)
- Panel inferior colapsable (y expandible a pantalla dividida en el Paso 5) con scroll automático inteligente (se pausa si el usuario sube manualmente), filtros rápidos (`Todos`, `Errores`, `Avisos`), barra de progreso y ETA en vivo.

### 4. Panel Lateral de IA (`ai-sidebar`)
- Hereda el panel colapsable a la derecha de `dbv-tauri-starter`, respetando los tokens `--bg`, `--surface`, `--accent` y `--border` activos para integrarse visualmente con cualquier paleta elegida.

---

## ✨ Movimiento e Interacción

- **Duraciones:** `150ms` para micro-interacciones y cambio de paleta; `250ms` para apertura de modales, panel IA y cajón de consola.
- **Principio:** Movimiento funcional, nunca decorativo. Respeto estricto de `@media (prefers-reduced-motion: reduce)`.
- **Accesibilidad:** Navegación completa por teclado, `focus-visible` de 2px en `--accent`, targets mínimos adecuados y `aria-live="polite"` en contadores de progreso y consola.

---

**Instrucción para la IA:** Lee y respeta los tokens y decisiones definidos en este fichero. Durante `/test` y `/code-simplify` se validará la UI con **Impeccable** (`/impeccable critique`, `/impeccable polish`, `/impeccable harden`).
