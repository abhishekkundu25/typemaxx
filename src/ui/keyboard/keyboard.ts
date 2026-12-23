import "./keyboard.css";
import { h } from "../dom.ts";

/** A drawn US keyboard whose keys can carry heat (0..1) and light up when pressed. */
export interface Keyboard {
  /** Hidden from assistive technology until a caller gives it a role. */
  readonly el: HTMLElement;
  /** Unshifted characters, and " " for the bar. */
  readonly keys: ReadonlyMap<string, HTMLElement>;
  /** Keys absent from the map go cold. */
  setHeat(heat: ReadonlyMap<string, number>): void;
  press(key: string, correct: boolean): void;
}

/** Offsets are in key widths from the left edge of the 1 key, as on a real board. */
const ROWS = [
  { offset: 0, keys: "1234567890-=" },
  { offset: 0.5, keys: "qwertyuiop[]\\" },
  { offset: 0.75, keys: "asdfghjkl;'" },
  { offset: 1.25, keys: "zxcvbnm,./" },
  { offset: 2.75, keys: " " },
] as const;

const UNSHIFTED = new Map(
  [...'!@#$%^&*()_+{}|:"<>?'].map((c, i) => [c, "1234567890-=[]\\;',./"[i] ?? c]),
);

const LIT_MS = 110;

export function createKeyboard(): Keyboard {
  const keys = new Map<string, HTMLElement>();
  const rows = ROWS.map((row, i) =>
    h(
      "div",
      { class: `keyboard-row keyboard-row-${i}`, style: `--offset: ${row.offset}` },
      ...[...row.keys].map((c) => {
        const el = h("span", { class: "keyboard-key" }, h("span", { class: "keyboard-letter" }, c));
        if (c === " ") el.classList.add("keyboard-bar");
        else if (!/[a-z]/.test(c)) el.classList.add("keyboard-symbol");
        if (c === "f" || c === "j") el.classList.add("keyboard-home");
        keys.set(c, el);
        return el;
      }),
    ),
  );
  const el = h(
    "div",
    { class: "keyboard", "aria-hidden": "true" },
    h("div", { class: "keyboard-board" }, ...rows),
  );

  let lit: HTMLElement | undefined;
  let timer = 0;
  const release = (): void => lit?.classList.remove("is-pressed", "is-wrong");

  return {
    el,
    keys,
    setHeat(heat) {
      for (const [c, keyEl] of keys) {
        const value = Math.min(1, Math.max(0, heat.get(c) ?? 0));
        keyEl.style.setProperty("--heat", value.toFixed(3));
      }
    },
    press(typed, correct) {
      window.clearTimeout(timer);
      release();
      lit = keys.get(UNSHIFTED.get(typed) ?? typed.toLowerCase());
      lit?.classList.add(correct ? "is-pressed" : "is-wrong");
      timer = window.setTimeout(release, LIT_MS);
    },
  };
}
