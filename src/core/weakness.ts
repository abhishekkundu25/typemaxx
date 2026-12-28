import { median } from "./median.ts";
import {
  type Gram,
  type GramStat,
  type Ms,
  ms,
  type Stroke,
  type WeaknessModel,
  type WeakSpot,
} from "./types.ts";
import { usage } from "./usage.ts";

export const EMPTY_MODEL: WeaknessModel = { version: 1, grams: {} };

/** A gap this long is a pause to think, not the pace of the fingers. */
const PAUSE = 1500;
/** Statistics remember about this many occurrences: enough to tell 5% from 20%, few enough to follow progress. */
const MEMORY = 20;
/** Fewer occurrences than this say nothing, so the gram is not ranked. */
const MIN_SEEN = 3;
/** Imaginary typical occurrences mixed into every gram, so thin evidence stays near typical. */
const PRIOR = 10;
/** Strokes a miss costs: noticing it, erasing back to it and typing the letters again. */
const MISS_STROKES = 5;
/** Misses forgiven within the memory: one is luck, a second is a pattern. */
const FREE_SLIPS = 1;
/** One finger moving between two keys is about this much slower for everybody, so that much is no weakness. */
const SAME_FINGER = 1.25;
/** Extra time, in strokes of this typist, at which heat reaches one half. */
const HALF_HEAT = 0.5;
/** Pairs a run must share with the model before it can say how fast today is. */
const MIN_SHARED_PAIRS = 15;

/** Cooler than this is noise, not a weakness. */
const MIN_HEAT = 0.1;
/**
 * Letters after which finding nothing means that nothing stands out: about 450 words. By then the
 * simulation in weakness.test.ts has found two in three planted weaknesses.
 */
const ENOUGH_LETTERS = 2000;
/** Fewer sightings than this name no weakness, however bad: one long hesitation would do it. */
const MIN_SIGHTINGS = 5;
/** Sightings a moving average over `MEMORY` is worth once it has forgotten its start. */
const MAX_SIGHTINGS = 2 * MEMORY - 1;
/** Spread of the time between two keys, as a log-normal: 0.25 to 0.35 in practice. */
const SPREAD = 0.3;
/** Pairs differ by about this much, as a log, in hands without any weakness. */
const NATURAL_GAP = 0.15;
/** Everybody misses at least this often, also a typist who has not yet. */
const LEAST_MISSES = 0.01;
/**
 * How many times over the evidence must outweigh the number of grams that compete to look weak.
 * Set with the simulation in weakness.test.ts: 150 typists, 20 runs of 50 words of english 1k,
 * without a weakness and with five.
 *
 * | Safety | none weak: no target | five weak: targets that are planted | found |
 * |--------|----------------------|-------------------------------------|-------|
 * | 2      | 83%                  | 97%                                 | 4.3   |
 * | 5      | 95%                  | 98%                                 | 4.2   |
 * | 10     | 99%                  | 99%                                 | 4.1   |
 *
 * At 5, groups of 20 typists went from 80 to 100% and from 4.0 to 4.3. Without a bar everybody
 * got six targets. What limits the last column is luck: a gram met 25 times and missed one time
 * in four is often missed three times only.
 */
const SAFETY = 5;
/** A longer gram this much worse than one inside it is a weakness of its own. */
const CLEARLY_WORSE = 1.3;
/** A gram met inside a longer one more often than this cannot be told apart from it. */
const INSEPARABLE = 2 / 3;

const LENGTHS = [1, 2, 3] as const;

const FINGERS = [
  "1!qaz",
  "2@wsx",
  "3#edc",
  "4$rfv5%tgb",
  "6^yhn7&ujm",
  "8*ik,<",
  "9(ol.>",
  "0)p;:/?-_[{'\"=+]}\\|",
];
const FINGER_OF = new Map(FINGERS.flatMap((keys, finger) => [...keys].map((k) => [k, finger])));

/** Folds one finished run into the model. Pure: returns a new model. */
export function learn(
  model: WeaknessModel,
  words: readonly string[],
  strokes: readonly Stroke[],
): WeaknessModel {
  const run = observe(words, strokes);
  const today = drift(model, run);
  const grams: Record<string, GramStat> = {};
  for (const [key, stat] of Object.entries(model.grams)) {
    grams[key] = today === 1 ? stat : { ...stat, pace: tidyPace(stat.pace * today, key.length) };
  }
  for (const [key, seen] of run) grams[key] = blend(grams[key], seen, key.length);
  return { version: 1, grams };
}

/**
 * Every gram with enough evidence, worst first, down to those easier than typical (heat 0,
 * negative drag). A `pace` of 0 means it was never timed, for example a letter only met at the start of words.
 */
export function rank(
  model: WeaknessModel,
  options: { readonly length?: 1 | 2 | 3; readonly limit?: number } = {},
): readonly WeakSpot[] {
  const entries = Object.entries(model.grams);
  const typical = typicalOf(entries);
  const { stroke } = typical;
  if (stroke === 0) return [];

  const spots: WeakSpot[] = [];
  for (const [key, stat] of entries) {
    const { length } = key;
    if (stat.seen < MIN_SEEN || (options.length !== undefined && length !== options.length)) {
      continue;
    }
    const slow = stat.pace === 0 ? 0 : stat.pace - typical.pace(key);
    const n = evidence(stat);
    const timed = n * (1 - stat.missRate);
    const misses = Math.max(0, stat.missRate * n - Math.max(FREE_SLIPS, typical.missRate * n));
    const drag = (timed * slow + misses * MISS_STROKES * stroke) / (n + PRIOR);
    const heat = drag <= 0 ? 0 : 1 - 2 ** (-drag / stroke / HALF_HEAT);
    const gram = key as Gram;
    spots.push({ gram, heat, stat, drag: ms(drag), cost: ms(drag * usage(gram)) });
  }
  return spots.sort((a, b) => b.drag - a.drag || b.stat.seen - a.stat.seen).slice(0, options.limit);
}

/** Letters seen, by a ranking that has all of them. */
export const lettersSeen = (ranked: readonly WeakSpot[]): number =>
  ranked.reduce((sum, { gram, stat }) => sum + (gram.length === 1 ? stat.seen : 0), 0);

/** Too little is known to tell "nothing is weak" from "nothing found so far". */
export const stillLearning = (ranked: readonly WeakSpot[]): boolean =>
  lettersSeen(ranked) < ENOUGH_LETTERS;

/**
 * The few weaknesses behind a ranking, the one that costs most in everyday English first. Empty
 * when nothing stands out from what luck alone would give.
 *
 * One slow pair drags its letters and every triple around it up the ranking; this names the pair
 * and leaves the rest out. That needs the ranking whole and worst first, as `rank` gives it.
 */
export function pinpoint(
  ranked: readonly WeakSpot[],
  limit: number,
  eligible: (gram: Gram) => boolean = () => true,
): readonly WeakSpot[] {
  const isClear = createJudge(ranked);
  let chosen: WeakSpot[] = [];
  for (const spot of ranked) {
    if (spot.heat < MIN_HEAT) break;
    // Worst first, so a longer gram met after its part is no worse than the part alone.
    if (chosen.some((c) => spot.gram.includes(c.gram))) continue;
    if (!isClear(spot) || !eligible(spot.gram)) continue;
    const longer = chosen.filter((c) => c.gram.includes(spot.gram));
    const share = (c: WeakSpot) => c.stat.seen / spot.stat.seen;
    if (longer.length > 0) {
      // Is it hard in other company too? If not, the longer gram is the weakness, and this one
      // only looks slow because it is mostly met there: "h" when "th" is what is hard.
      const elsewhere = dragElsewhere(spot, longer, ranked);
      const explained = longer.reduce((sum, c) => sum + c.drag * share(c), 0);
      if (elsewhere === undefined ? explained > spot.drag / 2 : elsewhere < spot.drag / 2) continue;
    }
    // Hardly worse, and met elsewhere: it is the cause, so it takes the slot of the longer one.
    const caused = longer.filter(
      (c) => share(c) < INSEPARABLE && (c.drag < CLEARLY_WORSE * spot.drag || !isClear(c, spot)),
    );
    chosen = [...chosen.filter((c) => !caused.includes(c)), spot];
  }
  return chosen.sort((a, b) => b.cost - a.cost || b.drag - a.drag).slice(0, limit);
}

/**
 * Tells a weakness from luck. A gram that is nothing special looks as bad as `surprise` says about
 * once in e^surprise (Chernoff's bound, for log-normal times and for misses). Many grams compete,
 * and the unluckiest of them always looks bad, so the bar rises with their number. With `part`,
 * the question is whether the gram is worse than that part of it explains.
 */
function createJudge(ranked: readonly WeakSpot[]): (spot: WeakSpot, part?: WeakSpot) => boolean {
  const typical = typicalOf(ranked.map((s) => [s.gram, s.stat]));
  const usualMiss = Math.max(LEAST_MISSES, typical.missRate);
  const rivals = { 1: 0, 2: 0, 3: 0 };
  /** Times each letter came after another. At the start of a word it is seen, but never timed. */
  const followed = new Map<string, number>();
  for (const { gram, stat } of ranked) {
    rivals[lengthOf(gram)]++;
    if (gram.length !== 2) continue;
    const letter = gram.charAt(1);
    followed.set(letter, (followed.get(letter) ?? 0) + stat.seen);
  }

  return ({ gram, stat }, part) => {
    if (stat.seen < MIN_SIGHTINGS) return false;
    const { missRate, pace } = stat;
    const length = lengthOf(gram);
    const inherited = part ? Math.max(0, part.stat.pace - typical.pace(part.gram)) : 0;
    const usualPace = typical.pace(gram) + inherited;
    const usualMisses = Math.max(usualMiss, part?.stat.missRate ?? 0);

    // A ranking of letters alone cannot say how often they were timed.
    const met = length === 1 && rivals[2] > 0 ? (followed.get(gram) ?? 0) : stat.seen;
    const timed = Math.min(met, MAX_SIGHTINGS) * (1 - missRate);
    const gap = pace > 0 ? Math.max(0, Math.log(pace / usualPace) - NATURAL_GAP) : 0;
    // The time of a triple is the sum of two, which spreads less than one does.
    const spread = SPREAD ** 2 / Math.max(1, length - 1);
    const surprise =
      (timed * gap ** 2) / (2 * spread) +
      Math.min(stat.seen, MAX_SIGHTINGS) * missSurprise(missRate, usualMisses);
    return surprise >= Math.log(rivals[length] * SAFETY);
  };
}

/** Per sighting: the Kullback-Leibler divergence of the miss rate from the usual one. */
function missSurprise(rate: number, usual: number): number {
  if (rate <= usual) return 0;
  const hits = rate === 1 ? 0 : (1 - rate) * Math.log((1 - rate) / (1 - usual));
  return rate * Math.log(rate / usual) + hits;
}

/** Drag of the next longer grams that hold this one, pooled, apart from the one it is met in most. */
function dragElsewhere(
  { gram: part }: WeakSpot,
  longer: readonly WeakSpot[],
  ranked: readonly WeakSpot[],
): number | undefined {
  const home = longer.reduce((a, b) => (b.stat.seen > a.stat.seen ? b : a));
  let drag = 0;
  let seen = 0;
  for (const spot of ranked) {
    const { gram: whole, stat } = spot;
    if (whole.length !== part.length + 1) continue;
    // The time of a letter is the way into it, so only pairs that end in it say anything.
    if (part.length === 1 ? !whole.endsWith(part) : !whole.includes(part)) continue;
    if (home.gram.includes(whole)) continue;
    // Each is held near typical for its own thin evidence. Together they have more, so that is
    // undone here and applied once to the sum.
    const n = evidence(stat);
    drag += ((spot.drag * (n + PRIOR)) / n) * stat.seen;
    seen += stat.seen;
  }
  return seen === 0 ? undefined : drag / (seen + PRIOR);
}

/** Storage and import boundary. Anything malformed is dropped, never thrown. */
export function parseModel(raw: unknown): WeaknessModel {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.grams)) return EMPTY_MODEL;
  const grams = Object.entries(raw.grams).flatMap(([key, value]): [string, GramStat][] => {
    const stat = isGram(key) ? parseStat(value, key.length) : undefined;
    return stat ? [[key, stat]] : [];
  });
  return { version: 1, grams: Object.fromEntries(grams) };
}

/** What to store after a change. A model of a later version is left alone, unless all is erased. */
export function mergeModel(stored: unknown, _prev: WeaknessModel, next: WeaknessModel): unknown {
  const later = isRecord(stored) && typeof stored.version === "number" && stored.version > 1;
  return later && next !== EMPTY_MODEL ? stored : next;
}

// ── One run ──────────────────────────────────────────────────────────────────

interface Attempts {
  seen: number;
  missed: number;
  readonly paces: number[];
}

/** First attempts only, filed under every gram that ends at their position. */
function observe(words: readonly string[], strokes: readonly Stroke[]): Map<string, Attempts> {
  const run = new Map<string, Attempts>();
  const met = new Set<string>();
  /** The stroke just before, forgotten after an erase. `step` is the time into it, if it counted. */
  let last:
    | { word: number; pos: number; at: Ms; right: boolean; step: number | undefined }
    | undefined;

  for (const stroke of strokes) {
    if (stroke.kind === "erase") {
      last = undefined;
      continue;
    }
    const { word, pos, at } = stroke;
    const place = `${word}:${pos}`;
    const first = !met.has(place);
    met.add(place);

    const right = first && stroke.typed === stroke.expected;
    const linked =
      right && !stroke.resumed && last?.right && last.word === word && last.pos === pos - 1;
    const gap = linked && last ? at - last.at : PAUSE;
    const step = gap >= 0 && gap < PAUSE ? gap : undefined;
    const letters = words[word]?.toLowerCase() ?? "";

    if (first && pos < letters.length) {
      for (const length of LENGTHS) {
        if (length > pos + 1) break;
        const key = letters.slice(pos + 1 - length, pos + 1);
        const attempts = run.get(key) ?? { seen: 0, missed: 0, paces: [] };
        run.set(key, attempts);
        attempts.seen++;
        if (!right) attempts.missed++;
        const lead = length === 3 ? last?.step : 0;
        if (step !== undefined && lead !== undefined) attempts.paces.push(lead + step);
      }
    }
    last = { word, pos, at, right, step };
  }
  return run;
}

/**
 * How today's speed compares with the model's: the median ratio over the pairs both know.
 * The whole model moves by it, so a slow evening or a year of progress does not make the grams
 * that happened to come up look worse, or better, than those that did not.
 */
function drift(model: WeaknessModel, run: ReadonlyMap<string, Attempts>): number {
  const ratios: number[] = [];
  for (const [key, { paces }] of run) {
    const known = model.grams[key]?.pace ?? 0;
    if (key.length === 2 && known > 0 && paces.length > 0) ratios.push(median(paces) / known);
  }
  return ratios.length < MIN_SHARED_PAIRS ? 1 : median(ratios);
}

/** A plain average while the gram is new, then a moving one over the last `MEMORY` or so. */
function blend(old: GramStat | undefined, run: Attempts, length: number): GramStat {
  const seen = (old?.seen ?? 0) + run.seen;
  const share = Math.max(run.seen / seen, 1 - (1 - 1 / MEMORY) ** run.seen);
  const mix = (before: number, now: number) => before + share * (now - before);

  const missRate = Math.round(mix(old?.missRate ?? 0, run.missed / run.seen) * 1e4) / 1e4;
  let pace = old?.pace ?? ms(0);
  if (run.paces.length > 0) {
    const now = median(run.paces);
    pace = tidyPace(pace === 0 ? now : mix(pace, now), length);
  }
  const startPace = old?.startPace ?? (seen >= MIN_SEEN && pace > 0 ? pace : undefined);
  return { seen, missRate, pace, ...(startPace !== undefined && { startPace }) };
}

// ── What is typical ──────────────────────────────────────────────────────────

const evidence = (stat: GramStat) => Math.min(stat.seen, MEMORY);

const lengthOf = (key: string): 1 | 2 | 3 => (key.length === 1 ? 1 : key.length === 2 ? 2 : 3);

interface Typical {
  /** Pace of this typist's typical letter, 0 when none was ever timed. */
  readonly stroke: number;
  /** Share of letters missed. */
  readonly missRate: number;
  /** What a gram would take if it were nothing special. */
  pace(key: string): number;
}

/** The middle of what this typist types: half of it is faster, by the weighted median. */
function typicalOf(entries: readonly (readonly [string, GramStat])[]): Typical {
  const timed: Record<1 | 2 | 3, GramStat[]> = { 1: [], 2: [], 3: [] };
  let misses = 0;
  let letters = 0;
  for (const [key, stat] of entries) {
    if (stat.pace > 0) timed[lengthOf(key)].push(stat);
    if (key.length !== 1) continue;
    misses += stat.missRate * evidence(stat);
    letters += evidence(stat);
  }
  const middle = {
    1: weightedMedian(timed[1]),
    2: weightedMedian(timed[2]),
    3: weightedMedian(timed[3]),
  };
  return {
    stroke: middle[1],
    missRate: letters === 0 ? 0 : misses / letters,
    pace: (key) => middle[lengthOf(key)] * naturalSlowness(key),
  };
}

function weightedMedian(stats: GramStat[]): number {
  stats.sort((a, b) => a.pace - b.pace);
  const half = stats.reduce((sum, stat) => sum + evidence(stat), 0) / 2;
  let below = 0;
  for (const stat of stats) {
    below += evidence(stat);
    if (below >= half) return stat.pace;
  }
  return 0;
}

function naturalSlowness(key: string): number {
  let same = 0;
  for (let i = 1; i < key.length; i++) {
    const [from, to] = [key[i - 1] ?? "", key[i] ?? ""];
    const finger = FINGER_OF.get(from);
    if (from !== to && finger !== undefined && finger === FINGER_OF.get(to)) same++;
  }
  return same === 0 ? 1 : 1 + ((SAME_FINGER - 1) * same) / (key.length - 1);
}

/** Above 0, which stands for "never timed", and short enough to store by the thousand. */
const tidyPace = (pace: number, length: number): Ms =>
  pace === 0 ? ms(0) : ms(Math.min(longest(length), Math.max(1, Math.round(pace * 10) / 10)));
const longest = (length: number) => PAUSE * Math.max(1, length - 1);

// ── Parsing ──────────────────────────────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isGram = (key: string) => /^\S{1,3}$/.test(key) && key === key.toLowerCase();
const within = (v: unknown, low: number, high: number): v is number =>
  typeof v === "number" && v >= low && v <= high;

function parseStat(raw: unknown, length: number): GramStat | undefined {
  if (!isRecord(raw)) return undefined;
  const { seen, missRate, pace, startPace } = raw;
  if (!within(seen, 1, Number.MAX_SAFE_INTEGER) || !Number.isInteger(seen)) return undefined;
  if (!within(missRate, 0, 1) || !within(pace, 0, longest(length))) return undefined;
  const start = within(startPace, 1, longest(length)) ? { startPace: ms(startPace) } : {};
  return { seen, missRate, pace: ms(pace), ...start };
}
