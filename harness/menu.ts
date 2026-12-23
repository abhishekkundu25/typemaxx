import { parseSettings, type Settings } from "../src/settings/schema.ts";
import { createSavedStore, type Store } from "../src/settings/store.ts";
import { createMenu, type Menu } from "../src/ui/menu/menu.ts";
import { playKey } from "../src/ui/sound/sound.ts";
import { applyAppearance } from "../src/ui/theme/theme.ts";

declare global {
  interface Window {
    menuHarness: { menu: Menu; settings: Store<Settings>; log: string[]; playKey: typeof playKey };
  }
}

const TEXT =
  "the people who work in those old houses know that every small place has its own light and that you never see it change until you leave and come back after a long year with other things on your mind and find the same door open and the same water running past it down to the mill";
const find = <T extends Element>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`harness has no ${selector}`);
  return el;
};

const settings = createSavedStore("harness-menu", parseSettings);
const summary = find<HTMLElement>(".page-summary");
const field = find<HTMLInputElement>(".page-field");

const show = (s: Settings): void => {
  applyAppearance(s);
  const size = s.mode === "time" ? s.seconds : s.mode === "quote" ? s.quoteLength : s.count;
  const extras = [s.punctuation && "punctuation", s.numbers && "numbers"].filter(Boolean);
  summary.textContent = [`${s.mode} ${size}`, s.mode === "quote" ? "" : s.words, ...extras]
    .filter(Boolean)
    .join(", ");
};
show(settings.get());
settings.watch(show);

// One element per letter, as on the real page, so timings here mean something.
find(".page-words").append(
  ...[...TEXT].flatMap((char, i) => {
    const el = document.createElement("span");
    el.textContent = char;
    if (i < 47) el.className = i === 26 ? "bad" : "ok";
    if (i > 58 && i < 61) el.className = "hot heat";
    if (i !== 46) return [el];
    const caret = document.createElement("span");
    caret.className = "page-caret";
    return [el, caret];
  }),
);

const log: string[] = [];
const act = (id: string) => () => void log.push(id);
const menu = createMenu({
  settings,
  actions: [
    { id: "practise", label: "practise weak spots", keywords: "train drill", run: act("practise") },
    { id: "weak", label: "weak spots", keywords: "ngram bigram heat", run: act("weak") },
    { id: "restart", label: "restart", keywords: "again new", run: act("restart") },
    { id: "export", label: "export data", keywords: "save backup", run: act("export") },
    { id: "import", label: "import data", keywords: "load restore", run: act("import") },
    {
      id: "erase",
      label: "erase everything",
      keywords: "delete reset clear",
      confirm: "Erase every run, weak spot and setting?",
      run: act("erase"),
    },
  ],
  onOpen: act("open"),
  onClose: act("close"),
});
window.addEventListener("keydown", (event) => {
  log.push(`page:${event.key}`);
  if (event.key === "Escape") menu.open();
});
field.focus();
window.menuHarness = { menu, settings, log, playKey };
