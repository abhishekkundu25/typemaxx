import { readdirSync, readFileSync } from "node:fs";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

/** Real data of every version, from scripts/record-saved.mjs. */
const DIR = new URL("../saved/", import.meta.url);
const samples = readdirSync(DIR).map((name) => ({
  version: name.replace(".json", ""),
  storage: JSON.parse(readFileSync(new URL(name, DIR), "utf8")).storage as Record<string, string>,
}));

const app = (page: Page) => page.locator("#app");
const stored = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`fettle:${k}`) ?? "null"), key);
const put = (page: Page, key: string, value: unknown) =>
  page.evaluate(([k, v]) => localStorage.setItem(`fettle:${k}`, v), [
    key,
    JSON.stringify(value),
  ] as const);

async function visit(context: BrowserContext, problems: string[] = []): Promise<Page> {
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  return page;
}
async function run(page: Page) {
  await page.keyboard.type((await page.locator("#stage-text").textContent()) ?? "", { delay: 2 });
  await expect(app(page)).toHaveAttribute("data-screen", "results");
  // The results ignore the tail of the run.
  await page.waitForTimeout(450);
}

for (const { version, storage } of samples) {
  test(`somebody who last came in ${version} finds everything and types on`, async ({
    context,
    baseURL,
  }) => {
    await context.setStorageState({
      cookies: [],
      origins: [
        {
          origin: baseURL ?? "",
          localStorage: Object.entries(storage).map(([name, value]) => ({ name, value })),
        },
      ],
    });
    test.slow();
    const before = JSON.parse(storage["fettle:history"] ?? "");
    const settings = JSON.parse(storage["fettle:settings"] ?? "");
    const problems: string[] = [];
    const page = await visit(context, problems);
    await expect(page.locator(".app-mode[aria-current=true]")).toHaveText(settings.mode);
    // Also keeps the run short: with sound, headless Chromium can hand over a key every other frame.
    await page.locator(".app-sound").click();
    expect(await stored(page, "settings")).toMatchObject({ ...settings, sound: "off" });
    await run(page);
    const after = await stored(page, "history");
    expect(after.slice(0, -1)).toEqual(before);
    expect(after).toHaveLength(before.length + 1);

    await page.keyboard.press("w");
    await expect(app(page)).toHaveAttribute("data-screen", "weak spots");
    expect(problems).toEqual([]);
  });
}

test("two tabs follow each other", async ({ context }) => {
  const first = await visit(context);
  const second = await visit(context);
  await second.getByRole("button", { name: "ahead", exact: true }).click();
  await expect(first.locator(".app-mode[aria-current=true]")).toHaveText("ahead");
  await expect(second.locator(".app-mode[aria-current=true]")).toHaveText("ahead");
  expect((await stored(second, "settings")).mode).toBe("ahead");
});

test("a tab left open does not undo what a newer version saves", async ({ context }) => {
  const old = await visit(context);
  await old.getByRole("button", { name: "words", exact: true }).click();
  // Another page of the same site stands in for the newer version.
  const newer = await context.newPage();
  await newer.goto("/icon.svg");
  const settings = { ...(await stored(newer, "settings")), count: 10, mode: "zen", rhythm: "slow" };
  const runs = [{ from: "the future" }];
  const model = { version: 2, letters: {} };
  await put(newer, "settings", settings);
  await put(newer, "history", runs);
  await put(newer, "model", model);
  // The old tab has heard of it once it shows the mode it falls back to.
  await expect(old.locator(".app-mode[aria-current=true]")).toHaveText("time");
  expect(await stored(newer, "settings")).toEqual(settings);
  expect(await stored(newer, "history")).toEqual(runs);
  expect(await stored(newer, "model")).toEqual(model);

  await old.locator(".app-sound").click();
  expect(await stored(newer, "settings")).toEqual({ ...settings, sound: "creamy" });
  await old.getByRole("button", { name: "words", exact: true }).click();
  await run(old);
  expect(await stored(newer, "settings")).toEqual({ ...settings, sound: "creamy", mode: "words" });
  expect(await stored(newer, "history")).toEqual([
    ...runs,
    expect.objectContaining({ wpm: expect.any(Number) }),
  ]);
  expect(await stored(newer, "model")).toEqual(model);
});
