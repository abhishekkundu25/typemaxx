/**
 * The hidden text field. It turns everything a keyboard, phone or input method can do into two
 * calls, and it never holds what was typed.
 */
export interface Field {
  readonly el: HTMLInputElement;
  focus(): void;
  destroy(): void;
}

export interface FieldOptions {
  /** False while keys must be ignored. The field then also leaves focus where it is. */
  readonly listening: () => boolean;
  readonly type: (char: string, at: number) => void;
  readonly erase: (unit: "char" | "word", at: number) => void;
}

/** With something before the cursor, every platform reports a backspace. */
const FILLER = " ";
const MOVES_CURSOR = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);
const LONE_ACCENT = /^[^\p{L}\p{N}]$/u;

const takesText = (el: Element | null) =>
  el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea, select"));
const takesSpace = (el: Element | null) =>
  el?.matches("button, a[href], summary, [role=button], [role=option]") ?? false;

export function createField({ listening, type, erase }: FieldOptions): Field {
  const el = document.createElement("input");
  el.type = "text";
  el.className = "stage-field";
  el.value = FILLER;
  el.autocomplete = "off";
  el.autocapitalize = "none";
  el.spellcheck = false;
  el.setAttribute("autocorrect", "off");
  el.setAttribute("aria-label", "Type the text");

  const listeners = new AbortController();
  const on = { signal: listeners.signal };

  /** When the key went down. An input event is stamped later, after any wait for the main thread. */
  let keyDownAt = 0;
  const stamp = (e: Event) => {
    const at = keyDownAt || e.timeStamp;
    keyDownAt = 0;
    return at;
  };
  let composed = "";

  const rest = () => {
    if (el.value !== FILLER) el.value = FILLER;
    el.setSelectionRange(FILLER.length, FILLER.length);
  };

  document.addEventListener(
    "keydown",
    (e) => {
      keyDownAt = 0;
      const back = e.key === "Backspace";
      if (e.defaultPrevented || !listening() || (e.key.length !== 1 && !back)) return;
      const shortcut = e.metaKey || (e.ctrlKey && !e.altKey && !back);
      if (shortcut) return;
      if (document.activeElement !== el) {
        if (takesText(document.activeElement)) return;
        if (e.key === " " && takesSpace(document.activeElement)) return;
        // The key's own input event follows, and lands in the field that has focus by then.
        el.focus({ preventScroll: true });
        if (document.activeElement !== el) return;
      }
      keyDownAt = e.timeStamp;
      // macOS treats Ctrl+Backspace as a plain one.
      if (back && e.ctrlKey) {
        e.preventDefault();
        erase("word", e.timeStamp);
      }
    },
    on,
  );

  el.addEventListener(
    "keydown",
    (e) => {
      if (MOVES_CURSOR.has(e.key)) e.preventDefault();
    },
    on,
  );

  el.addEventListener(
    "beforeinput",
    (e) => {
      if (e.isComposing || e.inputType.includes("Composition")) return;
      e.preventDefault();
      if (!listening()) return;
      const at = stamp(e);
      if (e.inputType === "insertText") for (const char of e.data ?? "") type(char, at);
      else if (e.inputType === "deleteContentBackward") erase("char", at);
      else if (e.inputType === "deleteWordBackward") erase("word", at);
    },
    on,
  );

  // Dead keys and phone keyboards rewrite an open composition. Pass on only what changed in it.
  const compose = (text: string, at: number) => {
    if (!listening()) return;
    let same = 0;
    while (same < composed.length && composed[same] === text[same]) same++;
    for (let i = same; i < composed.length; i++) erase("char", at);
    for (const char of text.slice(same)) type(char, at);
    composed = text;
  };
  el.addEventListener(
    "compositionstart",
    () => {
      composed = "";
    },
    on,
  );
  el.addEventListener(
    "compositionupdate",
    (e) => {
      // A lone accent is waiting for its letter; it is not a keystroke yet.
      if (composed === "" && LONE_ACCENT.test(e.data)) return;
      compose(e.data, stamp(e));
    },
    on,
  );
  el.addEventListener(
    "compositionend",
    (e) => {
      compose(e.data, stamp(e));
      composed = "";
      rest();
    },
    on,
  );
  // Some phone keyboards send edits that cannot be cancelled.
  el.addEventListener(
    "input",
    (e) => {
      if (!(e instanceof InputEvent && e.isComposing)) rest();
    },
    on,
  );
  for (const event of ["focus", "pointerup"]) el.addEventListener(event, rest, on);
  for (const event of ["paste", "drop", "dragover"]) {
    el.addEventListener(event, (e) => e.preventDefault(), on);
  }

  return {
    el,
    focus: () => el.focus({ preventScroll: true }),
    destroy: () => listeners.abort(),
  };
}
