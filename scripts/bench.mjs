/**
 * The budgets of docs/specs/typing-trainer.md on the production build. Run it on a quiet machine:
 * npm run bench. Exits 1 when a budget is broken.
 *
 * Keystroke time runs from the first listener of `beforeinput` to the last, which is all of our
 * script for a key: session, letters, caret, key sound on, drawn keyboard on, pace marker running.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { WORDS } from "../src/core/text.fixture.ts";
import { createText } from "../src/core/text.ts";
import { seeded, typeAs } from "../src/core/weakness.fixture.ts";
import { EMPTY_MODEL, learn } from "../src/core/weakness.ts";
import { DEFAULTS } from "../src/settings/schema.ts";

/** Weak enough for six targets, so that every part of adapt has work. */
const WEAK = {
  slow: { th: 1.8, er: 1.8, ou: 1.8, st: 1.8, al: 1.8 },
  misses: { ing: 0.4, an: 0.3 },
};
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUNS = 5;
const KEYS = 300;
let broken = false;
const check = (name, value, limit, unit) => {
  const ok = value < limit;
  broken ||= !ok;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}: ${value.toFixed(2)} ${unit} (under ${limit})`);
};

/** Learning and text making, in Node, with 10,000 words and a model that has seen them all. */
function benchCore() {
  const random = seeded(3);
  const vocabulary = WORDS.flatMap((a, i) =>
    WORDS.slice(i, i + 11).map((b) => a.slice(0, 4) + b.slice(-3)),
  ).slice(0, 10_000);
  const model = learn(EMPTY_MODEL, vocabulary, typeAs(WEAK, vocabulary, random));
  const settings = {
    ...DEFAULTS,
    mode: "adapt",
    count: 100,
    punctuation: true,
    words: "english 10k",
  };
  const library = { words: vocabulary, vocabulary, quotes: [] };
  const twoMinutes = vocabulary.slice(0, 300);
  const strokes = typeAs(WEAK, twoMinutes, random);
  const { targets } = createText(settings, library, model, random);
  if (
    vocabulary.length !== 10_000 ||
    targets.length !== 6 ||
    Object.keys(model.grams).length < 3000
  )
    throw new Error("the core benchmark is not doing the full work");
  const median = (work) => {
    const times = Array.from({ length: 15 }, () => {
      const start = performance.now();
      work();
      return performance.now() - start;
    });
    return times.sort((a, b) => a - b)[7];
  };
  check(
    "create an adapt text, median of 15",
    median(() => createText(settings, library, model, random)),
    5,
    "ms",
  );
  check(
    "learn a 120-second run, median of 15",
    median(() => learn(model, twoMinutes, strokes)),
    10,
    "ms",
  );
}
benchCore();

await build({ root, logLevel: "error" });
const html = readFileSync(join(root, "dist/index.html"), "utf8");
const first = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g)].map(
  (m) => m[1],
);
const size = (ext) =>
  first
    .filter((f) => f.endsWith(ext))
    .reduce((sum, f) => sum + gzipSync(readFileSync(join(root, "dist", f))).length / 1024, 0);
check("first-load JavaScript, gzipped", size(".js"), 45, "KB");
console.log(`      first-load CSS, gzipped: ${size(".css").toFixed(2)} KB`);

const server = await preview({
  root,
  preview: { port: 5197, strictPort: true },
  logLevel: "error",
});
const browser = await chromium.launch();
const p95s = [];
const maxima = [];
const layouts = [];
const late = [];
const openings = [];
try {
  for (let i = 0; i < RUNS; i++) {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      localStorage.setItem(
        "fettle:settings",
        JSON.stringify({ mode: "push", count: 100, keyboard: true, sound: "creamy" }),
      );
      const run = { when: 1, label: "words 100, english", accuracy: 1, consistency: 1 };
      localStorage.setItem(
        "fettle:history",
        JSON.stringify([{ ...run, wpm: 80, raw: 80, duration: 60_000 }]),
      );
      const spent = [];
      let from = 0;
      window.spent = spent;
      addEventListener(
        "beforeinput",
        () => {
          from = performance.now();
        },
        true,
      );
      addEventListener("beforeinput", () => spent.push(performance.now() - from));
    });
    await page.goto("http://localhost:5197/");
    await page.waitForTimeout(500);
    const text = await page.locator("#stage-text").textContent();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const layoutMs = async () => {
      const { metrics } = await cdp.send("Performance.getMetrics");
      return metrics.find((m) => m.name === "LayoutDuration").value * 1000;
    };
    const before = await layoutMs();
    await page.evaluate(() => {
      const gaps = [];
      window.gaps = gaps;
      let last = performance.now();
      const look = (now) => {
        gaps.push(now - last);
        last = now;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.keyboard.type(text.slice(0, KEYS), { delay: 20 });
    layouts.push((await layoutMs()) - before);
    const gaps = await page.evaluate(() => window.gaps);
    // A frame that took the time of one and a half at 60 a second was seen late.
    late.push((gaps.filter((ms) => ms > 25).length / gaps.length) * 100);
    const right = await page.locator(".stage-ok").count();
    const spent = await page.evaluate(() => window.spent);
    if (spent.length !== KEYS || right === 0) throw new Error("the keys did not reach the stage");
    if ((await page.locator(".stage-marker").count()) !== 1) throw new Error("no marker ran");
    spent.sort((a, b) => a - b);
    p95s.push(spent[Math.floor(KEYS * 0.95)]);
    maxima.push(spent.at(-1));
    const opening = await page.evaluate(async () => {
      const press = () =>
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
        );
      const menu = document.querySelector("dialog.menu");
      let slowest = 0;
      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        press();
        menu.getBoundingClientRect();
        slowest = Math.max(slowest, performance.now() - start);
        if (!menu.open) throw new Error("the menu did not open");
        press();
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return slowest;
    });
    openings.push(opening);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
const list = (values) => values.map((v) => v.toFixed(2)).join(", ");
check("keystroke script, worst p95 of 5 runs", Math.max(...p95s), 1, "ms");
check("keystroke script, slowest key", Math.max(...maxima), 8, "ms");
check("frames drawn late while typing, worst of 5 runs", Math.max(...late), 2, "%");
check("open the menu, slowest of 50", Math.max(...openings), 16, "ms");
console.log(`      p95 by run: ${list(p95s)}; slowest by run: ${list(maxima)}`);
console.log(`      browser layout per key, mean: ${(Math.max(...layouts) / KEYS).toFixed(3)} ms`);
process.exit(broken ? 1 : 0);
