import "@fontsource-variable/spline-sans/wght.css";
import "@fontsource-variable/spline-sans-mono/wght.css";
import "./theme.css";
import type { Settings, ThemeId } from "../../settings/schema.ts";
import { THEMES } from "./themes.ts";

export { THEMES, type Theme } from "./themes.ts";

interface Font {
  readonly family: string;
  readonly fallback: string;
  /** Absent for the two families that come with the page. */
  readonly load?: () => Promise<unknown>;
}

const FONTS: Readonly<Record<Settings["font"], Font>> = {
  "spline sans mono": { family: "Spline Sans Mono Variable", fallback: "ui-monospace, monospace" },
  "jetbrains mono": {
    family: "JetBrains Mono Variable",
    fallback: "ui-monospace, monospace",
    load: () => import("@fontsource-variable/jetbrains-mono/wght.css"),
  },
  "ibm plex mono": {
    family: "IBM Plex Mono",
    fallback: "ui-monospace, monospace",
    load: () =>
      Promise.all([
        import("@fontsource/ibm-plex-mono/latin-400.css"),
        import("@fontsource/ibm-plex-mono/latin-600.css"),
      ]),
  },
  "commit mono": {
    family: "Commit Mono",
    fallback: "ui-monospace, monospace",
    load: () =>
      Promise.all([
        import("@fontsource/commit-mono/latin-400.css"),
        import("@fontsource/commit-mono/latin-600.css"),
      ]),
  },
  "spline sans": { family: "Spline Sans Variable", fallback: "system-ui, sans-serif" },
};

const SIZES: Readonly<Record<Settings["size"], string>> = {
  small: "1.375rem",
  medium: "1.75rem",
  large: "2.25rem",
  huge: "3rem",
};

let shownTheme: ThemeId | undefined;
let wantedFont: Settings["font"] | undefined;

/**
 * Writes theme, font and text size to <html>. Fonts other than the default load on demand, and
 * the page keeps its old font until the new one is ready, so `--font-type` can change later than
 * this call.
 */
export function applyAppearance(settings: Pick<Settings, "theme" | "font" | "size">): void {
  applyTheme(settings.theme);
  document.documentElement.style.setProperty("--type-size", SIZES[settings.size]);
  void applyFont(settings.font);
}

function applyTheme(id: ThemeId): void {
  if (id === shownTheme) return;
  const root = document.documentElement;
  const { scheme, ...colours } = THEMES[id];
  if (shownTheme !== undefined) root.dataset.themeFades = "";
  shownTheme = id;
  for (const [name, value] of Object.entries(colours)) root.style.setProperty(`--${name}`, value);
  root.style.colorScheme = scheme;
  themeColour().content = colours.bg;
}

function themeColour(): HTMLMetaElement {
  const found = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (found) return found;
  const made = document.createElement("meta");
  made.name = "theme-color";
  document.head.append(made);
  return made;
}

async function applyFont(id: Settings["font"]): Promise<void> {
  if (id === wantedFont) return;
  wantedFont = id;
  const { family, fallback, load } = FONTS[id];
  if (load) {
    try {
      await load();
      await document.fonts.load(`400 1em "${family}"`);
    } catch {
      // Offline: keep the font that works, and let the next choice try again.
      if (wantedFont === id) wantedFont = undefined;
      return;
    }
    if (wantedFont !== id) return;
  }
  document.documentElement.style.setProperty("--font-type", `"${family}", ${fallback}`);
}
