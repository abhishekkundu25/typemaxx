type Child = Node | string | false | null | undefined;

/** Builds an element. Children that are strings become text, never markup. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Readonly<Record<string, string>> = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children.filter((c) => c instanceof Node || typeof c === "string"));
  return el;
}

export function button(
  className: string,
  onClick: () => void,
  ...children: readonly Child[]
): HTMLButtonElement {
  const el = h("button", { type: "button", class: className }, ...children);
  el.addEventListener("click", onClick);
  return el;
}

/** The key that does the same thing as the control it sits in. */
export const key = (name: string): HTMLElement =>
  h("kbd", { class: "key-hint", "aria-hidden": "true" }, name);
