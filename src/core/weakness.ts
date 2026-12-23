import {
  type Gram,
  type GramStat,
  type Ms,
  ms,
  type Stroke,
  type WeaknessModel,
  type WeakSpot,
} from "./types.ts";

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
/** Ranked grams looked at when pinpointing: room for many triples that repeat one weak pair. */
const CANDIDATES = 30;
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
  const typical = typicalPaces(entries);
  const stroke = typical[1];
  if (stroke === 0) return [];
  const usualMiss = usualMissRate(entries);

  const spots: WeakSpot[] = [];
  for (const [key, stat] of entries) {
    const { length } = key;
    if (stat.seen < MIN_SEEN || (options.length !== undefined && length !== options.length)) {
      continue;
    }
    const usual = length === 1 ? stroke : typical[length === 2 ? 2 : 3] * naturalSlowness(key);
    const slow = stat.pace === 0 ? 0 : stat.pace - usual;
    const n = evidence(stat);
    const timed = n * (1 - stat.missRate);
    const misses = Math.max(0, stat.missRate * n - Math.max(FREE_SLIPS, usualMiss * n));
    const drag = (timed * slow + misses * MISS_STROKES * stroke) / (n + PRIOR);
    const heat = drag <= 0 ? 0 : 1 - 2 ** (-drag / stroke / HALF_HEAT);
    spots.push({ gram: key as Gram, heat, stat, drag: ms(drag), cost: ms(0) });
  }
  return spots.sort((a, b) => b.drag - a.drag || b.stat.seen - a.stat.seen).slice(0, options.limit);
}

/**
 * The few weaknesses behind a ranking, worst first. One slow pair drags its letters and every
 * triple around it up the ranking; this names the pair and leaves the rest out.
 */
export function pinpoint(
  ranked: readonly WeakSpot[],
  limit: number,
  eligible: (gram: Gram) => boolean = () => true,
): readonly WeakSpot[] {
  let chosen: WeakSpot[] = [];
  let considered = 0;
  for (const spot of ranked) {
    if (spot.heat < MIN_HEAT || considered === CANDIDATES) break;
    // Worst first, so a longer gram met after its part is no worse than the part alone.
    if (chosen.some((c) => spot.gram.includes(c.gram))) continue;
    if (!eligible(spot.gram)) continue;
    considered++;
    const longer = chosen.filter((c) => c.gram.includes(spot.gram));
    const share = (c: WeakSpot) => c.stat.seen / spot.stat.seen;
    if (longer.length > 0) {
      // Is it hard in other company too? If not, the longer gram is the weakness, and this one
      // only looks slow because it is mostly met there: "h" when "th" is what is hard.
      const elsewhere = dragElsewhere(spot, longer, ranked);
      const explained = longer.reduce((sum, c) => sum + c.drag * share(c), 0);
      if (elsewhere === undefined ? explained > spot.drag / 2 : elsewhere < spot.drag / 2) continue;
    }
    // As bad, and met elsewhere: it is the cause, so it takes the slot of the longer one.
    const caused = longer.filter(
      (c) => c.drag < CLEARLY_WORSE * spot.drag && share(c) < INSEPARABLE,
    );
    chosen = [...chosen.filter((c) => !caused.includes(c)), spot];
  }
  return chosen.sort((a, b) => b.drag - a.drag).slice(0, limit);
}

/** Mean drag of the next longer grams that hold this one, apart from the one it is met in most. */
function dragElsewhere(
  { gram: part }: WeakSpot,
  longer: readonly WeakSpot[],
  ranked: readonly WeakSpot[],
): number | undefined {
  const home = longer.reduce((a, b) => (b.stat.seen > a.stat.seen ? b : a));
  let drag = 0;
  let seen = 0;
  for (const { gram: whole, drag: cost, stat } of ranked) {
    if (whole.length !== part.length + 1) continue;
    // The time of a letter is the way into it, so only pairs that end in it say anything.
    if (part.length === 1 ? !whole.endsWith(part) : !whole.includes(part)) continue;
    if (home.gram.includes(whole)) continue;
    drag += cost * stat.seen;
    seen += stat.seen;
  }
  return seen === 0 ? undefined : drag / seen;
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
    const linked = right && last?.right && last.word === word && last.pos === pos - 1;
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

/** Typical pace by gram length: the weighted median, so half of what is typed is faster. */
function typicalPaces(entries: readonly [string, GramStat][]): Record<1 | 2 | 3, number> {
  const timed: Record<1 | 2 | 3, GramStat[]> = { 1: [], 2: [], 3: [] };
  for (const [key, stat] of entries) {
    if (stat.pace > 0) timed[key.length === 1 ? 1 : key.length === 2 ? 2 : 3].push(stat);
  }
  return { 1: weightedMedian(timed[1]), 2: weightedMedian(timed[2]), 3: weightedMedian(timed[3]) };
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

function usualMissRate(entries: readonly [string, GramStat][]): number {
  let misses = 0;
  let all = 0;
  for (const [key, stat] of entries) {
    if (key.length !== 1) continue;
    misses += stat.missRate * evidence(stat);
    all += evidence(stat);
  }
  return all === 0 ? 0 : misses / all;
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

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  const high = sorted[Math.floor(middle)] ?? 0;
  return Number.isInteger(middle) ? ((sorted[middle - 1] ?? high) + high) / 2 : high;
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
