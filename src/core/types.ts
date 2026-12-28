/**
 * The shared domain model. Every slice builds on these types; none redefines them.
 *
 * A run goes: Settings + WeaknessModel → TestText → Session (Strokes) → TestResult,
 * and the Strokes feed the WeaknessModel that shapes the next TestText.
 */

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

/** A duration or offset in milliseconds. */
export type Ms = Brand<number, "Ms">;
export const ms = (n: number): Ms => n as Ms;

/** One to three characters inside a single word, letters folded to lower case. */
export type Gram = Brand<string, "Gram">;
export const gram = (s: string): Gram => s.toLowerCase() as Gram;

// ── Text ─────────────────────────────────────────────────────────────────────

/** What ends a run: a clock, or reaching the end of the text. */
export type Limit = { readonly kind: "clock"; readonly ms: Ms } | { readonly kind: "text" };

/** The words to type. Pure data plus a way to ask for more when a clock outlasts them. */
export interface TestText {
  readonly words: readonly string[];
  readonly limit: Limit;
  /** Grams this text was built to train. Empty outside adapt and drill. */
  readonly targets: readonly Gram[];
  /**
   * Why a text in a training mode trains nothing: too little is known yet, nothing stands out, or
   * it is the ordinary turn.
   */
  readonly note?: "learning" | "steady" | "ordinary";
  /** Speed of a marker that runs along the words, in words per minute. */
  readonly pace?: number;
  /** How many letters after the caret are hidden once the run has started. */
  readonly hidden?: number;
  /** Attribution line for quotes. */
  readonly source?: string;
  /** More words in the same style. Present exactly when `limit` is a clock. */
  readonly more?: () => readonly string[];
}

// ── Session ──────────────────────────────────────────────────────────────────

/** `pos` equal to the word's length is the separator after it, expected as " ". */
export type Stroke =
  | {
      readonly kind: "char";
      /** Offset from the first stroke of the run, which is at 0. Pauses are left out. */
      readonly at: Ms;
      /** The run was paused just before, so the time since the last stroke is no pace. */
      readonly resumed?: true;
      readonly word: number;
      readonly pos: number;
      readonly expected: string;
      readonly typed: string;
    }
  | { readonly kind: "erase"; readonly at: Ms; readonly word: number; readonly pos: number };

export type Phase = "ready" | "running" | "paused" | "done";

export interface CharTally {
  readonly correct: number;
  readonly incorrect: number;
  readonly extra: number;
  readonly missed: number;
}

// ── Results ──────────────────────────────────────────────────────────────────

export interface Sample {
  /** End of the one-second bucket. */
  readonly at: Ms;
  /** Net speed from the start of the run to here. */
  readonly wpm: number;
  /** Raw speed inside this bucket alone. */
  readonly raw: number;
  readonly errors: number;
}

export interface TestResult {
  readonly wpm: number;
  readonly raw: number;
  /** 0..1, over every character stroke, corrected or not. */
  readonly accuracy: number;
  /** 0..1, higher means a steadier pace. */
  readonly consistency: number;
  /**
   * Time into the first letter of a word against the time between letters inside one: 1.5 is half
   * as long again. Absent when too few words were started cleanly.
   */
  readonly starts?: number;
  readonly duration: Ms;
  readonly chars: CharTally;
  /** Words with a mistake left in them. Net speed leaves out all of their letters. */
  readonly lost: number;
  readonly samples: readonly Sample[];
}

/** One line of history, kept after the strokes are gone. */
export interface RunRecord {
  /** Epoch milliseconds. */
  readonly when: number;
  /** Runs with the same label are comparable, for example "time 30, english 1k". */
  readonly label: string;
  readonly wpm: number;
  readonly raw: number;
  readonly accuracy: number;
  readonly consistency: number;
  readonly duration: Ms;
  /** Set for a run against the marker. Its mistakes were invited, so it taught the model nothing. */
  readonly push?: PushOutcome;
  /** Set for a run with hidden letters. Its mistakes come from memory, so it taught nothing either. */
  readonly ahead?: AheadOutcome;
  /** `TestResult.starts`, kept to see it change over the weeks. */
  readonly starts?: number;
}

export interface AheadOutcome {
  readonly hidden: number;
  /** Share of the words that had to be shown again, 0..1. */
  readonly peeked: number;
}

export interface PushOutcome {
  /** The marker's speed, in words per minute. */
  readonly goal: number;
  readonly reached: boolean;
}

// ── Learning ─────────────────────────────────────────────────────────────────

export interface GramStat {
  /** First attempts at this gram, ever. */
  readonly seen: number;
  /** Recency-weighted share of first attempts that missed, 0..1. */
  readonly missRate: number;
  /** Recency-weighted time to type the gram's own transitions. */
  readonly pace: Ms;
  /** `pace` once the gram first had enough evidence to rank. The "before" in before/after. */
  readonly startPace?: Ms;
}

export interface WeaknessModel {
  readonly version: 1;
  readonly grams: Readonly<Record<string, GramStat>>;
}

export interface WeakSpot {
  readonly gram: Gram;
  /** 0..1. 0 is as easy as this typist's typical gram, 1 is their worst. Drives every heat colour. */
  readonly heat: number;
  readonly stat: GramStat;
  /** Extra time per occurrence against this typist's typical gram of the same length. */
  readonly drag: Ms;
  /** `drag` times how often the gram comes up: time lost per 1,000 characters of everyday English. */
  readonly cost: Ms;
}
