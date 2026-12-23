import type { Random } from "./text.ts";
import { ms, type Stroke } from "./types.ts";

/** Repeatable random numbers (mulberry32). */
export function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export interface Typist {
  /** Median milliseconds per key. */
  readonly pace?: number;
  /** Spread of the latencies, which are skewed as real ones are. 0 types like a metronome. */
  readonly spread?: number;
  /** Chance to miss any key. */
  readonly missRate?: number;
  /** Pairs typed this many times slower than they should be. */
  readonly slow?: Readonly<Record<string, number>>;
  /** Grams whose last letter is missed this often. */
  readonly misses?: Readonly<Record<string, number>>;
}

const LEFT = "qwertasdfgzxcvb";
const FINGERS = ["qaz", "wsx", "edc", "rfvtgb", "yhnujm", "ik", "ol", "p"];
const finger = (key: string) => FINGERS.findIndex((keys) => keys.includes(key));

/** How hands work whoever they belong to: alternating is quick, one finger twice is slow. */
function reach(from: string, to: string): number {
  if (from === to) return 1;
  if (finger(from) === finger(to)) return 1.3;
  return LEFT.includes(from) === LEFT.includes(to) ? 1.05 : 0.9;
}

/** Types a text as such a person would, erasing and correcting every miss. */
export function typeAs(typist: Typist, words: readonly string[], random: Random): Stroke[] {
  const { pace = 180, spread = 0.25, missRate = 0.03, slow = {}, misses = {} } = typist;
  const skew = () => {
    const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    return Math.exp(spread * normal);
  };
  const strokes: Stroke[] = [];
  let at = 0;
  for (const [word, letters] of words.entries()) {
    for (const [pos, expected] of [...letters].entries()) {
      const typed = letters.slice(0, pos + 1).toLowerCase();
      const pair = pos > 0 ? typed.slice(-2) : "";
      const natural = pair && spread > 0 ? reach(pair.charAt(0), pair.charAt(1)) : 1;
      if (strokes.length > 0) at += pace * natural * (slow[pair] ?? 1) * skew();
      const weak = Object.entries(misses).find(([gram]) => typed.endsWith(gram));
      if (random() < (weak?.[1] ?? missRate)) {
        strokes.push({ kind: "char", at: ms(at), word, pos, expected, typed: "#" });
        at += pace * 2;
        strokes.push({ kind: "erase", at: ms(at), word, pos });
        at += pace * 1.5;
      }
      strokes.push({ kind: "char", at: ms(at), word, pos, expected, typed: expected });
    }
    at += pace;
    strokes.push({
      kind: "char",
      at: ms(at),
      word,
      pos: letters.length,
      expected: " ",
      typed: " ",
    });
  }
  return strokes;
}
