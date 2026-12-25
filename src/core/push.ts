import type { Settings } from "../settings/schema.ts";
import { median } from "./median.ts";
import { type Ms, ms, type PushOutcome, type RunRecord } from "./types.ts";

// ── Turns ────────────────────────────────────────────────────────────────────

/** Where a typist is in adapt or push. A try after the first is for the same words again. */
export type Round =
  { readonly turn: "focus"; readonly attempt: 1 | 2 | 3 } | { readonly turn: "ordinary" };

export const FIRST_ROUND: Round = { turn: "focus", attempt: 1 };
const ORDINARY: Round = { turn: "ordinary" };

/** The round after a finished run. `reached` is undefined for a run that had no marker. */
export function nextRound(mode: Settings["mode"], round: Round, reached?: boolean): Round {
  if ((mode !== "adapt" && mode !== "push") || round.turn === "ordinary") return FIRST_ROUND;
  if (mode === "adapt") return ORDINARY;
  // Without a marker this run only measured the typist's speed. The push itself is still to come.
  if (reached === undefined) return FIRST_ROUND;
  if (reached || round.attempt === 3) return ORDINARY;
  return { turn: "focus", attempt: round.attempt === 1 ? 2 : 3 };
}

// ── The goal ─────────────────────────────────────────────────────────────────

const RECENT_RUNS = 5;
const STEP_WPM = 2;
const MOST_PERCENT = 115;
/** Adapt, drill, push, ahead and custom runs say little about everyday speed. */
const ORDINARY_LABEL = /^(time|words|quote) /;

/** Median speed of the last five ordinary runs. Undefined before the first. */
export function recentSpeed(history: readonly RunRecord[]): number | undefined {
  const recent = ordinary(history).slice(-RECENT_RUNS);
  return recent.length === 0 ? undefined : median(recent.map((run) => run.wpm));
}

const ordinary = (history: readonly RunRecord[]) =>
  history.filter((run) => ORDINARY_LABEL.test(run.label));

const STARTS_RUNS = 10;
/** With fewer runs than this, "usual" would be one run's luck. */
const FEWEST_RUNS = 3;

/** `starts` in the last ten ordinary runs that had it: what reading ahead should bring down. */
export function usualStarts(history: readonly RunRecord[]): number | undefined {
  const starts = ordinary(history).flatMap((run) => run.starts ?? []);
  return starts.length < FEWEST_RUNS ? undefined : median(starts.slice(-STARTS_RUNS));
}

/**
 * Speed of the next marker in whole wpm: a step over recent speed, or over the last goal if that
 * was reached. The cap on it holds against both, and one wpm over recent speed against the cap.
 */
export function nextGoal(history: readonly RunRecord[]): number | undefined {
  const recent = recentSpeed(history);
  if (recent === undefined) return undefined;
  const last = history.findLast((run) => run.push)?.push;
  const step = Math.max(Math.round(recent), last?.reached ? last.goal : 0) + STEP_WPM;
  const most = Math.floor((recent * MOST_PERCENT) / 100);
  return Math.max(Math.ceil(recent + 1), Math.min(step, most));
}

// ── How it went ──────────────────────────────────────────────────────────────

/** One character at 1 wpm, where five characters are a word. */
const CHAR_MS = 12_000;

/**
 * The goal comes from net speed and is reached by net speed, or mistakes would make it easier.
 * Rounded, because that is the number on the page.
 */
export const outcome = (wpm: number, goal: number): PushOutcome => ({
  goal,
  reached: Math.round(wpm) >= goal,
});

/** Time between the typist's finish and the marker's. Negative when the marker was first. */
export function leadOver(goal: number, words: readonly string[], duration: Ms): Ms {
  const letters = words.reduce((sum, word) => sum + word.length, 0);
  return ms(((letters + words.length - 1) * CHAR_MS) / goal - duration);
}
