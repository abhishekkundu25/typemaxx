import "@fontsource-variable/spline-sans/index.css";
import "@fontsource-variable/spline-sans-mono/index.css";
import { ms } from "../src/core/types.ts";
import { pinpoint } from "../src/core/weakness.ts";
import { createInsights, type InsightsOptions } from "../src/ui/insights/insights.ts";
import { createKeyboard } from "../src/ui/keyboard/keyboard.ts";
import { setVim } from "../src/ui/vim.ts";
import { history, rankedSpots, useTheme } from "./results-fixtures.ts";

type Case = Pick<InsightsOptions, "spots" | "history">;

const spots = rankedSpots(1);
const CASES: Readonly<Record<string, Case>> = {
  rich: { spots, history: history(46) },
  many: {
    spots: [
      ...spots,
      ..."abcdefghijklmnopqrstuvwxyz"
        .split("")
        .flatMap((a) => [..."aeioulmrst"].map((b) => ({ ...spots.at(-1), gram: `${a}${b}z` })))
        .map(
          (s) =>
            ({ ...spots[spots.length - 1], ...s, heat: 0, drag: ms(-4) }) as (typeof spots)[number],
        ),
    ],
    history: history(320),
  },
  /** Slow here and there, and nothing worth naming. */
  uncertain: {
    spots: spots.map((s) => ({
      ...s,
      heat: Math.min(s.heat, 0.09),
      drag: ms(s.drag / 6),
      cost: ms(s.cost / 6),
    })),
    history: history(12, 60, 66),
  },
  "little-known": {
    spots: spots
      .filter((s) => s.gram.length < 3)
      .map((s) => ({ ...s, heat: 0, drag: ms(-3), cost: ms(0), stat: { ...s.stat, seen: 3 } })),
    history: history(1, 50, 50),
  },
  first: { spots: [], history: [] },
  learning: { spots: [], history: history(2, 48, 50) },
  thin: {
    spots: spots.filter((s) => s.gram.length === 1).slice(0, 3),
    history: history(4, 50, 54),
  },
  "no-weak-spots": {
    spots: spots.map((s) => {
      const pace = ms([0, 112, 114, 231][s.gram.length] ?? 0);
      const stat = {
        seen: s.stat.seen * 9,
        missRate: s.stat.missRate / 12,
        pace,
        startPace: ms(pace + 9),
      };
      return { ...s, heat: 0, drag: ms(0), cost: ms(0), stat };
    }),
    history: history(60, 90, 104),
  },
};

const query = new URLSearchParams(location.search);
useTheme(query.get("theme"));
setVim(query.has("vim"));
const calls: string[] = [];
const fixture = CASES[query.get("case") ?? "rich"];
if (!fixture) throw new Error("no such case");
const app = document.querySelector("#app");
if (query.has("live")) {
  const keyboard = createKeyboard();
  app?.replaceChildren(keyboard.el);
  document.addEventListener("keydown", (e) => {
    if (e.key.length === 1) keyboard.press(e.key, !query.has("wrong"));
  });
  Object.assign(window, { keyboard });
} else {
  app?.replaceChildren(
    createInsights({
      ...fixture,
      picked: [],
      onPick() {},
      onDrill: (grams) => calls.push(`drill ${grams.join(" ")}`),
      onBack: () => calls.push("back"),
    }),
  );
}
/** What the app calls weak here, worst first, so a test does not depend on how that is judged. */
const weak = pinpoint(fixture.spots, 5).map((s) => s.gram);
Object.assign(window, { calls, weak });
