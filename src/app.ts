import { version } from "../package.json";
import "./app.css";
import { nextHidden, peeked } from "./core/ahead.ts";
import { type CustomText, NO_CUSTOM, parseCustom, passage } from "./core/custom.ts";
import { measure } from "./core/metrics.ts";
import { FIRST_ROUND, nextGoal, nextRound, outcome, type Round, usualStarts } from "./core/push.ts";
import type { Session } from "./core/session.ts";
import { createDrill, createText, type Library } from "./core/text.ts";
import type { Gram, RunRecord, TestText, WeakSpot } from "./core/types.ts";
import {
  EMPTY_MODEL,
  learn,
  mergeModel,
  parseModel,
  pinpoint,
  rank,
  stillLearning,
} from "./core/weakness.ts";
import { mergeWeeks, noteWeek, parseWeeks } from "./core/weeks.ts";
import { loadWords } from "./data/library.ts";
import { FALLBACK, libraryFor } from "./library.ts";
import { exportProfile, importProfile, keepRun, mergeHistory, parseHistory } from "./profile.ts";
import { settingsFromLink } from "./settings/link.ts";
import {
  DEFAULTS,
  mergeSettings,
  parseSettings,
  SCHEMA,
  type SettingKey,
  type Settings,
} from "./settings/schema.ts";
import { createSavedStore } from "./settings/store.ts";
import { createCustomPage } from "./ui/custom/custom.ts";
import { button, h, key } from "./ui/dom.ts";
import { createInsights } from "./ui/insights/insights.ts";
import { createKeyboard } from "./ui/keyboard/keyboard.ts";
import { isEscape } from "./ui/keys.ts";
import { createMenu } from "./ui/menu/menu.ts";
import { createResults, type Next } from "./ui/results/results.ts";
import { plural } from "./ui/results/wording.ts";
import { playKey, prepareSound } from "./ui/sound/sound.ts";
import { createStage } from "./ui/stage/stage.ts";
import { applyAppearance } from "./ui/theme/theme.ts";
import { setVim } from "./ui/vim.ts";

/** What the test screen makes texts from: the settings, or grams the typist asked for. */
type Source =
  { readonly kind: "settings" } | { readonly kind: "drill"; readonly grams: readonly Gram[] };
type Screen = "test" | "results" | "weak spots" | "statistics" | "your text";

/** Settings that change the words. Any other setting leaves a run alone. */
const TEXT_KEYS: readonly SettingKey[] = [
  "mode",
  "seconds",
  "count",
  "quoteLength",
  "hidden",
  "words",
  "punctuation",
  "numbers",
];
const WORST = 5;
const DRILL_WORDS = 50;
const NOTICE_MS = 5000;
const CREDITS = "https://github.com/abhishekkundu25/typemaxx#credits";
/** A new issue, to write in. It needs a GitHub account. */
const FEEDBACK = "https://github.com/abhishekkundu25/typemaxx/issues/new";
const RELEASES = "https://github.com/abhishekkundu25/typemaxx/releases";
/** 0.10.0 is v0.10, like its tag. The workflow holds the tag to it. */
const VERSION = `v${version.replace(/\.0$/, "")}`;
/** Below this the keys were mashed, and would teach the model nonsense. */
const COUNTS_FROM = 0.5;
const FROM_SETTINGS: Source = { kind: "settings" };

/** What the current test is, one part per setting that made it. */
function summary(s: Settings): (readonly [SettingKey, string])[] {
  const size: Record<Settings["mode"], readonly [SettingKey, string]> = {
    time: ["seconds", String(s.seconds)],
    words: ["count", String(s.count)],
    quote: ["quoteLength", s.quoteLength],
    adapt: ["count", String(s.count)],
    push: ["count", String(s.count)],
    ahead: ["quoteLength", s.quoteLength],
    custom: ["count", String(s.count)],
  };
  const parts: (readonly [SettingKey, string])[] = [["mode", s.mode], size[s.mode]];
  if (s.mode === "quote" || s.mode === "ahead" || s.mode === "custom") return parts;
  parts.push(["words", s.words]);
  if (s.punctuation) parts.push(["punctuation", "punctuation"]);
  if (s.numbers) parts.push(["numbers", "numbers"]);
  return parts;
}

/** Runs with the same label are compared with each other. */
function labelOf(source: Source, s: Settings, text: TestText): string {
  if (source.kind === "drill") return "drill";
  // Without its training, a text of adapt or push is what words mode gives, and counts as that.
  const trains = text.targets.length > 0 || text.pace !== undefined;
  const plain = !trains && (s.mode === "adapt" || s.mode === "push");
  // More hidden letters are another exercise.
  if (text.hidden !== undefined) return `ahead ${s.quoteLength}, ${text.hidden} hidden`;
  const [mode, size, ...rest] = summary(plain ? { ...s, mode: "words" } : s).map(([, t]) => t);
  return [`${mode} ${size}`, ...rest].join(", ");
}

export function startApp(root: HTMLElement): void {
  /** What to say of a change that found no room, until it is said. */
  let waiting: string | undefined;
  /** The last of these that was said. */
  let warning: string | undefined;
  /** Waits for the end of the step, because the end of a run clears the notice line. */
  function warn(lost: string): void {
    // A run is stored before the place in the text, and "the latest" is true of both.
    if (waiting !== undefined) return;
    waiting = `This browser has no room left, so ${lost} is not saved. Export your data from the menu.`;
    queueMicrotask(() => {
      warning = waiting;
      waiting = undefined;
      if (warning !== undefined) say(warning);
    });
  }

  // The site was called fettle. What earlier visits stored is under that name, so it stays.
  const settings = createSavedStore("fettle:settings", parseSettings, mergeSettings, () =>
    warn("this change"),
  );
  const asked = settingsFromLink(location.search);
  if (Object.keys(asked).length > 0) {
    settings.set({ ...settings.get(), ...asked });
    // Asked once: a reload later must not undo what was chosen since.
    window.history.replaceState(null, "", location.pathname + location.hash);
  }
  const model = createSavedStore("fettle:model", parseModel, mergeModel, () => warn("the latest"));
  const history = createSavedStore("fettle:history", parseHistory, mergeHistory, () =>
    warn("the latest"),
  );
  const custom = createSavedStore("fettle:custom", parseCustom, undefined, (next, stored) => {
    // Without a text there is nothing to lose.
    if (next.text === "") return;
    warn(parseCustom(stored).text === next.text ? "your place in your text" : "your text");
  });
  const weeks = createSavedStore("fettle:weeks", parseWeeks, mergeWeeks, () => warn("the latest"));

  let screen: Screen = "test";
  let source: Source = FROM_SETTINGS;
  let text: TestText | undefined;
  /** The turn the current text belongs to, in adapt and push. */
  let round: Round = FIRST_ROUND;
  /** The turn after a finished run. Taken up by the next text, not by a repeat of the same one. */
  let coming: Round | undefined;
  /** Where the passage after the current one starts, in a text of the typist's own. */
  let nextPlace = 0;
  /** Pasted and not used yet, and picked and not drilled yet. Kept while the tab is open, never stored. */
  let draft: string | undefined;
  let picked: readonly Gram[] = [];
  // Taken away or erased in another tab, it must not come back out of this one.
  custom.watch((next) => {
    if (next.text === "") draft = undefined;
  });
  /** Counts what the typist does, so that a page that loads late can tell it is no longer wanted. */
  let steps = 0;
  /** Set while the menu is open and a change has made the text out of date. */
  let stale = false;
  /** Set while the words of the next text are on their way. The run before it must not go on. */
  let loading = false;

  // ── The page ───────────────────────────────────────────────────────────────

  const about = h("p", { class: "app-about" });
  const notice = h("p", { class: "app-notice", role: "status" });
  const stage = createStage({
    settings,
    onStart() {
      root.classList.add("app--typing");
      // Whoever read on below the words and types gets them back in view.
      requestAnimationFrame(() => {
        if (scrollY > 0) scrollTo(0, 0);
      });
    },
    onFinish: finish,
    onKey(pressed, correct) {
      steps++;
      root.classList.add("app--typing");
      playKey(settings.get().sound, pressed, correct);
      if (settings.get().keyboard) keyboard.press(pressed, correct);
    },
  });
  const keyboard = createKeyboard({ shift: true });
  const test = h("div", { class: "app-test" }, about, stage.el, keyboard.el);
  const view = h("div", { class: "app-view" }, test);
  // Under the words, where the eyes and the mouse are.
  const same = button("app-tool", startOver);
  const other = button("app-tool", freshText);
  const leave = button("app-tool", () => begin(FROM_SETTINGS), "leave drill", key("shift tab"));
  const tools = h("div", { class: "app-tools app-chrome" }, same, other, leave);
  stage.el.after(tools);

  const modes = new Map(
    SCHEMA.mode.options.map((mode) => [mode, button("app-mode", () => chooseMode(mode), mode)]),
  );
  /** What a click on the button turns on. */
  let lastSound: Settings["sound"] = "creamy";
  const soundButton = button("app-key app-sound", () => {
    const s = settings.get();
    settings.set({ ...s, sound: s.sound === "off" ? lastSound : "off" });
    playKey(settings.get().sound, "a", true);
    if (screen === "test") stage.focus();
  });
  const toAbout = h("a", { class: "app-key app-more-about", href: "#about" }, "about");
  // Before the browser follows the link, so that there is something to scroll to.
  toAbout.addEventListener("click", () => root.classList.add("app--about"));
  root.append(
    h(
      "header",
      { class: "app-head app-chrome" },
      button("app-name", () => begin(FROM_SETTINGS), "typemaxx"),
      h("nav", { class: "app-modes", "aria-label": "Mode" }, ...modes.values()),
      h(
        "span",
        { class: "app-more" },
        soundButton,
        button("app-key app-weak", showWeakSpots, "weak spots"),
        button("app-key app-statistics", showStatistics, "statistics"),
        button("app-key app-menu", () => menu.open(), "menu", key("esc")),
      ),
    ),
    view,
    h(
      "footer",
      { class: "app-foot app-chrome" },
      notice,
      toAbout,
      // New tabs: the results on screen are not kept.
      h("a", { class: "app-key", href: FEEDBACK, target: "_blank", rel: "noopener" }, "feedback"),
      h("a", { class: "app-key", href: CREDITS, target: "_blank", rel: "noopener" }, "credits"),
      h(
        "a",
        {
          class: "app-key",
          href: RELEASES,
          target: "_blank",
          rel: "noopener",
          title: "what is new",
        },
        VERSION,
      ),
    ),
  );

  // A click leaves the focus where it was. Back from a new tab or the menu, the keys still type or
  // go on.
  for (const bar of root.querySelectorAll(".app-head, .app-foot")) {
    bar.addEventListener("mousedown", (event) => {
      if (event.target instanceof Element && event.target.closest("a, button")) {
        event.preventDefault();
      }
    });
  }

  const menu = createMenu({
    settings,
    actions: [
      {
        id: "practise",
        label: "practise weak spots",
        keywords: "train drill ngram learn",
        run: train,
      },
      {
        id: "weak spots",
        label: "weak spots",
        keywords: "ngram bigram trigram heat",
        run: showWeakSpots,
      },
      {
        id: "statistics",
        label: "statistics",
        keywords: "stats history progress chart speed runs",
        run: showStatistics,
      },
      {
        id: "new",
        label: "new test",
        keywords: "restart again start",
        run: () => begin(FROM_SETTINGS),
      },
      {
        id: "your text",
        label: "your text",
        keywords: "custom paste code own write",
        run: showCustom,
      },
      {
        id: "feedback",
        label: "feedback",
        keywords: "bug idea issue report contact github",
        run: () => window.open(FEEDBACK, "_blank", "noopener"),
      },
      {
        id: "credits",
        label: "credits",
        keywords: "licence license sources about github",
        run: () => window.open(CREDITS, "_blank", "noopener"),
      },
      { id: "export", label: "export data", keywords: "save backup download", run: saveFile },
      { id: "import", label: "import data", keywords: "load restore upload", run: openFile },
      {
        id: "erase",
        label: "erase everything",
        keywords: "delete reset clear",
        confirm: "erase all runs, weak spots, settings and your text?",
        run: erase,
      },
    ],
    onOpen() {
      steps++;
      root.classList.remove("app--typing");
      stage.setPaused(true);
    },
    onClose() {
      hold();
      if (stale) begin(FROM_SETTINGS);
      else if (screen === "test") stage.focus();
    },
  });

  // ── Screens ────────────────────────────────────────────────────────────────

  /** The stage takes keys when it is in view, uncovered and has the words that were asked for. */
  function hold(): void {
    stage.setPaused(screen !== "test" || menu.isOpen || loading);
  }

  function show(next: Screen, el: HTMLElement): void {
    steps++;
    screen = next;
    root.dataset.screen = next;
    root.classList.remove("app--typing", "app--about");
    hold();
    if (view.firstChild !== el) view.replaceChildren(el);
    scrollTo(0, 0);
  }

  function begin(from: Source): void {
    source = from;
    round = coming ?? round;
    coming = undefined;
    stale = false;
    if (from.kind === "settings" && settings.get().mode === "custom" && custom.get().text === "") {
      // The page to paste into needs the focus, so it waits for the menu to close.
      if (menu.isOpen) stale = true;
      else showCustom();
      return;
    }
    show("test", test);
    void prepare();
  }
  function firstRound(): void {
    round = FIRST_ROUND;
    coming = undefined;
  }
  function restart(): void {
    begin(source);
  }
  /** The very same words from the start. */
  function startOver(): void {
    if (!text) return;
    steps++;
    stage.load(text);
    root.classList.remove("app--typing");
    stage.focus();
  }
  /** Other words, also where restarting would bring the same ones. */
  function freshText(): void {
    if (inOwnText()) custom.set({ ...custom.get(), at: nextPlace });
    else firstRound();
    begin(source);
  }
  const inOwnText = (): boolean => source.kind === "settings" && settings.get().mode === "custom";
  /** From any screen, and out of a drill. The mode in use gives another text. */
  function chooseMode(mode: Settings["mode"]): void {
    const s = settings.get();
    if (mode !== s.mode) settings.set({ ...s, mode });
    // On the test screen the change has begun a text already.
    if (mode === s.mode || screen !== "test") begin(FROM_SETTINGS);
  }

  /** Only the last request counts: a slow list must not replace a newer text. */
  let request = 0;
  async function prepare(): Promise<void> {
    const mine = ++request;
    const s = settings.get();
    const from = source;
    if (from.kind === "settings" && s.mode === "custom") return putPassage(s, custom.get());
    if (from.kind === "settings" && round.turn === "focus" && round.attempt > 1) {
      // Another try at the same words, against the same marker.
      if (text?.pace !== undefined) return start(text, s, from);
      // A drill came in between and the words are gone.
      round = FIRST_ROUND;
    }
    const library = libraryFor(from.kind === "drill" ? "drill" : s.mode, s.words);
    if (!(library instanceof Promise)) return put(library, s, from);
    loading = true;
    hold();
    try {
      const loaded = await library;
      if (mine === request) put(loaded, s, from);
    } catch {
      if (mine !== request) return;
      // Nobody asked for this message, so it does not cover the warning that something is lost.
      if (notice.textContent !== warning) {
        say("That list could not be loaded, so this is common English. Restart to try again.");
      }
      put(FALLBACK, s, from);
    }
  }

  function put(library: Library, s: Settings, from: Source): void {
    if (from.kind === "drill") {
      start(createDrill(from.grams, library, DRILL_WORDS, Math.random), s, from);
      return;
    }
    const made = createText(s, library, model.get(), Math.random, round.turn);
    if (s.mode === "ahead") {
      const hidden = s.hidden === "auto" ? nextHidden(history.get()) : s.hidden;
      start({ ...made, hidden }, s, from);
      return;
    }
    const pushes = s.mode === "push" && round.turn === "focus";
    const pace = pushes ? nextGoal(history.get()) : undefined;
    start(pace === undefined ? made : { ...made, pace }, s, from);
  }

  function putPassage(s: Settings, own: CustomText): void {
    const { text: words, part, of, next } = passage(own, s.count);
    nextPlace = next;
    start(words, s, FROM_SETTINGS, `passage ${part} of ${of}`);
  }

  function start(next: TestText, s: Settings, from: Source, place?: string): void {
    text = next;
    describe(text, s, from, place);
    leave.hidden = from.kind !== "drill";
    // Tab restarts. In these two cases that means the same words, and the hint goes with it.
    const retry = round.turn === "focus" && round.attempt > 1;
    const own = from.kind === "settings" && s.mode === "custom";
    const tabRepeats = own || (from.kind === "settings" && retry);
    const quoted = from.kind === "settings" && (s.mode === "quote" || s.mode === "ahead");
    same.replaceChildren("start over", key(tabRepeats ? "tab" : "shift enter"));
    other.replaceChildren(
      own ? "next passage" : quoted ? "new quote" : "new words",
      ...(tabRepeats ? [] : [key("tab")]),
    );
    const letters = rank(model.get(), { length: 1 });
    keyboard.setHeat(new Map(letters.map((spot) => [spot.gram, spot.heat])));
    stage.load(text);
    loading = false;
    hold();
    if (!menu.isOpen && screen === "test") stage.focus();
  }

  function describe(made: TestText, s: Settings, from: Source, place?: string): void {
    const parts: Node[] =
      from.kind === "drill"
        ? [h("span", {}, "drill")]
        : summary(s).map(([at, label]) => button("app-part", () => menu.open(at), label));
    const { targets } = made;
    if (targets.length > 0) {
      const heat = new Map(rank(model.get()).map((spot) => [spot.gram, spot.heat]));
      parts.push(
        h(
          "span",
          { class: "app-targets" },
          h("span", { class: "sr-only" }, "training "),
          ...targets.flatMap((gram) => [
            h("span", { class: "app-target", style: `--heat: ${heat.get(gram) ?? 0}` }, gram),
            " ",
          ]),
        ),
      );
    } else if (from.kind === "settings") {
      const purpose = purposeOf(made, s.mode);
      if (purpose) parts.push(h("span", { class: "app-purpose" }, purpose));
    }
    if (from.kind === "settings" && made.hidden !== undefined) {
      const auto = s.hidden === "auto" ? ", auto" : "";
      parts.push(
        button(
          "app-part",
          () => menu.open("hidden"),
          `${plural(made.hidden, "letter")} hidden${auto}`,
        ),
      );
    }
    if (made.source) parts.push(h("span", { class: "app-purpose" }, made.source));
    if (place) {
      parts.push(
        h("span", { class: "app-purpose" }, place),
        button("app-part", showCustom, "change text"),
      );
    }
    about.replaceChildren(...parts.flatMap((part) => [part, " "]));
  }

  /** What the typist should know or do with a text that trains no grams. */
  function purposeOf({ pace, note, hidden }: TestText, mode: Settings["mode"]): string | undefined {
    if (hidden !== undefined) return "read ahead: the underlined letters vanish as you type";
    if (pace !== undefined) {
      const attempt =
        round.turn === "focus" && round.attempt > 1 ? `, try ${round.attempt} of 3` : "";
      return `stay ahead of ${pace} wpm${attempt}`;
    }
    if (mode === "push") {
      return note === "ordinary"
        ? "easy run, aim for no mistakes"
        : "type at your usual speed, the marker comes after this";
    }
    switch (note) {
      case "learning":
        return "still learning your typing";
      case "steady":
        return "nothing stands out, so this is ordinary text";
      case "ordinary":
        return "ordinary text";
      case undefined:
        return undefined;
    }
  }

  // ── The end of a run ───────────────────────────────────────────────────────

  function finish(session: Session, done: TestText): void {
    const s = settings.get();
    const result = measure(session);
    const push = done.pace === undefined ? undefined : outcome(result.wpm, done.pace);
    const ahead =
      done.hidden === undefined
        ? undefined
        : { hidden: done.hidden, peeked: peeked(session.strokes, session.words.length) };
    const record: RunRecord = {
      when: Date.now(),
      label: labelOf(source, s, done),
      wpm: result.wpm,
      raw: result.raw,
      accuracy: result.accuracy,
      consistency: result.consistency,
      duration: result.duration,
      ...(push && { push }),
      ...(ahead && { ahead }),
      ...(result.starts !== undefined && { starts: result.starts }),
    };
    const counted = result.accuracy >= COUNTS_FROM;
    const before = rank(model.get());
    const past = history.get();
    const previous = past.filter((run) => run.label === record.label);
    if (counted) {
      // A push invites mistakes, and hidden letters are missed by memory. Neither is a weak spot.
      if (!push && !ahead) model.set(learn(model.get(), session.words, session.strokes));
      history.set(keepRun(history.get(), record));
    }
    const after = rank(model.get());
    weeks.set(noteWeek(weeks.get(), after, record.when));
    if (source.kind === "settings") {
      if (s.mode === "custom") custom.set({ ...custom.get(), at: nextPlace });
      // Adapt had nothing to train, so this was ordinary text already.
      const rested = s.mode === "adapt" && done.targets.length === 0;
      coming = rested ? FIRST_ROUND : nextRound(s.mode, round, push?.reached);
    }
    const el = createResults({
      result,
      record,
      counted,
      text: done,
      previous,
      usualStarts: usualStarts(past),
      before,
      after,
      next: upcoming(s.mode, after),
      onNext: restart,
      onRepeat() {
        coming = undefined;
        show("test", test);
        // Every word that was typed, those a clock run asked for included.
        stage.load({ ...done, words: [...session.words] });
        stage.focus();
      },
      onTrain: train,
      onWeakSpots: showWeakSpots,
    });
    notice.textContent = "";
    show("results", el);
  }

  /** What the results promise for the next key. */
  function upcoming(mode: Settings["mode"], ranked: readonly WeakSpot[]): Next {
    if (source.kind === "drill" || !coming) return { kind: "fresh" };
    if (mode === "custom") return { kind: "passage" };
    if (mode === "ahead" && settings.get().hidden === "auto") {
      return { kind: "ahead", hidden: nextHidden(history.get()) };
    }
    if (coming.turn === "ordinary") return { kind: mode === "push" ? "easy" : "ordinary" };
    if (coming.attempt > 1) return { kind: "again", attempt: coming.attempt === 2 ? 2 : 3 };
    if (mode === "adapt" && pinpoint(ranked, 1).length > 0) return { kind: "weak spots" };
    const goal = mode === "push" ? nextGoal(history.get()) : undefined;
    return goal === undefined ? { kind: "fresh" } : { kind: "push", goal };
  }

  function train(): void {
    const ranked = rank(model.get());
    const grams = pinpoint(ranked, WORST).map((spot) => spot.gram);
    if (grams.length > 0) begin({ kind: "drill", grams });
    else {
      say(
        stillLearning(ranked)
          ? "No weak spots yet. Every run teaches typemaxx more, so type a few first."
          : "Nothing stands out right now, so there is nothing to drill.",
      );
      begin(FROM_SETTINGS);
    }
  }

  function showCustom(): void {
    // Asked for again while it is open, it keeps what was pasted.
    if (screen === "your text") return;
    show(
      "your text",
      createCustomPage({
        custom: custom.get(),
        count: settings.get().count,
        draft,
        onDraft(unused) {
          draft = unused;
        },
        onUse(next) {
          draft = undefined;
          custom.set(next);
          if (next.text === "") return leaveCustom();
          settings.set({ ...settings.get(), mode: "custom" });
          begin(FROM_SETTINGS);
        },
        onBack: leaveCustom,
      }),
    );
  }

  /** Custom mode without a text has nothing to go back to, so it becomes words. */
  function leaveCustom(): void {
    const s = settings.get();
    if (s.mode === "custom" && custom.get().text === "") settings.set({ ...s, mode: "words" });
    begin(FROM_SETTINGS);
  }

  function showWeakSpots(): void {
    const spots = rank(model.get());
    const listed = new Set(spots.map((spot) => spot.gram));
    picked = picked.filter((gram) => listed.has(gram));
    show(
      "weak spots",
      createInsights({
        spots,
        history: history.get(),
        picked,
        onPick(grams) {
          picked = grams;
        },
        onDrill(grams) {
          picked = [];
          begin({ kind: "drill", grams });
        },
        onBack: () => begin(FROM_SETTINGS),
      }),
    );
  }

  /** Loaded when it is first asked for: nobody who only types should wait for it. */
  async function showStatistics(): Promise<void> {
    const mine = ++steps;
    try {
      const { createStatistics } = await import("./ui/statistics/statistics.ts");
      if (mine !== steps) return;
      show(
        "statistics",
        createStatistics({
          runs: history.get(),
          now: Date.now(),
          onSave: saveFile,
          onBack: () => begin(FROM_SETTINGS),
        }),
      );
    } catch {
      if (mine === steps) say("The statistics could not be loaded. Reload the page to try again.");
    }
  }

  // ── Data ───────────────────────────────────────────────────────────────────

  function saveFile(): void {
    const profile = {
      settings: settings.get(),
      model: model.get(),
      history: history.get(),
      custom: custom.get(),
      weeks: weeks.get(),
    };
    const url = URL.createObjectURL(
      new Blob([exportProfile(profile)], { type: "application/json" }),
    );
    const day = new Date().toISOString().slice(0, 10);
    h("a", { href: url, download: `typemaxx-${day}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openFile(): void {
    const picker = h("input", { type: "file", accept: ".json,application/json" });
    picker.addEventListener("change", async () => {
      const profile = importProfile((await picker.files?.[0]?.text()) ?? "");
      if (!profile) {
        return say(
          "That file is not a typemaxx export, or a part of it is missing or cannot be read. Nothing was changed.",
        );
      }
      model.set(profile.model);
      history.set(profile.history);
      if (profile.custom) custom.set(profile.custom);
      if (profile.weeks) weeks.set(profile.weeks);
      settings.set(profile.settings);
      firstRound();
      begin(FROM_SETTINGS);
      if (waiting !== undefined) {
        waiting = "Imported, but this browser has no room left to save all of it. Keep the file.";
        return;
      }
      const { length } = profile.history;
      say(`Imported ${length} ${length === 1 ? "run" : "runs"}, weak spots and settings.`);
    });
    picker.click();
  }

  function erase(): void {
    model.set(EMPTY_MODEL);
    history.set([]);
    custom.set(NO_CUSTOM);
    draft = undefined;
    picked = [];
    weeks.set([]);
    settings.set(DEFAULTS);
    firstRound();
    begin(FROM_SETTINGS);
    // An empty list may find no room either, and is not missed.
    waiting = undefined;
    say("Everything is erased. This is a fresh start.");
  }

  let fading = 0;
  function say(words: string): void {
    notice.textContent = words;
    clearTimeout(fading);
    fading = window.setTimeout(() => {
      notice.textContent = "";
    }, NOTICE_MS);
  }

  // ── Settings and keys ──────────────────────────────────────────────────────

  function dress(s: Settings): void {
    applyAppearance(s);
    prepareSound(s.sound);
    if (s.sound !== "off") lastSound = s.sound;
    soundButton.replaceChildren("sound ", h("b", {}, s.sound));
    for (const [mode, el] of modes) {
      if (mode === s.mode) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    }
    root.classList.toggle("app--keyboard", s.keyboard);
    setVim(s.vim);
  }
  settings.watch((next, prev) => {
    dress(next);
    if (!TEXT_KEYS.some((k) => next[k] !== prev[k])) return;
    firstRound();
    // A count changed over the page to paste into must not cost the typist what is in it.
    if (screen === "your text" && next.mode === prev.mode) return;
    // The new words show behind the menu at once. Off the test screen they wait for it to close.
    if (screen === "test") begin(FROM_SETTINGS);
    else if (menu.isOpen) stale = true;
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (isEscape(event)) {
      event.preventDefault();
      menu.open();
    } else if (event.key === "Enter" && event.shiftKey && screen === "test") {
      event.preventDefault();
      if (!event.repeat) startOver();
    } else if (event.key === "Tab" && screen === "test") {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.shiftKey && source.kind !== "drill") return;
      event.preventDefault();
      if (!event.repeat) event.shiftKey ? begin(FROM_SETTINGS) : restart();
    }
  });
  const showChrome = () => root.classList.remove("app--typing");
  document.addEventListener("pointermove", (event) => {
    if (event.movementX !== 0 || event.movementY !== 0) showChrome();
  });
  // A finger does not move first. What faded out comes back, and the next tap reaches it.
  document.addEventListener("pointerdown", showChrome);

  dress(settings.get());
  begin(FROM_SETTINGS);
  if (history.get().length === 0) {
    notice.textContent = "Just type. typemaxx learns which letters slow you down.";
  }
  // Adapt and drill search the widest list. Fetch it while nothing else is going on.
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1000));
  idle(() => void loadWords("english 10k").catch(() => {}));
}
