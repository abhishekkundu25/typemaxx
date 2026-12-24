import {
  addDays,
  breaksOf,
  type Day,
  daysIn,
  keepIn,
  LINE_NEEDS,
  lineThrough,
  type Mark,
  midnight,
  type Span,
  tame,
  VALUE,
  within,
} from "../../core/statistics.ts";
import type { RunRecord } from "../../core/types.ts";
import { h } from "../dom.ts";
import { CLOCK, dateTicks, SHORT } from "./dates.ts";
import { type Metric, type ValueAxis, valueAxis } from "./metrics.ts";

/** A dot is a run. When the line shows practice, it is a bar and stands for a day. */
export interface Dot extends Mark {
  readonly runs: readonly RunRecord[];
  readonly counted: boolean;
}

export interface PlotOptions {
  readonly runs: readonly RunRecord[];
  readonly days: readonly Day[];
  readonly whole: Span;
  /** A stretch was dragged, moved or pulled. */
  readonly onSpan: (span: Span) => void;
  /** The pointer or a key is on a dot, in a break, or on nothing. */
  readonly onPoint: (target: { readonly dot?: Dot; readonly gap?: Span }) => void;
}

export interface Plot {
  readonly el: HTMLElement;
  setLine(metric: Metric, counts: (run: RunRecord) => boolean): void;
  /** `here` and `before` are the averages that are compared, drawn at their height. */
  setSpan(span: Span, here: number | undefined, before: Span | undefined, was?: number): void;
  /** Shows this part of the time on the whole width. */
  look(span: Span): void;
  readonly view: Span;
  mark(run: RunRecord | undefined): void;
}

const DAY = 86_400_000;
const HEAD = 24;
const FLOOR = 34;
const NARROW = 640;
const LOOK_MS = 420;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, name = ""): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  if (name) el.setAttribute("class", name);
  return el;
}
const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
const px = (n: number): string => n.toFixed(1);

export function createPlot(options: PlotOptions): Plot {
  const { runs, days, whole, onSpan, onPoint } = options;
  const few = runs.length < LINE_NEEDS;
  const breaks = few ? [] : breaksOf(days, whole.to);

  let metric: Metric | undefined;
  let dots: readonly Dot[] = [];
  let line: readonly (readonly Mark[])[] = [];
  let axis: ValueAxis = { from: 0, to: 1, ticks: [] };
  let span = whole;
  let levels: { here?: number | undefined; before?: Span | undefined; was?: number | undefined } =
    {};
  let view = whole;
  let marked: Dot | undefined;
  let width = 0;
  let height = 0;

  // ── Elements ───────────────────────────────────────────────────────────────

  // Everything is drawn twice: muted, and on top of it clipped to the stretch.
  const drawing = svg("svg", "statistics-drawing");
  drawing.setAttribute("aria-hidden", "true");
  const clip = svg("clipPath");
  clip.id = "statistics-stretch";
  const clipBox = svg("rect");
  clip.append(clipBox);
  const layer = () => {
    const paths = {
      others: svg("path", "statistics-others"),
      runs: svg("path", "statistics-runs"),
      line: svg("path", "statistics-line"),
    };
    const group = svg("g");
    group.append(...Object.values(paths));
    return { ...paths, group };
  };
  const muted = layer();
  muted.group.setAttribute("class", "statistics-muted");
  const bright = layer();
  bright.group.setAttribute("clip-path", "url(#statistics-stretch)");
  drawing.append(clip, muted.group, bright.group);

  const grid = h("div");
  const band = h(
    "div",
    { class: "statistics-band", hidden: "" },
    h("i", { class: "statistics-band-start" }),
    h("i", { class: "statistics-band-end" }),
  );
  const levelHere = h("div", { class: "statistics-level", hidden: "" });
  const levelBefore = h("div", { class: "statistics-level statistics-level-was", hidden: "" });
  const end = h("span", { class: "statistics-end", hidden: "" });
  const markDot = h("i");
  const markValue = h("span", { class: "statistics-mark-value" });
  const markDate = h("span", { class: "statistics-mark-date" });
  const mark = h("div", { class: "statistics-mark", hidden: "" }, markDot, markValue, markDate);
  const el = h(
    "div",
    { class: "statistics-plot", role: "slider", tabindex: "0", "aria-valuemin": "1" },
    band,
    grid,
    drawing,
    levelBefore,
    levelHere,
    end,
    mark,
  );

  // ── Places ─────────────────────────────────────────────────────────────────

  const side = (): number => (width < NARROW ? 48 : 84);
  const xOf = (at: number): number =>
    side() + ((at - view.from) / (view.to - view.from)) * (width - 2 * side());
  const atOf = (x: number): number =>
    view.from + ((x - side()) / (width - 2 * side())) * (view.to - view.from);
  const yOf = (value: number): number => {
    const share = (value - axis.from) / (axis.to - axis.from);
    return HEAD + (1 - Math.min(1, Math.max(0, share))) * (height - HEAD - FLOOR);
  };
  const isAll = (): boolean => span.from <= whole.from && span.to >= whole.to;
  const fillsView = (): boolean => view.from === span.from && view.to === span.to;

  // ── Drawing ────────────────────────────────────────────────────────────────

  function drawLine(): void {
    if (width === 0 || !metric) return;
    const bars = metric.id === "practised";
    const near = dots.filter((d) => xOf(d.at) > -10 && xOf(d.at) < width + 10);
    const shape = (counted: boolean): string =>
      near
        .filter((d) => d.counted === counted)
        .map((d) =>
          bars
            ? `M${px(xOf(d.at))} ${px(yOf(0))}V${px(yOf(d.value))}`
            : `M${px(xOf(d.at))} ${px(yOf(d.value))}h0`,
        )
        .join("");
    const [mine, others] = [shape(true), shape(false)];
    const path = line
      .map((piece) =>
        piece.map((p, i) => `${i ? "L" : "M"}${px(xOf(p.at))} ${px(yOf(p.value))}`).join(""),
      )
      .join("");
    for (const part of [muted, bright]) {
      part.runs.setAttribute("d", mine);
      part.others.setAttribute("d", others);
      part.line.setAttribute("d", path);
    }
    const inner = width - 2 * side();
    const crowd = near.length / inner;
    const bar = ((inner * DAY) / (view.to - view.from)) * 0.55;
    drawing.setAttribute("viewBox", `0 0 ${width} ${height}`);
    drawing.classList.toggle("statistics-days", bars);
    drawing.style.setProperty(
      "--dot",
      `${bars ? Math.max(1.5, Math.min(18, bar)) : crowd > 0.9 ? 3.5 : crowd > 0.2 ? 5 : 7}px`,
    );
    drawGrid();
    const last = line.at(-1)?.at(-1);
    end.hidden = !last || bars || xOf(last.at) > width - side() + 1;
    if (last) {
      end.textContent = metric.say(last.value);
      const edge = xOf(whole.to);
      end.style.left = `${edge - xOf(last.at) < 60 ? edge : xOf(last.at)}px`;
      end.style.top = `${yOf(last.value)}px`;
    }
    drawSpan();
    drawMark();
  }

  function drawGrid(): void {
    if (!metric) return;
    const { tick, unit, id } = metric;
    const top = axis.ticks.at(-1);
    const apart = ((width < NARROW ? 62 : 96) / (width - 2 * side())) * (view.to - view.from);
    const middle = ({ from, to }: Span): number => (xOf(from) + xOf(to)) / 2;
    const roomy = ({ from, to }: Span): boolean => xOf(to) - xOf(from) > 66;
    const first = dots[0];
    const unmeasured = first && id === "starts" ? { from: whole.from, to: first.at } : undefined;
    grid.replaceChildren(
      ...axis.ticks.map((value) =>
        h(
          "div",
          { class: "statistics-rule", style: `top: ${px(yOf(value))}px` },
          h("span", {}, tick(value), value === top && unit && ` ${unit}`),
        ),
      ),
      ...dateTicks(view, apart)
        .filter(({ at }) => xOf(at) < width - 30)
        .map(({ at, text }) =>
          h("span", { class: "statistics-date", style: `left: ${px(xOf(at))}px` }, text),
        ),
      ...(id === "practised" ? [] : breaks.filter(roomy)).map((gap) =>
        h(
          "span",
          { class: "statistics-break", style: `left: ${px(middle(gap))}px` },
          `${daysIn(gap)} days off`,
        ),
      ),
      ...(unmeasured && roomy(unmeasured)
        ? [
            h(
              "span",
              { class: "statistics-break", style: `left: ${px(middle(unmeasured))}px` },
              "not measured yet",
            ),
          ]
        : []),
    );
  }

  /** Only what depends on the stretch, so that dragging it stays light with thousands of runs. */
  function drawSpan(): void {
    if (width === 0) return;
    const [left, right] = isAll() ? [0, width] : [xOf(span.from), xOf(span.to)];
    clipBox.setAttribute("x", px(left));
    clipBox.setAttribute("width", px(Math.max(0, right - left)));
    clipBox.setAttribute("height", String(height));
    muted.group.style.display = isAll() ? "none" : "";
    band.hidden = isAll() || few || fillsView();
    band.style.left = `${px(left)}px`;
    band.style.width = `${px(right - left)}px`;
    drawLevel(levelHere, span, isAll() || few ? undefined : levels.here);
    drawLevel(levelBefore, levels.before, fillsView() ? undefined : levels.was);
  }

  function drawLevel(at: HTMLElement, over: Span | undefined, value: number | undefined): void {
    at.hidden = true;
    if (!metric || !over || value === undefined || metric.id === "practised") return;
    const [from, to] = [Math.max(0, xOf(over.from)), Math.min(width, xOf(over.to))];
    if (to - from < 2) return;
    at.hidden = false;
    at.style.left = `${px(from)}px`;
    at.style.width = `${px(to - from)}px`;
    at.style.top = `${px(yOf(value))}px`;
    at.dataset.value = metric.say(value);
    // The number stands on the side of its rule where the line is not.
    const start = line.flat().find((p) => p.at >= over.from + (over.to - over.from) / 10);
    at.classList.toggle("statistics-level-under", start !== undefined && start.value > value);
  }

  function drawMark(): void {
    const x = marked ? xOf(marked.at) : -1;
    mark.hidden = !marked || !metric || x < 0 || x > width;
    if (marked && metric && !mark.hidden) {
      mark.style.left = `${px(x)}px`;
      mark.classList.toggle("statistics-mark-left", x > width - 140);
      markDot.style.top = `${px(yOf(marked.value))}px`;
      const unit = metric.id === "speed" ? ` ${metric.unit}` : "";
      markValue.textContent = metric.say(marked.value) + unit;
      const day = SHORT.format(marked.at);
      markDate.textContent = metric.id === "practised" ? day : `${day}, ${CLOCK.format(marked.at)}`;
    }
    // Its date takes the place of those it would cover.
    for (const date of grid.querySelectorAll<HTMLElement>(".statistics-date")) {
      const covered = !mark.hidden && Math.abs(Number.parseFloat(date.style.left) - x) < 85;
      date.style.visibility = covered ? "hidden" : "";
    }
  }

  let frame = 0;
  function look(next: Span): void {
    cancelAnimationFrame(frame);
    const start = performance.now();
    const old = view;
    const between = (a: number, b: number, share: number): number => a + (b - a) * share;
    const step = (now: number): void => {
      const share = calm() ? 1 : Math.min(1, Math.max(0, (now - start) / LOOK_MS));
      const eased = 1 - (1 - share) ** 4;
      view =
        share === 1
          ? next
          : { from: between(old.from, next.from, eased), to: between(old.to, next.to, eased) };
      drawLine();
      if (share < 1) frame = requestAnimationFrame(step);
    };
    step(start);
  }

  // ── Pointer and keys ───────────────────────────────────────────────────────

  function point(dot: Dot | undefined, gap?: Span): void {
    marked = dot;
    drawMark();
    if (dot) el.setAttribute("aria-valuenow", String(dots.indexOf(dot) + 1));
    onPoint({ ...(dot && { dot }), ...(gap && { gap }) });
  }

  function pointAt(x: number, y: number): void {
    let nearest: Dot | undefined;
    let least = Number.POSITIVE_INFINITY;
    for (const dot of dots) {
      const down = metric?.id === "practised" ? 0 : yOf(dot.value) - y;
      const far = Math.hypot(xOf(dot.at) - x, down * 0.6) * (dot.counted ? 1 : 1.5);
      if (far < least) [nearest, least] = [dot, far];
    }
    const gap = breaks.find((b) => within(b, atOf(x)));
    if (gap && nearest && Math.abs(xOf(nearest.at) - x) > 14) point(undefined, gap);
    else point(nearest);
  }

  type Grip = "from" | "to" | "move" | "new";
  let drag: { grip: Grip; x: number; at: number; start: Span; moved: boolean } | undefined;

  function gripAt(x: number, touch: boolean): Grip {
    if (isAll()) return "new";
    const [left, right] = [xOf(span.from), xOf(span.to)];
    const reach = Math.min(touch ? 22 : 10, (right - left) / 4 + 4);
    if (Math.abs(x - left) < reach) return "from";
    if (Math.abs(x - right) < reach) return "to";
    return x > left && x < right && !fillsView() ? "move" : "new";
  }

  function dragged(to: number): Span {
    if (!drag) return span;
    const { grip, start } = drag;
    if (grip === "move") {
      const by = Math.round((to - drag.at) / DAY);
      return keepIn(whole, { from: addDays(start.from, by), to: addDays(start.to, by) });
    }
    const limit = (at: number): number => Math.min(whole.to, Math.max(whole.from, at));
    const fixed =
      grip === "from" ? start.to : grip === "to" ? start.from : limit(midnight(drag.at));
    const free = limit(midnight(to + DAY / 2));
    // At least a day, whichever way it is pulled.
    if (free > fixed) return { from: fixed, to: free };
    if (free < fixed) return { from: free, to: fixed };
    return fixed < whole.to
      ? { from: fixed, to: addDays(fixed, 1) }
      : { from: addDays(fixed, -1), to: fixed };
  }

  const placeOf = (event: PointerEvent): { x: number; y: number } => {
    const box = el.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  el.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const { x, y } = placeOf(event);
    if (few) return pointAt(x, y);
    const grip = gripAt(x, event.pointerType === "touch");
    drag = { grip, x, at: atOf(x), start: span, moved: false };
    el.setPointerCapture(event.pointerId);
  });
  el.addEventListener("pointermove", (event) => {
    const { x, y } = placeOf(event);
    if (!drag) {
      if (!few) el.dataset.grip = gripAt(x, false);
      return pointAt(x, y);
    }
    if (!drag.moved && Math.abs(x - drag.x) < 5) return;
    drag.moved = true;
    const next = dragged(atOf(x));
    if (next.from === span.from && next.to === span.to) return;
    onSpan(next);
  });
  el.addEventListener("pointerup", (event) => {
    const held = drag;
    drag = undefined;
    if (!held || held.moved) return;
    const { x, y } = placeOf(event);
    // A click beside the stretch brings the stretch there.
    if (held.grip === "new" && !isAll() && !fillsView()) {
      const from = addDays(midnight(held.at), -Math.floor(daysIn(span) / 2));
      onSpan(keepIn(whole, { from, to: addDays(from, daysIn(span)) }));
    }
    pointAt(x, y);
  });
  el.addEventListener("pointercancel", () => {
    drag = undefined;
  });
  el.addEventListener("pointerleave", (event) => {
    // A finger always leaves. What it touched stays.
    if (!drag && event.pointerType !== "touch") point(undefined);
  });
  el.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const inView = dots.filter((d) => within(view, d.at));
    const last = inView.length - 1;
    const here = marked ? inView.indexOf(marked) : inView.length;
    const to = { ArrowLeft: here - 1, ArrowRight: here + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    point(inView[Math.min(last, Math.max(0, to))]);
  });
  el.addEventListener("blur", () => point(undefined));

  new ResizeObserver(() => {
    [width, height] = [el.clientWidth, el.clientHeight];
    drawLine();
  }).observe(el);

  return {
    el,
    get view() {
      return view;
    },
    setLine(next, counts) {
      metric = next;
      const value = VALUE[next.id];
      const bars = next.id === "practised";
      dots = bars
        ? days.map((day) => ({
            at: day.at + DAY / 2,
            value: day.runs.reduce((sum, r) => sum + (value(r) ?? 0), 0),
            counted: true,
            runs: day.runs,
          }))
        : runs.flatMap((run) => {
            const v = value(run);
            return v === undefined
              ? []
              : [{ at: run.when, value: v, counted: counts(run), runs: [run] }];
          });
      axis = valueAxis(
        next,
        dots.map((d) => d.value),
      );
      // A day without practice is nothing practised. For the rest it says nothing.
      const daily = (): Mark[] => {
        const byDay = new Map(days.map((day, i) => [day.at, dots[i]?.value ?? 0]));
        return Array.from({ length: daysIn(whole) }, (_, i) => {
          const at = addDays(whole.from, i);
          return { at: at + DAY / 2, value: byDay.get(at) ?? 0 };
        });
      };
      line = few
        ? []
        : bars
          ? lineThrough(daily(), [])
          : lineThrough(tame(dots.filter((d) => d.counted)), breaks);
      marked = undefined;
      el.setAttribute("aria-label", `${next.label} over time`);
      el.setAttribute("aria-valuemax", String(Math.max(1, dots.length)));
      el.setAttribute("aria-valuenow", String(Math.max(1, dots.length)));
      drawLine();
    },
    setSpan(next, here, before, was) {
      span = next;
      levels = { here, before, was };
      marked = undefined;
      drawSpan();
      drawMark();
    },
    look,
    mark(run) {
      marked = run && dots.find((d) => d.runs.includes(run));
      drawMark();
    },
  };
}
