/**
 * Records what a version leaves in the browser of somebody who used all of it, and its export file.
 * Every later version has to read it: see src/saved.test.ts and tests/e2e/saved.spec.ts.
 *
 *   node scripts/record-saved.mjs         the working tree, under the version in package.json
 *   node scripts/record-saved.mjs v0.6    a release, from its tag
 *
 * Writes tests/saved/<version>.json. A sample of a release is history: it is never recorded again
 * from later code.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], { maxBuffer: 1e9, stdio: ["ignore", "pipe", "pipe"] });

const tag = process.argv[2];
const version = tag?.slice(1) ?? JSON.parse(readFileSync(join(root, "package.json"))).version;
const name = `v${version.replace(/\.0$/, "")}`;
if (!tag && git("tag", "--list", name).length > 0) {
  console.error(`${name} is released. Raise the version in package.json first.`);
  process.exit(1);
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".flac": "audio/flac",
};
const LETTER =
  "The river had come up to the second step by the time anyone thought of the boat. We carried " +
  "what we could to the attic, the bread first and then the books. Nobody had an answer to that. ";

const work = mkdtempSync(join(tmpdir(), "typemaxx-saved-"));
let browser;
try {
  let source = root;
  if (tag) {
    source = join(work, "source");
    execFileSync("mkdir", [source]);
    execFileSync("tar", ["-x", "-C", source], { input: git("archive", `refs/tags/${tag}`) });
    symlinkSync(join(root, "node_modules"), join(source, "node_modules"));
  }
  const dist = join(work, "dist");
  execFileSync(join(root, "node_modules/.bin/vite"), ["build", "--outDir", dist, "--emptyOutDir"], {
    cwd: source,
  });
  const { SCHEMA } = await import(pathToFileURL(join(source, "src/settings/schema.ts")).href);

  browser = await chromium.launch();
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.route("**/*", (route) => {
    const { pathname } = new URL(route.request().url());
    const file = pathname === "/" ? "/index.html" : pathname;
    try {
      const body = readFileSync(join(dist, file));
      return route.fulfill({ body, contentType: TYPES[extname(file)] ?? "text/plain" });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });

  // Nothing is left at its default, so a default that comes back later shows.
  const chosen = Object.fromEntries(
    Object.entries(SCHEMA).map(([key, s]) => [
      key,
      s.kind === "toggle" ? !s.initial : s.options.findLast((o) => o !== s.initial),
    ]),
  );
  const put = (entries) =>
    page.evaluate((all) => {
      for (const [k, v] of Object.entries(all)) localStorage.setItem(k, JSON.stringify(v));
    }, entries);
  const wish = async (words) => {
    await page.keyboard.press("Escape");
    // Every toggle is flipped, vim keys too, and with those letters move until "/".
    if (SCHEMA.vim) await page.keyboard.press("/");
    await page.keyboard.type(words);
    await page.keyboard.press("Enter");
  };

  await page.goto("http://typemaxx.test/");
  if (SCHEMA.mode.options.includes("custom")) {
    await put({ "fettle:custom": { text: LETTER.repeat(4).trim(), at: 0 } });
  }
  // An older week, so that the version notes the next one itself. Unknown to versions before 0.7.
  if (existsSync(join(source, "src/core/weeks.ts"))) {
    await put({
      "fettle:weeks": [{ when: Date.now() - 8 * 86_400_000, over: { th: 142, ing: 96 } }],
    });
  }
  for (const mode of SCHEMA.mode.options) {
    const short = { seconds: 15, count: 25, quoteLength: "short", words: "english 1k" };
    await put({ "fettle:settings": { ...chosen, ...short, mode } });
    await page.reload();
    await page.locator(".stage-line").first().waitFor();
    const results = page.locator("#app[data-screen=results]");
    let typed = 0;
    while ((await results.count()) === 0) {
      const text = (await page.locator("#stage-text").textContent()) ?? "";
      await page.keyboard.type(text.slice(typed, typed + 20), { delay: 15 });
      typed += 20;
    }
    // The results ignore the tail of the run.
    await page.waitForTimeout(500);
  }

  await put({ "fettle:settings": { ...chosen, live: true } });
  await page.reload();
  await page.locator(".stage-line").first().waitFor();
  // The version writes its settings itself.
  await wish("live speed");
  await page.keyboard.press("Escape");
  const downloading = page.waitForEvent("download");
  await wish("export");
  const file = readFileSync(await (await downloading).path(), "utf8");

  const storage = await page.evaluate(() => ({ ...localStorage }));
  const options = Object.fromEntries(
    Object.entries(SCHEMA).map(([key, s]) => [
      key,
      s.kind === "toggle" ? [true, false] : s.options,
    ]),
  );
  writeFileSync(
    join(root, "tests/saved", `${name}.json`),
    `${JSON.stringify({ options, storage, file }, null, 1)}\n`,
  );
  const runs = JSON.parse(storage["fettle:history"]);
  console.log(`${name}: ${runs.length} runs`, storage["fettle:settings"]);
} finally {
  await browser?.close();
  rmSync(work, { recursive: true, force: true });
}
