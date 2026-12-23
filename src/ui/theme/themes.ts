import type { ThemeId } from "../../settings/schema.ts";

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

const theme = (
  scheme: Theme["scheme"],
  bg: string,
  raise: string,
  sub: string,
  text: string,
  accent: string,
  error: string,
  hot: string,
): Theme => ({ scheme, bg, raise, sub, text, accent, error, hot });

/** bg, raise, sub, text, accent, error, hot. themes.test.ts holds every row to the floors. */
export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  // Hot metal into cold water. tokens.css paints the same values before any script runs.
  quench: theme(
    "dark",
    "#0f2b2f",
    "#16383c",
    "#75a09f",
    "#eaf3ee",
    "#ff9a76",
    "#ff6b81",
    "#ffb03a",
  ),
  // White ink on a cyanotype, corrected in yellow pencil.
  blueprint: theme(
    "dark",
    "#12376b",
    "#1a4179",
    "#a3bfe3",
    "#f4f8ff",
    "#ffe26b",
    "#ff9db0",
    "#ffab57",
  ),
  // A leather chair with verdigris on its brass studs.
  oxblood: theme(
    "dark",
    "#3b0d15",
    "#48151d",
    "#c49a8c",
    "#f9e9dc",
    "#7fd6c2",
    "#ff7a8e",
    "#ffb43f",
  ),
  // Forest floor: lichen on wet bark, one chanterelle.
  moss: theme("dark", "#1c2617", "#263220", "#94a681", "#eff2df", "#c9e265", "#ff8374", "#ffb347"),
  // A street under low-pressure lamps, where every colour turns orange.
  sodium: theme(
    "dark",
    "#15100a",
    "#211910",
    "#a98655",
    "#ffe2b5",
    "#ffcb52",
    "#ff6680",
    "#ff8420",
  ),
  // Raw pigment, the most colour a page can hold and still be read.
  ultramarine: theme(
    "dark",
    "#1b1fa8",
    "#272cb8",
    "#b0b7ff",
    "#ffffff",
    "#ffe84d",
    "#ffa3b8",
    "#ffb35c",
  ),
  // Pencil on dark card with the pink eraser at its end.
  graphite: theme(
    "dark",
    "#232323",
    "#2d2d2d",
    "#9b9b9b",
    "#efefef",
    "#f5a8ba",
    "#ff6f61",
    "#ffb84d",
  ),
  // Grey stock, black ink, and the cyan, magenta and yellow plates a hair out of register.
  newsprint: theme(
    "light",
    "#e4dfd3",
    "#dad4c6",
    "#5c5a54",
    "#1b1a18",
    "#00607f",
    "#ab0055",
    "#874500",
  ),
  // Cobalt brushwork under a white glaze.
  porcelain: theme(
    "light",
    "#f6f8fb",
    "#eaeef5",
    "#596784",
    "#111d3c",
    "#1b49cc",
    "#c01f45",
    "#9a4d00",
  ),
  // Bottle glass worn by the sea, and the rare piece the sun turned violet.
  seaglass: theme(
    "light",
    "#d9eae2",
    "#cbe0d6",
    "#456259",
    "#0f2f29",
    "#6a38a3",
    "#aa1c3b",
    "#844400",
  ),

  nord: theme("dark", "#2e3440", "#373e4c", "#a0a7b5", "#eceff4", "#88c0d0", "#e8959d", "#ebcb8b"),
  dracula: theme(
    "dark",
    "#282a36",
    "#313341",
    "#94a3d4",
    "#f8f8f2",
    "#bd93f9",
    "#ff7676",
    "#ffb86c",
  ),
  gruvbox: theme(
    "dark",
    "#282828",
    "#32302f",
    "#a89984",
    "#ebdbb2",
    "#8ec07c",
    "#fb6d59",
    "#fabd2f",
  ),
  catppuccin: theme(
    "dark",
    "#1e1e2e",
    "#313244",
    "#a6adc8",
    "#cdd6f4",
    "#cba6f7",
    "#f38ba8",
    "#fab387",
  ),
  "rose pine": theme(
    "dark",
    "#191724",
    "#26233a",
    "#908caa",
    "#e0def4",
    "#ebbcba",
    "#eb6f92",
    "#f6c177",
  ),
  "tokyo night": theme(
    "dark",
    "#1a1b26",
    "#222538",
    "#838cb6",
    "#c0caf5",
    "#7aa2f7",
    "#f7768e",
    "#e0af68",
  ),
  "solarized light": theme(
    "light",
    "#fdf6e3",
    "#eee8d5",
    "#576b72",
    "#073642",
    "#17659f",
    "#c42522",
    "#8a5f00",
  ),
  "github light": theme(
    "light",
    "#ffffff",
    "#f6f8fa",
    "#59636e",
    "#1f2328",
    "#0969da",
    "#cf222e",
    "#9a6700",
  ),
};
