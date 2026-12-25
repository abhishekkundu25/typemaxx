import { verdict } from "../../core/ahead.ts";
import type {
  AheadOutcome,
  Gram,
  Ms,
  PushOutcome,
  RunRecord,
  Sample,
  WeakSpot,
} from "../../core/types.ts";

// ── Numbers ──────────────────────────────────────────────────────────────────

export const whole = (n: number): string => String(Math.round(n));

/** One decimal only when it says something: 4.2, but 4 rather than 4.0. */
export const tenth = (n: number): string => String(Math.round(n * 10) / 10);

/** 100% is kept for the real thing: 99.97% reads as 99.9%. */
export function percent(share: number): string {
  if (share >= 1) return "100%";
  return `${Math.floor(share * 1000 + 1e-6) / 10}%`;
}

export function missShare(rate: number): string {
  if (rate <= 0) return "0%";
  return rate < 0.01 ? "under 1%" : `${Math.round(rate * 100)}%`;
}

export const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "a", "a and b", "a, b and c" */
export function listed(items: readonly string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

// ── This run against earlier ones ────────────────────────────────────────────

export type Standing =
  | { readonly kind: "unmeasured" }
  | { readonly kind: "first" }
  | { readonly kind: "best"; readonly margin: number }
  | { readonly kind: "level"; readonly best: number }
  | { readonly kind: "short"; readonly margin: number; readonly best: number };

/** Compared at the one decimal that is shown, so words and numbers cannot disagree. */
export function standing(wpm: number, previous: readonly RunRecord[]): Standing {
  const round = (n: number): number => Math.round(n * 10) / 10;
  if (wpm < 1) return { kind: "unmeasured" };
  if (previous.length === 0) return { kind: "first" };
  const best = round(Math.max(...previous.map((r) => r.wpm)));
  const margin = round(round(wpm) - best);
  if (margin > 0) return { kind: "best", margin };
  return margin === 0 ? { kind: "level", best } : { kind: "short", margin: -margin, best };
}

export function standingWords(s: Standing): string {
  switch (s.kind) {
    case "unmeasured":
      return "Nothing to measure in this one.";
    case "first":
      return "Your first run of this kind. This is the one to beat.";
    case "best":
      return `Your best yet, by ${tenth(s.margin)} wpm.`;
    case "level":
      return `Level with your best, ${tenth(s.best)} wpm.`;
    case "short":
      return `${tenth(s.margin)} wpm short of your best, ${tenth(s.best)}.`;
  }
}

// ── A run against the marker ─────────────────────────────────────────────────

const seconds = (gap: number): string => (gap < 50 ? "under 0.1 s" : `${tenth(gap / 1000)} s`);

/** `lead` is the time before the marker's finish, and `lost` the words that net speed leaves out. */
export function markerWords(
  { goal, reached }: PushOutcome,
  { wpm, lead, lost }: { readonly wpm: number; readonly lead: Ms; readonly lost: number },
): string {
  const score = `${whole(wpm)} wpm, goal ${goal}.`;
  if (reached) return `Goal reached: ${score}`;
  // In time with every word right is always the goal, so here it was mistakes.
  const why =
    lead < 0
      ? `You finished ${seconds(-lead)} behind the marker.`
      : `You beat the marker, but mistakes cost you ${plural(lost, "word")}.`;
  return `Goal missed: ${score} ${why}`;
}

// ── A run with hidden letters ────────────────────────────────────────────────

const KEPT_UP = {
  more: "and you kept up.",
  same: "and you mostly kept up.",
  fewer: "and too much of it got lost.",
} as const;

export const aheadWords = (accuracy: number, ahead: AheadOutcome): string =>
  `${plural(ahead.hidden, "letter")} hidden, ${KEPT_UP[verdict(accuracy, ahead)]}`;

export function peekWords(peeked: number, words: number): string {
  const back = Math.round(peeked * words);
  if (back === 0) return "No word had to come back.";
  return `${back} of ${words} words came back after a miss or a wait.`;
}

/** What it takes to get into a word, against a letter inside one. */
export function startsWords(starts: number, usual: number | undefined): string {
  const times = (n: number): string => `${tenth(n)}×`;
  return `${times(starts)} a letter${usual === undefined ? "" : `, usually ${times(usual)}`}`;
}

// ── What comes next ──────────────────────────────────────────────────────────

/** What the next key brings. */
export type Next =
  /** Another text of the same kind. */
  | { readonly kind: "fresh" }
  /** The same words against the same marker. `attempt` is the try that is coming. */
  | { readonly kind: "again"; readonly attempt: 2 | 3 }
  /** Adapt's turn without targets. */
  | { readonly kind: "ordinary" }
  /** Push's turn without a marker. */
  | { readonly kind: "easy" }
  /** Adapt's turn that trains. */
  | { readonly kind: "weak spots" }
  | { readonly kind: "push"; readonly goal: number }
  /** Another passage, with as many letters hidden as auto says now. */
  | { readonly kind: "ahead"; readonly hidden: number }
  /** The passage after this one in the typist's own text. */
  | { readonly kind: "passage" };

export function nextWords(next: Next): string {
  switch (next.kind) {
    case "fresh":
      return "next";
    case "again":
      return "same words again";
    case "ordinary":
      return "next, ordinary text";
    case "easy":
      return "next, an easy run";
    case "weak spots":
      return "next, train weak spots";
    case "push":
      return `next, push to ${next.goal} wpm`;
    case "ahead":
      return `next, ${plural(next.hidden, "letter")} hidden`;
    case "passage":
      return "next passage";
  }
}

/** The line under the outcome of a push. Undefined when the button already says it all. */
export function afterPushWords(next: Next, reached: boolean): string | undefined {
  if (next.kind === "again") return `The same words come again, try ${next.attempt} of 3.`;
  if (next.kind !== "easy") return undefined;
  return reached
    ? "An easy run comes next, with no marker."
    : "Three tries are enough for these words. An easy run comes next, then a push on new ones.";
}

// ── Weak spots ───────────────────────────────────────────────────────────────

export type Movement =
  /** Still without enough evidence to rank. */
  | { readonly kind: "unknown" }
  /** Not ranked before this run. */
  | { readonly kind: "new" }
  /** The run did not contain it. */
  | { readonly kind: "untouched" }
  | { readonly kind: "steady" }
  | {
      readonly kind: "moved";
      readonly better: boolean;
      /** What moved most, and so what the numbers show. */
      readonly by: "pace" | "misses";
      /** The other measure went the opposite way. */
      readonly mixed: boolean;
      readonly from: number;
      readonly to: number;
    };

/** Fixing a slip costs about this many times the gram's own pace. Only weighs pace against misses. */
const MISS_IN_PACES = 3;
/** Hands vary by this much from run to run. Less than that is not progress, nor a step back. */
const NOISE = 0.03;

export function movement(before: WeakSpot | undefined, after: WeakSpot | undefined): Movement {
  if (!after) return { kind: "unknown" };
  if (!before) return { kind: "new" };
  const [a, b] = [before.stat, after.stat];
  if (b.seen === a.seen) return { kind: "untouched" };
  const pace = Math.round(b.pace) - Math.round(a.pace);
  const misses = Math.round(b.missRate * 100) - Math.round(a.missRate * 100);
  const paceCost = Math.abs(pace) < Math.max(2, a.pace * NOISE) ? 0 : pace;
  const missCost = (misses / 100) * MISS_IN_PACES * a.pace;
  if (paceCost === 0 && missCost === 0) return { kind: "steady" };
  const byPace = Math.abs(paceCost) >= Math.abs(missCost);
  return {
    kind: "moved",
    by: byPace ? "pace" : "misses",
    better: (byPace ? paceCost : missCost) < 0,
    mixed: paceCost * missCost < 0,
    from: byPace ? a.pace : a.missRate,
    to: byPace ? b.pace : b.missRate,
  };
}

export interface MovementWords {
  /** "14 ms faster" */
  readonly change: string;
  /** "212 to 198 ms", or "missed 14% to 9%" */
  readonly range?: string;
}

export function movementWords(m: Movement): MovementWords {
  switch (m.kind) {
    case "unknown":
      return { change: "still learning" };
    case "new":
      return { change: "new on the list" };
    case "untouched":
      return { change: "not in this run" };
    case "steady":
      return { change: "no change" };
    case "moved": {
      if (m.by === "pace") {
        const by = `${whole(Math.abs(Math.round(m.to) - Math.round(m.from)))} ms`;
        const aside = m.mixed ? (m.better ? ", more misses" : ", fewer misses") : "";
        return {
          change: `${by} ${m.better ? "faster" : "slower"}${aside}`,
          range: `${whole(m.from)} to ${whole(m.to)} ms`,
        };
      }
      const aside = m.mixed ? (m.better ? ", slower" : ", faster") : "";
      return {
        change: `${m.better ? "fewer" : "more"} misses${aside}`,
        range: `missed ${missShare(m.from)} to ${missShare(m.to)}`,
      };
    }
  }
}

/** One honest line on how the targets of a run did, and what to do about the ones that did not. */
export function targetsWords(
  targets: readonly { readonly gram: Gram; readonly movement: Movement }[],
): string {
  const easier = targets.filter((t) => t.movement.kind === "moved" && t.movement.better);
  const harder = targets.filter((t) => t.movement.kind === "moved" && !t.movement.better);
  const n = targets.length;
  const them = harder.length === 1 ? "it" : "them";
  const advice = `Take ${them} slower next time and aim for no misses.`;
  const names = listed(harder.map((t) => t.gram));
  if (harder.length > 0 && easier.length === 0) {
    return harder.length === n && n > 1
      ? `None got easier this time. ${advice}`
      : `${names} got harder. ${advice}`;
  }
  if (easier.length === 0) return "No real change yet. These need a few more runs.";
  const count =
    easier.length < n
      ? `${easier.length} of ${n} got easier.`
      : n === 1
        ? `${easier[0]?.gram} got easier.`
        : n === 2
          ? "Both got easier."
          : `All ${n} got easier.`;
  return harder.length === 0 ? count : `${count} ${names} got harder. ${advice}`;
}

/** "84 ms over typical". `drag` counts misses as time too. */
export function gapWords(drag: Ms): string {
  const gap = Math.round(drag);
  if (gap > 0) return `${gap} ms over typical`;
  return gap < 0 ? `${-gap} ms under typical` : "same as typical";
}

// ── The chart in words ───────────────────────────────────────────────────────

export function chartWords(samples: readonly Sample[]): string {
  const [first] = samples;
  const last = samples.at(-1);
  if (!first || !last) return "";
  const at = (s: Sample): string => `${tenth(s.at / 1000)} s`;
  const slowest = samples.reduce((a, b) => (b.raw < a.raw ? b : a));
  const fastest = samples.reduce((a, b) => (b.raw > a.raw ? b : a));
  const missed = samples.filter((s) => s.errors > 0);
  const total = missed.reduce((sum, s) => sum + s.errors, 0);
  const errors =
    total === 0 ? "No mistakes." : `${plural(total, "mistake")}, at ${listed(missed.map(at))}.`;
  return (
    `Net speed went from ${whole(first.wpm)} to ${whole(last.wpm)} wpm over ${at(last)}. ` +
    `Raw speed was lowest at ${at(slowest)}, ${whole(slowest.raw)}, ` +
    `and highest at ${at(fastest)}, ${whole(fastest.raw)}. ${errors}`
  );
}
