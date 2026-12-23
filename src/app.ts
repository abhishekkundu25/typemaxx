import "./app.css";
import { measure } from "./core/metrics.ts";
import type { Session } from "./core/session.ts";
import { createDrill, createText, type Library } from "./core/text.ts";
import type { Gram, RunRecord, TestText } from "./core/types.ts";
import { EMPTY_MODEL, learn, parseModel, pinpoint, rank } from "./core/weakness.ts";
import { loadWords } from "./data/library.ts";
import { FALLBACK, libraryFor } from "./library.ts";
import { exportProfile, importProfile, keepRun, parseHistory } from "./profile.ts";
import { DEFAULTS, parseSettings, type SettingKey, type Settings } from "./settings/schema.ts";
import { createSavedStore } from "./settings/store.ts";
import { button, h, key } from "./ui/dom.ts";
import { createInsights } from "./ui/insights/insights.ts";
import { createKeyboard } from "./ui/keyboard/keyboard.ts";
import { createMenu } from "./ui/menu/menu.ts";
import { createResults } from "./ui/results/results.ts";
import { playKey } from "./ui/sound/sound.ts";
import { createStage } from "./ui/stage/stage.ts";
import { applyAppearance } from "./ui/theme/theme.ts";

/** What the test screen makes texts from: the settings, or grams the typist asked for. */
type Source =
  { readonly kind: "settings" } | { readonly kind: "drill"; readonly grams: readonly Gram[] };
type Screen = "test" | "results" | "weak spots";

/** Settings that change the words. Any other setting leaves a run alone. */
const TEXT_KEYS: readonly SettingKey[] = [
  "mode",
  "seconds",
  "count",
  "quoteLength",
  "words",
  "punctuation",
  "numbers",
];
const WORST = 5;
const DRILL_WORDS = 50;
const NOTICE_MS = 5000;
const CREDITS = "https://github.com/abhishekkundu25/fettle#credits";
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
    custom: ["count", String(s.count)],
  };
  const parts: (readonly [SettingKey, string])[] = [["mode", s.mode], size[s.mode]];
  if (s.mode === "quote" || s.mode === "custom") return parts;
  parts.push(["words", s.words]);
  if (s.punctuation) parts.push(["punctuation", "punctuation"]);
  if (s.numbers) parts.push(["numbers", "numbers"]);
  return parts;
}

/** Runs with the same label are compared with each other. */
function labelOf(source: Source, s: Settings): string {
  if (source.kind === "drill") return "drill";
  const [mode, size, ...rest] = summary(s).map(([, text]) => text);
  return [`${mode} ${size}`, ...rest].join(", ");
}

export function startApp(root: HTMLElement): void {
  const settings = createSavedStore("fettle:settings", parseSettings);
  const model = createSavedStore("fettle:model", parseModel);
  const history = createSavedStore("fettle:history", parseHistory);

  let screen: Screen = "test";
  let source: Source = FROM_SETTINGS;
  let text: TestText | undefined;
  /** Set while the menu is open and a change has made the text out of date. */
  let stale = false;

  // ── The page ───────────────────────────────────────────────────────────────

  const about = h("p", { class: "app-about" });
  const notice = h("p", { class: "app-notice", role: "status" });
  const stage = createStage({
    settings,
    onStart: () => root.classList.add("app--typing"),
    onFinish: finish,
    onKey(pressed, correct) {
      root.classList.add("app--typing");
      playKey(settings.get().sound, correct);
      if (settings.get().keyboard) keyboard.press(pressed, correct);
    },
  });
  const keyboard = createKeyboard();
  const test = h("div", { class: "app-test" }, about, stage.el, keyboard.el);
  const view = h("div", { class: "app-view" }, test);
  const leave = button("app-key", () => begin(FROM_SETTINGS), key("shift tab"), " leave drill");
  const testKeys = h(
    "span",
    { class: "app-test-keys" },
    button("app-key", restart, key("tab"), " restart"),
    leave,
  );
  root.append(
    h(
      "header",
      { class: "app-head app-chrome" },
      button("app-name", () => begin(FROM_SETTINGS), "fettle"),
      notice,
    ),
    view,
    h(
      "footer",
      { class: "app-foot app-chrome" },
      button("app-key", () => menu.open(), key("esc"), " menu"),
      testKeys,
      h(
        "span",
        { class: "app-more" },
        button("app-key app-weak", showWeakSpots, "weak spots"),
        // A new tab: the results on screen are not kept.
        h("a", { class: "app-key", href: CREDITS, target: "_blank", rel: "noopener" }, "credits"),
      ),
    ),
  );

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
        keywords: "ngram bigram trigram heat stats history progress",
        run: showWeakSpots,
      },
      {
        id: "new",
        label: "new test",
        keywords: "restart again start",
        run: () => begin(FROM_SETTINGS),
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
        confirm: "erase all runs, weak spots and settings?",
        run: erase,
      },
    ],
    onOpen() {
      root.classList.remove("app--typing");
      stage.setPaused(true);
    },
    onClose() {
      stage.setPaused(screen !== "test");
      if (stale) begin(FROM_SETTINGS);
      else if (screen === "test") stage.focus();
    },
  });

  // ── Screens ────────────────────────────────────────────────────────────────

  function show(next: Screen, el: HTMLElement): void {
    screen = next;
    root.dataset.screen = next;
    root.classList.remove("app--typing");
    stage.setPaused(next !== "test" || menu.isOpen);
    if (view.firstChild !== el) view.replaceChildren(el);
    scrollTo(0, 0);
  }

  function begin(from: Source): void {
    source = from;
    stale = false;
    show("test", test);
    void prepare();
  }
  function restart(): void {
    begin(source);
  }

  /** Only the last request counts: a slow list must not replace a newer text. */
  let request = 0;
  async function prepare(): Promise<void> {
    const mine = ++request;
    const s = settings.get();
    const from = source;
    const library = libraryFor(from.kind === "drill" ? "drill" : s.mode, s.words);
    if (!(library instanceof Promise)) return put(library, s, from);
    try {
      const loaded = await library;
      if (mine === request) put(loaded, s, from);
    } catch {
      if (mine !== request) return;
      say("That list could not be loaded, so this is common English. Restart to try again.");
      put(FALLBACK, s, from);
    }
  }

  function put(library: Library, s: Settings, from: Source): void {
    text =
      from.kind === "drill"
        ? createDrill(from.grams, library, DRILL_WORDS, Math.random)
        : createText(s, library, model.get(), Math.random);
    describe(text, s, from);
    leave.hidden = from.kind !== "drill";
    const letters = rank(model.get(), { length: 1 });
    keyboard.setHeat(new Map(letters.map((spot) => [spot.gram, spot.heat])));
    stage.load(text);
    if (!menu.isOpen && screen === "test") stage.focus();
  }

  function describe({ targets, source: quoted }: TestText, s: Settings, from: Source): void {
    const parts: Node[] =
      from.kind === "drill"
        ? [h("span", {}, "drill")]
        : summary(s).map(([at, label]) => button("app-part", () => menu.open(at), label));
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
    } else if (from.kind === "settings" && s.mode === "adapt") {
      parts.push(h("span", { class: "app-learning" }, "still learning your typing"));
    }
    if (quoted) parts.push(h("span", { class: "app-learning" }, quoted));
    about.replaceChildren(...parts.flatMap((part) => [part, " "]));
  }

  // ── The end of a run ───────────────────────────────────────────────────────

  function finish(session: Session, done: TestText): void {
    const result = measure(session);
    const record: RunRecord = {
      when: Date.now(),
      label: labelOf(source, settings.get()),
      wpm: result.wpm,
      raw: result.raw,
      accuracy: result.accuracy,
      consistency: result.consistency,
      duration: result.duration,
    };
    const counted = result.accuracy >= COUNTS_FROM;
    const before = rank(model.get());
    const previous = history.get().filter((run) => run.label === record.label);
    if (counted) {
      model.set(learn(model.get(), session.words, session.strokes));
      history.set(keepRun(history.get(), record));
    }
    const el = createResults({
      result,
      record,
      counted,
      text: done,
      previous,
      before,
      after: rank(model.get()),
      next: { kind: "fresh" },
      onNext: restart,
      onRepeat() {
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

  function train(): void {
    const grams = pinpoint(rank(model.get()), WORST).map((spot) => spot.gram);
    if (grams.length > 0) begin({ kind: "drill", grams });
    else {
      say("No weak spots yet. Every run teaches fettle more, so type a few first.");
      begin(FROM_SETTINGS);
    }
  }

  function showWeakSpots(): void {
    show(
      "weak spots",
      createInsights({
        spots: rank(model.get()),
        history: history.get(),
        onDrill: (grams) => begin({ kind: "drill", grams }),
        onBack: () => begin(FROM_SETTINGS),
      }),
    );
  }

  // ── Data ───────────────────────────────────────────────────────────────────

  function saveFile(): void {
    const profile = { settings: settings.get(), model: model.get(), history: history.get() };
    const url = URL.createObjectURL(
      new Blob([exportProfile(profile)], { type: "application/json" }),
    );
    const day = new Date().toISOString().slice(0, 10);
    h("a", { href: url, download: `fettle-${day}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openFile(): void {
    const picker = h("input", { type: "file", accept: ".json,application/json" });
    picker.addEventListener("change", async () => {
      const profile = importProfile((await picker.files?.[0]?.text()) ?? "");
      if (!profile) return say("That file is not a fettle export. Nothing was changed.");
      model.set(profile.model);
      history.set(profile.history);
      settings.set(profile.settings);
      begin(FROM_SETTINGS);
      const { length } = profile.history;
      say(`Imported ${length} ${length === 1 ? "run" : "runs"}, weak spots and settings.`);
    });
    picker.click();
  }

  function erase(): void {
    model.set(EMPTY_MODEL);
    history.set([]);
    settings.set(DEFAULTS);
    begin(FROM_SETTINGS);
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
    root.classList.toggle("app--keyboard", s.keyboard);
  }
  settings.watch((next, prev) => {
    dress(next);
    if (!TEXT_KEYS.some((k) => next[k] !== prev[k])) return;
    // The new words show behind the menu at once. Off the test screen they wait for it to close.
    if (screen === "test") begin(FROM_SETTINGS);
    else if (menu.isOpen) stale = true;
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      menu.open();
    } else if (event.key === "Tab" && screen === "test") {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.shiftKey && source.kind !== "drill") return;
      event.preventDefault();
      if (!event.repeat) event.shiftKey ? begin(FROM_SETTINGS) : restart();
    }
  });
  document.addEventListener("pointermove", (event) => {
    if (event.movementX !== 0 || event.movementY !== 0) root.classList.remove("app--typing");
  });

  dress(settings.get());
  begin(FROM_SETTINGS);
  if (history.get().length === 0) {
    notice.textContent = "Just type. fettle learns which letters slow you down.";
  }
  // Adapt and drill search the widest list. Fetch it while nothing else is going on.
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1000));
  idle(() => void loadWords("english 10k").catch(() => {}));
}
