import { dropRepeats, isEscape } from "./keys.ts";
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
  /** One step out: Esc, and q with vim keys on. A screen without it leaves Esc to the app. */
  readonly onBack?: () => void;
  /** Asked before going back. True when there was something on the screen to end first. */
  readonly onCancel?: () => boolean;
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
  onBack: (() => void) | undefined;
  onCancel: () => boolean = () => false;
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

  /** Before anybody else hears a key: the way out, and with vim keys on, what a letter stands for. */
  readonly #steer = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.isComposing || dialogOpen()) return;
    const moves = vimOn() && !this.hasAttribute("data-letters");
    const key = moves ? standsFor(event) : undefined;
    if (key === "Escape" || isEscape(event)) {
      if (!this.onBack) return;
      event.preventDefault();
      if (event.repeat) return;
      dropRepeats();
      if (!this.onCancel()) this.onBack();
      return;
    }
    if (!key || !event.target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { repeat } = event;
    const unused = event.target.dispatchEvent(
      new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }),
    );
    // A made-up key does not scroll by itself.
    if (unused && !this.hasAttribute("data-letters")) scrollBy(0, SCROLLS[key] ?? 0);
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
    // WebKit can take it for the way back in the history, and leave with what was picked or pasted.
    if (event.key === "Backspace" && !this.hasAttribute("data-letters")) event.preventDefault();
  };
}

if (!customElements.get(TAG)) customElements.define(TAG, ScreenElement);

function dialogOpen(): boolean {
  const dialogs = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]');
  return [...dialogs].some(
    (d) =>
      d.checkVisibility({ visibilityProperty: true }) &&
      d.closest('[inert], [aria-hidden="true"]') === null,
  );
}

/** While `data-letters` is on it, a screen takes letters as letters, also with vim keys on. */
export function createScreen(options: ScreenOptions): HTMLElement {
  const el = document.createElement(TAG) as ScreenElement;
  el.className = `screen ${options.className}`;
  el.tabIndex = -1;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", options.label);
  el.graceMs = options.graceMs ?? 0;
  el.onKey = options.onKey;
  el.onBack = options.onBack;
  if (options.onCancel) el.onCancel = options.onCancel;
  return el;
}
