import type { Settings, WordListId } from "../settings/schema.ts";
import { type Gram, gram, ms, type TestText, type WeaknessModel, type WeakSpot } from "./types.ts";
import { rank } from "./weakness.ts";

export interface Quote {
  readonly text: string;
  readonly source: string;
}

/** Returns 0 ≤ n < 1. Injected so every generated text can be reproduced in a test. */
export type Random = () => number;

export interface Library {
  /** The chosen word list, most common first. */
  readonly words: readonly string[];
  /** The widest English list. Adapt and drill search it for words that hold a gram. */
  readonly vocabulary: readonly string[];
  readonly quotes: readonly Quote[];
}

/** Words handed out at a time while a clock runs: more than any screen shows. */
const BATCH = 60;
/** A word does not come back within this many words. */
const WINDOW = 4;

/** Letters the model must have seen before adapt trusts it: about one short run. */
const ENOUGH_LETTERS = 100;
const MAX_TARGETS = 6;
/** Cooler than this is noise, not a weakness. */
const MIN_TARGET_HEAT = 0.1;
/** Ranked grams looked at when choosing targets: room for many triples that repeat one weak pair. */
const CANDIDATES = 30;
/** With fewer words than this to hold it, a gram could not come up without repeating a word. */
const MIN_HOLDERS = WINDOW + 1;
/** A longer gram this much worse than one inside it is a weakness of its own. */
const CLEARLY_WORSE = 1.3;
/** A gram met inside a longer one more often than this cannot be told apart from it. */
const INSEPARABLE = 2 / 3;
/** At every point in an adapt text, at least this share of the words holds a target. */
const TARGET_SHARE = 0.7;
/** Chance to take a word off when the share allows it, so the rhythm is not mechanical. */
const REST_CHANCE = 0.6;
/** The most common words that hold a gram; past these, texts stop reading like English. */
const POOL = 120;
/** Flattens the preference for common words, so the first few do not crowd out the rest. */
const COMMON_BIAS = 10;
/** Adapt fills in with words from this far down the chosen list. */
const COMMON_WORDS = 1000;

/** A drill block: the gram on its own, then words that hold it. */
const BARE = 2;
const HELD = 3;

const NUMBER_SHARE = 0.1;
const OPERATOR_SHARE = 0.12;

/** The text for the current settings. In adapt mode the model picks the targets. */
export function createText(
  settings: Settings,
  library: Library,
  model: WeaknessModel,
  random: Random,
): TestText {
  if (settings.mode === "quote") {
    const quote = pickQuote(library.quotes, settings.quoteLength, random);
    if (quote) {
      const words = quote.text.trim().split(/\s+/);
      return { words, limit: { kind: "text" }, targets: [], source: quote.source };
    }
  }

  const adapt = settings.mode === "adapt";
  const targets = adapt ? chooseTargets(model, library.vocabulary) : [];
  const picker = createPicker(random);
  const symbols = createSymbols(settings, random);
  const words = adapt ? library.words.slice(0, COMMON_WORDS) : library.words;
  const plain = () => picker.any(words);
  const stream =
    targets.length > 0
      ? adaptStream(targets, library, picker, plain, symbols, random)
      : plainStream(plain, symbols);
  const write = createWriter(settings, stream, plain, random);

  if (settings.mode === "time") {
    const more = () => Array.from({ length: BATCH }, () => write(Number.POSITIVE_INFINITY));
    return {
      words: more(),
      limit: { kind: "clock", ms: ms(settings.seconds * 1000) },
      targets: [],
      more,
    };
  }
  const { count } = settings;
  return {
    words: Array.from({ length: count }, (_, i) => write(count - 1 - i)),
    limit: { kind: "text" },
    targets: targets.map((t) => t.gram),
  };
}

/**
 * A text that trains exactly the given grams: each on its own, then inside real words.
 * Every gram gets at least one block of five, so many grams make it longer than `count`.
 */
export function createDrill(
  grams: readonly Gram[],
  library: Library,
  count: number,
  random: Random,
): TestText {
  const targets = [...new Set(grams.map(gram))];
  const picker = createPicker(random);
  const cycle = targets.map((target) => ({ target, pool: holders(target, library, () => 1) }));
  const rounds = Math.ceil(count / (BARE + HELD) / Math.max(1, cycle.length));
  const blocks = Math.max(cycle.length, Math.ceil(count / (BARE + HELD)));
  const words = Array.from({ length: Math.max(1, rounds) }, () => cycle)
    .flat()
    .slice(0, blocks)
    .flatMap(({ target, pool }) => [
      ...Array.from({ length: BARE }, () => picker.use(target)),
      ...Array.from({ length: HELD }, () => picker.weighted(pool) ?? picker.use(target)),
    ]);
  return { words, limit: { kind: "text" }, targets };
}

// ── Choosing words ───────────────────────────────────────────────────────────

interface Candidate {
  readonly word: string;
  readonly weight: number;
}

interface Picker {
  /** Gives back the word itself, noted as used. */
  use(word: string): string;
  any(words: readonly string[]): string;
  /** Undefined when every candidate was used a moment ago. */
  weighted(pool: readonly Candidate[]): string | undefined;
}

/** Everything drawn from one picker shares its no-repeat window. */
function createPicker(random: Random): Picker {
  const recent: string[] = [];
  const use = (word: string) => {
    recent.push(word);
    if (recent.length > WINDOW) recent.shift();
    return word;
  };
  return {
    use,
    any(words) {
      const start = Math.floor(random() * words.length);
      // A list shorter than the window has to repeat sooner.
      for (let window = WINDOW; window > 0; window--) {
        const barred = recent.slice(-window);
        for (let i = 0; i < words.length; i++) {
          const word = words[(start + i) % words.length];
          if (word !== undefined && !barred.includes(word)) return use(word);
        }
      }
      return use(words[0] ?? "");
    },
    weighted(pool) {
      const fresh = pool.filter((c) => !recent.includes(c.word));
      let left = random() * fresh.reduce((sum, c) => sum + c.weight, 0);
      for (const { word, weight } of fresh) {
        left -= weight;
        if (left < 0) return use(word);
      }
      return undefined;
    },
  };
}

const holds = (word: string, target: string) => word.toLowerCase().includes(target);

/** Words that hold a gram, from the chosen list first, weighted towards the common ones. */
function holders(
  target: Gram,
  library: Library,
  worth: (word: string) => number,
): readonly Candidate[] {
  const found = new Set<string>();
  for (const list of new Set([library.words, library.vocabulary])) {
    for (const word of list) {
      if (found.size === POOL) break;
      if (word.length > 1 && word !== target && holds(word, target)) found.add(word);
    }
  }
  return [...found].map((word, i) => ({ word, weight: worth(word) / (i + COMMON_BIAS) }));
}

function pickQuote(
  quotes: readonly Quote[],
  length: Settings["quoteLength"],
  random: Random,
): Quote | undefined {
  const fits = quotes.filter(({ text }) => {
    const size = text.length < 120 ? "short" : text.length <= 300 ? "medium" : "long";
    return size === length;
  });
  const from = fits.length > 0 ? fits : quotes;
  return from[Math.floor(random() * from.length)];
}

// ── Adapt ────────────────────────────────────────────────────────────────────

/** Up to six weak grams that real words hold and that do not stand for the same weakness. */
function chooseTargets(model: WeaknessModel, vocabulary: readonly string[]): readonly WeakSpot[] {
  const ranked = rank(model);
  let letters = 0;
  for (const spot of ranked) if (spot.gram.length === 1) letters += spot.stat.seen;
  if (letters < ENOUGH_LETTERS) return [];

  const lines = `${vocabulary.join("\n").toLowerCase()}\n`;
  let chosen: WeakSpot[] = [];
  let considered = 0;
  for (const spot of ranked) {
    if (spot.heat < MIN_TARGET_HEAT || considered === CANDIDATES) break;
    // Worst first, so a longer gram met after its part is no worse than the part alone.
    if (chosen.some((c) => spot.gram.includes(c.gram))) continue;
    if (!hasLines(lines, spot.gram, MIN_HOLDERS)) continue;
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
  return chosen.sort((a, b) => b.drag - a.drag).slice(0, MAX_TARGETS);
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

function hasLines(lines: string, part: string, atLeast: number): boolean {
  let from = 0;
  for (let i = 0; i < atLeast; i++) {
    const at = lines.indexOf(part, from);
    if (at === -1) return false;
    from = lines.indexOf("\n", at);
  }
  return true;
}

/** Bare tokens without end. "word" refuses a number or an operator. */
type Stream = (need: "any" | "word") => string;

function plainStream(plain: () => string, symbols: Symbols): Stream {
  return (need) => (need === "any" ? symbols(1) : undefined) ?? plain();
}

/**
 * Mostly words that hold a target. The target furthest behind its share of the heat goes next,
 * after each has had one turn.
 */
function adaptStream(
  spots: readonly WeakSpot[],
  library: Library,
  picker: Picker,
  plain: () => string,
  symbols: Symbols,
  random: Random,
): Stream {
  const heatIn = (word: string) =>
    spots.reduce((sum, s) => sum + (holds(word, s.gram) ? s.heat : 0), 0);
  const targets = spots.map((spot) => ({
    ...spot,
    pool: holders(spot.gram, library, heatIn),
    turns: 0,
  }));
  const heat = targets.reduce((sum, t) => sum + t.heat, 0);
  let given = 0;
  let trained = 0;

  const next = () => {
    const turns = targets.reduce((sum, t) => sum + t.turns, 0);
    const behind = (t: (typeof targets)[number]) =>
      t.turns === 0 ? Number.POSITIVE_INFINITY : (t.heat / heat) * turns - t.turns;
    return targets.reduce((a, b) => (behind(b) > behind(a) ? b : a));
  };

  return (need) => {
    const rest = trained / (given + 1) >= TARGET_SHARE && random() < REST_CHANCE;
    // Symbols fit only in the rests, so they take a larger share of those.
    const token = rest
      ? ((need === "any" ? symbols(1 / (1 - TARGET_SHARE)) : undefined) ?? plain())
      : (picker.weighted(next().pool) ?? plain());
    const held = targets.filter((t) => holds(token, t.gram));
    for (const t of held) t.turns++;
    given++;
    if (held.length > 0) trained++;
    return token;
  };
}

// ── Numbers and punctuation ──────────────────────────────────────────────────

interface Code {
  readonly operators: readonly string[];
  /** What closes a statement. */
  readonly end: string;
  readonly wraps: readonly ((name: string) => string)[];
}

const WRAPS: Code["wraps"] = [
  (w) => `${w}()`,
  (w) => `${w}()`,
  (w) => `(${w})`,
  (w) => `[${w}]`,
  (w) => `{${w}}`,
  (w) => `"${w}"`,
  (w) => `${w}[i]`,
];

const CODE: Partial<Record<WordListId, Code>> = {
  javascript: {
    operators: ["=", "=", "=>", "===", "!==", "&&", "||", "??", "+", "-", "+=", "<", ">="],
    end: ";",
    wraps: [...WRAPS, (w) => `!${w}`, (w) => `...${w}`],
  },
  python: {
    operators: ["=", "=", "==", "!=", "->", "+", "-", "+=", "**", "//", "<", ">=", ":="],
    end: ":",
    wraps: [...WRAPS, (w) => `*${w}`, (w) => `'${w}'`],
  },
  rust: {
    operators: ["=", "=", "=>", "->", "==", "!=", "&&", "||", "+", "-", "+=", "<", ".."],
    end: ";",
    wraps: [...WRAPS, (w) => `&${w}`, (w) => `<${w}>`, (w) => `${w}!()`],
  },
};

/** Now and then a number or an operator in place of a word, never two in a row. */
type Symbols = (boost: number) => string | undefined;

function createSymbols(settings: Settings, random: Random): Symbols {
  const operators = settings.punctuation ? CODE[settings.words]?.operators : undefined;
  const numbers = settings.numbers ? NUMBER_SHARE : 0;
  let justGave = false;
  return (boost) => {
    const roll = random() / boost;
    const symbol = justGave
      ? undefined
      : roll < numbers
        ? number(random)
        : operators && roll < numbers + OPERATOR_SHARE
          ? oneOf(operators, random)
          : undefined;
    justGave = symbol !== undefined;
    return symbol;
  };
}

/** One to four digits, without a leading zero. */
function number(random: Random): string {
  const digits = oneOf([1, 2, 2, 3, 4], random);
  const low = digits === 1 ? 0 : 10 ** (digits - 1);
  return String(between(low, 10 ** digits - 1, random));
}

/** Gives the next finished token. `left` is how many follow it: the last one closes its sentence. */
type Writer = (left: number) => string;

function createWriter(
  settings: Settings,
  stream: Stream,
  plain: () => string,
  random: Random,
): Writer {
  if (!settings.punctuation) return () => stream("any");
  const code = CODE[settings.words];
  return code ? codeWriter(code, stream, random) : proseWriter(stream, plain, random);
}

/** Counts through sentences of random length, leaving no stump at the end of the text. */
function createSentences(shortest: number, longest: number, random: Random) {
  let size = 0;
  let at = 0;
  return (left: number) => {
    if (at === size) {
      at = 0;
      size = between(shortest, longest, random);
      if (left + 1 - size < shortest) size = left + 1;
    }
    at++;
    return { first: at === 1, at, after: size - at };
  };
}

function proseWriter(stream: Stream, plain: () => string, random: Random): Writer {
  const sentence = createSentences(4, 11, random);
  let quoted = 0;
  let lastMark = 0;
  return (left) => {
    const { first, at, after } = sentence(left);
    if (first) lastMark = 0;
    let word = stream(first ? "word" : "any");
    const isWord = /^[a-z]/i.test(word);
    if (isWord && word.length > 2 && random() < 0.04) word += `-${plain()}`;
    if (first || word === "i") word = word.charAt(0).toUpperCase() + word.slice(1);

    if (quoted === 0 && isWord && after > 0 && random() < 0.04) {
      quoted = between(1, Math.min(4, after + 1), random);
      word = `"${word}`;
    }
    let mark = "";
    if (after === 0) mark = oneOf([".", ".", ".", ".", ".", ".", ".", "?", "?", "!"], random);
    else if (quoted <= 1 && at - lastMark > 1 && after > 1) {
      const roll = random();
      mark = roll < 0.13 ? "," : roll < 0.16 ? ";" : "";
    }
    if (mark) lastMark = at;
    if (quoted === 0) return word + mark;
    quoted--;
    if (quoted > 0) return word + mark;
    return mark === ";" ? `${word}";` : `${word}${mark}"`;
  };
}

function codeWriter(code: Code, stream: Stream, random: Random): Writer {
  const statement = createSentences(3, 7, random);
  return (left) => {
    const { first, after } = statement(left);
    let token = stream(first || after === 0 ? "word" : "any");
    if (/^[a-z_]\w*$/i.test(token) && random() < 0.35) token = oneOf(code.wraps, random)(token);
    if (!/[\w)\]}"'>]$/.test(token) || /^\W+$/.test(token)) return token;
    if (after === 0) return token + code.end;
    return random() < 0.08 ? `${token},` : token;
  };
}

function oneOf<T>(items: readonly [T, ...T[]] | readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)] as T;
}

const between = (low: number, high: number, random: Random) =>
  low + Math.floor(random() * (high - low + 1));
