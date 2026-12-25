/**
 * Vim keys, for getting around and never for typing. A letter goes on as the key it stands for, so
 * a screen or a row only ever hears of arrows, Home, End and Esc.
 */

const STANDS_FOR: Readonly<Record<string, string>> = {
  h: "ArrowLeft",
  j: "ArrowDown",
  k: "ArrowUp",
  l: "ArrowRight",
  G: "End",
  q: "Escape",
};
/** What a hint says in place of a key's own name. */
const NAMES: Readonly<Record<string, string>> = {
  "←": "h",
  "→": "l",
  "↑↓": "j k",
  "←→": "h l",
};

/** On the root element, because the stylesheet picks the names in the hints by it. */
export const setVim = (on: boolean): void => {
  document.documentElement.toggleAttribute("data-vim", on);
};
export const vimOn = (): boolean => document.documentElement.hasAttribute("data-vim");

export const vimName = (key: string): string | undefined => NAMES[key];

/** The first g of a gg has been pressed. */
let halfway = false;

/** The key a letter stands for, if any. Has to hear every key, or it would find a gg in g, x, g. */
export function standsFor(event: KeyboardEvent): string | undefined {
  if (event.key === "Shift") return undefined;
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
  const second = halfway;
  halfway = plain && event.key === "g" && !second;
  if (!plain) return undefined;
  return event.key === "g" && second ? "Home" : STANDS_FOR[event.key];
}
