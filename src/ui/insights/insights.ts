import "../screen.css";
import "./insights.css";
import type { Gram, RunRecord, WeakSpot } from "../../core/types.ts";
import { pinpoint, stillLearning } from "../../core/weakness.ts";
import { button, either, h, key } from "../dom.ts";
import { createKeyboard } from "../keyboard/keyboard.ts";
import { gapWords, missShare, plural, whole } from "../results/wording.ts";
import { createScreen } from "../screen.ts";
import { vimOn } from "../vim.ts";
import { createHistory } from "./history-view.ts";
import { rowStep } from "./row-step.ts";
import {
  costWords,
  everydayWords,
  lettersWords,
  missWords,
  paceWords,
  progressWords,
} from "./wording.ts";

export interface InsightsOptions {
  /** Every ranked gram, worst first. */
  readonly spots: readonly WeakSpot[];
  readonly history: readonly RunRecord[];
  /** What was picked here before. Each one is among the spots. */
  readonly picked: readonly Gram[];
  /** Everything that is picked, at every change. */
  readonly onPick: (grams: readonly Gram[]) => void;
  /** Practise exactly the picked grams. */
  readonly onDrill: (grams: readonly Gram[]) => void;
  readonly onBack: () => void;
}

const QUICK_PICK = 5;
const QUICK_LABELS = ["", "the worst", "worst two", "worst three", "worst four", "worst five"];
/** A full bar is never worth less than this, so small gaps look small. */
const SHORTEST_SCALE_MS = 60;
const FIRST_SHOWN = 24;
const MORE_SHOWN = 96;
/** Letters typed closer together than this spell one gram to find. */
const FIND_MS = 800;
const WAYS_OUT = "enter keeps, esc cancels";

interface GramList {
  readonly el: HTMLElement;
  /** Draws entries up to and including `index`. */
  reveal(index: number): void;
}

export function createInsights(options: InsightsOptions): HTMLElement {
  const { spots, history, onPick, onDrill, onBack } = options;
  const [first] = spots;
  const byGram = new Map(spots.map((s) => [s.gram as string, s]));
  const weak = pinpoint(spots, spots.length);
  const quick = weak.slice(0, QUICK_PICK).map((s) => s.gram);
  const picked = new Set(options.picked);
  /** The option drawn for each gram. Long lists add theirs as they are revealed. */
  const drawn = new Map<Gram, HTMLElement>();
  const gramOf = new WeakMap<Element, Gram>();
  let active = weak[0] ?? first;
  let search = { text: "", at: Number.NEGATIVE_INFINITY };
  /** With vim keys on: what was typed after "/", until something ends it. */
  let sought: string | undefined;
  /** Where that began, for whoever gives up. */
  let origin: WeakSpot | undefined;

  const el = createScreen({ className: "insights", label: "Weak spots", onKey, onBack, onCancel });
  const title = h("h1", {}, "weak spots");

  const main = h("div", { class: "insights-main" });
  const keyboard = createKeyboard();
  const letters = spots.filter((s) => s.gram.length === 1);
  keyboard.setHeat(new Map(letters.map((s) => [s.gram, s.heat])));

  if (!first) {
    el.classList.add("insights-empty");
    el.append(
      title,
      h(
        "p",
        { class: "insights-lead" },
        history.length === 0
          ? "Nothing here yet. Type one run and this keyboard starts to show where you slow down."
          : `Still learning from ${plural(history.length, "run")}. Letters, pairs and triples appear here once you have typed them a few times.`,
      ),
      button("screen-main-button", onBack, "back to typing", key("esc", "q")),
      main,
    );
    main.append(keyboard.el);
    if (history.length > 0) main.append(createHistory(history));
    return el;
  }

  // ── The gram in focus ──

  const heroGram = h("p", { class: "insights-gram-hero" });
  const heroCost = h("p", { class: "insights-cost" });
  const heroEveryday = h("p", { class: "insights-everyday" });
  const facts = {
    missed: h("dd"),
    pace: h("dd"),
    progress: h("dd"),
    seen: h("dd"),
  };
  function show(spot: WeakSpot): void {
    active = spot;
    heroGram.textContent = spot.gram;
    heroGram.style.setProperty("--heat", String(spot.heat));
    heroCost.textContent = costWords(spot);
    const everyday = everydayWords(spot);
    heroEveryday.textContent = everyday ? `In everyday English that is ${everyday}.` : "";
    facts.missed.textContent = missWords(spot.stat.missRate);
    facts.pace.textContent = paceWords(spot);
    facts.progress.textContent = progressWords(spot);
    facts.seen.textContent = plural(spot.stat.seen, "time");
  }
  show(active ?? first);

  // ── Picking ──

  const picks = h("p", { class: "insights-picks", "aria-live": "polite" });
  const practise = button("screen-main-button", drill, "practise these", key("enter"));
  const clear = button("screen-button", () => pickExactly([]), "clear", key("0"));
  function drill(): void {
    if (picked.size > 0) onDrill([...picked]);
  }
  function showPicks(): void {
    for (const [gram, option] of drawn)
      option.setAttribute("aria-selected", String(picked.has(gram)));
    practise.disabled = picked.size === 0;
    clear.hidden = picked.size === 0;
    picks.classList.toggle("insights-picks-none", picked.size === 0);
    picks.replaceChildren(
      ...(picked.size > 0
        ? [[...picked].join(" ")]
        : [
            "Pick what to practise. ",
            ...either("Type a gram to find it.", "Type / and a gram to find it."),
          ]),
    );
  }
  function toggle(gram: Gram): void {
    if (!picked.delete(gram)) picked.add(gram);
    onPick([...picked]);
    showPicks();
  }
  function pickExactly(grams: readonly Gram[]): void {
    picked.clear();
    for (const gram of grams) picked.add(gram);
    onPick(grams);
    showPicks();
  }

  function asOption(option: HTMLElement, spot: WeakSpot): HTMLElement {
    const facts = [
      spot.gram,
      gapWords(spot.drag),
      everydayWords(spot),
      `missed ${missShare(spot.stat.missRate)}`,
      `${whole(spot.stat.pace)} ms`,
      progressWords(spot),
    ];
    option.setAttribute("role", "option");
    option.setAttribute("tabindex", "-1");
    option.setAttribute("aria-selected", String(picked.has(spot.gram)));
    option.setAttribute("aria-label", facts.filter((fact) => fact !== undefined).join(", "));
    drawn.set(spot.gram, option);
    gramOf.set(option, spot.gram);
    return option;
  }
  const spotAt = (target: EventTarget | null): WeakSpot | undefined => {
    const option = target instanceof Element ? target.closest('[role="option"]') : null;
    return option ? byGram.get(gramOf.get(option) ?? "") : undefined;
  };

  // ── Letters, pairs, triples ──

  keyboard.el.removeAttribute("aria-hidden");
  asListbox(keyboard.el, "Letters");
  for (const [c, keyEl] of keyboard.keys) {
    const spot = byGram.get(c);
    if (spot) asOption(keyEl, spot);
    else keyEl.setAttribute("aria-hidden", "true");
  }
  // Without a weak digit the number row is only distance between the letters and the lists.
  if (![..."1234567890-="].some((c) => byGram.has(c))) el.classList.add("insights-no-digits");
  const lists = new Map<number, GramList>([
    [2, gramList("pairs", 2)],
    [3, gramList("triples", 3)],
  ]);

  function gramList(title: string, length: 2 | 3): GramList {
    const entries = spots.filter((s) => s.gram.length === length);
    const count = entries.length > 0 ? ` ${entries.length}` : "";
    const heading = h("h2", {}, title, h("span", { class: "insights-count" }, count));
    if (entries.length === 0) {
      const none = h(
        "p",
        { class: "insights-note" },
        `No ${title} yet. They need a few more runs.`,
      );
      return { el: h("section", {}, heading, none), reveal() {} };
    }
    const note =
      length === 2 &&
      h(
        "p",
        { class: "insights-note" },
        "Bars show the time over your typical, misses included. The pale end is what you have already filed off. The percentage is how often you miss it.",
      );
    const cost = (s: WeakSpot): number => Math.max(0, s.drag);
    const gained = (s: WeakSpot): number =>
      Math.max(0, (s.stat.startPace ?? s.stat.pace) - s.stat.pace);
    const longest = Math.max(SHORTEST_SCALE_MS, ...entries.map((s) => cost(s) + gained(s)));
    const list = h("div", { class: "insights-grams" });
    asListbox(list, title);
    let shown = 0;

    const more = button("screen-button insights-more", () => {
      const from = shown;
      reveal(shown + MORE_SHOWN - 1);
      const next = entries[from];
      if (next) focusOn(next);
    });
    function reveal(index: number): void {
      if (index < shown) return;
      const upTo = Math.min(entries.length, index + 1);
      list.append(
        ...entries.slice(shown, upTo).map((spot) =>
          asOption(
            h(
              "div",
              {
                class: "insights-gram",
                style: `--heat: ${spot.heat}; --cost: ${cost(spot) / longest}; --gained: ${gained(spot) / longest}`,
              },
              h("span", { class: "insights-gram-text" }, spot.gram),
              h("span", { class: "insights-bar" }, h("i"), h("i", { class: "insights-gained" })),
              h(
                "span",
                { class: "insights-numbers" },
                h("span", {}, `${spot.drag >= 0.5 ? "+" : ""}${whole(spot.drag)} ms`),
                h("span", {}, missShare(spot.stat.missRate).replace("under ", "<")),
              ),
            ),
            spot,
          ),
        ),
      );
      shown = upTo;
      const left = entries.length - shown;
      more.hidden = left === 0;
      more.textContent =
        left <= MORE_SHOWN ? `show all ${entries.length}` : `show ${MORE_SHOWN} more`;
    }
    reveal(FIRST_SHOWN - 1);
    return { el: h("section", {}, heading, note, list, more), reveal };
  }

  // ── Keys and pointer ──

  const keyWords = () => either("arrows move, space picks", "h j k l move, space picks, / finds");
  const keys = h("p", { class: "insights-keys key-hint", "aria-hidden": "true" }, ...keyWords());

  function focusOn(spot: WeakSpot): void {
    if (!drawn.has(spot.gram)) {
      const same = spots.filter((s) => s.gram.length === spot.gram.length);
      lists.get(spot.gram.length)?.reveal(same.indexOf(spot));
    }
    const option = drawn.get(spot.gram);
    option?.focus({ preventScroll: true });
    option?.scrollIntoView({ block: "nearest" });
  }

  function move(arrow: string): void {
    const all = [...el.querySelectorAll('[role="option"]')];
    if (arrow === "Home" || arrow === "End") {
      const spot = spotAt(
        all.filter((o) => o.checkVisibility()).at(arrow === "Home" ? 0 : -1) ?? null,
      );
      if (spot) focusOn(spot);
      return;
    }
    const boxes = all.map((o) => o.getBoundingClientRect());
    const onScreen = all.filter((_, i) => (boxes[i]?.width ?? 0) > 0);
    const current = document.activeElement ? onScreen.indexOf(document.activeElement) : -1;
    if (current === -1) {
      if (active) focusOn(active);
      return;
    }
    const next =
      arrow === "ArrowLeft"
        ? current - 1
        : arrow === "ArrowRight"
          ? current + 1
          : rowStep(
              boxes.filter((b) => b.width > 0),
              current,
              arrow === "ArrowUp" ? -1 : 1,
            );
    const spot = spotAt(onScreen[next] ?? null);
    if (spot) focusOn(spot);
  }

  function find(letter: string, at: number): void {
    const text = (at - search.at < FIND_MS ? search.text : "") + letter;
    search = { text, at };
    focusOnMatch(text);
  }

  function focusOnMatch(text: string): boolean {
    const spot = byGram.get(text) ?? spots.find((s) => s.gram.startsWith(text));
    if (spot) focusOn(spot);
    return spot !== undefined;
  }

  function seek(text: string | undefined): void {
    sought = text;
    el.toggleAttribute("data-letters", text !== undefined);
    if (text === undefined) keys.replaceChildren(...keyWords());
    else if (text === "") keys.textContent = `type a gram, ${WAYS_OUT}`;
    else if (focusOnMatch(text)) keys.textContent = `finding “${text}”, ${WAYS_OUT}`;
    else keys.textContent = `nothing starts with “${text}”, ${WAYS_OUT}`;
  }

  /** True when the key was for the search. */
  function seekKey(event: KeyboardEvent): boolean {
    if (sought === undefined) return false;
    if (event.key === " " || event.key === "Tab" || event.key.startsWith("Arrow")) {
      seek(undefined);
      return false;
    }
    if (event.key === "Enter") seek(undefined);
    else if (event.key === "Backspace") seek(sought === "" ? undefined : sought.slice(0, -1));
    else if (event.key.length !== 1) return false;
    // The "/" that started it may still be held.
    else if (!event.repeat) seek(sought + event.key.toLowerCase());
    event.preventDefault();
    return true;
  }

  function onCancel(): boolean {
    if (sought === undefined) return false;
    seek(undefined);
    if (origin) focusOn(origin);
    return true;
  }

  function onKey(event: KeyboardEvent): void {
    if (seekKey(event) || !first) return;
    const toEnd = vimOn() && (event.key === "Home" || event.key === "End");
    if ((event.key.startsWith("Arrow") && !event.shiftKey) || toEnd) {
      event.preventDefault();
      move(event.key);
      return;
    }
    if (event.repeat) return;
    const onButton = event.target instanceof HTMLButtonElement;
    if (event.key === "Enter" || event.key === " ") {
      if (onButton) return;
      event.preventDefault();
      if (event.key === "Enter" && picked.size > 0) drill();
      else if (active) toggle(active.gram);
    } else if (event.key === String(QUICK_PICK) && quick.length > 0) pickExactly(quick);
    else if (event.key === "0") pickExactly([]);
    else if (event.key.length === 1 && !vimOn()) find(event.key.toLowerCase(), event.timeStamp);
    else if (event.key === "/") {
      event.preventDefault();
      // Off a button, whose Space and Enter would be its own.
      if (active) focusOn(active);
      origin = active;
      seek("");
    }
  }

  el.addEventListener("focusin", (event) => {
    const spot = spotAt(event.target);
    if (!spot) {
      if (sought !== undefined) seek(undefined);
      return;
    }
    // One tab stop per group, on the gram last visited there.
    const option = drawn.get(spot.gram);
    for (const other of option?.closest('[role="listbox"]')?.querySelectorAll('[tabindex="0"]') ??
      []) {
      other.setAttribute("tabindex", "-1");
    }
    option?.setAttribute("tabindex", "0");
    show(spot);
  });
  // The menu opened, or somebody went elsewhere. Back here, letters move again.
  el.addEventListener("focusout", (event) => {
    const inside = event.relatedTarget instanceof Node && el.contains(event.relatedTarget);
    if (sought !== undefined && !inside) seek(undefined);
  });
  // Not pointerover: scrolling by keyboard under a resting pointer must not change the subject.
  main.addEventListener("pointermove", (event) => {
    const spot = spotAt(event.target);
    if (spot && spot !== active) show(spot);
  });
  main.addEventListener("click", (event) => {
    const spot = spotAt(event.target);
    if (spot) toggle(spot.gram);
  });

  // ── The page ──

  const worstLetters = weak.filter((s) => s.gram.length === 1).slice(0, 3);
  main.append(
    h(
      "section",
      {},
      h("h2", { class: "sr-only" }, "letters"),
      keyboard.el,
      weak.length > 0 && h("p", { class: "insights-note" }, lettersWords(worstLetters)),
    ),
    ...[...lists.values()].map((l) => l.el),
    createHistory(history),
  );
  for (const length of [1, 2, 3]) {
    const spot = spots.find((s) => s.gram.length === length);
    if (spot) drawn.get(spot.gram)?.setAttribute("tabindex", "0");
  }

  const quickLabel = QUICK_LABELS[quick.length];
  el.append(
    h(
      "div",
      { class: "insights-side" },
      h(
        "header",
        { class: "insights-head" },
        title,
        button("screen-button", onBack, "back", key("esc", "q")),
      ),
      weak.length === 0 &&
        h(
          "p",
          { class: "insights-verdict" },
          stillLearning(spots)
            ? "Still learning your typing. It takes a few more runs to tell a weak spot from chance."
            : "Nothing stands out. Where a gram looks slow, the gap is too small or too seldom seen to be sure.",
        ),
      h(
        "div",
        { class: "insights-hero" },
        heroGram,
        h(
          "div",
          {},
          heroCost,
          heroEveryday,
          h(
            "dl",
            { class: "insights-facts" },
            h("div", {}, h("dt", {}, "missed"), facts.missed),
            h("div", {}, h("dt", {}, "pace"), facts.pace),
            h("div", {}, h("dt", {}, "since first ranked"), facts.progress),
            h("div", {}, h("dt", {}, "typed"), facts.seen),
          ),
        ),
      ),
      h(
        "div",
        { class: "insights-actions" },
        picks,
        h(
          "div",
          { class: "insights-buttons" },
          practise,
          quickLabel
            ? button("screen-button", () => pickExactly(quick), quickLabel, key(String(QUICK_PICK)))
            : null,
          clear,
        ),
        keys,
      ),
    ),
    main,
  );
  showPicks();
  return el;
}

function asListbox(el: HTMLElement, label: string): void {
  el.setAttribute("role", "listbox");
  el.setAttribute("aria-multiselectable", "true");
  el.setAttribute("aria-label", label);
}
