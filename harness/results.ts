import "@fontsource-variable/spline-sans/index.css";
import "@fontsource-variable/spline-sans-mono/index.css";
import { gram, ms } from "../src/core/types.ts";
import { createResults, type Next, type ResultsOptions } from "../src/ui/results/results.ts";
import {
  after,
  history,
  pushed,
  rankedSpots,
  record,
  result,
  samples,
  text,
  useTheme,
} from "./results-fixtures.ts";

type Data = "result" | "record" | "text" | "previous" | "before" | "after";
type Case = Pick<ResultsOptions, Data> & Partial<Pick<ResultsOptions, "next">>;

const LABEL = "time 30, english 1k";
const before = rankedSpots();
const runs = history(34).filter((r) => r.label === LABEL);
const rich = result(samples(30, 74, { 4: 1, 11: 2, 12: 1, 21: 1, 26: 3 }), {
  accuracy: 0.9558,
  chars: { correct: 176, incorrect: 6, extra: 1, missed: 2 },
});
const best = result(samples(30, 86, { 9: 1, 22: 1 }), {
  accuracy: 0.9841,
  consistency: 0.86,
  chars: { correct: 214, incorrect: 2, extra: 0, missed: 0 },
});
const moved = after(before, {
  br: { pace: -14 },
  mb: { missRate: -0.05 },
  exp: { pace: 16, missRate: -0.03 },
  whi: { pace: -21 },
  b: { pace: -5 },
  p: { pace: 7 },
  v: { pace: -12 },
});

const push = (goal: number, lead: number, slips: number, next: Next): Case => ({
  ...pushed(goal, lead, slips),
  previous: runs,
  before,
  after: before,
  next,
});
/** Every gram as quick as typical, `seen` times each at most. */
const even = (seen = Number.POSITIVE_INFINITY) =>
  before.map((s) => ({
    ...s,
    heat: 0,
    drag: ms(0),
    cost: ms(0),
    stat: { ...s.stat, seen: Math.min(seen, s.stat.seen) },
  }));

const CASES: Readonly<Record<string, () => Case>> = {
  rich: () => ({
    result: rich,
    record: record(rich, LABEL),
    text: text(),
    previous: runs,
    before,
    after: moved,
  }),
  targets: () => ({
    result: rich,
    record: record(rich, "adapt 30, english 1k"),
    text: text(["br", "mb", "exp", "whi", "ju", "vex"].map(gram)),
    previous: runs,
    before,
    after: moved,
  }),
  worse: () => ({
    result: rich,
    record: record(rich, "adapt 30, english 1k"),
    text: text(["br", "mb", "exp"].map(gram)),
    previous: runs,
    before,
    after: after(before, { br: { pace: 12 }, mb: { missRate: 0.06 }, exp: { pace: 19 } }),
  }),
  best: () => ({
    result: best,
    record: record(best, LABEL),
    text: text(),
    previous: runs,
    before,
    after: moved,
  }),
  "early-best": () => ({
    result: best,
    record: record(best, LABEL),
    text: text(),
    previous: runs.slice(0, 2),
    before,
    after: moved,
  }),
  perfect: () => {
    const r = result(samples(60, 81, {}), { accuracy: 1, consistency: 0.88 });
    return {
      result: r,
      record: record(r, "quote medium"),
      text: text([], "Marcus Aurelius, Meditations"),
      previous: history(6),
      before,
      after: moved,
    };
  },
  first: () => {
    const r = result(samples(30, 48, { 3: 1, 8: 2, 15: 1, 19: 1, 27: 1 }), {
      accuracy: 0.924,
      consistency: 0.64,
      chars: { correct: 118, incorrect: 5, extra: 2, missed: 1 },
    });
    return {
      result: r,
      record: record(r, "time 30, english"),
      text: text(),
      previous: [],
      before: [],
      after: [],
    };
  },
  "no-weak-spots": () => ({
    result: best,
    record: record(best, LABEL),
    text: text(),
    previous: runs,
    before: [],
    after: even(),
  }),
  "push-reached": () => push(76, 1240, 2, { kind: "easy" }),
  "push-missed": () => push(76, -1430, 1, { kind: "again", attempt: 2 }),
  "push-last": () => push(76, -620, 3, { kind: "easy" }),
  "push-loose": () => push(76, 2100, 9, { kind: "again", attempt: 3 }),
  "push-late-loose": () => push(76, -2100, 9, { kind: "again", attempt: 3 }),
  easy: () => ({
    result: rich,
    record: record(rich, "words 25, english"),
    text: { ...text(), note: "ordinary" },
    previous: runs,
    before,
    after: moved,
    next: { kind: "push", goal: 78 },
  }),
  ordinary: () => ({
    result: rich,
    record: record(rich, "words 25, english"),
    text: { ...text(), note: "ordinary" },
    previous: runs,
    before,
    after: moved,
    next: { kind: "weak spots" },
  }),
  steady: () => ({
    result: best,
    record: record(best, "adapt 25, english"),
    text: { ...text(), note: "steady" },
    previous: runs,
    before: even(),
    after: even(),
    next: { kind: "ordinary" },
  }),
  passage: () => ({
    result: rich,
    record: record(rich, "custom 25"),
    text: text(),
    previous: runs,
    before,
    after: moved,
    next: { kind: "passage" },
  }),
  "little-known": () => ({
    result: rich,
    record: record(rich, LABEL),
    text: text(),
    previous: [],
    before: [],
    after: even(3),
  }),
  long: () => {
    const slips = Object.fromEntries(
      [9, 31, 44, 45, 70, 88, 102, 118].map((s) => [s, 1 + (s % 3)]),
    );
    const r = result(samples(120, 112, slips), { accuracy: 0.961 });
    return {
      result: r,
      record: record(r, "time 120, english 10k"),
      text: text(),
      previous: runs,
      before,
      after: moved,
    };
  },
  short: () => {
    const r = result([{ at: ms(1000), wpm: 60, raw: 72, errors: 1 }], {
      accuracy: 0.83,
      consistency: 0,
      duration: ms(1000),
      chars: { correct: 5, incorrect: 1, extra: 0, missed: 0 },
    });
    return {
      result: r,
      record: record(r, "words 10, english"),
      text: text(),
      previous: [],
      before,
      after: before,
    };
  },
  nothing: () => {
    const r = result([], { accuracy: 0 });
    return {
      result: r,
      record: record(r, LABEL),
      text: text(),
      previous: runs,
      before: [],
      after: [],
    };
  },
};

const query = new URLSearchParams(location.search);
useTheme(query.get("theme"));
const calls: string[] = [];
const say = (name: string) => () => calls.push(name);
const fixture = (CASES[query.get("case") ?? "rich"] ?? CASES.rich)?.();
if (!fixture) throw new Error("no such case");
const mount = (): HTMLElement => {
  const el = createResults({
    next: { kind: "fresh" },
    ...fixture,
    counted: true,
    onNext: say("next"),
    onRepeat: say("repeat"),
    onTrain: say("train"),
    onWeakSpots: say("weak spots"),
  });
  document.querySelector("#app")?.replaceChildren(el);
  return el;
};
mount();
Object.assign(window, { calls, mount });
