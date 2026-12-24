import "@fontsource-variable/spline-sans";
import "@fontsource-variable/spline-sans-mono";
import { measure } from "../src/core/metrics.ts";
import type { Session } from "../src/core/session.ts";
import { gram, ms, type TestResult, type TestText } from "../src/core/types.ts";
import { parseSettings, type Settings } from "../src/settings/schema.ts";
import { createStore, type Store } from "../src/settings/store.ts";
import { createStage, type Stage } from "../src/ui/stage/stage.ts";

/**
 * /harness/stage.html?text=lines&caret=block&glide=off&size=2.5rem
 * text: short | lines | clock | targets | long. seconds: length of the clock text.
 * hidden: letters hidden after the caret, spaces not counted.
 * pace: speed of the marker, in words per minute. Without it there is none.
 */
const query = new URLSearchParams(location.search);

const PROSE =
  "people often think about the small house near water where nothing much would change while every " +
  "other place kept moving around it and most of them said they should leave before the end of " +
  "another long year but some still came back each summer to walk along the old road and look over " +
  "the fields until night fell and the last light went out behind the hill";

const words = (s: string) => s.split(" ");
const seconds = Number(query.get("seconds") ?? 30);

const texts: Readonly<Record<string, TestText>> = {
  short: { words: words("the cat sat"), limit: { kind: "text" }, targets: [] },
  lines: { words: words(PROSE), limit: { kind: "text" }, targets: [] },
  clock: {
    words: words("start with few words"),
    limit: { kind: "clock", ms: ms(seconds * 1000) },
    targets: [],
    more: () => {
      harness.more++;
      return words(PROSE).slice(0, 25);
    },
  },
  targets: {
    words: words(PROSE).slice(0, 40),
    limit: { kind: "text" },
    targets: [gram("th"), gram("ou"), gram("ing")],
  },
  long: {
    words: words(
      "a getElementsByClassNameAndThenSomethingElseEntirely word const addEventListener",
    ),
    limit: { kind: "text" },
    targets: [],
  },
};

interface Harness {
  readonly stage: Stage;
  readonly settings: Store<Settings>;
  readonly texts: typeof texts;
  readonly keys: { key: string; correct: boolean }[];
  starts: number;
  more: number;
  finished: { session: Session; result: TestResult } | undefined;
  finishes: number;
}
declare global {
  interface Window {
    harness: Harness;
  }
}

for (const [name, property] of [
  ["size", "--type-size"],
  ["font", "--font-type"],
] as const) {
  const value = query.get(name);
  if (value) document.documentElement.style.setProperty(property, value);
}

const settings = createStore(
  parseSettings({
    caret: query.get("caret"),
    glide: query.get("glide") !== "off",
    live: query.get("live") !== "off",
  }),
);
const stage = createStage({
  settings,
  onStart: () => harness.starts++,
  onKey: (key, correct) => harness.keys.push({ key, correct }),
  onFinish: (session) => {
    harness.finishes++;
    harness.finished = { session, result: measure(session) };
  },
});
const harness: Harness = {
  stage,
  settings,
  texts,
  keys: [],
  starts: 0,
  more: 0,
  finished: undefined,
  finishes: 0,
};
window.harness = harness;

document.querySelector("#stage")?.append(stage.el);
const chosen = texts[query.get("text") ?? "lines"];
if (!chosen) throw new Error("no such text");
const pace = query.get("pace");
const hidden = query.get("hidden");
stage.load({
  ...chosen,
  ...(pace !== null && { pace: Number(pace) }),
  ...(hidden !== null && { hidden: Number(hidden) }),
});
if (query.get("focus") !== "off") stage.focus();
