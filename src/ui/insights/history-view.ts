import type { RunRecord } from "../../core/types.ts";
import { h } from "../keyboard/dom.ts";
import { nearest, rollingMean, smoothPath, speedAxis, timeAxis } from "../results/chart.ts";
import { whole } from "../results/wording.ts";
import { historyWords } from "./wording.ts";

const MOST_RUNS = 200;
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** Every run a dot, and the average of the last ten as the line through them. */
export function createHistory(history: readonly RunRecord[]): HTMLElement {
  const runs = history.slice(-MOST_RUNS);
  const words = h("p", { class: "insights-note" }, historyWords(history));
  const el = h(
    "section",
    { class: "insights-history", "aria-label": "Speed over your runs" },
    h("h2", {}, "speed over your runs"),
    words,
  );
  if (runs.length < 2) return el;

  const speeds = runs.map((r) => r.wpm);
  const axis = speedAxis(speeds);
  const along = timeAxis(0, runs.length - 1);
  const xs = runs.map((_, i) => along.at(i));
  const points = (values: readonly number[]) =>
    values.map((v, i) => ({ x: xs[i] ?? 0, y: 100 - axis.at(v) }));

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = (className: string, d: string): void => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("class", className);
    p.setAttribute("d", d);
    svg.append(p);
  };
  path(
    "insights-runs",
    points(speeds)
      .map((p) => `M${p.x.toFixed(2)} ${p.y.toFixed(2)}h0`)
      .join(""),
  );
  path("insights-trend", smoothPath(points(rollingMean(speeds, 10))));

  const mark = h("i", { class: "insights-run-mark", hidden: "" });
  const readout = h("p", { class: "insights-readout", "aria-hidden": "true" });
  const plot = h(
    "div",
    { class: "insights-plot" },
    ...axis.ticks.map((t) =>
      h(
        "div",
        { class: "insights-grid", style: `bottom: ${t.pos}%` },
        h("span", {}, whole(t.value)),
      ),
    ),
    mark,
  );
  plot.prepend(svg);
  const follow = (event: PointerEvent): void => {
    const box = plot.getBoundingClientRect();
    const i = nearest(xs, ((event.clientX - box.left) / box.width) * 100);
    const run = runs[i];
    if (!run) return;
    mark.hidden = false;
    mark.style.left = `${xs[i]}%`;
    mark.style.bottom = `${axis.at(run.wpm)}%`;
    readout.textContent = `${DAY.format(run.when)}, ${run.label}, ${whole(run.wpm)} wpm`;
  };
  plot.addEventListener("pointermove", follow);
  plot.addEventListener("pointerdown", follow);
  plot.addEventListener("pointerleave", () => {
    mark.hidden = true;
    readout.textContent = "";
  });
  el.append(plot, readout);
  return el;
}
