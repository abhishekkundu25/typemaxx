import { expect, test } from "vitest";
import { takeOf } from "./creamy.ts";

const first = () => 0;

const letters = [..."abcdefghijklmnopqrstuvwxyz"];

test("every letter has a recording of its own, and moves between it and its like", () => {
  expect(new Set(letters.map((c) => takeOf(c, first))).size).toBe(26);
  expect(takeOf("A", first)).toBe(takeOf("a", first));
  for (const c of letters) {
    const heard = Array.from({ length: 60 }, (_, i) => takeOf(c, () => i / 60));
    expect(new Set(heard).size).toBe(5);
    // Its own one leads, so a letter still sounds like itself.
    expect(heard.filter((t) => t === takeOf(c, first)).length).toBe(20);
  }
});

test("the same recording is never heard twice in a row", () => {
  for (const key of [...letters, " ", "Backspace"]) {
    const last = takeOf(key, first);
    for (let i = 0; i < 20; i++) expect(takeOf(key, () => i / 20, last)).not.toBe(last);
  }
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
