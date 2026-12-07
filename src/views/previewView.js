// =============================================================================
// dbv-combinar-correspondencia — Paso 4: Vista previa tipo cliente de correo y Preflight
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-10, REQ-14, RNF-02

(function () {
  const invoke = () => window.__TAURI__?.core?.invoke;
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);

  let rootEl = null;
  let currentOffset = 0;
  let onlyProblems = false;

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatDuration(secs) {
    if (secs < 60) return `${secs} s`;
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins} min ${rem} s`;
  }

  async function refresh(showUpdatedToast = false) {
    if (!rootEl) return;
    const inv = invoke();
    const ds = window.dbvDataView?.getDataset();
    if (!inv || !ds) {
      rootEl.className = "staged-note";
      rootEl.textContent = bi(
        "Carga un Excel/CSV en el Paso 1 y redacta tu correo en el Paso 3 para revisar la vista previa y el Preflight.",
        "Load an Excel/CSV file in Step 1 and compose your email in Step 3 to inspect the preview and Preflight."
      );
      return;
    }

    const allSelected = ds.rows.filter((r) => r.selected);
    if (!allSelected.length) {
      rootEl.className = "staged-note";
      rootEl.textContent = bi("No hay filas seleccionadas en el Paso 1.", "No rows are selected in Step 1.");
      return;
    }

    const mailState = window.dbvMailView.getState();
    const throttle = window.dbvSendView?.getThrottle?.() || {
      delayMinSecs: 3,
      delayMaxSecs: 5,
      batchPauseEvery: 25,
      batchPauseSecs: 45,
      maxRetries: 2,
    };

    rootEl.className = "preview-view";
    try {
      const preflight = await inv("run_preflight", {
        mailTemplate: mailState.mailTemplate,
        attachments: mailState.attachments,
        throttle,
      });

      const problemSet = new Set(preflight.problemRowIndices || []);
      const activeList = onlyProblems
        ? allSelected.filter((r) => problemSet.has(r.index))
        : allSelected;

      if (currentOffset >= activeList.length) currentOffset = 0;

      const preview = activeList.length
        ? await inv("preview_recipient", {
            rowIndex: activeList[currentOffset].index,
            mailTemplate: mailState.mailTemplate,
            attachments: mailState.attachments,
          })
        : null;

      // ─── Tarjetas KPI de Preflight ─────────────────────────────────
      const summary = document.createElement("div");
      summary.className = "preflight-grid";
      const metrics = [
        [bi("Seleccionados", "Selected"), String(preflight.totalSelected), ""],
        [bi("Listos", "Ready"), String(preflight.validRecipients), "ok"],
        [bi("Emails inválidos", "Invalid emails"), String(preflight.invalidEmails), preflight.invalidEmails > 0 ? "err" : ""],
        [bi("Adjuntos faltantes", "Missing attachments"), String(preflight.rowsWithMissingAttachments), preflight.rowsWithMissingAttachments > 0 ? "warn" : ""],
        [bi("Páginas PDF ≠ moda", "PDF page anomalies"), String(preflight.pageCountAnomalies || 0), (preflight.pageCountAnomalies || 0) > 0 ? "warn" : ""],
        [bi("Duración est.", "Est. duration"), formatDuration(preflight.estimatedSeconds), ""],
      ];
      for (const [label, value, tone] of metrics) {
        const box = document.createElement("div");
        box.className = "metric-box" + (tone ? ` metric-box--${tone}` : "");
        const v = document.createElement("strong");
        v.textContent = value;
        const l = document.createElement("span");
        l.textContent = label;
        box.append(v, l);
        summary.append(box);
      }

      const alertsWrap = document.createElement("div");
      alertsWrap.className = "alerts-stack";
      for (const err of preflight.blockingErrors) {
        const p = document.createElement("div");
        p.className = "alert-box alert-box--error";
        p.textContent = `Bloqueante: ${err}`;
        alertsWrap.append(p);
      }
      for (const warn of preflight.warnings) {
        const p = document.createElement("div");
        p.className = "alert-box alert-box--warn";
        p.textContent = `Aviso: ${warn}`;
        alertsWrap.append(p);
      }

      // ─── Navegación de destinatarios + salto directo ───────────────
      const navBar = document.createElement("div");
      navBar.className = "view-toolbar";
      const btnPrev = document.createElement("button");
      btnPrev.type = "button";
      btnPrev.textContent = bi("◀ Anterior", "◀ Previous");
      btnPrev.disabled = currentOffset <= 0;
      btnPrev.addEventListener("click", () => {
        currentOffset = Math.max(0, currentOffset - 1);
        refresh();
      });

      const jumpSelect = document.createElement("select");
      if (!activeList.length) {
        const opt = document.createElement("option");
        opt.textContent = bi("(0 filas)", "(0 rows)");
        jumpSelect.append(opt);
        jumpSelect.disabled = true;
      } else {
        activeList.slice(0, 300).forEach((row, idx) => {
          const opt = document.createElement("option");
          opt.value = String(idx);
          const emailVal = ds.emailColumn ? row.values[ds.emailColumn] : "";
          opt.textContent = bi(
            `Fila #${row.index} — ${emailVal || "(sin correo)"}`,
            `Row #${row.index} — ${emailVal || "(no email)"}`
          );
          opt.selected = idx === currentOffset;
          jumpSelect.append(opt);
        });
      }
      jumpSelect.addEventListener("change", () => {
        currentOffset = Number(jumpSelect.value) || 0;
        refresh();
      });

      const btnNext = document.createElement("button");
      btnNext.type = "button";
      btnNext.textContent = bi("Siguiente ▶", "Next ▶");
      btnNext.disabled = currentOffset >= activeList.length - 1;
      btnNext.addEventListener("click", () => {
        currentOffset = Math.min(activeList.length - 1, currentOffset + 1);
        refresh();
      });

      const probLbl = document.createElement("label");
      probLbl.className = "inline-field";
      probLbl.title = bi(
        "Muestra solo destinatarios con correo inválido o adjuntos faltantes en disco",
        "Show only recipients with invalid emails or missing disk attachments"
      );
      const probCb = document.createElement("input");
      probCb.type = "checkbox";
      probCb.checked = onlyProblems;
      probCb.addEventListener("change", () => {
        onlyProblems = probCb.checked;
        currentOffset = 0;
        refresh();
      });
      probLbl.append(probCb, document.createTextNode(bi(`Solo con incidencias (${problemSet.size})`, `Issues only (${problemSet.size})`)));

      const btnRefresh = document.createElement("button");
      btnRefresh.type = "button";
      btnRefresh.textContent = bi("🔄 Actualizar", "🔄 Refresh");
      btnRefresh.title = bi("Re-comprueba los adjuntos en disco y actualiza el Preflight", "Re-check disk attachments and refresh Preflight");
      btnRefresh.addEventListener("click", () => refresh(true));

      const btnGoSend = document.createElement("button");
      btnGoSend.type = "button";
      btnGoSend.className = "btn-primary";
      btnGoSend.style.marginLeft = "auto";
      btnGoSend.textContent = bi("Ir al Paso 5 (Envío) →", "Go to Step 5 (Send) →");
      btnGoSend.disabled = preflight.blockingErrors.length > 0;
      btnGoSend.addEventListener("click", () => window.dbvApp?.goToStep(5));

      navBar.append(btnPrev, jumpSelect, btnNext, probLbl, btnRefresh, btnGoSend);

      if (!preview) {
        const cleanNote = document.createElement("div");
        cleanNote.className = "staged-note";
        cleanNote.textContent = bi(
          "¡Perfecto! No hay ninguna fila con correos inválidos ni adjuntos faltantes en disco.",
          "All clear! No rows have invalid emails or missing attachments on disk."
        );
        rootEl.replaceChildren(summary, alertsWrap, navBar, cleanNote);
        if (showUpdatedToast) {
          window.dbvApp?.showToast("Preflight actualizado: 0 incidencias.");
        }
        return;
      }

      // ─── Tarjeta de correo estilo cliente real ─────────────────────
      const mailCard = document.createElement("div");
      mailCard.className = "sub-card preview-mail-card";

      const meta = document.createElement("div");
      meta.className = "preview-meta";

      const activeAccount = window.dbvSendView?.getSelectedAccount?.();
      const addMetaRow = (label, value, badgeEl) => {
        const line = document.createElement("div");
        line.className = "preview-meta-row";
        const st = document.createElement("strong");
        st.textContent = `${label}: `;
        line.append(st, document.createTextNode(value));
        if (badgeEl) line.append(badgeEl);
        meta.append(line);
      };

      addMetaRow(
        bi("De", "From"),
        activeAccount ? `${activeAccount.label} <${activeAccount.email}>` : bi("(Selecciona tu cuenta en el Paso 5)", "(Choose your account in Step 5)")
      );
      const emailBadge = document.createElement("span");
      emailBadge.className = preview.emailValid ? "pill-ok" : "pill-err";
      emailBadge.textContent = preview.emailValid ? bi("Válido", "Valid") : bi("Inválido", "Invalid");
      addMetaRow(bi("Para", "To"), preview.to || bi("(vacío)", "(empty)"), emailBadge);
      if (preview.cc) addMetaRow("CC", preview.cc);
      if (preview.bcc) addMetaRow(bi("CCO", "BCC"), preview.bcc);
      addMetaRow(bi("Asunto", "Subject"), preview.subject || bi("(sin asunto)", "(no subject)"));

      const bodyFrame = document.createElement("div");
      bodyFrame.className = "preview-body";
      if (mailState.mailTemplate.isHtml) {
        bodyFrame.innerHTML = window.dbvRichEditor.sanitizeHtml(preview.bodyHtml);
      } else {
        const pre = document.createElement("pre");
        pre.textContent = preview.bodyText;
        bodyFrame.append(pre);
      }

      const attBox = document.createElement("div");
      attBox.className = "att-list";
      const attHeader = document.createElement("strong");
      attHeader.textContent = bi(
        `Adjuntos (${preview.attachments.length} · ${formatBytes(preview.totalAttachmentBytes)}):`,
        `Attachments (${preview.attachments.length} · ${formatBytes(preview.totalAttachmentBytes)}):`
      );
      attBox.append(attHeader);
      if (!preview.attachments.length) {
        const none = document.createElement("span");
        none.className = "muted-hint";
        none.textContent = bi("Este correo no lleva archivos adjuntos.", "This email has no attachments.");
        attBox.append(none);
      } else {
        for (const att of preview.attachments) {
          const row = document.createElement("div");
          row.className = "att-item";
          const badges = document.createElement("div");
          badges.className = "att-badges";
          if (att.exists && Number.isInteger(att.pageCount)) {
            const isAnomaly =
              att.source !== "common" &&
              Number.isInteger(preflight.expectedPdfPages) &&
              att.pageCount !== preflight.expectedPdfPages;
            const pageBadge = document.createElement("span");
            pageBadge.className = isAnomaly ? "pill-warn" : "stats-pill";
            pageBadge.textContent = bi(
              `${att.pageCount} pág.${isAnomaly ? ` (esperado: ${preflight.expectedPdfPages})` : ""}`,
              `${att.pageCount} pg.${isAnomaly ? ` (expected: ${preflight.expectedPdfPages})` : ""}`
            );
            badges.append(pageBadge);
          }
          const badge = document.createElement("span");
          badge.className = att.exists ? "pill-ok" : "pill-err";
          badge.textContent = att.exists ? formatBytes(att.sizeBytes) : (att.error || bi("Faltante", "Missing"));
          badges.append(badge);
          let nameEl;
          if (att.exists && att.path) {
            nameEl = document.createElement("button");
            nameEl.type = "button";
            nameEl.className = "att-open-link";
            nameEl.textContent = `📎 ${att.filename}`;
            nameEl.title = bi(`Abrir «${att.filename}» con la aplicación del sistema`, `Open «${att.filename}» with system app`);
            nameEl.addEventListener("click", async () => {
              try {
                await inv("open_path_in_os", { path: att.path });
              } catch (err) {
                window.dbvApp?.showToast(String(err), "error");
              }
            });
          } else {
            nameEl = document.createElement("span");
            nameEl.textContent = `📎 ${att.filename}`;
          }
          row.append(nameEl, badges);
          attBox.append(row);
        }
      }

      mailCard.append(meta, bodyFrame, attBox);
      rootEl.replaceChildren(summary, alertsWrap, navBar, mailCard);
      if (showUpdatedToast) {
        window.dbvApp?.showToast(
          problemSet.size === 0
            ? "Preflight actualizado: todo listo (0 incidencias)."
            : `Preflight actualizado: ${problemSet.size} fila(s) con incidencias.`
        );
      }
    } catch (err) {
      const msg = `No se pudo generar la vista previa: ${err}`;
      rootEl.className = "staged-note alert-box alert-box--error";
      rootEl.textContent = msg;
      window.dbvConsole?.log("error", msg);
      window.dbvApp?.refreshAiContext?.();
    }
  }

  function init() {
    rootEl = document.querySelector("#preview-view-root");
    document.addEventListener("dbv-lang-changed", () => refresh());
    refresh();
  }

  window.dbvPreviewView = { init, refresh };
})();
