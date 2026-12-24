import { mean, VALUE } from "../../core/statistics.ts";
import type { RunRecord } from "../../core/types.ts";
import { button, h } from "../dom.ts";
import { percent, plural, whole } from "../results/wording.ts";
import { CLOCK, WEEKDAY } from "./dates.ts";
import type { Metric } from "./metrics.ts";

const FIRST_ROWS = 24;
const MORE_ROWS = 60;

export interface RunList {
  readonly el: HTMLElement;
  /** Oldest first. */
  show(runs: readonly RunRecord[], metric: Metric): void;
}

/** The runs of the stretch, one line each. A dot sets every run on one scale, so they compare. */
export function createRunList(onPoint: (run: RunRecord | undefined) => void): RunList {
  let runs: readonly RunRecord[] = [];
  let metric: Metric | undefined;
  let best = false;
  let rows = FIRST_ROWS;

  const title = h("h2");
  const newestFirst = button("statistics-choice", () => sort(false), "newest first");
  const bestFirst = button("statistics-choice", () => sort(true));
  const order = h("div", { class: "statistics-group" }, newestFirst, bestFirst);
  const scale = h("th", { class: "statistics-strip" });
  const body = h("tbody");
  const wide = { class: "statistics-wide" };
  const table = h(
    "table",
    { class: "statistics-table" },
    h(
      "thead",
      {},
      h(
        "tr",
        {},
        h("th", { class: "statistics-day" }, "day"),
        h("th", { class: "statistics-time" }, "time"),
        h("th", { class: "statistics-label" }, "kind"),
        scale,
        h("th", {}, "speed"),
        h("th", wide, "raw"),
        h("th", {}, "accuracy"),
        h("th", wide, "consistency"),
        h("th", wide, "word starts"),
      ),
    ),
    body,
  );
  const more = button("statistics-choice", () => {
    rows += MORE_ROWS;
    draw();
  });
  const el = h(
    "section",
    { class: "statistics-list", "aria-label": "Runs" },
    h("header", { class: "statistics-head" }, title, order),
    table,
    more,
  );
  el.addEventListener("pointerleave", () => onPoint(undefined));

  function sort(byBest: boolean): void {
    best = byBest;
    rows = FIRST_ROWS;
    draw();
  }

  function draw(): void {
    if (!metric) return;
    const { say, lowerIsBetter = false, id } = metric;
    const value = VALUE[id];
    title.textContent = runs.length === 0 ? "no runs that count here" : plural(runs.length, "run");
    table.hidden = runs.length === 0;
    order.hidden = runs.length < 2;
    newestFirst.setAttribute("aria-pressed", String(!best));
    bestFirst.setAttribute("aria-pressed", String(best));
    bestFirst.textContent = metric.best;

    const known = runs.flatMap((r) => value(r) ?? []);
    const [low, high] = ends(known);
    const least = id === "practised" ? 0 : low;
    const most = Math.max(high, least + 1e-6);
    const place = (v: number): string => `${(((v - least) / (most - least)) * 100).toFixed(1)}%`;
    table.classList.toggle("statistics-unmeasured", known.length === 0);
    if (known.length > 0) {
      const average = mean(known);
      table.style.setProperty("--mean", place(average));
      scale.replaceChildren(h("div", {}, h("span", {}, `average ${say(average)}`)));
    } else scale.replaceChildren();

    // A run that was not measured is neither good nor bad, so it comes last.
    const rank = (r: RunRecord): number => {
      const v = value(r);
      return v === undefined ? Number.POSITIVE_INFINITY : lowerIsBetter ? v : -v;
    };
    const sorted = best ? runs.toSorted((a, b) => rank(a) - rank(b)) : runs.toReversed();
    let day = "";
    body.replaceChildren(
      ...sorted.slice(0, rows).flatMap((run) => {
        const today = WEEKDAY.format(run.when);
        const fresh = today !== day;
        day = today;
        const v = value(run);
        const row = h(
          "tr",
          fresh && !best ? { class: "statistics-fresh" } : {},
          h("td", { class: "statistics-day" }, fresh && today),
          h("td", { class: "statistics-time" }, CLOCK.format(run.when)),
          h("td", { class: "statistics-label" }, run.label),
          h(
            "td",
            { class: "statistics-strip" },
            h("div", {}, v !== undefined && h("i", { style: `left: ${place(v)}` })),
          ),
          h("td", { class: "statistics-speed" }, whole(run.wpm)),
          h("td", wide, whole(run.raw)),
          h("td", {}, percent(run.accuracy)),
          h("td", wide, `${whole(run.consistency * 100)}%`),
          h("td", wide, run.starts !== undefined && `${run.starts.toFixed(2)}×`),
        );
        row.addEventListener("pointerenter", () => onPoint(run));
        // On a phone the day is a line of its own, so that a kind fits on one.
        const above = h("tr", { class: "statistics-day-row" }, h("td", { colspan: "9" }, today));
        return fresh ? [above, row] : [row];
      }),
    );
    const left = sorted.length - rows;
    more.hidden = left <= 0;
    more.textContent = left <= MORE_ROWS ? `show the other ${left}` : `show ${MORE_ROWS} more`;
  }

  return {
    el,
    show(next, by) {
      runs = next;
      if (metric !== by) best = false;
      metric = by;
      rows = FIRST_ROWS;
      draw();
    },
  };
}

/** Thousands of values are too many arguments for Math.min. */
function ends(values: readonly number[]): readonly [number, number] {
  let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const v of values) {
    low = Math.min(low, v);
    high = Math.max(high, v);
  }
  return [low, high];
}
