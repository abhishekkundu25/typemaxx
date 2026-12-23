import type { Sample } from "../../core/types.ts";
import { h } from "../keyboard/dom.ts";
import { nearest, type Point, smoothPath, speedAxis, timeAxis } from "./chart.ts";
import { chartWords, plural, tenth, whole } from "./wording.ts";

interface RunChart {
  readonly el: HTMLElement;
  /** Where the net line ends, in percent from the bottom of the plot. */
  readonly end: number;
  /** Moves the readout along the run. The first step lands on the end it comes from. */
  step(direction: -1 | 1): void;
}

const MAX_MISTAKES_DRAWN = 4;

function curve(className: string, points: readonly Point[]): SVGPathElement {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("class", className);
  path.setAttribute("d", smoothPath(points));
  return path;
}

/** `samples` needs at least two entries. `overall` is what the readout says at rest. */
export function createRunChart(
  samples: readonly Sample[],
  overall: { readonly wpm: number; readonly raw: number },
): RunChart {
  const seconds = samples.map((s) => s.at / 1000);
  const time = timeAxis(seconds[0] ?? 0, seconds.at(-1) ?? 1);
  const speed = speedAxis(samples.flatMap((s) => [s.wpm, s.raw]));
  const xs = seconds.map((s) => time.at(s));
  const mistakes = samples.reduce((sum, s) => sum + s.errors, 0);
  const line = (value: (s: Sample) => number): Point[] =>
    samples.map((s, i) => ({ x: xs[i] ?? 0, y: 100 - speed.at(value(s)) }));

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "results-lines");
  svg.append(
    curve(
      "results-line-raw",
      line((s) => s.raw),
    ),
    curve(
      "results-line-net",
      line((s) => s.wpm),
    ),
  );

  const net = h("b");
  const raw = h("b");
  const errors = h("b");
  const when = h("span", { class: "results-when" });
  const dotNet = h("i", { class: "results-dot" });
  const dotRaw = h("i", { class: "results-dot results-dot-raw" });
  const cursor = h("div", { class: "results-cursor", hidden: "" }, dotRaw, dotNet);
  const spoken = h("p", { class: "sr-only", "aria-live": "polite" });

  const plot = h(
    "div",
    { class: "results-plot" },
    ...speed.ticks.map((t) =>
      h(
        "div",
        { class: "results-grid", style: `bottom: ${t.pos}%` },
        h("span", {}, whole(t.value)),
      ),
    ),
    ...samples.map((s, i) => {
      if (s.errors === 0) return null;
      const height = Math.min(s.errors, MAX_MISTAKES_DRAWN);
      return h("i", { class: "results-mistake", style: `left: ${xs[i]}%; --count: ${height}` });
    }),
    cursor,
  );
  plot.prepend(svg);

  const el = h(
    "figure",
    { class: "results-chart", tabindex: "0", role: "group", "aria-label": "Speed over the run" },
    h(
      "div",
      { class: "results-legend", "aria-hidden": "true" },
      h("span", { class: "results-key-net" }, "net ", net),
      h("span", { class: "results-key-raw" }, "raw ", raw),
      h("span", { class: "results-key-mistake" }, "mistakes ", errors),
      when,
    ),
    plot,
    h(
      "div",
      { class: "results-time", "aria-hidden": "true" },
      ...time.ticks.map((t) =>
        h(
          "span",
          { style: `left: ${t.pos}%`, ...(t.pos > 97 ? { class: "results-time-last" } : {}) },
          `${t.value} s`,
        ),
      ),
    ),
    h("figcaption", { class: "sr-only" }, chartWords(samples)),
    spoken,
  );

  let chosen: number | null = null;
  function choose(next: number | null): void {
    chosen = next;
    const s = next === null ? undefined : samples[next];
    cursor.hidden = s === undefined;
    net.textContent = whole(s?.wpm ?? overall.wpm);
    raw.textContent = whole(s?.raw ?? overall.raw);
    errors.textContent = String(s?.errors ?? mistakes);
    when.textContent = s ? `at ${tenth(s.at / 1000)} s` : "";
    if (!s || next === null) return;
    cursor.style.left = `${xs[next]}%`;
    dotNet.style.bottom = `${speed.at(s.wpm)}%`;
    dotRaw.style.bottom = `${speed.at(s.raw)}%`;
  }
  choose(null);

  const follow = (event: PointerEvent): void => {
    const box = plot.getBoundingClientRect();
    choose(nearest(xs, ((event.clientX - box.left) / box.width) * 100));
  };
  plot.addEventListener("pointermove", follow);
  plot.addEventListener("pointerdown", follow);
  plot.addEventListener("pointerleave", () => choose(null));

  return {
    el,
    end: speed.at(samples.at(-1)?.wpm ?? 0),
    step(direction) {
      const last = samples.length - 1;
      const from = chosen ?? (direction === 1 ? -1 : last + 1);
      const next = Math.min(last, Math.max(0, from + direction));
      choose(next);
      const s = samples[next];
      if (!s) return;
      spoken.textContent = `${tenth(s.at / 1000)} s: net ${whole(s.wpm)}, raw ${whole(s.raw)}, ${plural(s.errors, "mistake")}`;
    },
  };
}
