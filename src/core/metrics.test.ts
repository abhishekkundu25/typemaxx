import { expect, test } from "vitest";
import { measure, speed } from "./metrics.ts";
import { createSession, type Session } from "./session.ts";

/** One key every `gap` ms. `<` erases a letter. */
function play(words: readonly string[], script: string, gap: number): Session {
  const s = createSession(words);
  [...script].forEach((key, i) => {
    if (key === "<") s.erase("char", i * gap);
    else s.type(key, i * gap);
  });
  return s;
}

test("five characters in a second are sixty words per minute", () => {
  expect(speed(5, 1000)).toBe(60);
  expect(speed(5, 0)).toBe(0);
});

test("a perfect run: every character counts, separators included", () => {
  // 11 characters, the last at 2000 ms: 11 / 5 words in 1/30 minute.
  const r = measure(play(["hello", "world"], "hello world", 200));
  expect(r.duration).toBe(2000);
  expect(r.wpm).toBeCloseTo(66);
  expect(r.raw).toBeCloseTo(66);
  expect(r.accuracy).toBe(1);
  expect(r.chars).toEqual({ correct: 10, incorrect: 0, extra: 0, missed: 0 });
  // Second one holds keys at 0..800, second two holds 1000..2000.
  expect(r.samples).toEqual([
    { at: 1000, wpm: 60, raw: 60, errors: 0 },
    { at: 2000, wpm: expect.closeTo(66), raw: 72, errors: 0 },
  ]);
  // Mean 66, deviation 6: cv 1/11.
  expect(r.consistency).toBeCloseTo(0.909, 3);
});

test("a corrected mistake costs accuracy and raw speed keeps it, net speed does not", () => {
  // t h x < e _ c a t: 8 characters struck, 1 wrong, 7 stand, over 800 ms.
  const r = measure(play(["the", "cat"], "thx<e cat", 100));
  expect(r.duration).toBe(800);
  expect(r.accuracy).toBeCloseTo(7 / 8);
  expect(r.wpm).toBeCloseTo(7 / 5 / (0.8 / 60));
  expect(r.raw).toBeCloseTo(8 / 5 / (0.8 / 60));
  expect(r.chars).toEqual({ correct: 6, incorrect: 0, extra: 0, missed: 0 });
});

test("starting a word is told against a letter inside one, clean steps only", () => {
  const words = Array.from({ length: 10 }, () => "abc");
  const timed = (into: number, spoil = false, pauses = false) => {
    const s = createSession(words);
    let at = 0;
    for (const [i, key] of [...words.join(" ")].entries()) {
      at += i > 0 && i % 4 === 0 ? into : 100;
      if (spoil && i % 8 === 5) {
        s.type("x", at);
        at += 700;
        s.erase("char", at);
        at += 700;
      }
      if (pauses && i > 0 && i % 4 === 0) {
        s.pause(at - into + 10);
        at += 5000;
      }
      s.type(key, at);
    }
    return measure(s).starts;
  };
  expect(timed(150)).toBe(1.5);
  expect(timed(150, true)).toBe(1.5);
  // Every word began after a pause, so none of them says how fast.
  expect(timed(150, false, true)).toBeUndefined();
  // Lost in thought is not a slow start, and a few words say nothing.
  expect(timed(1600)).toBeUndefined();
  expect(measure(play(["abc", "abc"], "abc abc", 100)).starts).toBeUndefined();
});

test("a word with skipped letters gives nothing to net speed, nor does its separator", () => {
  // pl_ skips four letters; "it" is right. 2 net characters, 5 struck, 1 wrong (the space).
  const r = measure(play(["planet", "it"], "pl it", 250));
  expect(r.duration).toBe(1000);
  expect(r.wpm).toBeCloseTo(24);
  expect(r.raw).toBeCloseTo(60);
  expect(r.accuracy).toBeCloseTo(0.8);
  expect(r.chars).toEqual({ correct: 4, incorrect: 0, extra: 0, missed: 4 });
  expect(r.lost).toBe(1);
});

test("a word is lost when a mistake is left in it, not when it is corrected or cut short", () => {
  const lost = (words: string[], keys: string) => measure(play(words, keys, 50)).lost;
  expect(lost(["at", "it", "on"], "at it on")).toBe(0);
  expect(lost(["at", "it", "on"], "ax itt on")).toBe(2);
  expect(lost(["at", "on"], "at xn")).toBe(1);
  const cut = play(["at", "planet"], "at pla", 100);
  cut.finish(3000);
  expect(measure(cut).lost).toBe(0);
});

test("the word the clock cuts off counts up to its first mistake", () => {
  const s = play(["at", "planet"], "at plxn", 100);
  s.finish(3000);
  const r = measure(s);
  expect(r.wpm).toBeCloseTo(speed(5, 3000));
  expect(r.samples.map((x) => x.at)).toEqual([1000, 2000, 3000]);
  expect(r.samples.map((x) => x.errors)).toEqual([1, 0, 0]);
  expect(r.samples.map((x) => x.raw)).toEqual([84, 0, 0]);
});

test("a sample shows the net speed as it was then, before a later correction", () => {
  // "ax " stands wrong at one second; it is fixed in the second one.
  const s = createSession(["at", "it"]);
  s.type("a", 0);
  s.type("x", 100);
  s.type(" ", 200);
  s.erase("char", 1100);
  s.erase("char", 1200);
  s.type("t", 1300);
  s.type(" ", 1400);
  s.type("i", 1500);
  s.type("t", 2000);
  const r = measure(s);
  expect(r.samples.map((x) => x.wpm)).toEqual([0, 30]);
  expect(r.wpm).toBe(30);
});

test("under one second there is one sample over the real duration", () => {
  const r = measure(play(["the"], "the", 100));
  expect(r.duration).toBe(200);
  expect(r.wpm).toBeCloseTo(180);
  expect(r.samples).toEqual([
    { at: 200, wpm: expect.closeTo(180), raw: expect.closeTo(180), errors: 0 },
  ]);
  expect(r.consistency).toBe(1);
});

test("a short tail joins the last whole second", () => {
  const r = measure(play(["abcdefg"], "abcdefg", 200));
  expect(r.duration).toBe(1200);
  expect(r.samples.map((x) => x.at)).toEqual([1200]);
});

test("an even pace is steadier than a broken one", () => {
  const even = play(["abcdefghijklmnopqrstu"], "abcdefghijklmnopqrst", 200);
  even.finish(4000);
  expect(measure(even).consistency).toBe(1);
  const broken = play(["abcdefghijklmnopqrstu"], "abcdefghij", 100);
  broken.finish(4000);
  expect(measure(broken).consistency).toBeLessThan(0.1);
});

test("empty and single-key runs give zeros, never NaN", () => {
  const empty = createSession(["the"]);
  empty.finish(1000);
  expect(measure(empty)).toEqual({
    wpm: 0,
    raw: 0,
    accuracy: 0,
    consistency: 0,
    duration: 0,
    chars: { correct: 0, incorrect: 0, extra: 0, missed: 0 },
    lost: 0,
    samples: [],
  });
  const single = measure(play(["a"], "a", 100));
  expect(single).toMatchObject({ wpm: 0, raw: 0, accuracy: 1, duration: 0, samples: [] });
});
