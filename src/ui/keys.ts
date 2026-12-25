/** An input method is at work on the key. Safari says so by the code alone. */
const composing = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;

/** Esc by itself: not held down, not with a modifier and not to end what an input method began. */
export const isEscape = (event: KeyboardEvent): boolean =>
  event.key === "Escape" &&
  !event.repeat &&
  !composing(event) &&
  !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey);

function onKeydown(event: KeyboardEvent): void {
  if (event.repeat) {
    event.preventDefault();
    event.stopImmediatePropagation();
  } else {
    window.removeEventListener("keydown", onKeydown, true);
  }
}

/** The key that closed something may still be held. Its repeats are not meant for what comes next. */
export const dropRepeats = (): void => window.addEventListener("keydown", onKeydown, true);
