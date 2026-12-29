import { runInNewContext } from "node:vm";
import { DARK_MODE_LOCAL_STORAGE_KEY } from "@/lib/dark-mode-flag";
import { describe, expect, it } from "vitest";
import {
  APP_APPEARANCE_BOOTSTRAP, APP_COLOR_THEMES, APP_COLOR_THEME_STORAGE_KEY, DEFAULT_APP_COLOR_THEME,
  appThemeBackgroundColor,
  appThemeChromeColor,
  parseAppColorTheme
} from "@/lib/app-color-theme";

describe("app color themes", () => {
  it("keeps supported themes and falls back safely", () => {
    expect(parseAppColorTheme("sapphire")).toBe("sapphire");
    expect(parseAppColorTheme("pearl")).toBe("pearl");
    expect(parseAppColorTheme("mist")).toBe("mist");
    expect(parseAppColorTheme("cloud")).toBe("cloud");
    expect(parseAppColorTheme("unknown")).toBe(DEFAULT_APP_COLOR_THEME);
    expect(parseAppColorTheme(null)).toBe(DEFAULT_APP_COLOR_THEME);
  });

  it("uses distinct colors for light and dark app chrome", () => {
    expect(appThemeChromeColor("amethyst", true)).not.toBe(appThemeChromeColor("amethyst", false));
    expect(appThemeBackgroundColor("coral", true)).not.toBe(appThemeBackgroundColor("coral", false));
  });
});



function bootAppearance(color: string | null, dark: string | null, pathname = "/dashboard", design: string | null = null) {
  const toggles = new Map<string, boolean>();
  const root = {
    dataset: {} as Record<string, string>,
    style: {} as Record<string, string>,
    classList: { toggle: (key: string, value: boolean) => toggles.set(key, value) }
  };
  const attributes = new Map<string, string>();
  const meta = { setAttribute: (key: string, value: string) => attributes.set(key, value) };
  const tags: typeof meta[] = [];
  runInNewContext(APP_APPEARANCE_BOOTSTRAP, {
    document: {
      documentElement: root,
      querySelector: () => tags[0] ?? null,
      createElement: () => meta,
      head: { appendChild: (node: typeof meta) => tags.push(node) }
    },
    window: {
      location: { pathname },
      localStorage: {
        getItem: (key: string) => ({
          [APP_COLOR_THEME_STORAGE_KEY]: color,
          "digitpro-design-mode": design,
          [DARK_MODE_LOCAL_STORAGE_KEY]: dark,
          privacyBlur: "1"
        })[key] ?? null
      }
    }
  });
  return { root, toggles, meta: attributes.get("content"), metaCount: tags.length };
}

describe("first paint uses the saved appearance", () => {
  for (const { id } of APP_COLOR_THEMES) {
    for (const dark of [false, true]) {
      it(`loads ${id} in ${dark ? "dark" : "light"} without a blue override`, () => {
        const { root, toggles, meta, metaCount } = bootAppearance(id, dark ? "1" : "0");
        const effectiveDark = dark;
        expect(root.dataset.colorTheme).toBe(id);
        expect(root.dataset.preferredDark).toBe(dark ? "1" : "0");
        expect(toggles.get("dark")).toBe(effectiveDark);
        expect(toggles.get("privacy-blur")).toBe(true);
        expect(root.style.backgroundColor).toBe(appThemeBackgroundColor(id, effectiveDark));
        expect(metaCount).toBe(1);
        expect(meta).toBe(appThemeChromeColor(id, effectiveDark));
      });
    }
  }

  it("uses safe defaults when the saved palette is invalid", () => {
    const { root, toggles } = bootAppearance("__proto__", null);
    expect(root.dataset.colorTheme).toBe(DEFAULT_APP_COLOR_THEME);
    expect(toggles.get("dark")).toBe(true);
    expect(bootAppearance(null, null, "/login").toggles.get("dark")).toBe(false);
  });
});


it("ignores the retired clone setting and preserves the DigitPro palette", () => {
  const { root, meta } = bootAppearance("amethyst", "1", "/dashboard", "hiway-clone");
  expect(root.style.backgroundColor).toBe(appThemeBackgroundColor("amethyst", true));
  expect(meta).toBe(appThemeChromeColor("amethyst", true));
});
