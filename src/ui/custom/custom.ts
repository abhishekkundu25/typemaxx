import "../screen.css";
import "./custom.css";
import { CUSTOM_LIMIT, type CustomText, clean, passage, wordsOf } from "../../core/custom.ts";
import { button, h, key } from "../dom.ts";
import { createScreen } from "../screen.ts";
import { amount, lossWords } from "./wording.ts";

export interface CustomPageOptions {
  readonly custom: CustomText;
  /** What was in the field before and has not been used. */
  readonly draft: string | undefined;
  /** What is in the field and not in use, at every change. Undefined once there is nothing to keep. */
  readonly onDraft: (text: string | undefined) => void;
  /** Words in a passage, as set. */
  readonly count: number;
  /**
   * The text to type from now on: `custom` itself, place and all, when the text is still the same.
   * Its text is "" when the typist took it away.
   */
  readonly onUse: (custom: CustomText) => void;
  /** Leaves everything as it was. */
  readonly onBack: () => void;
}

/** The numbers are spoken once the typist pauses, not on every key. */
const SPEAK_MS = 700;
/**
 * What the field takes, layout and dropped characters included. A browser lays out a whole book
 * again on every key and freezes, so the rest of it never gets in.
 */
const FIELD_LIMIT = 2 * CUSTOM_LIMIT;
const USE_KEY = /Mac|iP(?:hone|ad)/.test(navigator.userAgent) ? "cmd enter" : "ctrl enter";

export function createCustomPage(options: CustomPageOptions): HTMLElement {
  const { custom, count, onDraft, onUse, onBack } = options;
  const el = createScreen({ className: "custom", label: "Your text", onKey, onBack, onCancel });
  let draft = custom;
  let speaking = 0;

  const field = h("textarea", {
    class: "custom-field",
    "aria-label": "Your text",
    placeholder:
      "Paste it here. The email you keep putting off, the chapter you know by heart, the function you wrote this morning.",
    // The browser's own checkers may send a text away, and this one stays here.
    spellcheck: "false",
    autocomplete: "off",
    autocapitalize: "off",
    maxlength: String(FIELD_LIMIT),
  });
  field.value = options.draft ?? custom.text;
  // Where the next passage starts, which the browser scrolls to when the field gets the focus.
  const place = options.draft?.length ?? wordsOf(custom.text).slice(0, custom.at).join(" ").length;
  field.setSelectionRange(place, place);

  const passages = h("p", { class: "custom-passages" });
  const unit = h("p", { class: "custom-unit" });
  const words = h("p", { class: "custom-words" });
  const loss = h("p", { class: "custom-loss" });
  const nextLabel = h("p", { class: "custom-next-label" });
  const nextWords = h("p", { class: "custom-next-words" });
  const spoken = h("p", { class: "sr-only", role: "status" });
  const use = button("screen-main-button", () => onUse(draft));
  const clear = button("screen-button custom-clear", empty, "clear", key("0"));

  function read(): void {
    const cleaned = clean(field.value);
    draft = cleaned.text === custom.text ? custom : { text: cleaned.text, at: 0 };
    const { text, part, of } = passage(draft, count);
    const none = of === 0;
    el.classList.toggle("custom-none", none);
    passages.textContent = of.toLocaleString("en-GB");
    unit.textContent = of === 1 ? "passage" : `passages of about ${count} words`;
    words.textContent = amount(wordsOf(draft.text).length, "word");
    loss.textContent = lossWords(cleaned, field.value.length >= FIELD_LIMIT);
    nextLabel.textContent = part > 1 ? `next, ${part} of ${of}` : "starts with";
    nextWords.textContent = text.words.join(" ");
    const removes = none && custom.text !== "";
    use.replaceChildren(removes ? "remove my text" : "type this", key(USE_KEY));
    use.disabled = none && !removes;
    clear.hidden = field.value === "";
  }

  /** As an edit, so that undo brings the text back. */
  function empty(): void {
    field.focus();
    field.select();
    document.execCommand("delete");
  }

  /** Out of the field first, to where Enter uses the text. */
  function onCancel(): boolean {
    if (document.activeElement !== field || field.value === "") return false;
    (use.disabled ? clear : use).focus();
    return true;
  }

  function onKey(event: KeyboardEvent): void {
    if (event.target === field) return;
    // With the focus nowhere, a key is meant for the text. Only on a button is it an action.
    if (!(event.target instanceof HTMLButtonElement)) {
      if (event.key !== "Tab") field.focus();
    } else if (event.key === "0" && !clear.hidden) {
      event.preventDefault();
      empty();
    }
  }

  field.addEventListener("focus", () => el.setAttribute("data-letters", ""));
  field.addEventListener("blur", () => el.removeAttribute("data-letters"));
  field.addEventListener("input", () => {
    read();
    onDraft(field.value === "" || field.value === custom.text ? undefined : field.value);
    clearTimeout(speaking);
    speaking = window.setTimeout(() => {
      spoken.textContent = `${words.textContent}, ${passages.textContent} ${unit.textContent}. ${loss.textContent}`;
    }, SPEAK_MS);
  });
  el.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!event.repeat && !event.isComposing && !use.disabled) use.click();
  });
  el.addEventListener("focus", () => field.focus());

  el.append(
    h(
      "div",
      { class: "custom-side" },
      h(
        "header",
        { class: "custom-head" },
        h("h1", {}, "your text"),
        button("screen-button", onBack, "back", key("esc", "q")),
      ),
      h(
        "p",
        { class: "custom-lead" },
        "Your own words or code, typed a passage at a time. They stay in this browser.",
      ),
      h("div", { class: "custom-size" }, passages, unit, words),
      loss,
      h("div", { class: "custom-next" }, nextLabel, nextWords),
      h("div", { class: "custom-buttons" }, use, clear),
      spoken,
    ),
    field,
  );
  read();
  return el;
}
