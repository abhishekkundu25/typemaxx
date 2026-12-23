import type { Settings, ThemeId } from "../../settings/schema.ts";

/** The seven colours a theme owns. Everything else is mixed from them in tokens.css. */
export interface Theme {
  readonly scheme: "dark" | "light";
  readonly bg: string;
  /** Panels: a small step from bg. */
  readonly raise: string;
  /** Text still to be typed, and secondary copy. It is read constantly: 4.5:1 on bg. */
  readonly sub: string;
  /** Text already typed, and primary copy. 7:1 on bg. */
  readonly text: string;
  /** The caret and the one selected thing. */
  readonly accent: string;
  readonly error: string;
  /** The hot end of the heat scale: weakness, everywhere it is shown. */
  readonly hot: string;
}

export const THEMES = {} as Readonly<Record<ThemeId, Theme>>;

/** Writes theme, font and text size to <html>. Fonts other than the default load on demand. */
export function applyAppearance(_settings: Pick<Settings, "theme" | "font" | "size">): void {
  throw new Error("ticket 05");
}
