import "@fontsource-variable/spline-sans/index.css";
import "@fontsource-variable/spline-sans-mono/index.css";
import { type CustomText, clean, NO_CUSTOM, passage } from "../src/core/custom.ts";
import { parseSettings } from "../src/settings/schema.ts";
import { createStore } from "../src/settings/store.ts";
import { createCustomPage } from "../src/ui/custom/custom.ts";
import { createStage } from "../src/ui/stage/stage.ts";
import { applyAppearance } from "../src/ui/theme/theme.ts";
import { setVim } from "../src/ui/vim.ts";

/**
 * /harness/custom.html?case=prose&count=25&theme=porcelain
 * case: empty | prose | half | word. The text that is used is typed on a stage, a passage at a time, and
 * the page comes back after each with the place moved on.
 */
const PROSE =
  "The lamp went out. Nobody moved for a while, because nobody knew where the door was. Then " +
  'someone laughed. "Well," said the oldest of them, "that is that." She stood up, found the wall ' +
  "with one hand and walked along it until it stopped being a wall. Cold air came in. It smelled of " +
  "rain and of the river. One by one they followed her out, and the last of them closed the door. ";
const TEXT = clean(PROSE.repeat(12)).text;
const CASES: Readonly<Record<string, CustomText>> = {
  empty: NO_CUSTOM,
  prose: { text: TEXT, at: 0 },
  half: { text: TEXT, at: 300 },
  word: { text: "x".repeat(3000), at: 0 },
};

const query = new URLSearchParams(location.search);
const settings = parseSettings({
  theme: query.get("theme"),
  count: Number(query.get("count") ?? 25),
});
applyAppearance(settings);
setVim(query.has("vim"));
const start = CASES[query.get("case") ?? "empty"];
if (!start) throw new Error("no such case");
let custom = start;

const calls: string[] = [];
const view = document.querySelector(".app-view");
const stage = createStage({
  settings: createStore(settings),
  onStart() {},
  onKey() {},
  onFinish() {
    custom = { ...custom, at: passage(custom, settings.count).next };
    showPage();
  },
});

function showPage(): void {
  view?.replaceChildren(
    createCustomPage({
      custom,
      count: settings.count,
      draft: undefined,
      onDraft() {},
      onUse(next) {
        custom = next;
        calls.push(next.text === "" ? "remove" : `use from ${next.at}`);
        if (next.text === "") return;
        view.replaceChildren(stage.el);
        stage.load(passage(custom, settings.count).text);
        stage.focus();
      },
      onBack: () => calls.push("back"),
    }),
  );
}
showPage();
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !event.defaultPrevented) calls.push("menu");
});
Object.assign(window, { calls });
