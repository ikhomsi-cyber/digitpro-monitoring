"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Palette } from "lucide-react";
import { clsx } from "clsx";
import {
  APP_COLOR_THEMES,
  APP_DESIGN_MODE_STORAGE_KEY,
  APP_COLOR_THEME_STORAGE_KEY,
  DEFAULT_APP_COLOR_THEME,
  parseAppColorTheme,
  parseAppDesignMode,
  type AppDesignMode,
  type AppColorTheme
} from "@/lib/app-color-theme";
import {DARK_MODE_LOCAL_STORAGE_KEY} from "@/lib/dark-mode-flag";
import { syncAppChromeTheme } from "@/lib/sync-app-chrome-theme";

function readThemeFromDom(): AppColorTheme {
  if (typeof document === "undefined") return DEFAULT_APP_COLOR_THEME;
  return parseAppColorTheme(document.documentElement.dataset.colorTheme);
}

export function AppColorThemePicker() {
  const [theme, setTheme] = useState<AppColorTheme>(DEFAULT_APP_COLOR_THEME);
  const [designMode, setDesignMode] = useState<AppDesignMode>("digitpro");

  useEffect(() => {
    setTheme(readThemeFromDom());
    setDesignMode(parseAppDesignMode(document.documentElement.dataset.designMode));
  }, []);

  const selectTheme = useCallback((nextTheme: AppColorTheme) => {
    const root = document.documentElement;
    root.dataset.colorTheme = nextTheme;
    let preferredDark = root.dataset.preferredDark === "1";
    try {
      window.localStorage.setItem(APP_COLOR_THEME_STORAGE_KEY, nextTheme);
      const savedDark = window.localStorage.getItem(DARK_MODE_LOCAL_STORAGE_KEY);
      if (savedDark !== null) preferredDark = savedDark === "1";
    } catch {
      /* Le changement reste actif pour la session en cours. */
    }
    syncAppChromeTheme(preferredDark);
    setTheme(nextTheme);
  }, []);

  const selectDesignMode = useCallback((mode: AppDesignMode) => {
    const root = document.documentElement;
    root.dataset.designMode = mode;
    try {
      window.localStorage.setItem(APP_DESIGN_MODE_STORAGE_KEY, mode);
    } catch {
      /* Le choix reste actif jusqu’au prochain chargement. */
    }
    syncAppChromeTheme(root.dataset.preferredDark === "1");
    setDesignMode(mode);
  }, []);

  return (
    <div className="border-t border-ink-100 pt-4 dark:border-white/[0.06]">
      <label htmlFor="app-design-mode" className="block text-sm font-semibold text-ink-900 dark:text-white">
        Mode design
      </label>
      <p id="app-design-description" className="text-xs text-ink-500 dark:text-white/45">
        Hiway Clone change uniquement l’interface. Tes chiffres et fonctionnalités restent les mêmes.
      </p>
      <select
        id="app-design-mode"
        aria-describedby="app-design-description"
        value={designMode}
        onChange={(event) => selectDesignMode(parseAppDesignMode(event.target.value))}
        className="mt-2 mb-5 min-h-11 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-900 dark:border-white/15 dark:bg-[var(--dp-surface)] dark:text-white"
      >
        <option value="digitpro">DigitPro</option>
        <option value="hiway-clone">Hiway Clone</option>
      </select>
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink-100 text-ink-600 dark:bg-white/[0.06] dark:text-white/70">
          <Palette className="h-4 w-4" aria-hidden />
        </span>
        <span>
          <span className="block text-sm font-semibold text-ink-900 dark:text-white">Couleur de l’application</span>
          <span className="block text-xs text-ink-500 dark:text-white/45">{designMode === "hiway-clone" ? "Ta palette DigitPro est conservée pour ton retour." : "S’applique au tableau de bord et à la navigation"}</span>
        </span>
      </div>

      <div role="radiogroup" aria-label="Couleur de l’application" className="mt-4 grid grid-cols-2 gap-2">
        {APP_COLOR_THEMES.map((option) => {
          const selected = option.id === theme;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => selectTheme(option.id)}
              className={clsx(
                "relative flex min-h-[4.5rem] items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:ring-[var(--dp-accent)] dark:focus-visible:ring-offset-[var(--dp-surface)]",
                selected
                  ? "border-[var(--app-accent)] bg-[var(--app-accent-soft)] shadow-[0_10px_24px_-18px_var(--app-accent-glow)]"
                  : "border-ink-200 bg-white hover:border-ink-300 dark:border-white/[0.1] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]"
              )}
            >
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl shadow-inner"
                style={{ background: option.id === "cloud" ? "linear-gradient(135deg,#edf0f4,#cfd6e0)" : `linear-gradient(135deg, ${option.swatch}, color-mix(in srgb, ${option.swatch} 58%, #111827))` }}
                aria-hidden
              >
                {selected ? <Check className={option.id === "cloud" ? "h-4 w-4 text-slate-600" : "h-4 w-4 text-white"} strokeWidth={2.5} /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink-900 dark:text-white">{option.label}</span>
                <span className="block truncate text-[11px] text-ink-500 dark:text-white/45">{option.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
