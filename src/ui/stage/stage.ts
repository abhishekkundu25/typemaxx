import { netChars, speed } from "../../core/metrics.ts";
import { type Change, createSession, type Session } from "../../core/session.ts";
import type { TestText } from "../../core/types.ts";
import type { Settings } from "../../settings/schema.ts";
import type { Store } from "../../settings/store.ts";
import { createField } from "./field.ts";
import { createLive } from "./live.ts";
import { createSheet } from "./sheet.ts";
import "./stage.css";

/** The typing surface: words, caret, live numbers, and the hidden field that takes input. */
export interface Stage {
  readonly el: HTMLElement;
  /** Shows a fresh text, ready for its first key. */
  load(text: TestText): void;
  focus(): void;
  /**
   * While paused (the menu is open) keys are ignored and the clock stands still. The next key
   * after it goes on with the run. Against a marker or with hidden letters a rest would be an
   * advantage, so there the run goes back to its first word.
   */
  setPaused(paused: boolean): void;
  destroy(): void;
}

export interface StageOptions {
  readonly settings: Store<Settings>;
  readonly onStart: () => void;
  readonly onFinish: (session: Session, text: TestText) => void;
  /** Every accepted key, for sound and the on-screen keyboard. Must not block. */
  readonly onKey: (key: string, correct: boolean) => void;
}

const TICK = 250;
/** Before this the speed is a guess from a handful of keys. */
const SPEED_FROM = 1000;
/** A clock run keeps this many lines below the cursor. */
const RUNWAY = 6;
const NO_TEXT: TestText = { words: [], limit: { kind: "text" }, targets: [] };

/** Phones and macOS put typographic characters where the text has the plain ones. */
const PLAIN: Readonly<Record<string, string>> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u00a0": " ",
};

export function createStage({ settings, onStart, onFinish, onKey }: StageOptions): Stage {
  let text = NO_TEXT;
  let session = createSession([]);
  let paused = false;
  /** When the run would have started had it never been paused. */
  let startedAt = 0;
  let ticking = 0;
  let deadline = 0;
  let stocking = 0;

  const el = document.createElement("section");
  el.className = "stage";
  const live = createLive();
  const sheet = createSheet(settings, () => stock());
  const field = createField({ listening: () => !paused && session.phase !== "done", type, erase });

  const view = document.createElement("div");
  view.className = "stage-view";
  const hint = document.createElement("p");
  hint.className = "stage-hint";
  hint.setAttribute("aria-hidden", "true");
  hint.innerHTML =
    '<span class="stage-hint-keys">Press any key to type</span><span class="stage-hint-touch">Tap to type</span>';
  const spoken = document.createElement("p");
  spoken.className = "sr-only";
  spoken.id = "stage-text";
  field.el.setAttribute("aria-describedby", spoken.id);
  view.append(sheet.el, hint, field.el);
  el.append(live.el, view, spoken);

  // ── Clock ──────────────────────────────────────────────────────────────────

  const limit = () => (text.limit.kind === "clock" ? text.limit.ms : Number.POSITIVE_INFINITY);

  const tick = () => {
    if (session.phase !== "running") return;
    const now = performance.now();
    const elapsed = session.elapsed(now);
    if (elapsed >= limit()) return end();
    const count =
      text.limit.kind === "clock"
        ? Math.ceil((text.limit.ms - elapsed) / 1000)
        : session.cursor.word;
    live.update(count, elapsed >= SPEED_FROM ? speed(netChars(session), elapsed) : undefined);
    clearTimeout(ticking);
    ticking = window.setTimeout(tick, TICK - (elapsed % TICK));
  };

  /** The run ends at its limit, however late the timer that says so. */
  const end = () => {
    session.finish(startedAt + limit());
    finished();
  };

  const finished = () => {
    stopClock();
    showPhase();
    onFinish(session, text);
  };

  const stopClock = () => {
    clearTimeout(ticking);
    clearTimeout(deadline);
    clearTimeout(stocking);
  };

  // ── Words for the clock ────────────────────────────────────────────────────

  const addWords = (): boolean => {
    const more = text.more?.() ?? [];
    if (more.length === 0) return false;
    session.extend(more);
    sheet.grow();
    return true;
  };
  function stock() {
    if (session.phase === "done") return;
    let added = false;
    while ((sheet.linesAhead() ?? RUNWAY) < RUNWAY && addWords()) added = true;
    if (added) describe();
  }
  const describe = () => {
    spoken.textContent = session.words.join(" ");
  };

  // ── Keys ───────────────────────────────────────────────────────────────────

  function type(raw: string, at: number) {
    if (expired(at)) return;
    const { word, pos } = session.cursor;
    if (text.limit.kind === "clock" && word >= session.words.length - 1) addWords();
    const expected = session.words[word]?.[pos] ?? " ";
    const char = raw === expected ? raw : (PLAIN[raw] ?? raw);
    const still = session.phase !== "running";
    const change = session.type(char, at);
    if (change.kind === "none") return;
    if (still) start(at);
    accept(change, char, char === expected);
  }

  function erase(unit: "char" | "word", at: number) {
    if (expired(at)) return;
    const still = session.phase !== "running";
    const change = session.erase(unit, at);
    if (change.kind === "none") return;
    if (still) start(at);
    accept(change, "Backspace", true);
  }

  /** A key that went down after the limit, before the timer got its turn. */
  const expired = (at: number): boolean => {
    if (session.phase !== "running" || at - startedAt < limit()) return false;
    end();
    return true;
  };

  /** The first key of a run, or the first after a pause. */
  const start = (at: number) => {
    const elapsed = session.elapsed(at);
    startedAt = at - elapsed;
    showPhase();
    sheet.start();
    ticking = window.setTimeout(tick, TICK - (elapsed % TICK));
    if (text.limit.kind === "clock") {
      deadline = window.setTimeout(tick, startedAt + text.limit.ms - performance.now());
    }
    onStart();
  };

  const accept = (change: Change, key: string, correct: boolean) => {
    sheet.apply(change);
    if (change.kind === "word" && text.limit.kind === "clock") {
      clearTimeout(stocking);
      stocking = window.setTimeout(stock);
    }
    onKey(key, correct);
    if (session.phase === "done") finished();
  };

  // ── State the page can see ─────────────────────────────────────────────────

  const showPhase = () => {
    el.dataset.phase = session.phase;
    showAway();
  };
  const showAway = () => {
    const attended = document.activeElement === field.el && document.hasFocus();
    el.classList.toggle("stage--away", !attended && !paused && session.phase !== "done");
  };
  const showLive = (s: Settings) => live.el.classList.toggle("stage-live--off", !s.live);

  const open = (words: readonly string[], fresh: boolean) => {
    stopClock();
    session = createSession(words);
    const clock = text.limit.kind === "clock";
    live.reset(text.limit.kind, clock ? Math.ceil(limit() / 1000) : words.length);
    describe();
    sheet.show(session, text, fresh);
    showPhase();
  };

  const rest = (at: number) => {
    // The time was up already, only the timer had not said so.
    if (session.phase !== "running" || expired(at)) return;
    if (text.pace !== undefined || text.hidden !== undefined) return open(session.words, false);
    stopClock();
    session.pause(at);
    showPhase();
  };

  const listeners = new AbortController();
  const on = { signal: listeners.signal };
  field.el.addEventListener("focus", showAway, on);
  field.el.addEventListener("blur", showAway, on);
  // Timers sleep in a hidden tab. Settle a run that ended meanwhile before anything is shown.
  document.addEventListener("visibilitychange", tick, on);

  showLive(settings.get());
  const unwatch = settings.watch(showLive);
  showPhase();

  return {
    el,
    load(next) {
      text = next;
      open(next.words, true);
    },
    focus: field.focus,
    setPaused(next) {
      if (next === paused) return;
      paused = next;
      if (paused) rest(performance.now());
      showAway();
    },
    destroy() {
      stopClock();
      listeners.abort();
      unwatch();
      field.destroy();
      sheet.destroy();
      el.remove();
    },
  };
}
