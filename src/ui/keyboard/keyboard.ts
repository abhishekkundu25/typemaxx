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
  [...'~!@#$%^&*()_+{}|:"<>?'].map((c, i) => [c, "`1234567890-=[]\\;',./"[i] ?? c]),
);
const SHIFTED = new Map([...UNSHIFTED].map(([shifted, key]) => [key, shifted]));

/** Keys of the left hand. Shift belongs to the hand that is free, so the right one goes with them. */
const LEFT_HAND = "`12345qwertasdfgzxcvb";

const LIT_MS = 110;

/** With `shift` every sign is there: both characters of a key, the ` key, and Shift to hold for the upper ones. */
export function createKeyboard({ shift = false } = {}): Keyboard {
  const keys = new Map<string, HTMLElement>();
  const shifts = {
    left: h("span", { class: "keyboard-key keyboard-shift keyboard-shift-left" }, "shift"),
    right: h("span", { class: "keyboard-key keyboard-shift keyboard-shift-right" }, "shift"),
  };
  const rows = ROWS.map((row, i) =>
    h(
      "div",
      { class: `keyboard-row keyboard-row-${i}`, style: `--offset: ${row.offset}` },
      ...[...(shift && i === 0 ? `\`${row.keys}` : row.keys)].map((c) => {
        const upper = shift && SHIFTED.get(c);
        const el = h(
          "span",
          { class: "keyboard-key" },
          upper && h("span", { class: "keyboard-upper" }, upper),
          h("span", { class: "keyboard-letter" }, c),
        );
        if (c === " ") el.classList.add("keyboard-bar");
        else if (!/[a-z]/.test(c)) el.classList.add("keyboard-symbol");
        if (c === "f" || c === "j") el.classList.add("keyboard-home");
        keys.set(c, el);
        return el;
      }),
    ),
  );
  if (shift) {
    rows[3]?.prepend(shifts.left);
    rows[3]?.append(shifts.right);
  }
  const el = h(
    "div",
    { class: "keyboard", "aria-hidden": "true" },
    h("div", { class: shift ? "keyboard-board keyboard-full" : "keyboard-board" }, ...rows),
  );

  let lit: readonly HTMLElement[] = [];
  let timer = 0;
  const release = (): void => {
    for (const key of lit) key.classList.remove("is-pressed", "is-wrong");
  };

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
      const base = UNSHIFTED.get(typed) ?? typed.toLowerCase();
      const key = keys.get(base);
      const held = base === typed ? undefined : shifts[LEFT_HAND.includes(base) ? "right" : "left"];
      key?.classList.add(correct ? "is-pressed" : "is-wrong");
      if (key) held?.classList.add("is-pressed");
      lit = [key, held].filter((k) => k !== undefined);
      timer = window.setTimeout(release, LIT_MS);
    },
  };
}
