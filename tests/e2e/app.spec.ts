import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

const screen = (page: Page) => page.locator("#app");
const words = async (page: Page) => (await page.locator("#stage-text").textContent()) ?? "";
const about = (page: Page) => page.locator(".app-about");

async function open(page: Page, settings: object = { mode: "words", count: 10 }) {
  await page.addInitScript((s) => {
    if (localStorage.getItem("fettle:settings") === null) {
      localStorage.setItem("fettle:settings", JSON.stringify(s));
    }
  }, settings);
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
}

/** Types the text on screen. `slow` pairs take longer, the way a real weakness does. */
async function run(page: Page, slow: readonly string[] = []) {
  const text = await words(page);
  let sent = 0;
  for (let i = 1; i < text.length; i++) {
    if (!slow.includes(text.slice(i - 1, i + 1))) continue;
    await page.keyboard.type(text.slice(sent, i), { delay: 12 });
    await page.waitForTimeout(110);
    sent = i;
  }
  await page.keyboard.type(text.slice(sent), { delay: 12 });
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  // The results ignore the tail of the run.
  await page.waitForTimeout(450);
}

test("a first visit types at once, and ends in a result", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await expect(page.locator(".app-notice")).toContainText("Just type");
  await page.keyboard.type((await words(page)).slice(0, 5));
  await expect(screen(page)).toHaveClass(/app--typing/);
  await expect(page.locator(".app-foot")).toHaveCSS("opacity", "0");
  await page.keyboard.press("Tab");
  await expect(page.locator(".app-foot")).toHaveCSS("opacity", "1");
  await run(page);
  await expect(page.locator(".results-standing")).toContainText("Your first run of this kind");
  await expect(page.locator(".results-standing")).toContainText("words 10, english");
  await page.keyboard.press("Tab");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  expect(errors).toEqual([]);
});

test("it learns a slow pair, trains it in adapt, and drills exactly it", async ({ page }) => {
  test.slow();
  await open(page, { mode: "words", count: 100, words: "english" });
  for (let i = 0; i < 2; i++) {
    await run(page, ["th"]);
    if (i === 0) await page.keyboard.press("Tab");
  }
  await expect(page.locator(".results-gram").first()).toHaveText("th");

  await page.keyboard.press("Escape");
  await page.keyboard.type("adapt");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await expect(about(page).locator(".app-target").first()).toHaveText("th");
  const adapted = (await words(page)).split(" ");
  expect(adapted.filter((w) => w.includes("th")).length).toBeGreaterThan(15);

  await page.locator(".app-weak").click();
  await page.keyboard.type("th");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(about(page)).toContainText("drill");
  const drill = (await words(page)).split(" ");
  expect(drill.slice(0, 2)).toEqual(["th", "th"]);
  expect(drill.every((w) => w.includes("th"))).toBe(true);

  await page.keyboard.press("Shift+Tab");
  await expect(about(page)).toContainText("adapt");
});

test("escape opens and closes the menu on every screen", async ({ page }) => {
  await open(page);
  const menu = page.locator("dialog.menu");
  const toggle = async () => {
    await page.keyboard.press("Escape");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  };
  await toggle();
  await page.keyboard.type((await words(page)).slice(0, 8));
  await toggle();
  // The menu dropped that run: the same words wait, untouched.
  await expect(page.locator(".stage-ok")).toHaveCount(0);
  await run(page);
  await toggle();
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.keyboard.press("w");
  await expect(screen(page)).toHaveAttribute("data-screen", "weak spots");
  await toggle();
  await page.keyboard.press("Backspace");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await page.keyboard.type((await words(page)).charAt(0));
  await expect(page.locator(".stage-ok")).toHaveCount(1);
});

test("a change in the menu shows behind it and survives a reload", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Escape");
  for (const wish of ["punct", "1k", "nord"]) {
    await page.keyboard.type(wish);
    await page.keyboard.press("Enter");
    if (wish === "punct") {
      // Enter steps a switch that was found by its name.
      await expect(about(page)).toContainText("punctuation");
    }
  }
  await expect(about(page)).toContainText("english 1k");
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
  await page.reload();
  await expect(about(page)).toContainText("english 1k");
  await expect(about(page)).toContainText("punctuation");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
});

test("the parts of the summary open the menu on their setting", async ({ page }) => {
  await open(page);
  await about(page).getByRole("button", { name: "english" }).click();
  await expect(page.locator('dialog.menu [data-row="words"]')).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("the credits open in a new tab from the footer and from the menu", async ({ page }) => {
  const url = "https://github.com/abhishekkundu25/fettle#credits";
  await page
    .context()
    .route("https://github.com/**", (route) => route.fulfill({ body: "credits" }));
  await open(page);
  const fromFooter = page.waitForEvent("popup");
  await page.getByRole("link", { name: "credits" }).click();
  await expect(await fromFooter).toHaveURL(url);
  await page.keyboard.press("Escape");
  await page.keyboard.type("credits");
  const fromMenu = page.context().waitForEvent("page");
  await page.keyboard.press("Enter");
  await expect(await fromMenu).toHaveURL(url);
});

test("a mode chosen from the results is waiting when the menu closes", async ({ page }) => {
  await open(page);
  await run(page);
  await page.keyboard.press("Escape");
  await page.keyboard.type("quote");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await expect(about(page)).toContainText("quote");
  await expect(about(page)).toContainText(/, /);
});

test("repeat gives the same words, next gives others", async ({ page }) => {
  await open(page);
  const first = await words(page);
  await run(page);
  await page.keyboard.press("r");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  expect(await words(page)).toBe(first);
  await run(page);
  await expect(page.locator(".results-standing")).toContainText("best");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  expect(await words(page)).not.toBe(first);
});

test("mashed keys are shown but teach nothing", async ({ page }) => {
  await open(page);
  for (const word of (await words(page)).split(" ")) {
    await page.keyboard.type(`${"~".repeat(word.length)} `);
  }
  await expect(page.locator(".results-standing")).toContainText("Not counted");
  const kept = await page.evaluate(() => [
    localStorage.getItem("fettle:history"),
    localStorage.getItem("fettle:model"),
  ]);
  expect(kept).toEqual([null, null]);
});

test("data goes out to a file, is erased after a second ask, and comes back", async ({ page }) => {
  await open(page);
  await run(page);
  const action = async (wish: string) => {
    await page.keyboard.press("Escape");
    await page.keyboard.type(wish);
    await page.keyboard.press("Enter");
  };
  const downloading = page.waitForEvent("download");
  await action("export");
  const file = await (await downloading).path();
  const saved = JSON.parse(await readFile(file, "utf8"));
  expect(saved.history).toHaveLength(1);

  await action("erase");
  const runs = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("fettle:history") ?? "[]").length);
  expect(await runs()).toBe(1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".app-notice")).toContainText("erased");
  expect(await runs()).toBe(0);

  const choosing = page.waitForEvent("filechooser");
  await action("import");
  await (await choosing).setFiles(file);
  await expect(page.locator(".app-notice")).toContainText("Imported 1 run,");
  expect(await runs()).toBe(1);

  const again = page.waitForEvent("filechooser");
  await action("import");
  await (await again).setFiles({
    name: "x.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.locator(".app-notice")).toContainText("not a fettle export");
  expect(await runs()).toBe(1);
});

test("blocked storage and a list that will not load do not stop the typing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked");
      },
    });
  });
  await page.route(/english-5k/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.type("5k");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-notice")).toContainText("could not be loaded");
  const [first = ""] = (await words(page)).split(" ");
  await page.keyboard.type(first);
  await expect(page.locator(".stage-ok")).toHaveCount(first.length);
});

test("the drawn keyboard lights the key that was pressed", async ({ page }) => {
  await open(page, { mode: "words", count: 10, keyboard: true });
  const first = (await words(page)).charAt(0);
  await expect(page.locator(".app-test .keyboard")).toBeVisible();
  await page.keyboard.press(first);
  await expect(page.locator(".keyboard .is-pressed")).toHaveText(first);
});

for (const width of [360, 768, 1440]) {
  test(`nothing spills sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { mode: "words", count: 10, keyboard: true });
    const spill = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await spill()).toBe(0);
    await run(page);
    expect(await spill()).toBe(0);
    await page.keyboard.press("w");
    expect(await spill()).toBe(0);
  });
}
