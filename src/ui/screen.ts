import { standsFor, vimOn } from "./vim.ts";

/**
 * A full screen that hears keys from the whole document for exactly as long as it is in it.
 * The custom element callbacks are the lifecycle, so a caller only appends and removes.
 */

interface ScreenOptions {
  readonly className: string;
  readonly label: string;
  /** Keys pressed this soon after the screen appears are swallowed, not acted on. */
  readonly graceMs?: number;
  /** Runs for plain keys only: no ctrl, alt or meta, no Enter on a link, and never under an open dialog. */
  readonly onKey: (event: KeyboardEvent) => void;
}

/** What the browser does with these keys when no screen wants them, in pixels. */
const SCROLLS: Readonly<Record<string, number>> = {
  ArrowUp: -40,
  ArrowDown: 40,
  Home: -1e6,
  End: 1e6,
};

const TAG = "typemaxx-screen";

class ScreenElement extends HTMLElement {
  graceMs = 0;
  onKey: (event: KeyboardEvent) => void = () => {};
  #listening: AbortController | null = null;
  #shownAt = 0;

  connectedCallback(): void {
    this.#shownAt = performance.now();
    this.#listening = new AbortController();
    const { signal } = this.#listening;
    document.addEventListener("keydown", this.#steer, { signal, capture: true });
    document.addEventListener("keydown", this.#hear, { signal });
    if (!dialogOpen()) this.focus({ preventScroll: true });
  }

  disconnectedCallback(): void {
    this.#listening?.abort();
    this.#listening = null;
  }

  /** With vim keys on, a letter goes on as the key it stands for. No screen has to know. */
  readonly #steer = (event: KeyboardEvent): void => {
    if (!vimOn() || event.isComposing || dialogOpen()) return;
    if (takesText(event.target) || this.hasAttribute("data-finding")) return;
    const key = standsFor(event);
    if (!key || !event.target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { repeat } = event;
    const unused = event.target.dispatchEvent(
      new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }),
    );
    // A made-up key does not scroll by itself.
    if (unused && !takesText(document.activeElement)) scrollBy(0, SCROLLS[key] ?? 0);
  };

  readonly #hear = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.key === "Escape") return;
    if (dialogOpen()) return;
    // The key that brought this screen up may still be on its way through the document.
    if (event.timeStamp < this.#shownAt) return;
    if (event.timeStamp < this.#shownAt + this.graceMs) {
      event.preventDefault();
      return;
    }
    // Enter on a link opens the link.
    if (event.key === "Enter" && event.target instanceof HTMLAnchorElement) return;
    this.onKey(event);
  };
}

if (!customElements.get(TAG)) customElements.define(TAG, ScreenElement);

const takesText = (target: EventTarget | null): boolean =>
  target instanceof Element && target.matches("input, textarea, select, [contenteditable]");

function dialogOpen(): boolean {
  const dialogs = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]');
  return [...dialogs].some(
    (d) =>
      d.checkVisibility({ visibilityProperty: true }) &&
      d.closest('[inert], [aria-hidden="true"]') === null,
  );
}

/** With `data-finding` on it, a screen takes letters as letters, also with vim keys on. */
export function createScreen(options: ScreenOptions): HTMLElement {
  const el = document.createElement(TAG) as ScreenElement;
  el.className = `screen ${options.className}`;
  el.tabIndex = -1;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", options.label);
  el.graceMs = options.graceMs ?? 0;
  el.onKey = options.onKey;
  return el;
}
