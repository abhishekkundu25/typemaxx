import { expect, test } from "vitest";
import { takeOf } from "./creamy.ts";

const first = () => 0;

test("every letter has a sound of its own, and always the same one", () => {
  const letters = [..."abcdefghijklmnopqrstuvwxyz"];
  const takes = letters.map((c) => takeOf(c, first));
  expect(new Set(takes).size).toBe(26);
  expect(takeOf("a", () => 0.9)).toBe(takes[0]);
  expect(takeOf("A", first)).toBe(takes[0]);
});

test("space and backspace sound like themselves, and not always the same", () => {
  const space = takeOf(" ", first);
  expect(space).toBeDefined();
  expect(takeOf(" ", () => 0.99)).not.toBe(space);
  expect(takeOf("Backspace", first)).not.toBe(space);
  expect(takeOf("Backspace", () => 0.99)).toBeDefined();
});

test("anything that can be typed has a sound", () => {
  for (const key of ["7", ";", "é", "ß", "你"]) expect(takeOf(key, first)).toBeDefined();
});
