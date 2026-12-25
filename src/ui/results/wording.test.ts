import { expect, test } from "vitest";
import { gram, ms, type RunRecord, type WeakSpot } from "../../core/types.ts";
import {
  afterPushWords,
  aheadWords,
  chartWords,
  gapWords,
  markerWords,
  movement,
  movementWords,
  peekWords,
  percent,
  standing,
  standingWords,
  startsWords,
  targetsWords,
} from "./wording.ts";

const run = (wpm: number): RunRecord => ({
  when: 0,
  label: "time 30, english",
  wpm,
  raw: wpm,
  accuracy: 1,
  consistency: 1,
  duration: ms(30000),
});

const spot = (g: string, pace: number, missRate: number, seen = 20, drag = 50): WeakSpot => ({
  gram: gram(g),
  heat: 0.5,
  drag: ms(drag),
  cost: ms(drag),
  stat: { seen, missRate, pace: ms(pace) },
});

const say = (wpm: number, ...earlier: number[]) => standingWords(standing(wpm, earlier.map(run)));

test("a personal best is said in words, with the margin over the old one", () => {
  expect(say(82.34, 70, 78.1, 64)).toBe("Your best yet, by 4.2 wpm.");
});

test("a run short of the best says by how much", () => {
  expect(say(72, 80.6)).toBe("8.6 wpm short of your best, 80.6.");
});

test("a difference too small to show is a tie", () => {
  expect(say(78.12, 78.1)).toBe("Level with your best, 78.1 wpm.");
});

test("a first run has nothing to beat, and an empty one nothing to measure", () => {
  expect(say(48)).toBe("Your first run of this kind. This is the one to beat.");
  expect(say(0)).toBe("Nothing to measure in this one.");
  expect(say(0, 80)).toBe("Nothing to measure in this one.");
});

test("a push is told by the speed against the goal, and a miss by what it was", () => {
  const push = (reached: boolean, wpm: number, lead: number, lost: number) =>
    markerWords({ goal: 82, reached }, { wpm, lead: ms(lead), lost });
  expect(push(true, 83.2, 120, 0)).toBe("Goal reached: 83 wpm, goal 82.");
  expect(push(true, 98, 5600, 5)).toBe("Goal reached: 98 wpm, goal 82.");
  expect(push(false, 78, 3620, 6)).toBe(
    "Goal missed: 78 wpm, goal 82. You beat the marker, but mistakes cost you 6 words.",
  );
  expect(push(false, 80, 200, 1)).toBe(
    "Goal missed: 80 wpm, goal 82. You beat the marker, but mistakes cost you 1 word.",
  );
  expect(push(false, 77, -1430, 0)).toBe(
    "Goal missed: 77 wpm, goal 82. You finished 1.4 s behind the marker.",
  );
  expect(push(false, 81, -20, 2)).toBe(
    "Goal missed: 81 wpm, goal 82. You finished under 0.1 s behind the marker.",
  );
});

test("after a push the next step depends on how it went", () => {
  expect(afterPushWords({ kind: "again", attempt: 3 }, false)).toBe(
    "The same words come again, try 3 of 3.",
  );
  expect(afterPushWords({ kind: "easy" }, true)).toBe("An easy run comes next, with no marker.");
  expect(afterPushWords({ kind: "easy" }, false)).toBe(
    "Three tries are enough for these words. An easy run comes next, then a push on new ones.",
  );
  expect(afterPushWords({ kind: "fresh" }, true)).toBeUndefined();
});

test("hidden letters: how it went, what came back, and what a word takes to start", () => {
  expect(aheadWords(0.97, { hidden: 3, peeked: 0 })).toBe("3 letters hidden, and you kept up.");
  expect(aheadWords(0.9, { hidden: 1, peeked: 0 })).toBe(
    "1 letter hidden, and you mostly kept up.",
  );
  expect(aheadWords(0.7, { hidden: 3, peeked: 0 })).toBe(
    "3 letters hidden, and too much of it got lost.",
  );
  expect(peekWords(0, 25)).toBe("No word had to come back.");
  expect(peekWords(0.08, 25)).toBe("2 of 25 words came back after a miss or a wait.");
  expect(startsWords(1.52, undefined)).toBe("1.5× a letter");
  expect(startsWords(1.52, 1.7)).toBe("1.5× a letter, usually 1.7×");
});

test("100% is only for a perfect run", () => {
  expect(percent(1)).toBe("100%");
  expect(percent(0.9999)).toBe("99.9%");
  expect(percent(0.9558)).toBe("95.5%");
});

test("a faster gram shows the milliseconds it gained", () => {
  const m = movement(spot("br", 212, 0.1), spot("br", 198, 0.1, 26));
  expect(movementWords(m)).toEqual({ change: "14 ms faster", range: "212 to 198 ms" });
});

test("a slower gram says so", () => {
  const m = movement(spot("br", 198, 0.1), spot("br", 212, 0.1, 26));
  expect(movementWords(m).change).toBe("14 ms slower");
});

test("when misses moved more than pace, misses are the news", () => {
  const m = movement(spot("mb", 200, 0.14), spot("mb", 201, 0.09, 26));
  expect(movementWords(m)).toEqual({ change: "fewer misses", range: "missed 14% to 9%" });
});

test("a trade of speed for accuracy is told as one", () => {
  const cleaner = movement(spot("exp", 200, 0.18), spot("exp", 208, 0.12, 26));
  expect(movementWords(cleaner).change).toBe("fewer misses, slower");
  const hasty = movement(spot("exp", 240, 0.1), spot("exp", 200, 0.12, 26));
  expect(movementWords(hasty).change).toBe("40 ms faster, more misses");
});

test("grams that were not typed, are new, or did not move are not dressed up as progress", () => {
  const s = spot("qu", 200, 0.1);
  expect(movementWords(movement(s, s)).change).toBe("not in this run");
  expect(movementWords(movement(undefined, s)).change).toBe("new on the list");
  expect(movementWords(movement(s, spot("qu", 201, 0.1, 26))).change).toBe("no change");
  expect(movementWords(movement(undefined, undefined)).change).toBe("still learning");
});

test("the verdict on targets is honest and says what to do", () => {
  const target = (g: string, pace: number) => ({
    gram: gram(g),
    movement: movement(spot(g, 200, 0.1), spot(g, pace, 0.1, 26)),
  });
  expect(targetsWords([target("br", 180), target("mb", 190)])).toBe("Both got easier.");
  expect(targetsWords([target("br", 180), target("mb", 220), target("wh", 200)])).toBe(
    "1 of 3 got easier. mb got harder. Take it slower next time and aim for no misses.",
  );
  expect(targetsWords([target("br", 215), target("mb", 220)])).toBe(
    "None got easier this time. Take them slower next time and aim for no misses.",
  );
  expect(targetsWords([target("br", 200)])).toBe("No real change yet. These need a few more runs.");
  expect(targetsWords([target("br", 180)])).toBe("br got easier.");
});

test("gaps read against the typist's typical", () => {
  expect(gapWords(ms(84.4))).toBe("84 ms over typical");
  expect(gapWords(ms(-12))).toBe("12 ms under typical");
  expect(gapWords(ms(0.2))).toBe("same as typical");
});

test("the chart has a text equivalent", () => {
  const words = chartWords([
    { at: ms(1000), wpm: 60, raw: 64, errors: 0 },
    { at: ms(2000), wpm: 52, raw: 48, errors: 2 },
    { at: ms(2600), wpm: 58, raw: 80, errors: 0 },
  ]);
  expect(words).toBe(
    "Net speed went from 60 to 58 wpm over 2.6 s. Raw speed was lowest at 2 s, 48, and highest at 2.6 s, 80. 2 mistakes, at 2 s.",
  );
});
