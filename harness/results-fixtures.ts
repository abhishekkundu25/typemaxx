import { measure } from "../src/core/metrics.ts";
import { outcome } from "../src/core/push.ts";
import { createSession } from "../src/core/session.ts";
import {
  type Gram,
  gram,
  ms,
  type RunRecord,
  type Sample,
  type TestResult,
  type TestText,
  type WeakSpot,
} from "../src/core/types.ts";
import { DEFAULTS, THEME_IDS } from "../src/settings/schema.ts";
import { applyAppearance } from "../src/ui/theme/theme.ts";

/** Repeatable noise in 0..1, so screenshots and tests see the same typist every time. */
export function noise(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const LETTERS = "bpvmzqxjwykcgufdlhnirsaote";
const PAIRS =
  "br mb wh mp ju ze xp ny um gr af ck pl ct ev ob uc ui gh bo wo ld cy fr rv rt pr su cr bl ly ch ow sc gu pe ft im tr em ni ur op ke un ec il mo us ho at nd le co ta st ed en on or er in he th".split(
    " ",
  );
const TRIPLES =
  "exp umb whi amp cry omp uct eve obv ght ize juc rve igh ble ock ply act wou tho wor gre pro cha sup ful ity ake ove str ure ect how out ous tin ial ant pre ter con ell wha ver hin est ill com res our all ith ear hat tio her ent ion for and ing the".split(
    " ",
  );

/** Typical pace, and what a slip costs, for a typist around 78 wpm. */
const TYPICAL = { 1: 148, 2: 151, 3: 304 } as const;
const MISS_COST = 420;
/** How often the most common gram of each length comes up in 1,000 characters. */
const OFTEN = { 1: 100, 2: 25, 3: 12 } as const;

/** A typist's ranking, worst first. `eased` is how far recent practice has brought the pace down. */
export function rankedSpots(eased = 0, seenMore = 0): readonly WeakSpot[] {
  const random = noise(7);
  const measured = ([1, 2, 3] as const).flatMap((length) => {
    const pool = length === 1 ? [...LETTERS] : length === 2 ? PAIRS : TRIPLES;
    const grams = [...new Set(pool)].filter((g) => g.length === length);
    return grams.map((g, i) => {
      const rarity = 1 - i / grams.length;
      const trouble = rarity ** 2.4;
      const slow = trouble * (length === 3 ? 150 : 96) + (random() - 0.5) * 14 - 6;
      const missRate = Math.max(0, trouble * 0.17 + (random() - 0.55) * 0.045);
      const start = TYPICAL[length] + slow + trouble * 34 + random() * 12 - 4;
      const pace = TYPICAL[length] + slow - eased * (4 + trouble * 14);
      const seen = Math.round(14 + (1 - rarity) * 260 + random() * 40) + seenMore;
      const drag = pace - TYPICAL[length] + missRate * MISS_COST;
      return {
        gram: gram(g),
        stat: {
          seen,
          missRate,
          pace: ms(pace),
          ...(random() > 0.12 ? { startPace: ms(start) } : {}),
        },
        drag: ms(drag),
        cost: ms(drag * OFTEN[length] * (0.03 + (1 - rarity) ** 2)),
      };
    });
  });
  const most = Math.max(...measured.map((s) => s.drag));
  return measured
    .map((s) => ({ ...s, heat: Math.min(1, Math.max(0, s.drag / most)) }))
    .sort((a, b) => b.drag - a.drag);
}

/** The same ranking after one run, with some grams changed by hand. */
export function after(
  before: readonly WeakSpot[],
  changes: Readonly<Record<string, { readonly pace?: number; readonly missRate?: number }>>,
): readonly WeakSpot[] {
  return before
    .map((s) => {
      const change = changes[s.gram];
      if (!change) return s;
      const pace = ms(s.stat.pace + (change.pace ?? 0));
      const missRate = Math.max(0, s.stat.missRate + (change.missRate ?? 0));
      const drag = ms(s.drag + (change.pace ?? 0) + (change.missRate ?? 0) * MISS_COST);
      return {
        ...s,
        drag,
        heat: Math.min(1, Math.max(0, (s.heat * drag) / s.drag)),
        stat: { ...s.stat, pace, missRate, seen: s.stat.seen + 9 },
      };
    })
    .sort((a, b) => b.drag - a.drag);
}

/** One sample a second. `slips` maps a second to the mistakes made in it. */
export function samples(
  seconds: number,
  pace: number,
  slips: Readonly<Record<number, number>>,
): readonly Sample[] {
  const random = noise(seconds * 31 + Math.round(pace));
  let net = 0;
  return Array.from({ length: seconds }, (_, i) => {
    const second = i + 1;
    const errors = slips[second] ?? 0;
    const wave = Math.sin(second / 3.1) * 5 + (random() - 0.5) * 16;
    const raw = Math.max(24, pace + 6 + wave - errors * 13 - (slips[second - 1] ?? 0) * 8);
    net = (net * i + Math.max(0, raw - errors * 12)) / second;
    return { at: ms(second * 1000), wpm: net, raw, errors };
  });
}

export function result(
  points: readonly Sample[],
  rest: Partial<TestResult> & Pick<TestResult, "accuracy">,
): TestResult {
  const last = points.at(-1);
  const wpm = last?.wpm ?? 0;
  return {
    wpm,
    raw: points.length > 0 ? points.reduce((sum, s) => sum + s.raw, 0) / points.length : wpm,
    consistency: 0.81,
    duration: ms(last?.at ?? 0),
    chars: {
      correct: Math.round((wpm * 5 * (last?.at ?? 0)) / 60000),
      incorrect: 0,
      extra: 0,
      missed: 0,
    },
    lost: 0,
    samples: points,
    ...rest,
  };
}

export function record(r: TestResult, label: string, when = Date.UTC(2026, 11, 23, 9)): RunRecord {
  const { wpm, raw, accuracy, consistency, duration } = r;
  return { when, label, wpm, raw, accuracy, consistency, duration };
}

const LABELS = [
  "time 30, english 1k",
  "time 30, english 1k",
  "adapt 30, english 1k",
  "words 25, english",
];

/** Weeks of practice: a slow climb, bad evenings included. */
export function history(runs: number, from = 61, to = 78): readonly RunRecord[] {
  const random = noise(runs + 3);
  return Array.from({ length: runs }, (_, i) => {
    const wpm = from + (to - from) * (i / Math.max(1, runs - 1)) ** 0.7 + (random() - 0.55) * 11;
    return {
      when: Date.UTC(2026, 10, 14 + Math.floor(i / 2.4), 8 + (i % 3)),
      label: LABELS[i % LABELS.length] ?? "",
      wpm,
      raw: wpm + 5 + random() * 6,
      accuracy: 0.93 + random() * 0.06,
      consistency: 0.7 + random() * 0.16,
      duration: ms(30000),
    };
  });
}

export function text(targets: readonly Gram[] = [], source?: string): TestText {
  return {
    words: ["number", "which", "example", "bring", "people"],
    limit: { kind: "clock", ms: ms(30000) },
    targets,
    ...(source ? { source } : {}),
  };
}

const PUSH_WORDS =
  "bring the whole number of people who could play music after school before they began to work under one plan which seemed quite small for the group".split(
    " ",
  );

/**
 * A push run, really typed. `lead` is how long before the marker it ended, in ms, and `slips` how
 * many words were spoilt on the way.
 */
export function pushed(goal: number, lead: number, slips: number) {
  const session = createSession(PUSH_WORDS);
  const random = noise(goal);
  const keys = PUSH_WORDS.map((word, i) => (i < slips ? "x".repeat(word.length) : word)).join(" ");
  const waits = [...keys].map((_, i) => (i === 0 ? 0 : 0.6 + random()));
  const whole = waits.reduce((a, b) => a + b, 0);
  const duration = (keys.length * 12_000) / goal - lead;
  let waited = 0;
  for (const [i, char] of [...keys].entries()) {
    waited += waits[i] ?? 0;
    session.type(char, (duration * waited) / whole);
  }
  session.finish(duration);
  const measured = measure(session);
  return {
    result: measured,
    record: { ...record(measured, "push 25, english"), push: outcome(measured.wpm, goal) },
    text: { ...text(), words: PUSH_WORDS, limit: { kind: "text" }, pace: goal } satisfies TestText,
  };
}

/** Any theme of the app, to look at beside Quench. */
export function useTheme(name: string | null): void {
  const theme = THEME_IDS.find((id) => id === name);
  if (theme) applyAppearance({ ...DEFAULTS, theme });
}
