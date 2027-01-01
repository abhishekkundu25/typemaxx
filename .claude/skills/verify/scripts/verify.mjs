#!/usr/bin/env node
/**
 * The fast check: static checks, a feature's unit tests and its live drive, all at once, on a
 * server of its own that ends with this process.
 *
 *   verify.mjs <feature>...   check these features
 *   verify.mjs --all          check every feature
 *   verify.mjs --list         name them
 *   verify.mjs --doctor       is this checkout fit to be driven?
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { createServer as createSocket } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../..");
const drives = join(here, "../drives");
const LIMIT_MS = 120_000;

const features = readdirSync(drives)
  .filter((file) => file.endsWith(".mjs"))
  .map((file) => file.slice(0, -4));
const args = process.argv.slice(2);
const wanted = args.includes("--all") ? features : args.filter((arg) => !arg.startsWith("--"));

const usage = `features: ${features.join(", ")}`;
if (args.includes("--list")) {
  for (const name of features) console.log(`${name}: ${(await load(name)).about}`);
  process.exit(0);
}
const unknown = wanted.filter((name) => !features.includes(name));
if (unknown.length > 0 || (wanted.length === 0 && !args.includes("--doctor"))) {
  console.error(unknown.length > 0 ? `no drive for ${unknown.join(", ")}; ${usage}` : usage);
  process.exit(2);
}

async function load(name) {
  return (await import(pathToFileURL(join(drives, `${name}.mjs`)).href)).default;
}

/** Runs one step and prints it when it ends. A failed step prints why and does not stop the rest. */
const results = [];
async function step(name, work) {
  const start = performance.now();
  let problem;
  try {
    await work();
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  results.push(problem === undefined);
  console.log(`${problem === undefined ? "pass" : "FAIL"}  ${name}  ${seconds} s`);
  if (problem !== undefined) console.log(problem.replace(/^/gm, "      "));
}

// A drive that waits for a download or a file chooser and fails before it comes leaves that wait
// behind. It must not take the other drives with it.
process.on("unhandledRejection", (error) => {
  results.push(false);
  console.log(`FAIL  something a drive waited for never came: ${String(error).split("\n")[0]}`);
});

const run = (bin, ...rest) =>
  new Promise((resolve, reject) => {
    const child = spawn(join(root, "node_modules/.bin", bin), rest, { cwd: root });
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(output.trim()))));
  });

const freePort = () =>
  new Promise((resolve, reject) => {
    const socket = createSocket();
    socket.on("error", reject);
    socket.listen(0, () => {
      const { port } = socket.address();
      socket.close(() => resolve(port));
    });
  });

async function serve() {
  const port = await freePort();
  const server = await createServer({
    root,
    logLevel: "error",
    // The default answers a missing file with the home page, and the drive would not notice.
    appType: "mpa",
    server: { port, strictPort: true, hmr: false, watch: null },
  });
  await server.listen();
  return { server, url: `http://localhost:${port}` };
}

async function doctor(url) {
  if (!existsSync(chromium.executablePath())) {
    throw new Error("Chromium is missing: npx playwright install chromium");
  }
  const page = await (await fetch(`${url}/`)).text();
  if (!/<title>[^<]*typemaxx<\/title>/.test(page))
    throw new Error(`${url} does not serve typemaxx`);
}

/** What a drive gets: pages with a clean storage of their own, and a place for its pictures. */
async function drive(name, browser, url) {
  const { drive: play } = await load(name);
  const evidence = join(root, ".verify", name);
  rmSync(evidence, { recursive: true, force: true });
  mkdirSync(evidence, { recursive: true });
  const contexts = [];
  const problems = [];
  /** Opens a path as a new visitor. `storage` is what typemaxx's own keys held, without the prefix. */
  const open = async (path = "/", { storage = {}, ...options } = {}) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      ...options,
    });
    contexts.push(context);
    context.setDefaultTimeout(5000);
    // Once per visitor: a reload has to find what the app itself stored.
    await context.addInitScript((entries) => {
      if (localStorage.getItem("verify:seeded")) return;
      localStorage.setItem("verify:seeded", "1");
      for (const [key, value] of Object.entries(entries)) {
        localStorage.setItem(`fettle:${key}`, JSON.stringify(value));
      }
    }, storage);
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
    await page.goto(url + path);
    return page;
  };
  /** The words on the test screen, as a screen reader gets them. */
  const words = async (page) => (await page.locator("#stage-text").textContent()) ?? "";
  const shot = (page, picture) => page.screenshot({ path: join(evidence, `${picture}.png`) });
  try {
    await play({ open, words, shot, expect });
    if (problems.length > 0) throw new Error(problems.join("\n"));
  } catch (error) {
    const last = contexts.at(-1)?.pages().at(-1);
    await last?.screenshot({ path: join(evidence, "failed.png") }).catch(() => {});
    throw new Error(`${error.message}\nlast screen: .verify/${name}/failed.png`);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
}

const timer = setTimeout(() => {
  console.error(`FAIL  gave up after ${LIMIT_MS / 1000} s`);
  process.exit(1);
}, LIMIT_MS);
const begun = performance.now();
const { server, url } = await serve();
let browser;
try {
  await step("doctor", () => doctor(url));
  if (results[0] && wanted.length > 0) {
    browser = await chromium.launch({ args: ["--mute-audio"] });
    const units = [
      ...new Set((await Promise.all(wanted.map(load))).flatMap(({ units = [] }) => units)),
    ];
    await Promise.all([
      step("types", () => run("tsc")),
      step("lint", () => run("biome", "check", ".")),
      units.length > 0 && step(`units: ${units.join(" ")}`, () => run("vitest", "run", ...units)),
      ...wanted.map((name) => step(`drive: ${name}`, () => drive(name, browser, url))),
    ]);
  }
} finally {
  await browser?.close();
  await server.close();
  clearTimeout(timer);
}
const failed = results.filter((ok) => !ok).length;
const seconds = ((performance.now() - begun) / 1000).toFixed(1);
console.log(failed === 0 ? `all good in ${seconds} s` : `${failed} failed, ${seconds} s`);
if (wanted.length > 0) console.log("pictures: .verify/<feature>/");
process.exit(failed === 0 ? 0 : 1);
