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

const TAG = "typemaxx-screen";

class ScreenElement extends HTMLElement {
  graceMs = 0;
  onKey: (event: KeyboardEvent) => void = () => {};
  #listening: AbortController | null = null;
  #shownAt = 0;

  connectedCallback(): void {
    this.#shownAt = performance.now();
    this.#listening = new AbortController();
    document.addEventListener("keydown", this.#hear, { signal: this.#listening.signal });
    if (!dialogOpen()) this.focus({ preventScroll: true });
  }

  disconnectedCallback(): void {
    this.#listening?.abort();
    this.#listening = null;
  }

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

function dialogOpen(): boolean {
  const dialogs = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]');
  return [...dialogs].some(
    (d) =>
      d.checkVisibility({ visibilityProperty: true }) &&
      d.closest('[inert], [aria-hidden="true"]') === null,
  );
}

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
