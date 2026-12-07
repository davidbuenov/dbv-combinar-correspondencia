// =============================================================================
// dbv-combinar-correspondencia — Modal de Ayuda integrada por pasos y herramientas
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-20

(function () {
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);

  let activeTab = "data";

  function getTabs() {
    return [
      {
        id: "data",
        label: bi("1. Datos y Proyectos", "1. Data & Projects"),
        title: bi("Paso 1 — Fuente de datos y proyectos recientes", "Step 1 — Data source & recent projects"),
        blocks: [
          {
            h: bi("Cargar Excel o CSV", "Loading Excel or CSV"),
            p: bi(
              "Abre archivos .xlsx, .xls, .ods o .csv (UTF-8 o Windows-1252). Selecciona la hoja, comprueba la columna de Email y marca o desmarca destinatarios concretos.",
              "Open .xlsx, .xls, .ods, or .csv files (UTF-8 or Windows-1252). Pick the sheet, check the Email column, and toggle specific recipients."
            ),
          },
          {
            h: bi("Proyectos completos (.dbvmail.json)", "Full projects (.dbvmail.json)"),
            p: bi(
              "Un proyecto guarda todo: la ruta del Excel, hoja, plantilla de correo, adjuntos, plantilla Typst y velocidad de envío (nunca contraseñas). En el Paso 1 verás tus últimos 5 proyectos recientes para reanudar en 1 clic o quitarlos del historial con ✕.",
              "A project saves everything: Excel path, sheet, email template, attachments, Typst template, and throttling (never passwords). Step 1 lists your last 5 recent projects to resume in 1 click or remove with ✕."
            ),
          },
        ],
      },
      {
        id: "docs",
        label: bi("2. Documentos", "2. Documents"),
        title: bi("Paso 2 — Generación de documentos personalizados (opcional)", "Step 2 — Personalized document generation (optional)"),
        blocks: [
          {
            h: bi("¿Cuándo usar este paso?", "When to use this step?"),
            p: bi(
              "Si ya tienes los PDFs generados, salta directamente al Paso 3. Si quieres generar un PDF personalizado por cada fila del Excel, elige entre Modo Visual (sencillo), Plantilla Word (.docx · Diplomas) o Modo Avanzado (Typst .typ).",
              "If your PDFs are already ready, skip straight to Step 3. To generate one personalized PDF per Excel row, choose Visual Mode, Word Template (.docx), or Advanced Mode (Typst .typ)."
            ),
          },
          {
            h: bi("Prueba rápida con fila #1", "Quick test with row #1"),
            p: bi(
              "Antes de generar 200 PDFs, pulsa «👁 Probar fila #1» para compilar y abrir solo el primer documento y verificar márgenes, diseño y saltos de página.",
              "Before generating 200 PDFs, click «👁 Test row #1» to compile and open just the first document and verify margins, layout, and page breaks."
            ),
          },
        ],
      },
      {
        id: "pdf-tools",
        label: bi("Herramientas PDF", "PDF Tools"),
        title: bi("Herramientas PDF opcionales (Dividir, Cifrar AES-256, AutoFirma)", "Optional PDF Tools (Split, AES-256 Encrypt, AutoFirma)"),
        blocks: [
          {
            h: bi("1. Dividir PDF multipágina", "1. Split multi-page PDF"),
            p: bi(
              "Útil cuando tienes un único PDF con todas las nóminas o boletines seguidos. Indica cuántas páginas corresponden a cada destinatario y el patrón de nombre (ej. {{Nombre}}.pdf). Los PDFs resultantes se vinculan automáticamente al Paso 3.",
              "Useful when you have one combined PDF containing all payslips or reports in order. Set pages per recipient and filename pattern (e.g. {{Name}}.pdf). Output PDFs are auto-linked to Step 3."
            ),
          },
          {
            h: bi("2. Cifrar PDFs con AES-256", "2. AES-256 PDF Encryption"),
            p: bi(
              "Protege cada PDF con una contraseña común o leída de una columna del Excel (p. ej. DNI). Nunca sobrescribe los originales: escribe copias cifradas en la carpeta de salida. Si un PDF ya está firmado (/Sig), se protege para no invalidar la firma.",
              "Protects each PDF with a common password or one read from an Excel column (e.g. ID). Originals are never overwritten: encrypted copies go to a separate folder. Signed PDFs (/Sig) are guarded against accidental post-encryption."
            ),
          },
          {
            h: bi("3. Firma electrónica en 2 fases (AutoFirma)", "3. 2-Phase Signing (AutoFirma)"),
            p: bi(
              "Fase 1: genera o divide tus PDFs en una carpeta. Fírmalos en lote con AutoFirma fuera de la app (AutoFirma añade normalmente el sufijo _signed.pdf). Fase 2: apunta aquí a la carpeta con los firmados y pulsa «Detectar firmados» para comprobar la firma /Sig y vincularlos al Paso 3.",
              "Phase 1: generate or split your PDFs into a folder. Batch-sign them with AutoFirma outside the app (usually adding _signed.pdf). Phase 2: point to the signed folder here and click «Detect signed PDFs» to verify /Sig and link them to Step 3."
            ),
          },
        ],
      },
      {
        id: "typst",
        label: bi("Guía Typst (style.typ)", "Typst Guide (style.typ)"),
        title: bi("Plantillas Typst modulares (diplomas con style.typ e imágenes)", "Modular Typst templates (diplomas with style.typ & images)"),
        blocks: [
          {
            h: bi("Separar diseño (style.typ) y contenido (diploma.typ)", "Separating layout (style.typ) and content (diploma.typ)"),
            p: bi(
              "Coloca en una misma carpeta tu fichero principal (ej. diploma.typ), tu hoja de estilos (style.typ) y tus logos/firmas (logo.png). Al abrir diploma.typ desde Paso 2 → Typst (.typ) → «Abrir plantilla .typ…», la app configura automáticamente --root en esa carpeta para que #import \"style.typ\": * y #image(\"logo.png\") funcionen sin tocar nada.",
              "Place your main file (e.g. diploma.typ), your style sheet (style.typ), and any logos (logo.png) in the same folder. When you open diploma.typ via Step 2 → Typst (.typ) → «Open .typ template…», the app automatically sets --root to that folder so #import \"style.typ\": * and #image(\"logo.png\") work seamlessly."
            ),
          },
          {
            h: bi("Inyección silenciosa y modo estricto (anti-[Nombre])", "Silent injection & strict mode (anti-[Name])"),
            p: bi(
              "Dentro de la app no necesitas escribir sys.inputs ni #let campo: se inyectan automáticamente en modo estricto. Si renombras una columna en Excel y falta en los datos, Typst lanza panic() y ese PDF nunca llega a enviarse con [Nombre]. Si prefieres diseñar en VS Code / Tinymist, puedes importar el helper dbv.typ del ejemplo ejemplos/diploma-modular/.",
              "Inside the app you don't need to write sys.inputs or #let campo: they are injected automatically in strict mode. If an Excel column is renamed and missing, Typst calls panic() so no letter goes out saying [Name]. If you design in VS Code / Tinymist, import the dbv.typ helper from ejemplos/diploma-modular/."
            ),
          },
        ],
      },
      {
        id: "mail",
        label: bi("3. Correo y Adjuntos", "3. Email & Attachments"),
        title: bi("Paso 3 — Editor visual de correo y adjuntos", "Step 3 — Visual email editor & attachments"),
        blocks: [
          {
            h: bi("Campos combinados {{Columna}}", "Merge fields {{Column}}"),
            p: bi(
              "Inserta campos en el asunto o en el cuerpo con un clic. También puedes usar condicionales simples como if ({{Nota}} >= 5) { Aprobado } else { Suspenso }.",
              "Insert fields into subject or body with one click. Simple conditionals like if ({{Grade}} >= 5) { Pass } else { Fail } are also supported."
            ),
          },
          {
            h: bi("Adjuntos activos vs. Añadir nuevos", "Active attachments vs. Add new"),
            p: bi(
              "La caja superior «Adjuntos activos» muestra exactamente qué archivos o reglas lleva el correo. Abajo puedes añadir nuevos adjuntos por patrón (ej. {{Usuario}}.pdf), archivos comunes a todos o desde una columna del Excel. Recuerda pulsar «+ Añadir patrón» para incorporarlo.",
              "The top «Active attachments» box shows exactly what will be sent. Below you can add new attachments by pattern (e.g. {{User}}.pdf), common files for all, or from an Excel column. Remember to click «+ Add pattern» to add it."
            ),
          },
        ],
      },
      {
        id: "preview",
        label: bi("4. Vista previa", "4. Preview"),
        title: bi("Paso 4 — Vista previa y Preflight (incluye control de páginas)", "Step 4 — Preview & Preflight (including page-count check)"),
        blocks: [
          {
            h: bi("Verificación previa antes de enviar", "Pre-send verification"),
            p: bi(
              "Revisa destinatario a destinatario el correo HTML sanitizado, el tamaño total de adjuntos y filtra «Solo con incidencias» para corregir errores antes de enviar.",
              "Inspect each recipient's sanitized HTML email, total attachment size, and toggle «Issues only» to fix problems before sending."
            ),
          },
          {
            h: bi("Control de número de páginas por PDF", "PDF page-count check"),
            p: bi(
              "Preflight cuenta las páginas de cada PDF personalizado y compara contra la moda del lote. Si un nombre o dirección largos empujan la firma a una segunda página, verás un aviso en Preflight y junto al adjunto.",
              "Preflight counts pages of every personalized PDF and compares against the batch mode. If a long name or address pushes a signature onto page 2, you'll see a warning in Preflight and next to the attachment."
            ),
          },
        ],
      },
      {
        id: "send",
        label: bi("5. Envío y Cuentas", "5. Send & Accounts"),
        title: bi("Paso 5 — Cuentas de correo, Borradores y velocidad anti-bloqueo", "Step 5 — Mail accounts, Drafts & anti-spam throttling"),
        blocks: [
          {
            h: bi("Configurar cuentas (Preferencias → Cuentas de correo)", "Setting up accounts (Preferences → Mail accounts)"),
            p: bi(
              "Configura tus cuentas una sola vez desde Preferencias → Cuentas de correo… (Google/Gmail con contraseña de aplicación, Microsoft 365 con OAuth2, SMTP institucional u Outlook clásico en Windows). Las credenciales se guardan cifradas en el llavero del SO.",
              "Set up your accounts once from Preferences → Mail accounts… (Google/Gmail App Password, Microsoft 365 OAuth2, institutional SMTP, or classic Outlook on Windows). Credentials are stored encrypted in your OS keyring."
            ),
          },
          {
            h: bi("Modo Solo Borradores y Velocidad anti-bloqueo", "Drafts-Only Mode & Anti-spam Throttling"),
            p: bi(
              "«Solo Borradores» (recomendado la primera vez) crea los correos sin enviarlos (en tu buzón de Gmail/Microsoft 365 o como .eml en SMTP). La velocidad «Seguro institucional (3–5 s)» introduce pausas automáticas para evitar bloqueos en servidores universitarios o corporativos.",
              "«Drafts Only» (recommended first) creates emails without sending them (in your Gmail/Microsoft 365 Drafts folder, or as .eml for SMTP). «Safe institutional (3–5 s)» adds automatic pauses to prevent rate-limit blocks."
            ),
          },
        ],
      },
    ];
  }

  function render() {
    const body = document.querySelector("#help-modal-body");
    if (!body) return;
    body.replaceChildren();

    const tabs = getTabs();
    const current = tabs.find((t) => t.id === activeTab) || tabs[0];

    const layout = document.createElement("div");
    layout.className = "help-layout";

    const nav = document.createElement("nav");
    nav.className = "help-nav";
    nav.setAttribute("role", "tablist");
    for (const tab of tabs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "help-nav-btn" + (tab.id === current.id ? " active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(tab.id === current.id));
      btn.textContent = tab.label;
      btn.addEventListener("click", () => {
        activeTab = tab.id;
        render();
      });
      nav.append(btn);
    }

    const content = document.createElement("div");
    content.className = "help-content";
    const h4 = document.createElement("h4");
    h4.className = "help-content-title";
    h4.textContent = current.title;
    content.append(h4);

    for (const block of current.blocks) {
      const card = document.createElement("div");
      card.className = "help-block";
      const bh = document.createElement("h5");
      bh.textContent = block.h;
      const bp = document.createElement("p");
      bp.textContent = block.p;
      card.append(bh, bp);
      content.append(card);
    }

    layout.append(nav, content);
    body.append(layout);
  }

  function open(tabId) {
    if (tabId) activeTab = tabId;
    const modal = document.querySelector("#help-modal");
    if (!modal) return;
    render();
    modal.classList.remove("hidden");
  }

  function close() {
    document.querySelector("#help-modal")?.classList.add("hidden");
  }

  function init() {
    document.querySelector("#help-close")?.addEventListener("click", close);
    document.querySelector("#help-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "help-modal") close();
    });
    document.addEventListener("dbv-lang-changed", () => {
      if (!document.querySelector("#help-modal")?.classList.contains("hidden")) {
        render();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.dbvHelpDialog = { open, close, getTabs };
})();
