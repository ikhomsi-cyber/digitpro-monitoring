import {
  appThemeUsesDark,
  HIWAY_LIGHT_BACKGROUND,
  appThemeBackgroundColor,
  appThemeChromeColor,
  parseAppColorTheme
} from "@/lib/app-color-theme";

/** Synchronise theme-color iOS / Safari avec le thème actif. */
export function syncAppChromeTheme(dark: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const appTheme = parseAppColorTheme(root.dataset.colorTheme);
  root.dataset.preferredDark = dark ? "1" : "0";
  const hiway = root.dataset.designMode === "hiway-clone";
  dark = !hiway && appThemeUsesDark(appTheme, dark);
  root.classList.toggle("dark",dark);
  root.style.colorScheme = dark ? "dark" : "light";
  root.style.backgroundColor = hiway ? HIWAY_LIGHT_BACKGROUND : appThemeBackgroundColor(appTheme, dark);
  const theme = hiway ? HIWAY_LIGHT_BACKGROUND : appThemeChromeColor(appTheme, dark);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", theme);
  window.dispatchEvent(new Event("app-appearance-change"));
}
