import type { CharTally, Ms, Phase, Stroke } from "./types.ts";

/** What one input did, so the stage can patch exactly those nodes and nothing else. */
export type Change =
  | { readonly kind: "none" }
  /** Letters `from`..`to` (exclusive) of `word` changed state; the cursor may have moved word. */
  | { readonly kind: "letters"; readonly word: number; readonly from: number; readonly to: number }
  /** The cursor moved to another word (space, or erasing back across a separator). */
  | { readonly kind: "word"; readonly left: number; readonly entered: number };

/** One run of typing. No DOM, no clock: every timestamp comes in from the caller. */
export interface Session {
  readonly phase: Phase;
  readonly words: readonly string[];
  readonly cursor: { readonly word: number; readonly pos: number };
  readonly strokes: readonly Stroke[];
  /** What has been typed for a word so far, extras included. "" for untouched words. */
  typed(word: number): string;
  tally(): CharTally;
  type(char: string, at: number): Change;
  erase(unit: "char" | "word", at: number): Change;
  extend(words: readonly string[]): void;
  /** Ends the run from outside: the clock ran out. */
  finish(at: number): void;
  /** Time from the first stroke to `at`, or to the end once done. 0 while ready. */
  elapsed(at: number): Ms;
}

export function createSession(_words: readonly string[]): Session {
  throw new Error("ticket 02");
}
