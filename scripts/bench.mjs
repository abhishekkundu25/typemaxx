/**
 * The budgets of docs/specs/typing-trainer.md on the production build. Run it on a quiet machine:
 * npm run bench. Exits 1 when a budget is broken.
 *
 * Keystroke time runs from the first listener of `beforeinput` to the last, which is all of our
 * script for a key: session, letters, caret, sound off, drawn keyboard on.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUNS = 5;
const KEYS = 300;
let broken = false;
const check = (name, value, limit, unit) => {
  const ok = value < limit;
  broken ||= !ok;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}: ${value.toFixed(2)} ${unit} (under ${limit})`);
};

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
try {
  for (let i = 0; i < RUNS; i++) {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      localStorage.setItem(
        "fettle:settings",
        JSON.stringify({ mode: "words", count: 100, keyboard: true }),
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
    await page.keyboard.type(text.slice(0, KEYS), { delay: 20 });
    layouts.push((await layoutMs()) - before);
    const right = await page.locator(".stage-ok").count();
    const spent = await page.evaluate(() => window.spent);
    if (spent.length !== KEYS || right === 0) throw new Error("the keys did not reach the stage");
    spent.sort((a, b) => a - b);
    p95s.push(spent[Math.floor(KEYS * 0.95)]);
    maxima.push(spent.at(-1));
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
const list = (values) => values.map((v) => v.toFixed(2)).join(", ");
check("keystroke script, worst p95 of 5 runs", Math.max(...p95s), 1, "ms");
check("keystroke script, slowest key", Math.max(...maxima), 8, "ms");
console.log(`      p95 by run: ${list(p95s)}; slowest by run: ${list(maxima)}`);
console.log(`      browser layout per key, mean: ${(Math.max(...layouts) / KEYS).toFixed(3)} ms`);
process.exit(broken ? 1 : 0);
