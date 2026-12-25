import "../screen.css";
import "./results.css";
import { againstMarker } from "../../core/push.ts";
import type { RunRecord, TestResult, TestText, WeakSpot } from "../../core/types.ts";
import { pinpoint, stillLearning } from "../../core/weakness.ts";
import { button, h, key } from "../dom.ts";
import { createScreen } from "../screen.ts";
import { createRunChart } from "./chart-view.ts";
import { throwSparks } from "./sparks.ts";
import {
  afterPushWords,
  aheadWords,
  gapWords,
  markerWords,
  movement,
  movementWords,
  type Next,
  nextWords,
  peekWords,
  percent,
  standing,
  standingWords,
  startsWords,
  targetsWords,
  tenth,
  whole,
} from "./wording.ts";

export type { Next } from "./wording.ts";

export interface ResultsOptions {
  readonly result: TestResult;
  readonly record: RunRecord;
  /** False for a run too ragged to learn from. It is shown, and then forgotten. */
  readonly counted: boolean;
  readonly text: TestText;
  /** Earlier runs with the same label, oldest first. The current run is not in it. */
  readonly previous: readonly RunRecord[];
  /** What `result.starts` is in this typist's ordinary runs. */
  readonly usualStarts?: number | undefined;
  /** Ranked before this run was learned, and after. Same gram in both: it can show movement. */
  readonly before: readonly WeakSpot[];
  readonly after: readonly WeakSpot[];
  /** What `onNext` brings, so the control can say it. */
  readonly next: Next;
  readonly onNext: () => void;
  readonly onRepeat: () => void;
  /** Practise what is weak now. */
  readonly onTrain: () => void;
  readonly onWeakSpots: () => void;
}

/** The run's last keystrokes are still landing when the results appear. */
const GRACE_MS = 400;
const SHOWN = 5;
/** Runs of a kind before a best is worth sparks. At the start nearly every run is one. */
const RUNS_BEFORE_SPARKS = 3;
const PUSHED =
  "typemaxx did not learn from this run. Mistakes are part of a push, so your weak spots stay as they were.";
const HIDDEN =
  "typemaxx did not learn from this run. Mistakes here come from memory and not from your fingers.";

export function createResults(options: ResultsOptions): HTMLElement {
  const { result, record, text, after, next } = options;
  const { push, ahead } = record;
  // Such a run changed nothing about the weak spots, so it does not send anyone to them either.
  const unlearned = push ? PUSHED : ahead ? HIDDEN : undefined;
  const weakest = unlearned ? [] : pinpoint(after, SHOWN);
  const canTrain = weakest.length > 0;
  const chart = result.samples.length > 1 ? createRunChart(result.samples, result) : null;

  const again = next.kind === "again";
  const actions = new Map<string, () => void>([
    ["r", again ? options.onNext : options.onRepeat],
    ["w", options.onWeakSpots],
    ...(canTrain ? [["t", options.onTrain] as const] : []),
  ]);

  const el = createScreen({
    className: "results",
    label: "Results",
    graceMs: GRACE_MS,
    onKey(event) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (!chart) return;
        event.preventDefault();
        chart.step(event.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (event.repeat) return;
      // Someone who has walked back to a control with Shift+Tab keeps Tab and Enter for it.
      const onControl =
        event.target instanceof Element && event.target !== el && el.contains(event.target);
      const onward = event.key === "Tab" ? !event.shiftKey : event.key === "Enter";
      const run = onward && !onControl ? options.onNext : actions.get(event.key.toLowerCase());
      if (!run) return;
      event.preventDefault();
      run();
    },
  });

  // The screen takes the focus when it appears, and with it these lines are read out.
  el.setAttribute("aria-describedby", "results-lead");
  const follows = push
    ? afterPushWords(next, push.reached)
    : ahead && peekWords(ahead.peeked, text.words.length);
  el.append(
    h(
      "header",
      { id: "results-lead" },
      h(
        "h1",
        { class: "results-standing" },
        `${lead(options)} `,
        h("span", { class: "results-label" }, record.label),
      ),
      follows ? h("p", { class: "results-follows" }, follows) : null,
    ),
    h(
      "div",
      { class: chart ? "results-run" : "results-run results-run-short" },
      h(
        "p",
        { class: "results-speed", style: `--end: ${chart?.end ?? 50}` },
        h("span", { class: "results-wpm" }, whole(result.wpm)),
        h("span", { class: "results-unit" }, " wpm"),
      ),
      chart?.el ??
        h("p", { class: "results-no-chart" }, "Too short to chart. Two seconds of typing will do."),
    ),
    stats(options),
    unlearned ? h("p", { class: "results-unlearned" }, unlearned) : learning(options, weakest),
    h(
      "nav",
      { class: "results-actions", "aria-label": "What next" },
      button("screen-main-button", options.onNext, nextWords(next), key("tab")),
      again ? null : button("screen-button", options.onRepeat, "repeat", key("R")),
      canTrain &&
        button(
          "screen-button",
          options.onTrain,
          weakest.length === 1 ? "practise this" : "practise these",
          key("T"),
        ),
      button("screen-button", options.onWeakSpots, "weak spots", key("W")),
    ),
  );
  if (wentWell(options)) throwSparks(el);
  return el;
}

/** The runs whose first line says "Goal reached" or "Your best yet". */
function wentWell({ result, record, counted, previous }: ResultsOptions): boolean {
  if (record.push) return record.push.reached;
  if (record.ahead || !counted || previous.length < RUNS_BEFORE_SPARKS) return false;
  return standing(result.wpm, previous).kind === "best";
}

/** The one line that says how it went: against the marker, or against earlier runs. */
function lead({ result, record, text, counted, previous }: ResultsOptions): string {
  if (record.push) {
    const { goal } = record.push;
    const run = { duration: result.duration, correct: result.chars.correct };
    return markerWords(goal, againstMarker(text.words, run, goal));
  }
  if (record.ahead && counted) return aheadWords(result.accuracy, record.ahead);
  if (!counted) return "Not counted: more misses than hits.";
  const words = standingWords(standing(result.wpm, previous));
  const spotless = result.accuracy >= 1 && result.chars.correct > 0;
  return spotless ? `${words} Not one mistake.` : words;
}

function stats({ result, text, usualStarts }: ResultsOptions): HTMLElement {
  const { correct, incorrect, extra, missed } = result.chars;
  const characters = [
    `${correct} right`,
    incorrect > 0 && `${incorrect} wrong`,
    extra > 0 && `${extra} extra`,
    missed > 0 && `${missed} missed`,
  ].filter((part) => part !== false);
  const rows: (readonly [string, string])[] = [
    ["accuracy", percent(result.accuracy)],
    ["raw", whole(result.raw)],
    ["consistency", percent(Math.floor(result.consistency * 100) / 100)],
    ...(result.starts === undefined
      ? []
      : [["starting a word", startsWords(result.starts, usualStarts)] as const]),
    ["characters", characters.join(", ")],
    ["time", `${tenth(result.duration / 1000)} s`],
    ...(text.source ? [["from", text.source] as const] : []),
  ];
  return h(
    "dl",
    { class: "results-stats" },
    ...rows.map(([name, value]) => h("div", {}, h("dt", {}, name), h("dd", {}, value))),
  );
}

function learning(options: ResultsOptions, weakest: readonly WeakSpot[]): HTMLElement {
  const before = new Map(options.before.map((s) => [s.gram, s]));
  const after = new Map(options.after.map((s) => [s.gram, s]));
  const { targets } = options.text;
  if (targets.length > 0) {
    const trained = targets.map((gram) => {
      const now = after.get(gram);
      return { gram, now, movement: movement(before.get(gram), now) };
    });
    return h(
      "section",
      { class: "results-learning", "aria-label": "What you trained" },
      h("h2", {}, "what you trained"),
      h("p", { class: "results-verdict" }, targetsWords(trained)),
      h(
        "ul",
        { class: "results-grams" },
        ...trained.map(({ gram, now, movement: m }) => {
          const { change, range } = movementWords(m);
          const detail = range ?? (now ? gapWords(now.drag) : "typed too rarely so far");
          return gramItem(gram, before.get(gram)?.heat, now?.heat ?? 0, change, detail);
        }),
      ),
      h(
        "div",
        { class: "results-train" },
        weakest.length === 0
          ? h("p", {}, "Nothing else stands out.")
          : h(
              "p",
              {},
              "weakest now ",
              ...weakest.flatMap((s) => [
                h("span", { class: "results-gram-small", style: `--heat: ${s.heat}` }, s.gram),
                " ",
              ]),
            ),
      ),
    );
  }

  if (weakest.length === 0) {
    const [title, verdict] = stillLearning(options.after)
      ? [
          "still learning your typing",
          "A letter, pair or triple shows up here once there is enough to tell it from chance. That takes a few more runs.",
        ]
      : options.text.note === "steady"
        ? [
            "nothing stands out",
            "Adapt found no weak spot to train, so this text was ordinary. It looks again before every text.",
          ]
        : [
            "no weak spots",
            "No letter, pair or triple is clearly slower than your typical. A longer word list may find one.",
          ];
    return h(
      "section",
      { class: "results-learning", "aria-label": "Weak spots" },
      h("h2", {}, title),
      h("p", { class: "results-verdict" }, verdict),
    );
  }

  return h(
    "section",
    { class: "results-learning", "aria-label": "Weakest now" },
    h("h2", {}, "weakest now"),
    h(
      "ul",
      { class: "results-grams" },
      ...weakest.map((s) => {
        const { change, range } = movementWords(movement(before.get(s.gram), s));
        return gramItem(
          s.gram,
          before.get(s.gram)?.heat,
          s.heat,
          gapWords(s.drag),
          range ?? change,
        );
      }),
    ),
  );
}

/** Starts in the colour it had before the run and settles into the one it has now. */
function gramItem(
  gram: string,
  heatBefore: number | undefined,
  heatNow: number,
  headline: string,
  detail: string,
): HTMLElement {
  const style = `--heat: ${heatNow}; --heat-before: ${heatBefore ?? heatNow}`;
  return h(
    "li",
    { style },
    h("span", { class: "results-gram" }, gram),
    h("span", { class: "results-headline" }, headline),
    h("span", { class: "results-detail" }, detail),
  );
}
