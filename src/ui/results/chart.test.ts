import { expect, test } from "vitest";
import { nearest, niceStep, rollingMean, smoothPath, speedAxis, timeAxis } from "./chart.ts";

test("steps are 1, 2 or 5 times a power of ten and cover the span", () => {
  expect(niceStep(30, 6)).toBe(5);
  expect(niceStep(29, 5)).toBe(10);
  expect(niceStep(119, 6)).toBe(20);
  expect(niceStep(0.3, 3)).toBeCloseTo(0.1);
  expect(niceStep(700, 3)).toBe(500);
});

test("the speed axis starts and ends on round numbers around every value", () => {
  const axis = speedAxis([44, 72, 91]);
  expect(axis.ticks.map((t) => t.value)).toEqual([40, 60, 80, 100]);
  expect(axis.at(40)).toBe(0);
  expect(axis.at(70)).toBe(50);
  expect(axis.at(100)).toBe(100);
});

test("a steady run is not blown up into a dramatic one", () => {
  const axis = speedAxis([80, 80.4, 81]);
  const [low, high] = [axis.ticks[0], axis.ticks.at(-1)];
  expect((high?.value ?? 0) - (low?.value ?? 0)).toBeGreaterThanOrEqual(20);
});

test("the speed axis never goes below zero", () => {
  expect(speedAxis([0, 3]).ticks[0]?.value).toBe(0);
  expect(speedAxis([0, 0]).at(0)).toBe(0);
});

test("the time axis runs from the first sample to the last", () => {
  const axis = timeAxis(1, 30);
  expect(axis.at(1)).toBe(0);
  expect(axis.at(30)).toBe(100);
  expect(axis.ticks.map((t) => t.value)).toEqual([10, 20, 30]);
});

test("a two-second run and a two-minute run both get readable time ticks", () => {
  expect(timeAxis(1, 2).ticks.map((t) => t.value)).toEqual([1, 2]);
  expect(timeAxis(1, 120).ticks.map((t) => t.value)).toEqual([50, 100]);
});

test("a path goes through every point and never overshoots them", () => {
  const points = [
    { x: 0, y: 50 },
    { x: 10, y: 50 },
    { x: 20, y: 90 },
    { x: 30, y: 20 },
  ];
  const path = smoothPath(points);
  expect(path.startsWith("M0.00 50.00C")).toBe(true);
  for (const p of points.slice(1)) {
    expect(path).toContain(`${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
  }
  const ys = [...path.matchAll(/[\d.-]+ ([\d.-]+)/g)].map((m) => Number(m[1]));
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(20);
  expect(Math.max(...ys)).toBeLessThanOrEqual(90);
  expect(smoothPath([])).toBe("");
});

test("the readout picks the closest sample", () => {
  expect(nearest([0, 25, 50, 100], 40)).toBe(2);
  expect(nearest([0, 25, 50, 100], -8)).toBe(0);
  expect(nearest([0, 25, 50, 100], 250)).toBe(3);
});

test("a rolling mean uses what there is until the window fills", () => {
  expect(rollingMean([10, 20, 30, 40], 2)).toEqual([10, 15, 25, 35]);
});
