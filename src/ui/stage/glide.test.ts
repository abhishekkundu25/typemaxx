import { expect, test } from "vitest";
import { CARET, follow, type Motion, SCROLL } from "./glide.ts";

const FRAME = 1000 / 120;

/** Types letters one unit wide at an even pace, and returns speed and lag once under way. */
function typing(gap: number) {
  let motion: Motion = { at: 0, speed: 0 };
  const speeds: number[] = [];
  const lags: number[] = [];
  let target = 0;
  for (let t = 0; t < gap * 40; t += FRAME) {
    target = Math.floor(t / gap) + 1;
    const next = follow(motion, target, FRAME, CARET);
    if (t > gap * 10) {
      speeds.push(((next.at - motion.at) / FRAME) * gap);
      lags.push(target - next.at);
    }
    motion = next;
  }
  return { slowest: Math.min(...speeds), fastest: Math.max(...speeds), lag: Math.max(...lags) };
}

test("at 100 words a minute the caret never stops between letters, and never lurches", () => {
  const { slowest, fastest } = typing(120);
  expect(slowest).toBeGreaterThan(0.2);
  expect(fastest).toBeLessThan(2);
});

test("in a burst at 200 words a minute the caret stays within two letters", () => {
  expect(typing(60).lag).toBeLessThan(2);
});

test("it arrives without passing the letter, soon after the last key", () => {
  let motion: Motion = { at: 0, speed: 0 };
  for (let t = 0; t < 170; t += FRAME) {
    motion = follow(motion, 1, FRAME, CARET);
    expect(motion.at).toBeLessThanOrEqual(1);
  }
  expect(motion.at).toBeGreaterThan(0.97);
});

test("the frame rate does not change the movement", () => {
  const start: Motion = { at: 3, speed: 0.01 };
  let split = start;
  for (let i = 0; i < 12; i++) split = follow(split, 9, 5, SCROLL);
  const whole = follow(start, 9, 60, SCROLL);
  expect(split.at).toBeCloseTo(whole.at, 9);
  expect(split.speed).toBeCloseTo(whole.speed, 9);
  // A tab that slept wakes up with everything in its place.
  expect(follow(start, 9, 60_000, SCROLL)).toEqual({ at: 9, speed: 0 });
});
