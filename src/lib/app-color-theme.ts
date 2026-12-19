import { DARK_MODE_LOCAL_STORAGE_KEY } from "./dark-mode-flag";

export const APP_COLOR_THEME_STORAGE_KEY = "digitpro-color-theme";
export const APP_DESIGN_MODE_STORAGE_KEY = "digitpro-design-mode";
export const HIWAY_LIGHT_BACKGROUND = "#F9F8FD";

export type AppDesignMode = "digitpro" | "hiway-clone";

export function parseAppDesignMode(value: string | null | undefined): AppDesignMode {
  return value === "hiway-clone" ? value : "digitpro";
}

export const APP_COLOR_THEMES = [
  {
    id: "emerald",
    label: "Émeraude",
    description: "Signature DigitPro",
    swatch: "#34d399"
  },
  {
    id: "sapphire",
    label: "Saphir",
    description: "Bleu financier",
    swatch: "#38bdf8"
  },
  {
    id: "amethyst",
    label: "Améthyste",
    description: "Violet profond",
    swatch: "#a78bfa"
  },
  {
    id: "coral",
    label: "Corail",
    description: "Énergie premium",
    swatch: "#fb7185"
  },
  {
    id: "pearl",
    label: "Gris perle",
    description: "Neutre et lumineux",
    swatch: "#94a3b8"
  },
  {
    id: "mist",
    label: "Gris clair",
    description: "Minimal et très doux",
    swatch: "#cbd5e1"
  },
  {
    id: "cloud",
    label: "Gris nuage",
    description: "Gris doux et lumineux",
    swatch: "#e1e6ed"
  },
  {
    id: "sand",
    label: "Sable",
    description: "Beige très clair",
    swatch: "#c6a36a"
  }
] as const;

export type AppColorTheme = (typeof APP_COLOR_THEMES)[number]["id"];

export const DEFAULT_APP_COLOR_THEME: AppColorTheme = "emerald";

const APP_THEME_COLOR_VALUES: Record<AppColorTheme, { light: string; darkBackground: string; darkChrome: string }> = {
  emerald: { light: "#EDF7F2", darkBackground: "#0B211A", darkChrome: "#124633" },
  sapphire: { light: "#F5F7FF", darkBackground: "#07152f", darkChrome: "#123f7a" },
  amethyst: { light: "#F8F5FF", darkBackground: "#1c1033", darkChrome: "#4c277a" },
  coral: { light: "#FFF6F5", darkBackground: "#2a1119", darkChrome: "#74293d" },
  pearl: { light: "#F6F7F9", darkBackground: "#121820", darkChrome: "#334155" },
  mist: { light: "#F8FAFC", darkBackground: "#17202b", darkChrome: "#475569" },
  cloud: { light: "#EDF0F4", darkBackground: "#EDF0F4", darkChrome: "#EDF0F4" },
  sand: { light: "#FBF8F1", darkBackground: "#211B12", darkChrome: "#655136" }
};

export function parseAppColorTheme(value: string | null | undefined): AppColorTheme {
  return APP_COLOR_THEMES.some((theme) => theme.id === value)
    ? (value as AppColorTheme)
    : DEFAULT_APP_COLOR_THEME;
}

export function appThemeChromeColor(theme: AppColorTheme, dark: boolean): string {
  const palette = APP_THEME_COLOR_VALUES[theme];
  return dark ? palette.darkChrome : palette.light;
}

export function appThemeBackgroundColor(theme: AppColorTheme, dark: boolean): string {
  const palette = APP_THEME_COLOR_VALUES[theme];
  return dark ? palette.darkBackground : palette.light;
}

/** Gris nuage is an intentionally light palette. */
export function appThemeUsesDark(theme: AppColorTheme, requestedDark: boolean): boolean {
  return theme !== "cloud" && requestedDark;
}

/** Same palette and preference rules at first paint and after a settings change. */
export const APP_APPEARANCE_BOOTSTRAP = `try {
  var root = document.documentElement;
  var path = window.location.pathname;
  var monitoring = path === '/dashboard' || path.startsWith('/dashboard/') || path === '/categorisation';
  var read = function(key) { try { return window.localStorage.getItem(key); } catch { return null; } };
  var themes = ${JSON.stringify(APP_THEME_COLOR_VALUES)};
  var id = read(${JSON.stringify(APP_COLOR_THEME_STORAGE_KEY)});
  if (!Object.prototype.hasOwnProperty.call(themes, id)) id = ${JSON.stringify(DEFAULT_APP_COLOR_THEME)};
  var savedDark = read(${JSON.stringify(DARK_MODE_LOCAL_STORAGE_KEY)});
  var preferredDark = savedDark === null ? monitoring : savedDark === '1';
  var design = read(${JSON.stringify(APP_DESIGN_MODE_STORAGE_KEY)}) === 'hiway-clone' ? 'hiway-clone' : 'digitpro';
  var dark = id !== 'cloud' && design !== 'hiway-clone' && preferredDark;
  var hiway = ${JSON.stringify(HIWAY_LIGHT_BACKGROUND)};
  var palette = themes[id];
  root.dataset.colorTheme = id;
  root.dataset.designMode = design;
  root.dataset.preferredDark = preferredDark ? '1' : '0';
  root.classList.toggle('dark', dark);
  root.classList.toggle('privacy-blur', read('privacyBlur') === '1');
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.style.backgroundColor = design === 'hiway-clone' ? hiway : (dark ? palette.darkBackground : palette.light);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', design === 'hiway-clone' ? hiway : (dark ? palette.darkChrome : palette.light));
} catch {}`;
