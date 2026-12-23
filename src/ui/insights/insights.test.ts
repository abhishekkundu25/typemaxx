import { expect, test } from "vitest";
import { gram, ms, type RunRecord, type WeakSpot } from "../../core/types.ts";
import { rowStep } from "./row-step.ts";
import {
  costWords,
  everydayWords,
  historyWords,
  lettersWords,
  missWords,
  paceWords,
  progressWords,
} from "./wording.ts";

const runs = (...speeds: number[]): RunRecord[] =>
  speeds.map((wpm) => ({
    when: 0,
    label: "",
    wpm,
    raw: wpm,
    accuracy: 1,
    consistency: 1,
    duration: ms(30000),
  }));

const spot = (g: string, drag: number, pace: number, startPace?: number): WeakSpot => ({
  gram: gram(g),
  heat: 0.5,
  drag: ms(drag),
  cost: ms(drag),
  stat: {
    seen: 20,
    missRate: 0.1,
    pace: ms(pace),
    ...(startPace === undefined ? {} : { startPace: ms(startPace) }),
  },
});

test("cost is told against the typical gram of the same length", () => {
  expect(costWords(spot("br", 84, 214))).toBe(
    "Costs you 84 ms more than your typical pair, every time.",
  );
  expect(costWords(spot("the", -12, 214))).toBe("12 ms quicker than your typical triple.");
  expect(costWords(spot("t", 0, 120))).toBe("As quick as your typical letter.");
});

test("what a gram costs in everyday English is told in tenths of a second", () => {
  const costing = (cost: number) => everydayWords({ ...spot("th", 40, 150), cost: ms(cost) });
  expect(costing(412)).toBe("about 0.4 s in every 1,000 characters");
  expect(costing(2040)).toBe("about 2 s in every 1,000 characters");
  expect(costing(99)).toBe("under 0.1 s in every 1,000 characters");
  expect(costing(0)).toBeUndefined();
  expect(costing(-30)).toBeUndefined();
});

test("progress compares with the pace a gram had when it was first ranked", () => {
  const faster = spot("br", 84, 214, 252);
  expect(progressWords(faster)).toBe("38 ms faster");
  expect(paceWords(faster)).toBe("214 ms, was 252");
  expect(progressWords(spot("br", 84, 252, 214))).toBe("38 ms slower");
  expect(progressWords(spot("br", 84, 214, 215))).toBe("same pace");
  expect(progressWords(spot("br", 84, 214))).toBe("too new to say");
  expect(paceWords(spot("br", 84, 214))).toBe("214 ms");
});

test("a miss rate reads as odds when odds help", () => {
  expect(missWords(0.125)).toBe("13%, 1 in 8");
  expect(missWords(0.004)).toBe("under 1%");
  expect(missWords(0)).toBe("never");
  expect(missWords(0.8)).toBe("80%");
});

test("the letters under the keyboard carry their numbers", () => {
  expect(lettersWords([spot("b", 41, 1), spot("p", 36, 1)])).toBe(
    "b and p cost you most: 41 and 36 ms over your typical letter.",
  );
  expect(lettersWords([])).toBe("No single letter stands out.");
});

test("history says where speed is going once there is enough of it", () => {
  expect(historyWords([])).toBe("No runs yet.");
  expect(historyWords(runs(62))).toBe("One run so far, 62 wpm. The line starts with the second.");
  expect(historyWords(runs(60, 64))).toBe("2 runs so far, 62 wpm on average.");
  const ten = (n: number): number[] => Array.from({ length: 10 }, () => n);
  expect(historyWords(runs(...ten(70), ...ten(76)))).toBe(
    "76 wpm over your last 10 runs, 6 up on the 10 before.",
  );
  expect(historyWords(runs(70, 70, 70, 70, ...ten(68)))).toBe(
    "68 wpm over your last 10 runs, 2 down on the 4 before.",
  );
});

test("up and down go to the nearest gram of the next row, across uneven rows", () => {
  const box = (left: number, top: number, size = 10) => ({
    left,
    right: left + size,
    top,
    bottom: top + size,
  });
  const boxes = [box(0, 0), box(12, 0), box(24, 0), box(5, 20), box(20, 18, 12), box(0, 60)];
  expect(rowStep(boxes, 2, 1)).toBe(4);
  expect(rowStep(boxes, 0, 1)).toBe(3);
  expect(rowStep(boxes, 4, -1)).toBe(2);
  expect(rowStep(boxes, 4, 1)).toBe(5);
  expect(rowStep(boxes, 5, 1)).toBe(5);
  expect(rowStep(boxes, 1, -1)).toBe(1);
});
