import { expect, test } from "vitest";
import { placeAt } from "./marker.ts";

const words = ["the", "cat", "sat"];

test("a separator takes as long as a letter", () => {
  expect(placeAt(words, 0)).toEqual({ word: 0, pos: 0, share: 0 });
  expect(placeAt(words, 2.25)).toEqual({ word: 0, pos: 2, share: 0.25 });
  expect(placeAt(words, 3.5)).toEqual({ word: 0, pos: 3, share: 0.5 });
  expect(placeAt(words, 4)).toEqual({ word: 1, pos: 0, share: 0 });
  expect(placeAt(words, 10.5)).toEqual({ word: 2, pos: 2, share: 0.5 });
});

test("it ends behind the last letter and stays there", () => {
  const end = { word: 2, pos: 3, share: 0 };
  expect(placeAt(words, 11)).toEqual(end);
  expect(placeAt(words, 5000)).toEqual(end);
  // A clock text can grow after that.
  expect(placeAt([...words, "on"], 12)).toEqual({ word: 3, pos: 0, share: 0 });
});

test("a text without words has one place", () => {
  expect(placeAt([], 7)).toEqual({ word: 0, pos: 0, share: 0 });
});
