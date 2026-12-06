// =============================================================================
// dbv-combinar-correspondencia — Paso 5: Envío sencillo + Asistente de cuentas guardado
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-08, REQ-09, REQ-11, REQ-12

(function () {
  const invoke = () => window.__TAURI__?.core?.invoke;
  const saveDialog = () => window.__TAURI__?.dialog?.save;
  const bi = (es, en) => (window.dbvI18n?.bi ? window.dbvI18n.bi(es, en) : es);
  const LAST_ACCOUNT_KEY = "dbv-combinar:lastAccount";

  const PROVIDER_PRESETS = {
    outlookCom: {
      title: () => bi("Outlook instalado (Windows)", "Installed Outlook (Windows)"),
      desc: () => bi(
        "Detecta automáticamente tus direcciones de Outlook sin contraseñas ni servidores.",
        "Auto-detects your classic Outlook addresses with zero passwords or server setup."
      ),
      kind: "outlookCom",
      smtpHost: "",
      smtpPort: 587,
      smtpStarttls: true,
    },
    gmail: {
      title: () => "Google / Gmail",
      desc: () => bi(
        "Sencillo y sin límites: genera una Contraseña de aplicación de 16 letras (no usas tu contraseña real) y se guarda cifrada en el llavero del SO.",
        "Simple and unlimited: generate a 16-letter App Password (never your real password) stored encrypted in your OS keyring."
      ),
      kind: "smtp",
      smtpHost: "smtp.gmail.com",
      smtpPort: 587,
      smtpStarttls: true,
    },
    uma: {
      title: () => bi("Microsoft 365 / Outlook.com", "Microsoft 365 / Outlook.com"),
      desc: () => bi(
        "Autoriza en el navegador (Microsoft Graph OAuth2) con borradores y envío diferido, o usa SMTP institucional.",
        "Sign in via browser (Microsoft Graph OAuth2) with native drafts and deferred send, or use institutional SMTP."
      ),
      kind: "microsoftGraph",
      smtpHost: "smtp.office365.com",
      smtpPort: 587,
      smtpStarttls: true,
    },
    customSmtp: {
      title: () => bi("Otro servidor SMTP / OAuth2", "Custom SMTP / OAuth2"),
      desc: () => bi(
        "Para servidores propios o cuentas configuradas con OAuth2 PKCE (Gmail API / Microsoft Graph).",
        "For custom SMTP servers or accounts using OAuth2 PKCE (Gmail API / Microsoft Graph)."
      ),
      kind: "smtp",
      smtpHost: "",
      smtpPort: 587,
      smtpStarttls: true,
    },
  };

  let rootEl = null;
  let accounts = [];
  let selectedAccountId = "";
  let detectedOutlook = [];
  let oauthDefaults = { hasGoogleClientId: false, hasMicrosoftClientId: false };
  let draftsOnly = true;
  let lastOutcomes = [];
  let mcpPort = null;
  let speedPreset = "uma"; // 'uma' | 'conservative' | 'fast'
  let wizardOpen = false;
  let wizardProvider = "outlookCom";

  let throttle = {
    delayMinSecs: 3,
    delayMaxSecs: 5,
    batchPauseEvery: 25,
    batchPauseSecs: 45,
    maxRetries: 2,
  };

  function getThrottle() {
    return Object.assign({}, throttle);
  }

  function getSelectedAccount() {
    return accounts.find((a) => a.id === selectedAccountId) || null;
  }

  function isDraftsOnly() {
    return draftsOnly;
  }

  function rememberAccount(id) {
    selectedAccountId = id;
    try {
      localStorage.setItem(LAST_ACCOUNT_KEY, id);
    } catch (_) {
      // Ignorar si no hay almacenamiento.
    }
  }

  function updateModeBadge() {
    const badge = document.querySelector("#mode-badge");
    if (!badge) return;
    badge.classList.toggle("mode-badge--live", !draftsOnly);
    badge.textContent = draftsOnly
      ? window.dbvI18n.t("mode.draft")
      : window.dbvI18n.t("mode.live");
  }

  async function detectOutlookAccounts(silent) {
    const inv = invoke();
    if (!inv) return [];
    try {
      detectedOutlook = await inv("mail_detect_outlook_accounts");
      if (!silent && detectedOutlook.length) {
        window.dbvConsole?.log("ok", `Detectadas ${detectedOutlook.length} cuenta(s) en Outlook.`);
      }
      return detectedOutlook;
    } catch (err) {
      detectedOutlook = [];
      if (!silent) {
        window.dbvApp?.showToast(String(err), "error");
      }
      return [];
    }
  }

  async function loadAccounts() {
    const inv = invoke();
    if (!inv) return;
    try {
      oauthDefaults = await inv("mail_oauth_defaults").catch(() => oauthDefaults);
      accounts = await inv("mail_list_accounts");
      let savedId = "";
      try {
        savedId = localStorage.getItem(LAST_ACCOUNT_KEY) || "";
      } catch (_) {
        savedId = "";
      }
      if (savedId && accounts.some((a) => a.id === savedId)) {
        selectedAccountId = savedId;
      } else if (accounts.length) {
        selectedAccountId = accounts[0].id;
      } else {
        // Si es la primera vez y el usuario tiene Outlook en Windows, detectamos sus direcciones automáticamente.
        await detectOutlookAccounts(true);
      }
    } catch (err) {
      window.dbvConsole?.log("error", `Error leyendo cuentas: ${err}`);
    }
  }

  async function saveOutlookQuickAccount(outlookAcc) {
    const inv = invoke();
    if (!inv) return;
    const existing = accounts.find(
      (a) => a.kind === "outlookCom" && a.email.toLowerCase() === outlookAcc.smtpAddress.toLowerCase()
    );
    if (existing) {
      rememberAccount(existing.id);
      wizardOpen = false;
      render();
      return;
    }
    const account = {
      id: `outlook-${Date.now()}`,
      label: `Outlook (${outlookAcc.displayName || outlookAcc.smtpAddress})`,
      kind: "outlookCom",
      email: outlookAcc.smtpAddress,
      smtpHost: "",
      smtpPort: 587,
      smtpUsername: "",
      smtpStarttls: true,
      oauthClientId: "",
      oauthTenant: "",
    };
    try {
      accounts = await inv("mail_save_account", { account, secret: null });
      rememberAccount(account.id);
      wizardOpen = false;
      window.dbvConsole?.log("ok", `Cuenta Outlook guardada: ${account.email}`);
      window.dbvApp?.showToast(`Cuenta ${account.email} lista para usar siempre.`);
      render();
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function runBatch(onlyRows) {
    const inv = invoke();
    if (!inv) return;
    if (!selectedAccountId) {
      window.dbvApp?.showToast("Elige o configura primero tu cuenta de envío.", "error");
      wizardOpen = true;
      render();
      return;
    }

    if (!draftsOnly) {
      const choice = await window.dbvApp.confirmDialog({
        title: "Confirmar Envío Real",
        text: "Estás en MODO ENVÍO REAL. Se enviarán correos reales a los destinatarios seleccionados respetando el control de velocidad. ¿Deseas continuar?",
        choices: [
          { key: "cancel", label: "Cancelar", tone: "secondary" },
          { key: "send", label: "Confirmar Envío Real", tone: "danger" },
        ],
      });
      if (choice !== "send") return;
    }

    window.dbvConsole?.setOpen(true);
    const mailState = window.dbvMailView.getState();
    const deferredInput = document.querySelector("#send-deferred-at");
    const deferredAtIso = deferredInput && deferredInput.value
      ? new Date(deferredInput.value).toISOString()
      : null;

    try {
      lastOutcomes = await inv("run_mail_batch", {
        request: {
          accountId: selectedAccountId,
          mailTemplate: mailState.mailTemplate,
          attachments: mailState.attachments,
          throttle,
          draftsOnly,
          deferredAtIso,
          onlyRows: onlyRows || null,
        },
      });
      const errs = lastOutcomes.filter((o) => o.status === "error").length;
      window.dbvApp?.showToast(
        errs > 0
          ? `Lote completado con ${errs} error(es). Revisa la consola.`
          : `Lote completado (${lastOutcomes.length} procesados).`
      );
      render();
    } catch (err) {
      window.dbvConsole?.log("error", String(err));
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  async function exportReport(format) {
    const dlg = saveDialog();
    const inv = invoke();
    if (!dlg || !inv) return;
    const path = await dlg({
      defaultPath: `informe-envio.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
    if (!path) return;
    try {
      await inv("export_batch_report", { path, format });
      window.dbvConsole?.log("ok", `Informe exportado: ${path}`);
      window.dbvApp?.showToast("Informe exportado.");
    } catch (err) {
      window.dbvApp?.showToast(String(err), "error");
    }
  }

  function renderAccountWizard() {
    const card = document.createElement("div");
    card.className = "sub-card account-wizard-card";

    const top = document.createElement("div");
    top.className = "view-toolbar";
    const h = document.createElement("h3");
    h.style.marginBottom = "0";
    h.textContent = bi("Configurar cuenta de correo (se guarda una sola vez)", "Configure mail account (saved once)");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.style.marginLeft = "auto";
    closeBtn.textContent = bi("Cerrar", "Close");
    closeBtn.addEventListener("click", () => {
      wizardOpen = false;
      render();
    });
    top.append(h, closeBtn);
    card.append(top);

    const tabs = document.createElement("div");
    tabs.className = "provider-grid";
    for (const [key, preset] of Object.entries(PROVIDER_PRESETS)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "provider-card" + (wizardProvider === key ? " active" : "");
      const t = document.createElement("strong");
      t.textContent = preset.title();
      const d = document.createElement("span");
      d.textContent = preset.desc();
      btn.append(t, d);
      btn.addEventListener("click", () => {
        wizardProvider = key;
        render();
      });
      tabs.append(btn);
    }
    card.append(tabs);

    const preset = PROVIDER_PRESETS[wizardProvider];
    const body = document.createElement("div");
    body.className = "wizard-body";

    if (wizardProvider === "outlookCom") {
      const row = document.createElement("div");
      row.className = "view-toolbar";
      const btnDetect = document.createElement("button");
      btnDetect.type = "button";
      btnDetect.className = "btn-primary";
      btnDetect.textContent = "Detectar direcciones de mi Outlook";
      btnDetect.addEventListener("click", async () => {
        await detectOutlookAccounts(false);
        render();
      });
      row.append(btnDetect);
      body.append(row);

      if (detectedOutlook.length) {
        const list = document.createElement("div");
        list.className = "att-list";
        for (const acc of detectedOutlook) {
          const item = document.createElement("div");
          item.className = "att-item";
          const lbl = document.createElement("span");
          lbl.textContent = `${acc.smtpAddress}` + (acc.displayName && acc.displayName !== acc.smtpAddress ? ` (${acc.displayName})` : "");
          const useBtn = document.createElement("button");
          useBtn.type = "button";
          useBtn.className = "btn-primary";
          useBtn.textContent = "Usar esta dirección";
          useBtn.addEventListener("click", () => saveOutlookQuickAccount(acc));
          item.append(lbl, useBtn);
          list.append(item);
        }
        body.append(list);
      } else {
        const hint = document.createElement("p");
        hint.className = "muted-hint";
        hint.textContent = "Pulsa «Detectar direcciones de mi Outlook» para listar las cuentas ya configuradas en tu Outlook de Windows sin introducir contraseñas.";
        body.append(hint);
      }
    } else if (wizardProvider === "gmail") {
      // Flujo recomendado para Google: Contraseña de aplicación de 16 letras (cero Google Cloud, cero CASA Tier 2, sin límite de usuarios)
      const guideBox = document.createElement("div");
      guideBox.className = "guide-box";
      const guideTitle = document.createElement("strong");
      guideTitle.textContent = "Cómo conectar tu Gmail en 3 pasos (solo se hace una vez, sin usar tu contraseña real):";
      const stepsList = document.createElement("ol");
      stepsList.className = "guide-steps";
      for (const stepText of [
        "Asegúrate de tener activada la Verificación en 2 pasos en tu cuenta de Google.",
        "Pulsa el botón «Abrir Contraseñas de aplicación de Google» y crea una llamada «DBV Combinar Correspondencia».",
        "Copia el código de 16 letras que te da Google y pégalo abajo junto a tu correo. Se guarda cifrado en el llavero de tu sistema y puedes revocarlo cuando quieras.",
      ]) {
        const li = document.createElement("li");
        li.textContent = stepText;
        stepsList.append(li);
      }

      const openLinkBtn = document.createElement("a");
      openLinkBtn.href = "https://myaccount.google.com/apppasswords";
      openLinkBtn.target = "_blank";
      openLinkBtn.rel = "noopener noreferrer";
      openLinkBtn.className = "guide-link-btn";
      openLinkBtn.textContent = "🔗 Abrir Contraseñas de aplicación de Google (myaccount.google.com/apppasswords)";

      guideBox.append(guideTitle, stepsList, openLinkBtn);
      body.append(guideBox);

      const smtpForm = document.createElement("div");
      smtpForm.className = "account-form";
      const gmailEmail = document.createElement("input");
      gmailEmail.type = "text";
      gmailEmail.placeholder = "Tu correo (ej. usuario@gmail.com)";
      const gmailAppPwd = document.createElement("input");
      gmailAppPwd.type = "password";
      gmailAppPwd.placeholder = "Código de 16 letras de Google (ej. abcd efgh ijkl mnop)";
      const btnSaveGmail = document.createElement("button");
      btnSaveGmail.type = "button";
      btnSaveGmail.className = "btn-primary";
      btnSaveGmail.textContent = "Guardar cuenta Gmail";
      btnSaveGmail.addEventListener("click", async () => {
        const inv = invoke();
        if (!inv || !gmailEmail.value.trim()) {
          window.dbvApp?.showToast("Introduce tu correo de Gmail.", "error");
          return;
        }
        // Google muestra el código en 4 bloques separados por espacios; los quitamos automáticamente.
        const cleanSecret = gmailAppPwd.value.replace(/\s+/g, "");
        if (!cleanSecret) {
          window.dbvApp?.showToast("Pega la Contraseña de aplicación de 16 letras de Google.", "error");
          return;
        }
        const account = {
          id: `gmail-smtp-${Date.now()}`,
          label: `Gmail (${gmailEmail.value.trim()})`,
          kind: "smtp",
          email: gmailEmail.value.trim(),
          smtpHost: "smtp.gmail.com",
          smtpPort: 587,
          smtpUsername: gmailEmail.value.trim(),
          smtpStarttls: true,
          oauthClientId: "",
          oauthTenant: "",
        };
        try {
          accounts = await inv("mail_save_account", { account, secret: cleanSecret });
          rememberAccount(account.id);
          wizardOpen = false;
          window.dbvConsole?.log("ok", `Cuenta Gmail guardada en el llavero del SO: ${account.email}`);
          window.dbvApp?.showToast("Cuenta Gmail guardada. Puedes pulsar «Probar» para verificarla.");
          render();
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      smtpForm.append(gmailEmail, gmailAppPwd, btnSaveGmail);
      body.append(smtpForm);

      // Opción avanzada colapsada: OAuth2 PKCE propio de Google Cloud
      const advOAuth = document.createElement("details");
      advOAuth.className = "compact-details";
      advOAuth.style.marginTop = "10px";
      const advSum = document.createElement("summary");
      advSum.className = "details-summary";
      advSum.textContent = "Avanzado: usar OAuth2 propio de Google Cloud (borradores nativos en Gmail)";
      const oauthForm = document.createElement("div");
      oauthForm.className = "account-form";
      const oaEmail = document.createElement("input");
      oaEmail.type = "text";
      oaEmail.placeholder = "Tu correo @gmail.com";
      const oaClient = document.createElement("input");
      oaClient.type = "text";
      oaClient.placeholder = "Client ID OAuth2 de Google (Desktop app)";
      if (oauthDefaults.hasGoogleClientId) oaClient.className = "hidden";
      const btnOa = document.createElement("button");
      btnOa.type = "button";
      btnOa.textContent = "🌐 Conectar por OAuth2";
      btnOa.addEventListener("click", async () => {
        const inv = invoke();
        if (!inv || !oaEmail.value.trim()) return;
        const account = {
          id: `oauth-${Date.now()}`,
          label: `Google OAuth2 (${oaEmail.value.trim()})`,
          kind: "gmail",
          email: oaEmail.value.trim(),
          smtpHost: "",
          smtpPort: 587,
          smtpUsername: oaEmail.value.trim(),
          smtpStarttls: true,
          oauthClientId: oaClient.value.trim(),
          oauthTenant: "common",
        };
        try {
          accounts = await inv("mail_save_account", { account, secret: null });
          rememberAccount(account.id);
          const msg = await inv("mail_oauth_login", { accountId: account.id });
          wizardOpen = false;
          window.dbvApp?.showToast(msg);
          render();
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      oauthForm.append(oaEmail, oaClient, btnOa);
      advOAuth.append(advSum, oauthForm);
      body.append(advOAuth);
    } else if (wizardProvider === "uma") {
      // Flujo OAuth2 PKCE en navegador oficial como opción principal (cero contraseñas!)
      const isGoogle = wizardProvider === "gmail";
      const oauthKind = isGoogle ? "gmail" : "microsoftGraph";
      const providerName = isGoogle ? "Google" : "Microsoft 365";

      const trustNote = document.createElement("p");
      trustNote.className = "card-desc";
      trustNote.style.marginBottom = "10px";
      trustNote.textContent = isGoogle
        ? "Tu contraseña nunca pasa por esta aplicación: se abre la página oficial de Google en tu navegador, autorizas el acceso y los tokens se guardan cifrados en el llavero del SO."
        : "Tu contraseña nunca pasa por esta aplicación: se abre la página oficial de Microsoft en tu navegador, autorizas Microsoft Graph y dispondrás de borradores y envío diferido nativos.";

      const oauthForm = document.createElement("div");
      oauthForm.className = "account-form";

      const emailIn = document.createElement("input");
      emailIn.type = "text";
      emailIn.placeholder = isGoogle ? "Tu correo (ej. usuario@gmail.com)" : "Tu correo (ej. usuario@uma.es)";

      const hasBuiltInClient = isGoogle
        ? oauthDefaults.hasGoogleClientId
        : oauthDefaults.hasMicrosoftClientId;

      const clientIdIn = document.createElement("input");
      clientIdIn.type = "text";
      clientIdIn.placeholder = isGoogle
        ? "Client ID OAuth2 de Google (Desktop app)"
        : "Client ID (Application ID) de Entra ID / Azure";
      if (hasBuiltInClient) {
        clientIdIn.className = "hidden";
      }

      const btnOAuthConnect = document.createElement("button");
      btnOAuthConnect.type = "button";
      btnOAuthConnect.className = "btn-primary";
      btnOAuthConnect.textContent = `🌐 Conectar con ${providerName} en el navegador`;
      btnOAuthConnect.addEventListener("click", async () => {
        const inv = invoke();
        if (!inv || !emailIn.value.trim()) {
          window.dbvApp?.showToast("Introduce tu dirección de correo primero.", "error");
          return;
        }
        const account = {
          id: `oauth-${Date.now()}`,
          label: `${providerName} (${emailIn.value.trim()})`,
          kind: oauthKind,
          email: emailIn.value.trim(),
          smtpHost: "",
          smtpPort: 587,
          smtpUsername: emailIn.value.trim(),
          smtpStarttls: true,
          oauthClientId: clientIdIn.value.trim(),
          oauthTenant: "common",
        };
        try {
          accounts = await inv("mail_save_account", { account, secret: null });
          rememberAccount(account.id);
          window.dbvConsole?.log("info", `Abriendo navegador oficial de ${providerName} para autorizar OAuth2 PKCE…`);
          const msg = await inv("mail_oauth_login", { accountId: account.id });
          wizardOpen = false;
          window.dbvConsole?.log("ok", msg);
          window.dbvApp?.showToast(msg);
          render();
        } catch (err) {
          window.dbvConsole?.log("error", String(err));
          window.dbvApp?.showToast(String(err), "error");
        }
      });

      oauthForm.append(emailIn, clientIdIn, btnOAuthConnect);
      body.append(trustNote, oauthForm);

      // Alternativa secundaria SMTP (colapsada) por si el usuario prefiere Contraseña de aplicación
      const altDetails = document.createElement("details");
      altDetails.className = "compact-details";
      altDetails.style.marginTop = "12px";
      const altSummary = document.createElement("summary");
      altSummary.className = "details-summary";
      altSummary.textContent = `Alternativa rápida: conectar por SMTP (${preset.smtpHost}:587)`;
      const smtpForm = document.createElement("div");
      smtpForm.className = "account-form";
      const smtpEmail = document.createElement("input");
      smtpEmail.type = "text";
      smtpEmail.placeholder = emailIn.placeholder;
      const smtpPwd = document.createElement("input");
      smtpPwd.type = "password";
      smtpPwd.placeholder = isGoogle ? "Contraseña de aplicación de Google" : "Contraseña SMTP (se guarda en llavero)";
      const btnSaveSmtp = document.createElement("button");
      btnSaveSmtp.type = "button";
      btnSaveSmtp.textContent = "Guardar cuenta SMTP";
      btnSaveSmtp.addEventListener("click", async () => {
        const inv = invoke();
        if (!inv || !smtpEmail.value.trim()) return;
        const account = {
          id: `smtp-${Date.now()}`,
          label: `${providerName} SMTP (${smtpEmail.value.trim()})`,
          kind: "smtp",
          email: smtpEmail.value.trim(),
          smtpHost: preset.smtpHost,
          smtpPort: preset.smtpPort,
          smtpUsername: smtpEmail.value.trim(),
          smtpStarttls: true,
          oauthClientId: "",
          oauthTenant: "",
        };
        try {
          accounts = await inv("mail_save_account", { account, secret: smtpPwd.value || null });
          rememberAccount(account.id);
          wizardOpen = false;
          window.dbvApp?.showToast("Cuenta SMTP guardada en el llavero del SO.");
          render();
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });
      smtpForm.append(smtpEmail, smtpPwd, btnSaveSmtp);
      altDetails.append(altSummary, smtpForm);
      body.append(altDetails);
    } else {
      const form = document.createElement("div");
      form.className = "account-form";

      const emailIn = document.createElement("input");
      emailIn.type = "text";
      emailIn.placeholder =
        wizardProvider === "uma"
          ? "Tu correo (ej. usuario@uma.es)"
          : wizardProvider === "gmail"
            ? "Tu correo (ej. usuario@gmail.com)"
            : "Correo remitente";

      const pwdIn = document.createElement("input");
      pwdIn.type = "password";
      pwdIn.placeholder =
        wizardProvider === "gmail"
          ? "Contraseña de aplicación de Google (16 letras)"
          : "Contraseña (se guarda cifrada en el llavero del SO)";

      const labelIn = document.createElement("input");
      labelIn.type = "text";
      labelIn.placeholder = "Nombre corto (ej. Mi correo UMA)";

      let hostIn = null;
      let portIn = null;
      let kindSel = null;

      if (wizardProvider === "customSmtp") {
        kindSel = document.createElement("select");
        for (const [val, lbl] of [
          ["smtp", "SMTP estándar"],
          ["gmail", "Google Gmail API (OAuth2 PKCE)"],
          ["microsoftGraph", "Microsoft 365 Graph (OAuth2 PKCE)"],
        ]) {
          const opt = document.createElement("option");
          opt.value = val;
          opt.textContent = lbl;
          kindSel.append(opt);
        }
        hostIn = document.createElement("input");
        hostIn.type = "text";
        hostIn.placeholder = "Servidor SMTP (o Client ID OAuth2)";
        portIn = document.createElement("input");
        portIn.type = "number";
        portIn.value = "587";
        portIn.style.width = "84px";
        form.append(kindSel, hostIn, portIn);
      }

      const btnSave = document.createElement("button");
      btnSave.type = "button";
      btnSave.className = "btn-primary";
      btnSave.textContent = "Guardar cuenta para siempre";
      btnSave.addEventListener("click", async () => {
        const inv = invoke();
        if (!inv || !emailIn.value.trim()) {
          window.dbvApp?.showToast("Introduce tu dirección de correo.", "error");
          return;
        }
        const kind = kindSel ? kindSel.value : preset.kind;
        const isOAuth = kind === "gmail" || kind === "microsoftGraph";
        const account = {
          id: `acc-${Date.now()}`,
          label: labelIn.value.trim() || `${preset.title.split("(")[0].trim()} — ${emailIn.value.trim()}`,
          kind,
          email: emailIn.value.trim(),
          smtpHost: isOAuth ? "" : (hostIn ? hostIn.value.trim() : preset.smtpHost),
          smtpPort: portIn ? Number(portIn.value) || 587 : preset.smtpPort,
          smtpUsername: emailIn.value.trim(),
          smtpStarttls: true,
          oauthClientId: isOAuth && hostIn ? hostIn.value.trim() : "",
          oauthTenant: "common",
        };
        try {
          accounts = await inv("mail_save_account", {
            account,
            secret: pwdIn.value || null,
          });
          rememberAccount(account.id);
          wizardOpen = false;
          window.dbvConsole?.log("ok", `Cuenta guardada en llavero del SO: ${account.email}`);
          window.dbvApp?.showToast("Cuenta guardada. No tendrás que volver a configurarla.");
          render();
        } catch (err) {
          window.dbvApp?.showToast(String(err), "error");
        }
      });

      form.append(emailIn, pwdIn, labelIn, btnSave);
      body.append(form);
    }

    // Lista de cuentas guardadas para probar o eliminar
    if (accounts.length) {
      const savedTitle = document.createElement("div");
      savedTitle.className = "merge-fields-label";
      savedTitle.style.marginTop = "12px";
      savedTitle.textContent = "Cuentas guardadas en este equipo:";
      const savedList = document.createElement("div");
      savedList.className = "att-list";
      for (const acc of accounts) {
        const row = document.createElement("div");
        row.className = "att-item";
        const info = document.createElement("span");
        info.textContent = `${acc.label} — ${acc.email}`;
        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "6px";

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.textContent = bi("Eliminar", "Remove");
        delBtn.addEventListener("click", async () => {
          const inv = invoke();
          if (!inv) return;
          accounts = await inv("mail_delete_account", { accountId: acc.id });
          if (selectedAccountId === acc.id) {
            selectedAccountId = accounts[0]?.id || "";
          }
          render();
        });
        actions.append(delBtn);
        row.append(info, actions);
        savedList.append(row);
      }
      body.append(savedTitle, savedList);
    }

    card.append(body);
    return card;
  }

  function render() {
    if (!rootEl) return;
    rootEl.className = "send-view";
    rootEl.replaceChildren();
    updateModeBadge();

    // ─── 1. Selector simple de cuenta ya guardada ────────────────────
    const accCard = document.createElement("div");
    accCard.className = "sub-card";
    const accBar = document.createElement("div");
    accBar.className = "view-toolbar";
    accBar.style.marginBottom = "0";

    const accLbl = document.createElement("strong");
    accLbl.textContent = bi("Enviar desde:", "Send from:");

    const accSelect = document.createElement("select");
    accSelect.style.minWidth = "260px";
    if (!accounts.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = bi("(Configura tu cuenta una vez →)", "(Set up your account once →)");
      accSelect.append(opt);
    } else {
      for (const a of accounts) {
        const opt = document.createElement("option");
        opt.value = a.id;
        opt.textContent = `${a.email} · ${a.label}`;
        opt.selected = a.id === selectedAccountId;
        accSelect.append(opt);
      }
    }
    accSelect.addEventListener("change", () => {
      rememberAccount(accSelect.value);
      render();
    });

    const btnTestAcc = document.createElement("button");
    btnTestAcc.type = "button";
    btnTestAcc.disabled = !selectedAccountId;
    btnTestAcc.textContent = bi("Probar", "Test");
    btnTestAcc.addEventListener("click", async () => {
      const inv = invoke();
      if (!inv || !selectedAccountId) return;
      try {
        const msg = await inv("mail_test_account", { accountId: selectedAccountId });
        window.dbvConsole?.log("ok", msg);
        window.dbvApp?.showToast(msg);
      } catch (err) {
        window.dbvConsole?.log("error", String(err));
        window.dbvApp?.showToast(String(err), "error");
      }
    });

    const activeAcc = getSelectedAccount();
    const btnOAuth = document.createElement("button");
    btnOAuth.type = "button";
    btnOAuth.textContent = bi("Iniciar sesión OAuth2", "Sign in with OAuth2");
    btnOAuth.className = activeAcc && (activeAcc.kind === "gmail" || activeAcc.kind === "microsoftGraph") ? "" : "hidden";
    btnOAuth.addEventListener("click", async () => {
      const inv = invoke();
      if (!inv || !selectedAccountId) return;
      try {
        const msg = await inv("mail_oauth_login", { accountId: selectedAccountId });
        window.dbvConsole?.log("ok", msg);
        window.dbvApp?.showToast(msg);
      } catch (err) {
        window.dbvConsole?.log("error", String(err));
        window.dbvApp?.showToast(String(err), "error");
      }
    });

    const btnManage = document.createElement("button");
    btnManage.type = "button";
    btnManage.className = accounts.length ? "" : "btn-primary";
    btnManage.textContent = accounts.length
      ? bi("⚙ Configurar / Añadir cuenta", "⚙ Manage / Add account")
      : bi("+ Configurar cuenta ahora", "+ Set up account now");
    btnManage.addEventListener("click", () => {
      wizardOpen = !wizardOpen;
      render();
    });

    accBar.append(accLbl, accSelect, btnTestAcc, btnOAuth, btnManage);
    accCard.append(accBar);

    // Si aún no hay cuenta guardada pero detectamos cuentas de Outlook en Windows, ofrécelas en 1 clic
    if (!accounts.length && detectedOutlook.length && !wizardOpen) {
      const quickBar = document.createElement("div");
      quickBar.className = "view-toolbar";
      quickBar.style.marginTop = "10px";
      quickBar.style.marginBottom = "0";
      const hint = document.createElement("span");
      hint.className = "pill-ok";
      hint.textContent = "Outlook detectado:";
      quickBar.append(hint);
      for (const olAcc of detectedOutlook) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "field-chip";
        btn.textContent = `Usar ${olAcc.smtpAddress}`;
        btn.addEventListener("click", () => saveOutlookQuickAccount(olAcc));
        quickBar.append(btn);
      }
      accCard.append(quickBar);
    }

    rootEl.append(accCard);
    if (wizardOpen) {
      rootEl.append(renderAccountWizard());
    }

    // ─── 2. Modo de envío (2 tarjetas claras) + Velocidad ────────────
    const modeGrid = document.createElement("div");
    modeGrid.className = "form-grid-2";
    modeGrid.style.marginTop = "14px";

    const cardDraft = document.createElement("button");
    cardDraft.type = "button";
    cardDraft.className = "mode-choice-card" + (draftsOnly ? " active mode-choice-card--draft" : "");
    cardDraft.innerHTML = "";
    const dTitle = document.createElement("strong");
    dTitle.textContent = bi("Solo guardar en Borradores (Recomendado)", "Save as Drafts Only (Recommended)");
    const dDesc = document.createElement("span");
    dDesc.textContent = bi("Crea los correos sin enviarlos para revisarlos tranquilamente antes.", "Creates drafts without sending so you can review them safely first.");
    cardDraft.append(dTitle, dDesc);
    cardDraft.addEventListener("click", () => {
      draftsOnly = true;
      render();
    });

    const cardLive = document.createElement("button");
    cardLive.type = "button";
    cardLive.className = "mode-choice-card" + (!draftsOnly ? " active mode-choice-card--live" : "");
    const lTitle = document.createElement("strong");
    lTitle.textContent = bi("Envío Real a destinatarios", "Live Send to recipients");
    const lDesc = document.createElement("span");
    lDesc.textContent = bi("Envía los correos respetando la velocidad anti-bloqueo (pide confirmación).", "Sends real emails with anti-spam throttling (asks for confirmation).");
    cardLive.append(lTitle, lDesc);
    cardLive.addEventListener("click", () => {
      draftsOnly = false;
      render();
    });
    modeGrid.append(cardDraft, cardLive);
    rootEl.append(modeGrid);

    // ─── 3. Velocidad simplificada + Botón principal de ejecución ────
    const execCard = document.createElement("div");
    execCard.className = "sub-card";

    const speedRow = document.createElement("div");
    speedRow.className = "view-toolbar";
    const speedLbl = document.createElement("strong");
    speedLbl.textContent = bi("Velocidad anti-bloqueo:", "Anti-spam throttling:");
    const seg = document.createElement("div");
    seg.className = "segmented-control";
    const addSpeed = (id, label, cfg) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "segmented-btn" + (speedPreset === id ? " active" : "");
      b.textContent = label;
      b.addEventListener("click", () => {
        speedPreset = id;
        throttle = Object.assign({}, cfg);
        render();
      });
      seg.append(b);
    };
    addSpeed("uma", bi("Seguro institucional (3–5 s)", "Safe institutional (3–5 s)"), { delayMinSecs: 3, delayMaxSecs: 5, batchPauseEvery: 25, batchPauseSecs: 45, maxRetries: 2 });
    addSpeed("conservative", bi("Conservador (6–10 s)", "Conservative (6–10 s)"), { delayMinSecs: 6, delayMaxSecs: 10, batchPauseEvery: 15, batchPauseSecs: 90, maxRetries: 3 });
    addSpeed("fast", bi("Rápido (1–2 s)", "Fast (1–2 s)"), { delayMinSecs: 1, delayMaxSecs: 2, batchPauseEvery: 50, batchPauseSecs: 20, maxRetries: 2 });
    speedRow.append(speedLbl, seg);

    const execBar = document.createElement("div");
    execBar.className = "view-toolbar";
    execBar.style.marginBottom = "0";

    const btnRun = document.createElement("button");
    btnRun.type = "button";
    btnRun.className = draftsOnly ? "btn-primary" : "danger";
    btnRun.textContent = draftsOnly
      ? bi("Generar Borradores del lote", "Generate Batch Drafts")
      : bi("Lanzar Envío Real", "Launch Live Send");
    btnRun.addEventListener("click", () => runBatch(null));

    const btnPause = document.createElement("button");
    btnPause.type = "button";
    btnPause.textContent = bi("Pausar", "Pause");
    btnPause.addEventListener("click", () => invoke()?.("batch_control_action", { action: "pause" }));

    const btnResume = document.createElement("button");
    btnResume.type = "button";
    btnResume.textContent = bi("Reanudar", "Resume");
    btnResume.addEventListener("click", () => invoke()?.("batch_control_action", { action: "resume" }));

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.textContent = bi("Cancelar", "Cancel");
    btnCancel.addEventListener("click", () => invoke()?.("batch_control_action", { action: "cancel" }));

    const failedIds = lastOutcomes.filter((o) => o.status === "error").map((o) => o.rowIndex);
    const btnRetry = document.createElement("button");
    btnRetry.type = "button";
    btnRetry.disabled = failedIds.length === 0;
    btnRetry.textContent = bi(`Reintentar fallidos (${failedIds.length})`, `Retry failed (${failedIds.length})`);
    btnRetry.addEventListener("click", () => runBatch(failedIds));

    const btnCsv = document.createElement("button");
    btnCsv.type = "button";
    btnCsv.disabled = lastOutcomes.length === 0;
    btnCsv.textContent = bi("Exportar CSV", "Export CSV");
    btnCsv.addEventListener("click", () => exportReport("csv"));

    const btnJson = document.createElement("button");
    btnJson.type = "button";
    btnJson.disabled = lastOutcomes.length === 0;
    btnJson.textContent = bi("Exportar JSON", "Export JSON");
    btnJson.addEventListener("click", () => exportReport("json"));

    execBar.append(btnRun, btnPause, btnResume, btnCancel, btnRetry, btnCsv, btnJson);
    execCard.append(speedRow, execBar);
    rootEl.append(execCard);

    // ─── 4. Opciones avanzadas en acordeón (números finos, diferido, MCP) ─
    const advDetails = document.createElement("details");
    advDetails.className = "sub-card";
    const advSummary = document.createElement("summary");
    advSummary.className = "details-summary";
    advSummary.textContent = bi(
      "Opciones avanzadas: ajuste manual de velocidad, envío diferido y servidor MCP",
      "Advanced options: custom throttling, deferred send, and MCP server"
    );
    advDetails.append(advSummary);

    const thrInputs = document.createElement("div");
    thrInputs.className = "form-grid-4";
    thrInputs.style.marginTop = "12px";
    const mkNum = (lbl, val, onSet) => {
      const wrap = document.createElement("label");
      wrap.className = "form-group";
      const sp = document.createElement("span");
      sp.textContent = lbl;
      const inp = document.createElement("input");
      inp.type = "number";
      inp.min = "0";
      inp.value = String(val);
      inp.addEventListener("input", () => onSet(Math.max(0, Number(inp.value) || 0)));
      wrap.append(sp, inp);
      return wrap;
    };
    thrInputs.append(
      mkNum(bi("Espera mín. (s)", "Min delay (s)"), throttle.delayMinSecs, (v) => { throttle.delayMinSecs = v; }),
      mkNum(bi("Espera máx. (s)", "Max delay (s)"), throttle.delayMaxSecs, (v) => { throttle.delayMaxSecs = v; }),
      mkNum(bi("Pausa larga cada N", "Long pause every N"), throttle.batchPauseEvery, (v) => { throttle.batchPauseEvery = v; }),
      mkNum(bi("Pausa larga (s)", "Long pause (s)"), throttle.batchPauseSecs, (v) => { throttle.batchPauseSecs = v; })
    );

    const defRow = document.createElement("div");
    defRow.className = "view-toolbar";
    const defLbl = document.createElement("label");
    defLbl.className = "inline-field";
    defLbl.textContent = bi("Envío diferido (Graph / Outlook): ", "Deferred send (Graph / Outlook): ");
    const defIn = document.createElement("input");
    defIn.id = "send-deferred-at";
    defIn.type = "datetime-local";
    defLbl.append(defIn);

    const mcpStatus = document.createElement("span");
    mcpStatus.className = mcpPort ? "pill-ok" : "stats-pill";
    mcpStatus.textContent = mcpPort ? `MCP HTTP: 127.0.0.1:${mcpPort}` : bi("MCP HTTP detenido", "MCP HTTP stopped");
    const btnMcp = document.createElement("button");
    btnMcp.type = "button";
    btnMcp.textContent = mcpPort ? bi("Detener MCP", "Stop MCP") : bi("Activar MCP HTTP (3847)", "Start MCP HTTP (3847)");
    btnMcp.addEventListener("click", async () => {
      const inv = invoke();
      if (!inv) return;
      try {
        mcpPort = await inv("mcp_toggle_http_server", { enable: !mcpPort, port: 3847 });
        window.dbvConsole?.log(
          "info",
          mcpPort ? `Servidor MCP HTTP activo en http://127.0.0.1:${mcpPort}/mcp` : "Servidor MCP detenido."
        );
        render();
      } catch (err) {
        window.dbvApp?.showToast(String(err), "error");
      }
    });
    defRow.append(defLbl, mcpStatus, btnMcp);

    advDetails.append(thrInputs, defRow);
    rootEl.append(advDetails);
  }

  async function init() {
    rootEl = document.querySelector("#send-view-root");
    document.addEventListener("dbv-lang-changed", () => render());
    await loadAccounts();
    render();
  }

  window.dbvSendView = { init, getThrottle, getSelectedAccount, isDraftsOnly, render };
})();