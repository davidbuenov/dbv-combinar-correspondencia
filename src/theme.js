// =============================================================================
// dbv-combinar-correspondencia — Motor de 10 temas curados + personalizado (familia DBV)
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-13

(function () {
  const STORAGE_KEY = "dbv-combinar:theme-id";
  const SLOTS_STORAGE_KEY = "dbv-combinar:theme-slots";
  const CUSTOM_STORAGE_KEY = "dbv-combinar:custom-theme";

  const DEFAULT_THEME_SLOTS = ["catppuccin-mocha", "dark", "sepia"];

  const THEME_ICONS = {
    dark: "🌙",
    light: "☀️",
    sepia: "📜",
    "high-contrast": "◐",
    nord: "❄",
    dracula: "🦇",
    "catppuccin-mocha": "☕",
    "catppuccin-latte": "🥛",
    "solarized-dark": "🌊",
    "gruvbox-dark": "🌲",
    custom: "🎨",
  };

  const CUSTOM_THEME_KEYS = [
    "--bg-primary",
    "--bg-secondary",
    "--bg-tertiary",
    "--text-primary",
    "--text-secondary",
    "--text-muted",
    "--accent",
    "--accent-hover",
    "--border",
    "--code-bg",
    "--code-keyword",
    "--code-string",
  ];

  const CURATED_THEMES = [
    {
      id: "dark",
      labelKey: "theme.dark",
      isDark: true,
      tokens: {
        "--bg-primary": "#0d1117",
        "--bg-secondary": "#161b22",
        "--bg-tertiary": "#21262d",
        "--text-primary": "#f0f6fc",
        "--text-secondary": "#9da7b3",
        "--text-muted": "#848d97",
        "--accent": "#58a6ff",
        "--accent-hover": "#79c0ff",
        "--border": "#30363d",
        "--code-bg": "#161b22",
        "--code-keyword": "#e2a8ff",
        "--code-string": "#85e89d",
      },
    },
    {
      id: "light",
      labelKey: "theme.light",
      isDark: false,
      tokens: {
        "--bg-primary": "#ffffff",
        "--bg-secondary": "#f6f8fa",
        "--bg-tertiary": "#eaeef2",
        "--text-primary": "#1f2328",
        "--text-secondary": "#57606a",
        "--text-muted": "#636c76",
        "--accent": "#0969da",
        "--accent-hover": "#0550ae",
        "--border": "#d0d7de",
        "--code-bg": "#f6f8fa",
        "--code-keyword": "#cf222e",
        "--code-string": "#0a3069",
      },
    },
    {
      id: "sepia",
      labelKey: "theme.sepia",
      isDark: false,
      tokens: {
        "--bg-primary": "#faf3e0",
        "--bg-secondary": "#f2e8cc",
        "--bg-tertiary": "#e8d9b5",
        "--text-primary": "#3b2c1a",
        "--text-secondary": "#6b5240",
        "--text-muted": "#765c47",
        "--accent": "#8b4513",
        "--accent-hover": "#6b340f",
        "--border": "#d4bc8a",
        "--code-bg": "#f2e8cc",
        "--code-keyword": "#9a3324",
        "--code-string": "#46613e",
      },
    },
    {
      id: "high-contrast",
      labelKey: "theme.highContrast",
      isDark: true,
      tokens: {
        "--bg-primary": "#000000",
        "--bg-secondary": "#0c0c0c",
        "--bg-tertiary": "#1c1c1c",
        "--text-primary": "#ffffff",
        "--text-secondary": "#e2e8f0",
        "--text-muted": "#b8c2cc",
        "--accent": "#4dabff",
        "--accent-hover": "#82c8ff",
        "--border": "#6b7280",
        "--code-bg": "#0c0c0c",
        "--code-keyword": "#ff7edb",
        "--code-string": "#72f1b8",
      },
    },
    {
      id: "nord",
      labelKey: "theme.nord",
      isDark: true,
      tokens: {
        "--bg-primary": "#2e3440",
        "--bg-secondary": "#3b4252",
        "--bg-tertiary": "#434c5e",
        "--text-primary": "#eceff4",
        "--text-secondary": "#d8dee9",
        "--text-muted": "#aeb9cc",
        "--accent": "#88c0d0",
        "--accent-hover": "#8fbcbb",
        "--border": "#4c566a",
        "--code-bg": "#3b4252",
        "--code-keyword": "#9ec0e6",
        "--code-string": "#a3be8c",
      },
    },
    {
      id: "dracula",
      labelKey: "theme.dracula",
      isDark: true,
      tokens: {
        "--bg-primary": "#282a36",
        "--bg-secondary": "#21222c",
        "--bg-tertiary": "#343746",
        "--text-primary": "#f8f8f2",
        "--text-secondary": "#cbd2e6",
        "--text-muted": "#98a2c7",
        "--accent": "#bd93f9",
        "--accent-hover": "#d1b3ff",
        "--border": "#44475a",
        "--code-bg": "#21222c",
        "--code-keyword": "#ff79c6",
        "--code-string": "#f1fa8c",
      },
    },
    {
      id: "catppuccin-mocha",
      labelKey: "theme.catppuccinMocha",
      isDark: true,
      tokens: {
        "--bg-primary": "#1e1e2e",
        "--bg-secondary": "#181825",
        "--bg-tertiary": "#313244",
        "--text-primary": "#cdd6f4",
        "--text-secondary": "#bac2de",
        "--text-muted": "#9399b2",
        "--accent": "#89b4fa",
        "--accent-hover": "#b4befe",
        "--border": "#45475a",
        "--code-bg": "#181825",
        "--code-keyword": "#cba6f7",
        "--code-string": "#a6e3a1",
      },
    },
    {
      id: "catppuccin-latte",
      labelKey: "theme.catppuccinLatte",
      isDark: false,
      tokens: {
        "--bg-primary": "#eff1f5",
        "--bg-secondary": "#e6e9ef",
        "--bg-tertiary": "#dce0e8",
        "--text-primary": "#2e3248",
        "--text-secondary": "#4c4f69",
        "--text-muted": "#6c6f85",
        "--accent": "#1e66f5",
        "--accent-hover": "#1750c4",
        "--border": "#bcc0cc",
        "--code-bg": "#e6e9ef",
        "--code-keyword": "#7830c9",
        "--code-string": "#2c6d24",
      },
    },
    {
      id: "solarized-dark",
      labelKey: "theme.solarizedDark",
      isDark: true,
      tokens: {
        "--bg-primary": "#002b36",
        "--bg-secondary": "#073642",
        "--bg-tertiary": "#0c4654",
        "--text-primary": "#eee8d5",
        "--text-secondary": "#b9c4c2",
        "--text-muted": "#8ea0a0",
        "--accent": "#3ea1e6",
        "--accent-hover": "#62b6f0",
        "--border": "#175160",
        "--code-bg": "#073642",
        "--code-keyword": "#a2be1a",
        "--code-string": "#39bfb2",
      },
    },
    {
      id: "gruvbox-dark",
      labelKey: "theme.gruvboxDark",
      isDark: true,
      tokens: {
        "--bg-primary": "#282828",
        "--bg-secondary": "#1d2021",
        "--bg-tertiary": "#3c3836",
        "--text-primary": "#ebdbb2",
        "--text-secondary": "#d5c4a1",
        "--text-muted": "#a89984",
        "--accent": "#83a598",
        "--accent-hover": "#8ec07c",
        "--border": "#504945",
        "--code-bg": "#1d2021",
        "--code-keyword": "#fb6f5f",
        "--code-string": "#b8bb26",
      },
    },
  ];

  const CURATED_BY_ID = new Map(CURATED_THEMES.map((item) => [item.id, item]));
  const ALL_THEME_IDS = [...CURATED_THEMES.map((item) => item.id), "custom"];
  const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

  function normalizeHex(hex) {
    if (typeof hex !== "string") return null;
    const match = HEX_COLOR_RE.exec(hex.trim());
    if (!match) return null;
    const body = match[1];
    if (body.length === 3) {
      return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`.toLowerCase();
    }
    return `#${body.toLowerCase()}`;
  }

  function relativeLuminance(hex) {
    const full = normalizeHex(hex);
    if (!full) return null;
    const channels = [0, 2, 4].map((offset) => {
      const c = Number.parseInt(full.slice(1 + offset, 3 + offset), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function contrastRatio(fgHex, bgHex) {
    const l1 = relativeLuminance(fgHex);
    const l2 = relativeLuminance(bgHex);
    if (l1 === null || l2 === null) return 1;
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function isDarkHex(hex) {
    const lum = relativeLuminance(hex);
    return lum === null ? true : lum <= 0.18;
  }

  function loadCustomTheme() {
    const fallback = Object.assign({}, CURATED_BY_ID.get("dark").tokens);
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const key of CUSTOM_THEME_KEYS) {
          const hex = normalizeHex(parsed[key]);
          if (hex) fallback[key] = hex;
        }
      }
    } catch (_) {
      // Sin almacenamiento o JSON dañado.
    }
    return fallback;
  }

  function loadThemeSlots() {
    try {
      const raw = localStorage.getItem(SLOTS_STORAGE_KEY);
      if (!raw) return DEFAULT_THEME_SLOTS.slice();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((id) => ALL_THEME_IDS.includes(id))) {
        return parsed.slice();
      }
    } catch (_) {}
    return DEFAULT_THEME_SLOTS.slice();
  }

  function detectInitialTheme() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored && ALL_THEME_IDS.includes(stored)) return stored;
    } catch (_) {}
    const prefersDark =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "catppuccin-mocha" : "light";
  }

  let customTokens = loadCustomTheme();
  let themeSlots = loadThemeSlots();
  let currentTheme = detectInitialTheme();

  function getThemeDescriptor(id) {
    if (id === "custom") {
      return {
        id: "custom",
        labelKey: "theme.custom",
        icon: THEME_ICONS.custom,
        isDark: isDarkHex(customTokens["--bg-primary"]),
        tokens: Object.assign({}, customTokens),
      };
    }
    const base = CURATED_BY_ID.get(id) || CURATED_BY_ID.get("dark");
    return {
      id: base.id,
      labelKey: base.labelKey,
      icon: THEME_ICONS[base.id] || "🎨",
      isDark: base.isDark,
      tokens: Object.assign({}, base.tokens),
    };
  }

  function applyTheme() {
    const desc = getThemeDescriptor(currentTheme);
    const root = document.documentElement;
    root.dataset.themeId = desc.id;
    root.dataset.theme = desc.isDark ? "dark" : "light";
    for (const [key, val] of Object.entries(desc.tokens)) {
      root.style.setProperty(key, val);
    }
    const onAccent = isDarkHex(desc.tokens["--accent"]) ? "#ffffff" : "#0b1120";
    root.style.setProperty("--on-accent", onAccent);
    root.style.colorScheme = desc.isDark ? "dark" : "light";
    document.dispatchEvent(
      new CustomEvent("dbv-theme-changed", {
        detail: { id: desc.id, isDark: desc.isDark, slots: themeSlots.slice() },
      })
    );
  }

  function setTheme(themeId) {
    if (!ALL_THEME_IDS.includes(themeId)) return;
    currentTheme = themeId;
    try { localStorage.setItem(STORAGE_KEY, themeId); } catch (_) {}
    applyTheme();
  }

  function getTheme() {
    return currentTheme;
  }

  function getThemeSlots() {
    return themeSlots.slice();
  }

  function setThemeSlot(index, themeId) {
    if (index < 0 || index > 2 || !ALL_THEME_IDS.includes(themeId)) return;
    themeSlots[index] = themeId;
    try { localStorage.setItem(SLOTS_STORAGE_KEY, JSON.stringify(themeSlots)); } catch (_) {}
    document.dispatchEvent(new CustomEvent("dbv-theme-slots-changed", { detail: { slots: themeSlots.slice() } }));
  }

  function getCustomTheme() {
    return Object.assign({}, customTokens);
  }

  function setCustomTheme(partial) {
    if (!partial || typeof partial !== "object") return;
    for (const [key, val] of Object.entries(partial)) {
      if (CUSTOM_THEME_KEYS.includes(key)) {
        const hex = normalizeHex(val);
        if (hex) customTokens[key] = hex;
      }
    }
    try { localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(customTokens)); } catch (_) {}
    if (currentTheme === "custom") applyTheme();
  }

  function resetCustomTheme(baseId) {
    const base = CURATED_BY_ID.get(baseId) || CURATED_BY_ID.get("dark");
    customTokens = Object.assign({}, base.tokens);
    try { localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(customTokens)); } catch (_) {}
    if (currentTheme === "custom") applyTheme();
  }

  applyTheme();

  window.dbvTheme = {
    ALL_THEME_IDS,
    CURATED_THEMES,
    THEME_ICONS,
    contrastRatio,
    getTheme,
    setTheme,
    getThemeDescriptor,
    getThemeSlots,
    setThemeSlot,
    getCustomTheme,
    setCustomTheme,
    resetCustomTheme,
    applyTheme,
  };
})();
