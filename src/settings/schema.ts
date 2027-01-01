/**
 * Every setting, once. The type, the defaults, the storage parser and the esc menu all
 * derive from this table, so adding a setting is adding a line here.
 */

interface Choice<T extends string | number> {
  readonly kind: "choice";
  readonly label: string;
  readonly options: readonly T[];
  readonly initial: T;
}
interface Toggle {
  readonly kind: "toggle";
  readonly label: string;
  readonly initial: boolean;
}

const choice = <const T extends string | number>(
  label: string,
  options: readonly T[],
  initial: NoInfer<T>,
): Choice<T> => ({ kind: "choice", label, options, initial });
const toggle = (label: string, initial: boolean): Toggle => ({ kind: "toggle", label, initial });

export const THEME_IDS = [
  "quench",
  "blueprint",
  "oxblood",
  "moss",
  "sodium",
  "ultramarine",
  "graphite",
  "newsprint",
  "porcelain",
  "seaglass",
  "nord",
  "dracula",
  "gruvbox",
  "catppuccin",
  "rose pine",
  "tokyo night",
  "solarized light",
  "github light",
] as const;

export const SCHEMA = {
  mode: choice("mode", ["time", "words", "quote", "adapt", "push", "ahead", "custom"], "time"),
  seconds: choice("time", [15, 30, 60, 120], 30),
  count: choice("words", [10, 25, 50, 100], 25),
  quoteLength: choice("quote length", ["short", "medium", "long"], "medium"),
  hidden: choice("hidden letters", ["auto", 1, 2, 3, 4, 5, 6, 7, 8], "auto"),
  words: choice(
    "word list",
    ["english", "english 1k", "english 5k", "english 10k", "javascript", "python", "rust"],
    "english",
  ),
  punctuation: toggle("punctuation", false),
  numbers: toggle("numbers", false),
  // `hidden` is for ahead mode, which always hides some. This one is for the modes that can.
  hide: choice("hidden letters", ["off", "auto", 1, 2, 3, 4, 5, 6, 7, 8], "off"),
  theme: choice("theme", THEME_IDS, "quench"),
  font: choice(
    "font",
    ["spline sans mono", "jetbrains mono", "ibm plex mono", "commit mono", "spline sans"],
    "spline sans mono",
  ),
  size: choice("text size", ["small", "medium", "large", "huge"], "medium"),
  caret: choice("caret", ["line", "block", "underline", "off"], "line"),
  glide: toggle("smooth typing", true),
  live: toggle("live speed", true),
  keyboard: toggle("on-screen keyboard", false),
  sound: choice("key sound", ["off", "creamy", "thock", "click", "tick"], "off"),
  vim: toggle("vim keys", false),
} as const;

type Schema = typeof SCHEMA;
export type SettingKey = keyof Schema;
export type Settings = {
  readonly [K in SettingKey]: Schema[K] extends Choice<infer T> ? T : boolean;
};
export type ThemeId = (typeof THEME_IDS)[number];
export type WordListId = Settings["words"];

export const DEFAULTS = Object.fromEntries(
  Object.entries(SCHEMA).map(([k, s]) => [k, s.initial]),
) as unknown as Settings;

/** Storage and import boundary: unknown keys are dropped, bad values fall back to the default. */
export function parseSettings(raw: unknown): Settings {
  const from = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(SCHEMA).map(([key, s]) => {
      const v = from[key];
      const ok =
        s.kind === "toggle"
          ? typeof v === "boolean"
          : (s.options as readonly unknown[]).includes(v);
      return [key, ok ? v : s.initial];
    }),
  ) as unknown as Settings;
}

/**
 * What to store after a change. Only the changed settings are replaced, so options that a newer
 * version stored survive a change made in a tab still open on this one. `DEFAULTS` is an erase.
 */
export function mergeSettings(stored: unknown, prev: Settings, next: Settings): object {
  if (next === DEFAULTS || typeof stored !== "object" || stored === null) return next;
  const changed = Object.entries(next).filter(([key, v]) => v !== prev[key as SettingKey]);
  return { ...next, ...stored, ...Object.fromEntries(changed) };
}
