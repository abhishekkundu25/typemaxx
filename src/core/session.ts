import { type CharTally, type Ms, ms, type Phase, type Stroke } from "./types.ts";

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
  /** After a space that ends the text, `word` is `words.length`: every word has been left. */
  readonly cursor: { readonly word: number; readonly pos: number };
  /**
   * Extra letters are attempts at the separator, so their `pos` is the word's length. An erase
   * carries the place the cursor landed on, whatever it cleared, so the strokes replay exactly.
   */
  readonly strokes: readonly Stroke[];
  /** What has been typed for a word so far, extras included. "" for untouched words. */
  typed(word: number): string;
  /** Letters as they stand now, separators apart. */
  tally(): CharTally;
  type(char: string, at: number): Change;
  erase(unit: "char" | "word", at: number): Change;
  extend(words: readonly string[]): void;
  /** Stops the clock of a run until the next key that does something. */
  pause(at: number): void;
  /** Ends the run from outside: the clock ran out. */
  finish(at: number): void;
  /** Time from the first stroke to `at` without pauses, or to the end once done. 0 while ready. */
  elapsed(at: number): Ms;
}

/** How many words have had a key. The cursor may be before the last of them, or one after it. */
export function wordsReached(strokes: readonly Stroke[]): number {
  return strokes.reduce((most, { word }) => Math.max(most, word + 1), 0);
}

const MAX_EXTRAS = 8;
const NONE: Change = { kind: "none" };

type Run =
  | { readonly phase: "ready" }
  | { readonly phase: "running"; readonly start: number }
  | { readonly phase: "paused" | "done"; readonly length: Ms };

export function createSession(initial: readonly string[]): Session {
  const words = [...initial];
  const typed: string[] = [];
  const strokes: Stroke[] = [];
  let run: Run = { phase: "ready" };
  let word = 0;

  const typedIn = (w: number) => typed[w] ?? "";

  /** Offset of an input, never before the one that came before it. */
  const offset = (start: number, at: number) => ms(Math.max(at - start, strokes.at(-1)?.at ?? 0));

  const elapsed = (at: number): Ms => {
    if (run.phase === "ready") return ms(0);
    return run.phase === "running" ? ms(Math.max(0, at - run.start)) : run.length;
  };

  /** The clock runs from here on: from the first key, and again from the first one after a pause. */
  const go = (at: number): number => {
    const start = run.phase === "running" ? run.start : at - elapsed(at);
    run = { phase: "running", start };
    return start;
  };

  const halt = (phase: "paused" | "done", at: number) => {
    run = { phase, length: run.phase === "running" ? offset(run.start, at) : elapsed(at) };
  };
  const finish = (at: number) => {
    if (run.phase !== "done") halt("done", at);
  };

  return {
    words,
    strokes,
    get phase() {
      return run.phase;
    },
    get cursor() {
      return { word, pos: typedIn(word).length };
    },
    typed: typedIn,

    tally() {
      let correct = 0;
      let incorrect = 0;
      let extra = 0;
      let missed = 0;
      for (let w = 0; w < Math.min(word + 1, words.length); w++) {
        const target = words[w] ?? "";
        const got = typedIn(w);
        const reached = Math.min(got.length, target.length);
        let right = 0;
        for (let i = 0; i < reached; i++) if (got[i] === target[i]) right++;
        correct += right;
        incorrect += reached - right;
        extra += got.length - reached;
        if (w < word) missed += target.length - reached;
      }
      return { correct, incorrect, extra, missed };
    },

    type(char, at) {
      const target = words[word];
      if (run.phase === "done" || target === undefined) return NONE;
      const got = typedIn(word);
      const pos = got.length;
      if (char === " " ? pos === 0 : pos >= target.length + MAX_EXTRAS) return NONE;

      const resumed = run.phase === "paused";
      strokes.push({
        kind: "char",
        at: offset(go(at), at),
        word,
        pos: Math.min(pos, target.length),
        expected: target[pos] ?? " ",
        typed: char,
        ...(resumed && { resumed }),
      });

      if (char === " ") {
        word++;
        if (word === words.length) finish(at);
        return { kind: "word", left: word - 1, entered: word };
      }
      typed[word] = got + char;
      const lastLetter = word === words.length - 1 && pos === target.length - 1;
      if (lastLetter && char === target[pos]) finish(at);
      return { kind: "letters", word, from: pos, to: pos + 1 };
    },

    erase(unit, at) {
      if (run.phase === "ready" || run.phase === "done") return NONE;
      const got = typedIn(word);
      const back = got.length === 0;
      if (back && (word === 0 || typedIn(word - 1) === words[word - 1])) return NONE;

      if (back) word--;
      const before = typedIn(word);
      const pos = unit === "word" ? 0 : back ? before.length : before.length - 1;
      typed[word] = before.slice(0, pos);
      strokes.push({ kind: "erase", at: offset(go(at), at), word, pos });
      return back
        ? { kind: "word", left: word + 1, entered: word }
        : { kind: "letters", word, from: pos, to: before.length };
    },

    extend(more) {
      if (run.phase !== "done") words.push(...more);
    },
    pause(at) {
      if (run.phase === "running") halt("paused", at);
    },
    finish,
    elapsed,
  };
}
