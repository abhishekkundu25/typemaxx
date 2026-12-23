import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { THEME_IDS } from "../../settings/schema.ts";
import { THEMES } from "./themes.ts";

function linear(hex: string): [number, number, number] {
  const channel = (at: number): number => {
    const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

function contrast(a: string, b: string): number {
  const luminance = (hex: string): number => {
    const [r, g, bl] = linear(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** 0.02 is a just noticeable difference. 0.1 reads as another colour in a single letter. */
function difference(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

test("there is a theme for every id", () => {
  expect(Object.keys(THEMES).sort()).toEqual([...THEME_IDS].sort());
});

describe.each(Object.entries(THEMES))("%s", (_id, theme) => {
  test("is readable on its own background", () => {
    expect(contrast(theme.text, theme.bg)).toBeGreaterThanOrEqual(7);
    for (const role of ["sub", "accent", "error", "hot"] as const) {
      expect(contrast(theme[role], theme.bg), role).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("tells error, hot and sub apart", () => {
    expect(difference(theme.error, theme.hot), "error and hot").toBeGreaterThanOrEqual(0.1);
    expect(difference(theme.error, theme.sub), "error and sub").toBeGreaterThanOrEqual(0.1);
    expect(difference(theme.hot, theme.sub), "hot and sub").toBeGreaterThanOrEqual(0.1);
  });

  test("is the scheme it says it is", () => {
    const darker = contrast(theme.bg, "#000000") < contrast(theme.bg, "#ffffff");
    expect(theme.scheme).toBe(darker ? "dark" : "light");
  });
});

test("Quench is what tokens.css paints before any script runs", () => {
  const css = readFileSync(new URL("../../styles/tokens.css", import.meta.url), "utf8");
  const { scheme: _, ...colours } = THEMES.quench;
  const inCss = Object.keys(colours).map((name) => [
    name,
    css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1],
  ]);
  expect(Object.fromEntries(inCss)).toEqual(colours);
});
