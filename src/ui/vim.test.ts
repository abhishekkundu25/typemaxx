import { expect, test } from "vitest";
import { standsFor } from "./vim.ts";

const press = (key: string, held: Partial<KeyboardEvent> = {}) =>
  standsFor({ key, ctrlKey: false, metaKey: false, altKey: false, ...held } as KeyboardEvent);

test("letters stand for arrows, q for Escape, and capitals and other letters for nothing", () => {
  expect([..."hjklq"].map((key) => press(key))).toEqual([
    "ArrowLeft",
    "ArrowDown",
    "ArrowUp",
    "ArrowRight",
    "Escape",
  ]);
  expect([..."HJKLxQ/"].map((key) => press(key)).filter(Boolean)).toEqual([]);
});

test("gg is the start and G the end, and any key in between breaks a gg", () => {
  expect([..."gg"].map((key) => press(key))).toEqual([undefined, "Home"]);
  expect([..."ggg"].map((key) => press(key))).toEqual([undefined, "Home", undefined]);
  press("Escape");
  expect([..."gxg"].map((key) => press(key))).toEqual([undefined, undefined, undefined]);
  expect([press("Shift"), press("G")]).toEqual([undefined, "End"]);
});

test("a key with ctrl, cmd or alt stays the browser's", () => {
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    expect(press("l", held)).toBeUndefined();
    press("g", held);
    expect(press("g")).toBeUndefined();
    press("x");
  }
});
