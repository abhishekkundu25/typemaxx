import {
  addDays,
  daysIn,
  daysOf,
  keepIn,
  LINE_NEEDS,
  levelThrough,
  type MetricId,
  midnight,
  modeOf,
  over,
  PLAIN,
  type Span,
  spanBefore,
  tame,
  thenAndNow,
  VALUE,
  within,
} from "../../core/statistics.ts";
import type { RunRecord } from "../../core/types.ts";
import { button, h, key } from "../dom.ts";
import { percent, plural, whole } from "../results/wording.ts";
import { createScreen } from "../screen.ts";
import { CLOCK, dayWords, durationWords, spanWords } from "./dates.ts";
import { answerWords, changeWords, METRICS, type Metric } from "./metrics.ts";
import { createPlot, type Dot } from "./plot.ts";
import { createRunList } from "./run-list.ts";
import "./statistics.css";

export interface StatisticsOptions {
  /** Oldest first. */
  readonly runs: readonly RunRecord[];
  readonly now: number;
  /** Saves everything to a file. */
  readonly onSave: () => void;
  readonly onBack: () => void;
}

const STRETCHES = [
  ["week", 7],
  ["month", 30],
  ["three months", 91],
] as const;
/** A longer history opens on its last three months, a shorter one on all of it. */
const LONG = 120;
/** Fewer runs than this are no average to compare with. */
const FEW = 3;
const MODES = [...PLAIN, "adapt", "push", "ahead", "drill", "custom"];

/**
 * One long line of speed is the page. Everything else answers to the stretch of it that is looked
 * at. Runs of different kinds are not comparable, so at first only plain ones count.
 */
export function createStatistics(options: StatisticsOptions): HTMLElement {
  const { now, onSave, onBack } = options;
  // A clock that was wrong once can have dated a run years ahead. It is kept, and shown when its day comes.
  const tonight = addDays(midnight(now), 1);
  const runs = options.runs.filter((r) => r.when < tonight).toSorted((a, b) => a.when - b.when);
  const [first, last] = [runs[0], runs.at(-1)];
  const el = createScreen({ className: "statistics", label: "Statistics", onKey });
  const back = button("screen-button", onBack, "back", key("backspace"));
  if (!first || !last) {
    el.append(
      h("header", { class: "statistics-top" }, h("h1", {}, "Nothing here yet"), back),
      h("p", { class: "statistics-note" }, "Type one run and it becomes the first dot of a line."),
      h("p", { class: "statistics-note" }, button("screen-main-button", onBack, "start typing")),
    );
    return el;
  }

  const few = runs.length < LINE_NEEDS;
  const days = daysOf(runs);
  const ends = Math.max(last.when, few ? 0 : now);
  const all: Span = { from: midnight(first.when), to: addDays(midnight(ends), 1) };
  const total = daysIn(all);
  const modes = MODES.filter((mode) => runs.some((r) => modeOf(r) === mode));
  const plain = modes.filter((mode) => PLAIN.includes(mode));
  const usual = few || plain.length === 0 ? modes : plain;

  // ── What is looked at ──────────────────────────────────────────────────────

  let metric: Metric = METRICS[0];
  let counted: ReadonlySet<string> = new Set(usual);
  /** One label alone, from the table of kinds. */
  let only: string | undefined;
  let span: Span = !few && total > LONG ? { from: addDays(all.to, -91), to: all.to } : all;

  const isAll = (): boolean => span.from <= all.from && span.to >= all.to;
  const isUsual = (): boolean =>
    only === undefined && counted.size === usual.length && usual.every((m) => counted.has(m));
  const ofKind = (r: RunRecord): boolean =>
    only === undefined ? counted.has(modeOf(r)) : r.label === only;
  /** Time spent typing counts whatever was typed. */
  const counts = (id: MetricId, r: RunRecord): boolean => id === "practised" || ofKind(r);
  const runsIn = (s: Span): readonly RunRecord[] => runs.filter((r) => within(s, r.when));
  const measured = (id: MetricId, list: readonly RunRecord[]): number =>
    list.filter((r) => VALUE[id](r) !== undefined).length;

  // ── The parts of the page ──────────────────────────────────────────────────

  const answer = thenAndNow(runs, now);
  const title = h("h2");
  const lead = h("p");
  const stretches = [
    ...STRETCHES.filter(([, n]) => n < total).map(([name, n]) => ({
      n,
      // The same end, another length: a stretch in the past stays where it is.
      el: button(
        "statistics-choice",
        () => look(keepIn(all, { from: addDays(span.to, -n), to: span.to })),
        name,
      ),
    })),
    { n: total, el: button("statistics-choice", () => look(all), "all") },
  ];
  const earlier = button("statistics-choice", () => shift(-1), "earlier", key("←"));
  const later = button("statistics-choice", () => shift(1), "later", key("→"));
  const closer = button("statistics-choice", () => {
    const view = isClose() ? all : span;
    plot.look(view);
    drawControls(view);
  });

  const plot = createPlot({
    runs,
    days,
    whole: all,
    onSpan(next) {
      span = next;
      draw();
    },
    onPoint({ dot, gap }) {
      if (dot) sayDot(dot);
      else if (gap) {
        title.textContent = `${daysIn(gap)} days off`;
        lead.textContent = `No runs from ${spanWords(gap, now)}.`;
      } else saySpan();
      sayAloud();
    },
  });
  const isClose = (): boolean => plot.view.from === span.from && plot.view.to === span.to;

  const kinds = modes.map((mode) => {
    const amount = h("span");
    const toggle = button("statistics-kind", () => choose(mode), h("i"), mode, amount);
    return { mode, amount, el: toggle };
  });
  const reset = button("statistics-kind statistics-reset", () => {
    only = undefined;
    counted = new Set(usual);
    drawAll();
  });
  reset.textContent = usual === plain ? "back to plain runs" : "all kinds";
  const kindNote = h("p");

  const figures = METRICS.map((m) => {
    const value = h("span", { class: "statistics-value" });
    const change = h("span", { class: "statistics-change" });
    const choice = button(
      "statistics-figure",
      () => {
        metric = m;
        drawAll();
      },
      h("span", { class: "statistics-name" }, m.label),
      value,
      change,
    );
    return { m, value, change, el: choice };
  });

  const list = createRunList((run) => {
    plot.mark(run);
    if (run) sayDot({ runs: [run] });
    else saySpan();
  });
  const kindHead = h("th");
  const kindBody = h("tbody");
  const kindTable = h(
    "table",
    { class: "statistics-table" },
    h(
      "thead",
      {},
      h(
        "tr",
        {},
        h("th", { class: "statistics-label" }, "kind"),
        h("th", {}, "runs"),
        kindHead,
        h("th", {}, "change"),
      ),
    ),
    kindBody,
  );

  el.append(
    h(
      "header",
      { class: "statistics-top" },
      h(
        "h1",
        {},
        ...(answer ? answerWords(answer, now) : ["Your runs so far."]).flatMap((words) => [
          h("span", { class: "statistics-sentence" }, words),
          " ",
        ]),
      ),
      back,
    ),
    h(
      "p",
      { class: "statistics-note" },
      answer?.began
        ? `Averages of ${answer.kind}, the plain kind you run most, over your first and your latest ${answer.days} days.`
        : answer
          ? `The average of your latest runs of ${answer.kind}.${answer.soon ? " A comparison comes with more runs, over at least two weeks." : ""}`
          : "Speed over time, words and quote runs comes here once you have done one.",
    ),
    h(
      "div",
      { class: "statistics-bar" },
      h("div", { class: "statistics-when" }, title, lead),
      !few &&
        h(
          "div",
          { class: "statistics-controls" },
          h(
            "div",
            { class: "statistics-group", role: "group", "aria-label": "Stretch" },
            ...stretches.map((s) => s.el),
          ),
          h(
            "div",
            { class: "statistics-group", role: "group", "aria-label": "Move" },
            earlier,
            later,
            closer,
          ),
        ),
    ),
    plot.el,
    h(
      "div",
      { class: "statistics-kinds" },
      ...kinds.map((k) => k.el),
      reset,
      kindNote,
      !few && h("p", { class: "statistics-hint" }, "Drag over the line to pick a stretch."),
    ),
    h(
      "div",
      { class: "statistics-figures", role: "group", "aria-label": "What the line shows" },
      ...figures.map((f) => f.el),
    ),
    h(
      "div",
      { class: "statistics-below" },
      list.el,
      !few &&
        h(
          "section",
          { class: "statistics-side", "aria-label": "Kind by kind" },
          h("h2", {}, "kind by kind"),
          h("p", {}, "Each against itself. Pick one to draw the line through it alone."),
          kindTable,
        ),
    ),
    h(
      "p",
      { class: "statistics-note statistics-save" },
      "All of this is kept in this browser and nowhere else. Clearing its data erases it, and Safari may do so after a week without a visit. ",
      button("statistics-link", onSave, "save a copy"),
    ),
  );

  // ── Words ──────────────────────────────────────────────────────────────────

  function saySpan(): void {
    title.textContent = spanWords(span, now);
    const here = runsIn(span);
    const mine = here.filter((r) => counts(metric.id, r));
    if (few) {
      lead.textContent = `${plural(runs.length, "run")} so far. Every run is a dot. From the twelfth on, a line runs through them.`;
      return;
    }
    if (here.length === 0) {
      lead.textContent = "No runs in this stretch.";
      return;
    }
    const what = isUsual() && plain.length > 0 && metric.id !== "practised" ? "plain run" : "run";
    const alone = only !== undefined && metric.id !== "practised" ? ` of ${only}` : "";
    const rest = here.length - mine.length;
    const typedOn = new Set(here.map((r) => midnight(r.when))).size;
    const against = spanBefore(all, span)
      ? `, compared with the ${plural(daysIn(span), "day")} before`
      : "";
    lead.textContent = `${plural(mine.length, what)}${alone}${rest > 0 ? ` and ${rest} of other kinds` : ""}, on ${plural(typedOn, "day")}${against}.`;
  }

  /** The same words, for whoever does not see the line. */
  function sayAloud(): void {
    plot.el.setAttribute("aria-valuetext", `${title.textContent}. ${lead.textContent}`);
  }

  function sayDot({ runs: list, at, value }: Pick<Dot, "runs"> & Partial<Dot>): void {
    const [run] = list;
    if (!run) return;
    if (metric.id === "practised" && at !== undefined && value !== undefined) {
      title.textContent = dayWords(at, now);
      lead.textContent = `${durationWords(value)} of typing in ${plural(list.length, "run")}.`;
      return;
    }
    title.textContent = `${dayWords(run.when, now)}, ${CLOCK.format(run.when)}`;
    const facts = [
      `raw ${whole(run.raw)}`,
      `accuracy ${percent(run.accuracy)}`,
      `consistency ${whole(run.consistency * 100)}%`,
      run.starts !== undefined && `word starts ${run.starts.toFixed(2)}×`,
    ].filter(Boolean);
    const goal =
      run.push &&
      `, ${run.push.reached ? "reached" : "missed"} the goal of ${whole(run.push.goal)} wpm`;
    lead.replaceChildren(
      h("b", {}, `${whole(run.wpm)} wpm`),
      `, ${facts.join(", ")}. ${run.label}${goal ?? (counts(metric.id, run) ? "" : ", not counted")}.`,
    );
  }

  // ── Drawing ────────────────────────────────────────────────────────────────

  function drawFigures(here: readonly RunRecord[], were: readonly RunRecord[] | undefined): void {
    for (const { m, el: choice, value, change } of figures) {
      const mine = here.filter((r) => counts(m.id, r));
      const theirs = were?.filter((r) => counts(m.id, r));
      const n = over(m.id, mine);
      value.replaceChildren(n === undefined ? "–" : m.say(n));
      if (n !== undefined && m.id === "speed") value.append(h("small", {}, ` ${m.unit}`));
      change.textContent = figureWords(m, n, mine, theirs);
      choice.setAttribute("aria-pressed", String(m === metric));
    }
  }
  function figureWords(
    m: Metric,
    n: number | undefined,
    mine: readonly RunRecord[],
    theirs: readonly RunRecord[] | undefined,
  ): string {
    if (n === undefined) return mine.length > 0 ? "not measured then" : "";
    if (few) return "";
    if (isAll()) {
      if (m.id === "practised") return `on ${days.length} of ${plural(total, "day")}`;
      const marks = mine.flatMap((r) => {
        const value = VALUE[m.id](r);
        return value === undefined ? [] : [{ at: r.when, value }];
      });
      const [start, end] = [marks[0], marks.at(-1)];
      if (!start || !end || marks.length < LINE_NEEDS) return "";
      const level = levelThrough(tame(marks));
      return `${m.say(level(start.at))} at first, ${m.say(level(end.at))} now`;
    }
    if (!theirs) return "";
    const was = over(m.id, theirs);
    if (was === undefined || measured(m.id, theirs) < FEW) return "too few before to compare";
    return changeWords(m, was, n);
  }

  function drawKinds(here: readonly RunRecord[], were: readonly RunRecord[] | undefined): void {
    const practised = metric.id === "practised";
    for (const { mode, amount, el: toggle } of kinds) {
      const on = only === undefined ? counted.has(mode) : modeOf({ label: only }) === mode;
      toggle.setAttribute("aria-pressed", String(practised || on));
      toggle.disabled = practised;
      amount.textContent = String(here.filter((r) => modeOf(r) === mode).length);
    }
    reset.hidden = practised || isUsual();
    kindNote.textContent = few
      ? ""
      : practised
        ? "A bar is a day of typing, all kinds together."
        : metric.id === "starts"
          ? "A word's first letter against a letter inside a word. Lower is better."
          : only !== undefined
            ? `Only ${only} counts.`
            : modes.every((m) => counted.has(m))
              ? "Kinds differ in speed, so what you choose moves the line."
              : "Faint dots do not count: their kind is slower or faster by design.";

    // A label is only comparable with itself, and here each one is.
    const labels = [...new Set(here.map((r) => r.label))].map(
      (label) => [label, here.filter((r) => r.label === label)] as const,
    );
    kindHead.textContent = metric.label;
    kindTable.hidden = labels.length === 0;
    kindBody.replaceChildren(
      ...labels
        .sort((a, b) => b[1].length - a[1].length)
        .map(([label, mine]) => {
          const theirs = were?.filter((r) => r.label === label) ?? [];
          const [n, was] = [over(metric.id, mine), over(metric.id, theirs)];
          const by =
            n === undefined || was === undefined || measured(metric.id, theirs) < FEW
              ? undefined
              : metric.steps(n) - metric.steps(was);
          const pick = button("statistics-pick", () => alone(label), label);
          pick.setAttribute("aria-pressed", String(!practised && only === label));
          return h(
            "tr",
            {},
            h("td", { class: "statistics-label" }, pick),
            h("td", {}, String(mine.length)),
            h("td", { class: "statistics-speed" }, n === undefined ? "–" : metric.say(n)),
            h(
              "td",
              {},
              by === undefined
                ? ""
                : by === 0
                  ? "level"
                  : `${by > 0 ? "up" : "down"} ${metric.gap(Math.abs(by))}`,
            ),
          );
        }),
    );
  }

  /** `view` is what the plot is on its way to show. */
  function drawControls(view: Span = plot.view): void {
    for (const s of stretches) {
      s.el.setAttribute("aria-pressed", String(isAll() ? s.n === total : s.n === daysIn(span)));
    }
    earlier.disabled = span.from <= all.from;
    later.disabled = span.to >= all.to;
    const close = view.from === span.from && view.to === span.to;
    closer.hidden = isAll() && close;
    closer.textContent = close ? "whole line" : "look closer";
  }

  function draw(): void {
    const here = runsIn(span);
    const before = isAll() || few ? undefined : spanBefore(all, span);
    const were = before && runsIn(before);
    const level = (list: readonly RunRecord[]): number | undefined =>
      over(
        metric.id,
        list.filter((r) => counts(metric.id, r)),
      );
    const enough = (list: readonly RunRecord[]): boolean =>
      measured(
        metric.id,
        list.filter((r) => counts(metric.id, r)),
      ) >= FEW;
    saySpan();
    drawFigures(here, were);
    drawKinds(here, were);
    drawControls();
    list.show(
      here.filter((r) => counts(metric.id, r)),
      metric,
    );
    plot.setSpan(span, level(here), before, were && enough(were) ? level(were) : undefined);
    sayAloud();
  }
  function drawAll(): void {
    plot.setLine(metric, (r) => counts(metric.id, r));
    draw();
  }

  // ── Changing it ────────────────────────────────────────────────────────────

  function look(next: Span): void {
    const wasClose = plot.view.from !== all.from || plot.view.to !== all.to;
    span = next;
    draw();
    if (wasClose) {
      plot.look(next);
      drawControls(next);
    }
  }
  function shift(by: 1 | -1): void {
    const n = daysIn(span) * by;
    look(keepIn(all, { from: addDays(span.from, n), to: addDays(span.to, n) }));
  }
  function choose(mode: string): void {
    const next = new Set(only === undefined ? counted : []);
    if (!next.delete(mode)) next.add(mode);
    only = undefined;
    counted = next.size > 0 ? next : new Set(usual);
    drawAll();
  }
  function alone(label: string): void {
    // While practice is shown every kind counts, so a label that is picked there is not picked yet.
    only = only === label && metric.id !== "practised" ? undefined : label;
    if (metric.id === "practised") metric = METRICS[0];
    drawAll();
  }
  function onKey(event: KeyboardEvent): void {
    if (event.key === "Backspace") onBack();
    else if (event.key === "ArrowLeft" && !few && !earlier.disabled) shift(-1);
    else if (event.key === "ArrowRight" && !few && !later.disabled) shift(1);
    else return;
    event.preventDefault();
  }

  drawAll();
  return el;
}
