import { expect, test } from "vitest";
import { gram } from "./types.ts";
import { usage } from "./usage.ts";

const of = (g: string) => usage(gram(g));

test("everyday English: the letters, pairs and triples everybody knows come out on top", () => {
  expect(of("e")).toBeGreaterThan(80);
  expect(of("e")).toBeLessThan(120);
  expect(of("th")).toBeGreaterThan(20);
  expect(of("the")).toBeGreaterThan(of("ing"));
  expect(of("ing")).toBeGreaterThan(of("ion"));
  expect(of("ion")).toBeGreaterThan(of("mpl"));
});

test("the letters and the space after each word make up the 1,000 characters", () => {
  const letters = [..."abcdefghijklmnopqrstuvwxyz"].reduce((sum, c) => sum + of(c), 0);
  // The rest is spaces: one for every four to five letters.
  expect(letters).toBeGreaterThan(780);
  expect(letters).toBeLessThan(840);
});

test("a gram comes up no more often than its parts", () => {
  for (const triple of ["the", "ing", "ion", "ent", "qui", "ock"]) {
    // Rates are rounded to steps of 10%.
    expect(of(triple)).toBeLessThanOrEqual(of(triple.slice(0, 2)) * 1.1);
    expect(of(triple.slice(0, 2))).toBeLessThanOrEqual(of(triple.charAt(0)) * 1.1);
  }
});

test("what the table leaves out is rare, not never", () => {
  for (const g of ["zxq", "();", "7", "=>"]) {
    expect(of(g)).toBeGreaterThan(0);
    expect(of(g)).toBeLessThan(0.05);
  }
});
