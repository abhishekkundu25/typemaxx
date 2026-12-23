import { expect, test } from "vitest";
import { SCHEMA } from "../settings/schema.ts";
import {
  FIRST_ROUND,
  nextGoal,
  nextRound,
  outcome,
  type Round,
  recentSpeed,
  usualStarts,
} from "./push.ts";
import { createSession } from "./session.ts";
import { ms, type RunRecord } from "./types.ts";

const run = (label: string, wpm: number, push?: RunRecord["push"]): RunRecord => ({
  when: 0,
  label,
  wpm,
  raw: wpm,
  accuracy: 1,
  consistency: 1,
  duration: ms(30000),
  ...(push && { push }),
});
const ordinary = (...speeds: number[]) => speeds.map((wpm) => run("words 25, english", wpm));
const push = (goal: number, reached: boolean) => run("push 25, english", goal, { goal, reached });

// ── Rounds ───────────────────────────────────────────────────────────────────

/** The rounds that follow the first one, given how each run went. */
const play = (mode: "adapt" | "push", ...went: (boolean | undefined)[]): string[] => {
  let round = FIRST_ROUND;
  return went.map((reached) => {
    round = nextRound(mode, round, reached);
    return round.turn === "focus" ? `focus ${round.attempt}` : round.turn;
  });
};

test("adapt takes turns, whatever the speed was", () => {
  expect(play("adapt", undefined, undefined, undefined)).toEqual([
    "ordinary",
    "focus 1",
    "ordinary",
  ]);
  expect(play("adapt", false, false)).toEqual(["ordinary", "focus 1"]);
});

test("a push that was reached is followed by an easy run, then by a new push", () => {
  expect(play("push", true, undefined)).toEqual(["ordinary", "focus 1"]);
});

test("a missed push brings the same words, three tries in all, and tries start over after", () => {
  expect(play("push", false, false, false, undefined, false)).toEqual([
    "focus 2",
    "focus 3",
    "ordinary",
    "focus 1",
    "focus 2",
  ]);
});

test("a push reached on a later try ends the tries", () => {
  expect(play("push", false, true)).toEqual(["focus 2", "ordinary"]);
  expect(play("push", false, false, true)).toEqual(["focus 2", "focus 3", "ordinary"]);
});

test("a first run without a marker finds the speed, and the push follows at once", () => {
  expect(play("push", undefined)).toEqual(["focus 1"]);
});

test("every other mode stays on focus, also after leaving a round half way", () => {
  const rounds: Round[] = [FIRST_ROUND, { turn: "focus", attempt: 2 }, { turn: "ordinary" }];
  for (const mode of SCHEMA.mode.options) {
    if (mode === "adapt" || mode === "push") continue;
    for (const round of rounds) expect(nextRound(mode, round, false), mode).toEqual(FIRST_ROUND);
  }
});

// ── Goals ────────────────────────────────────────────────────────────────────

test("without ordinary runs there is no recent speed and no goal", () => {
  for (const history of [[], [run("adapt 25, english", 60), run("drill", 40), push(70, true)]]) {
    expect(recentSpeed(history)).toBeUndefined();
    expect(nextGoal(history)).toBeUndefined();
  }
});

test("recent speed is the median of the last five ordinary runs, or of the few there are", () => {
  expect(recentSpeed(ordinary(61))).toBe(61);
  expect(recentSpeed(ordinary(60, 64))).toBe(62);
  expect(recentSpeed(ordinary(10, 10, 10, 70, 60, 64, 62, 66))).toBe(64);
});

test("one lucky run does not move the goal", () => {
  expect(nextGoal(ordinary(60, 61, 140, 60, 59))).toBe(62);
});

test("time, words and quote runs count; adapt, drill, push and custom runs do not", () => {
  const history = [
    run("time 30, english 1k", 60),
    run("words 25, english", 62),
    run("quote medium", 64),
    run("adapt 25, english", 20),
    run("drill", 20),
    run("custom 25", 20),
    push(20, false),
  ];
  expect(recentSpeed(history)).toBe(62);
});

test("the goal is 2 wpm over recent speed, in whole wpm", () => {
  expect(nextGoal(ordinary(60))).toBe(62);
  expect(nextGoal(ordinary(60.5))).toBe(63);
});

test("a reached goal is raised by 2, and a missed one is dropped", () => {
  expect(nextGoal([...ordinary(60), push(64, true)])).toBe(66);
  expect(nextGoal([...ordinary(60), push(64, false)])).toBe(62);
  expect(nextGoal([...ordinary(60), push(64, true), push(66, false)])).toBe(62);
  expect(nextGoal([push(64, true), ...ordinary(60, 60)])).toBe(66);
});

test("recent speed leads again once it has passed the reached goal", () => {
  expect(nextGoal([push(64, true), ...ordinary(70)])).toBe(72);
});

test("the cap of 15% over recent speed beats a reached goal", () => {
  expect(nextGoal([...ordinary(60), push(68, true)])).toBe(69);
  expect(nextGoal([...ordinary(60), push(90, true)])).toBe(69);
  expect(nextGoal([...ordinary(100), push(114, true)])).toBe(115);
});

test("the cap beats the step for a slow typist", () => {
  expect(nextGoal(ordinary(10))).toBe(11);
});

test("one wpm over recent speed beats the cap", () => {
  expect(nextGoal(ordinary(5))).toBe(6);
  expect(nextGoal(ordinary(6.6))).toBe(8);
});

// ── Reached ──────────────────────────────────────────────────────────────────

/** 10 letters and one separator: the marker takes 2,200 ms at 60 wpm. */
const WORDS = ["bring", "whole"];
const MARKER_MS = 2200;

function typed(text: string, duration: number) {
  const session = createSession(WORDS);
  for (const [i, char] of [...text].entries()) {
    session.type(char, 5000 + (duration * i) / (text.length - 1));
  }
  expect(session.phase).toBe("done");
  return session;
}

test("reached means finished no later than the marker", () => {
  const at = (duration: number) => outcome(typed("bring whole", duration), 60);
  expect(at(MARKER_MS - 1)).toEqual({ goal: 60, reached: true });
  expect(at(MARKER_MS)).toEqual({ goal: 60, reached: true });
  expect(at(MARKER_MS + 1)).toEqual({ goal: 60, reached: false });
});

test("a fast run needs four letters in five right", () => {
  expect(outcome(typed("brxxg whole", 1000), 60).reached).toBe(true);
  expect(outcome(typed("brxxx whole", 1000), 60).reached).toBe(false);
});

test("letters left out are not right", () => {
  expect(outcome(typed("br whole", 1000), 60).reached).toBe(false);
});

test("what a word usually takes to start comes from the last ten ordinary runs", () => {
  const record = (label: string, starts?: number): RunRecord => ({
    when: 1,
    label,
    wpm: 60,
    raw: 60,
    accuracy: 1,
    consistency: 1,
    duration: ms(1000),
    ...(starts !== undefined && { starts }),
  });
  const words = (...starts: number[]) => starts.map((n) => record("words 25, english", n));
  expect(usualStarts(words(1.5, 1.7))).toBeUndefined();
  const others = [record("ahead medium, 3 hidden", 9), record("push 25", 9), record("words 10")];
  expect(usualStarts([...words(1.5, 1.7, 1.6), ...others])).toBe(1.6);
  expect(usualStarts(words(9, 9, 9, ...Array(10).fill(1.4)))).toBe(1.4);
});
