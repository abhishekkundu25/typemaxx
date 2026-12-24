import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { sampleRuns } from "../../src/core/statistics.fixture.ts";
import type { RunRecord } from "../../src/core/types.ts";

// Dates are the subject here, so the day and the place are fixed.
test.use({ timezoneId: "Europe/Berlin", locale: "en-GB" });
const NOW = Date.UTC(2026, 11, 24, 20);
const RUNS = sampleRuns(NOW);

async function open(page: Page, runs: readonly RunRecord[] = RUNS) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((history) => {
    if (localStorage.getItem("fettle:history") === null) {
      localStorage.setItem("fettle:history", history);
    }
  }, JSON.stringify(runs));
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  await page.getByRole("button", { name: "statistics", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-screen", "statistics");
}
const title = (page: Page) => page.locator(".statistics-when h2");
const lead = (page: Page) => page.locator(".statistics-when p");
const plot = (page: Page) => page.getByRole("slider");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const figure = (page: Page, name: string) =>
  page.locator(".statistics-figure", { hasText: name }).locator(".statistics-value");
const boxOf = async (page: Page) => {
  const box = await plot(page).boundingBox();
  if (!box) throw new Error("no plot");
  return box;
};

test("it says how fast you are and were, and opens on the last three months", async ({ page }) => {
  await open(page);
  await expect(page.locator(".statistics h1")).toHaveText(
    /^You type 8\d words a minute\. In April it was 5\d\. $/,
  );
  await expect(title(page)).toHaveText("25 September to 24 December");
  await expect(lead(page)).toContainText("compared with the 91 days before");
  await expect(button(page, "three months")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".statistics-change").first()).toContainText(/^up \d+ from \d+$/);
  await expect(button(page, /^later/)).toBeDisabled();
});

test("buttons and arrow keys move the stretch, and everything follows", async ({ page }) => {
  await open(page);
  await button(page, "month").click();
  await expect(title(page)).toHaveText("25 November to 24 December");
  const latest = await figure(page, "speed").textContent();
  await page.keyboard.press("ArrowLeft");
  await expect(title(page)).toHaveText("26 October to 24 November");
  await expect(figure(page, "speed")).not.toHaveText(latest ?? "");
  const count = await page.locator(".statistics-list h2").textContent();
  await expect(lead(page)).toContainText(`${count?.split(" ")[0]} plain run`);
  await page.keyboard.press("ArrowRight");
  await expect(title(page)).toHaveText("25 November to 24 December");
  await button(page, "all").click();
  await expect(title(page)).toHaveText(/^\d+ March to 24 December$/);
  await expect(page.locator(".statistics-change").first()).toContainText("at first");
  await page.keyboard.press("Backspace");
  await expect(page.locator("#app")).toHaveAttribute("data-screen", "test");
});

test("a stretch is dragged, moved and pulled on the line", async ({ page }) => {
  await open(page);
  await button(page, "all").click();
  const { x, y, width, height } = await boxOf(page);
  const drag = async (from: number, to: number) => {
    await page.mouse.move(x + width * from, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * to, y + height / 2, { steps: 6 });
    await page.mouse.up();
    await page.mouse.move(x + 5, y - 200);
  };
  const days = async () => {
    const [from = "", to = ""] = ((await title(page).textContent()) ?? "").split(" to ");
    return (Date.parse(`${to} 2026 UTC`) - Date.parse(`${from} 2026 UTC`)) / 86_400_000 + 1;
  };
  await drag(0.3, 0.5);
  const picked = await title(page).textContent();
  const length = await days();
  expect(length).toBeGreaterThan(40);
  await expect(page.locator(".statistics-band")).toBeVisible();

  await drag(0.4, 0.6);
  await expect(title(page)).not.toHaveText(picked ?? "");
  expect(await days()).toBe(length);

  const band = await page.locator(".statistics-band").boundingBox();
  if (!band) throw new Error("no band");
  await drag((band.x + band.width - x) / width, 0.9);
  expect(await days()).toBeGreaterThan(length + 20);
});

test("a run says everything it knows, under the pointer and with the keyboard", async ({
  page,
}) => {
  await open(page);
  const { x, y, width, height } = await boxOf(page);
  const calm = await title(page).textContent();
  await page.mouse.move(x + width * 0.8, y + height * 0.4);
  await expect(lead(page)).toHaveText(/wpm, raw \d+, accuracy .+%, consistency \d+%.+/);
  await expect(page.locator(".statistics-mark i")).toBeVisible();
  await page.mouse.move(x, y - 200);
  await expect(title(page)).toHaveText(calm ?? "");

  await plot(page).focus();
  await page.keyboard.press("End");
  const last = RUNS.at(-1);
  await expect(lead(page)).toContainText(`${Math.round(last?.wpm ?? 0)} wpm`);
  await expect(plot(page)).toHaveAttribute("aria-valuetext", /^24 December, .+ wpm/);
  await page.keyboard.press("ArrowLeft");
  await expect(plot(page)).toHaveAttribute("aria-valuenow", String(RUNS.length - 1));
  // The keys step from run to run here, and do not move the stretch.
  await page.keyboard.press("Tab");
  await expect(title(page)).toHaveText(calm ?? "");
});

test("a break is a break", async ({ page }) => {
  await open(page);
  const off = page.locator(".statistics-break", { hasText: "days off" }).first();
  const box = await off.boundingBox();
  if (!box) throw new Error("no break");
  await page.mouse.move(box.x + box.width / 2, box.y - 60);
  await expect(title(page)).toHaveText(await off.innerText());
  await expect(lead(page)).toHaveText(/^No runs from .+ to .+\.$/);
});

test("each figure can be the line, and practice is a bar for every day", async ({ page }) => {
  await open(page);
  await button(page, /^accuracy/).click();
  await expect(plot(page)).toHaveAccessibleName("accuracy over time");
  await expect(page.locator(".statistics-rule span").first()).toContainText("%");
  await button(page, /^practised/).click();
  await expect(page.locator(".statistics-days")).toBeVisible();
  await expect(page.locator(".statistics-kind").first()).toBeDisabled();
  await expect(lead(page)).not.toContainText("other kinds");
  await button(page, "longest first").click();
  await expect(button(page, "longest first")).toHaveAttribute("aria-pressed", "true");
});

test("kinds are not mixed unless asked, and one can stand alone", async ({ page }) => {
  await open(page);
  await expect(
    page.locator(".statistics-list td.statistics-label", { hasText: "ahead" }),
  ).toHaveCount(0);
  await page.locator(".statistics-kind", { hasText: "ahead" }).click();
  await expect(lead(page)).not.toContainText("plain");
  await button(page, "back to plain runs").click();
  await expect(lead(page)).toContainText("plain");
  await button(page, "quote medium").click();
  await expect(lead(page)).toContainText("of quote medium and");
  const kinds = page.locator(".statistics-list td.statistics-label");
  expect(new Set(await kinds.allTextContents())).toEqual(new Set(["quote medium"]));
});

test("look closer fills the width with the stretch, and gives the whole line back", async ({
  page,
}) => {
  await open(page);
  await button(page, "month").click();
  await button(page, "look closer").click();
  await expect(button(page, "whole line")).toBeVisible();
  await expect(page.locator(".statistics-band")).toBeHidden();
  await expect(page.locator(".statistics-date").first()).toHaveText(/ (Nov|Dec)$/);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".statistics-date").first()).toHaveText(/ (Oct|Nov)$/);
  await button(page, "whole line").click();
  await expect(page.locator(".statistics-band")).toBeVisible();
});

test("the list grows, and sorts the best first", async ({ page }) => {
  await open(page);
  const rows = page.locator(".statistics-list tbody tr:not(.statistics-day-row)");
  await expect(rows).toHaveCount(24);
  await button(page, /^show 60 more/).click();
  await expect(rows).toHaveCount(84);
  await button(page, "fastest first").click();
  const speeds = (await page.locator(".statistics-list td.statistics-speed").allTextContents()).map(
    Number,
  );
  expect(speeds).toEqual([...speeds].sort((a, b) => b - a));
});

test("a newcomer gets dots, a sentence and no invented trend", async ({ page }) => {
  await open(page, RUNS.slice(-4));
  await expect(page.locator(".statistics h1")).toHaveText(/^You type \d+ words a minute\. $/);
  await expect(lead(page)).toContainText("4 runs so far");
  await expect(page.locator(".statistics-controls")).toHaveCount(0);
  await expect(page.locator(".statistics-line").first()).toHaveAttribute("d", "");
});

test("without a run there is a way to make one", async ({ page }) => {
  await open(page, []);
  await expect(page.locator(".statistics h1")).toHaveText("Nothing here yet");
  await button(page, "start typing").click();
  await expect(page.locator("#app")).toHaveAttribute("data-screen", "test");
});

test("save a copy gives the file that import takes back, weeks included", async ({ page }) => {
  const weeks = [{ when: NOW - 9 * 86_400_000, over: { th: 142 } }];
  await page.addInitScript((w) => localStorage.setItem("fettle:weeks", w), JSON.stringify(weeks));
  await open(page);
  const downloading = page.waitForEvent("download");
  await button(page, "save a copy").click();
  const saved = JSON.parse(await readFile(await (await downloading).path(), "utf8"));
  expect(saved.history).toHaveLength(RUNS.length);
  expect(saved.weeks).toEqual(weeks);
});

test("ten thousand runs open and move without a wait", async ({ page }) => {
  const many = Array.from({ length: 10_000 }, (_, i) => ({
    ...(RUNS[i % RUNS.length] as RunRecord),
    when: NOW - (10_000 - i) * 3 * 3_600_000,
  }));
  await open(page, many);
  await expect(title(page)).toHaveText("25 September to 24 December");
  await button(page, "all").click();
  await expect(page.locator(".statistics-list h2")).toHaveText(/^\d{4} runs$/);
  await button(page, /^practised/).click();
  await button(page, "month").click();
  await page.keyboard.press("ArrowLeft");
  await expect(title(page)).toHaveText("26 October to 24 November");
});

const made = (when: number, label = "time 30, english", seconds = 30, wpm = 70): RunRecord =>
  ({
    when,
    label,
    wpm,
    raw: wpm,
    accuracy: 0.95,
    consistency: 0.8,
    duration: seconds * 1000,
  }) as RunRecord;
const DAY = 86_400_000;
const week = (page: Page) => button(page, "week").click();

test("a run dated in the future is left out, however far away it is", async ({ page }) => {
  const past = Array.from({ length: 12 }, (_, i) => made(NOW - (20 - i) * DAY));
  await open(page, [...past, made(NOW + 400 * DAY), made(8e15), made(1e16)]);
  await expect(title(page)).toHaveText("4 to 24 December");
  await button(page, /^practised/).click();
  await expect(page.locator(".statistics-list h2")).toHaveText("12 runs");
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("fettle:history") ?? ""));
  expect(kept).toHaveLength(15);
});

test("two earlier runs are too few to compare with, in words and on the line", async ({ page }) => {
  const runs = [40, 12, 11].map((d) => made(NOW - d * DAY));
  await open(
    page,
    [...runs, ...Array.from({ length: 12 }, (_, i) => made(NOW - i * 3.6e6))].sort(
      (a, b) => a.when - b.when,
    ),
  );
  await week(page);
  await expect(page.locator(".statistics-change").first()).toHaveText("too few before to compare");
  await expect(page.locator(".statistics-level").last()).toBeVisible();
  await expect(page.locator(".statistics-level-was")).toBeHidden();
});

test("closer up, the keys step through the runs that are in view", async ({ page }) => {
  await open(page);
  await button(page, "month").click();
  await page.keyboard.press("ArrowLeft");
  await button(page, "look closer").click();
  await expect(button(page, "whole line")).toBeVisible();
  await page.waitForTimeout(500); // The line moves there.
  await plot(page).focus();
  for (const [key, month] of [
    ["End", "November"],
    ["ArrowLeft", "November"],
    ["Home", "October"],
  ]) {
    await page.keyboard.press(key ?? "");
    await expect(title(page)).toContainText(month ?? "");
    await expect(page.locator(".statistics-mark i")).toBeVisible();
  }
});

test("what the line says aloud follows the metric and the stretch", async ({ page }) => {
  await open(page);
  const said = () => plot(page).getAttribute("aria-valuetext");
  expect(await said()).toContain("25 September to 24 December");
  await plot(page).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Tab");
  await button(page, "month").click();
  expect(await said()).toContain("25 November to 24 December");
  await button(page, /^practised/).click();
  expect(await said()).not.toContain("other kinds");
});

test("moving the stretch takes the mark of the run under the pointer away", async ({ page }) => {
  await open(page);
  await button(page, "month").click();
  const { x, y, width, height } = await boxOf(page);
  await page.mouse.move(x + width * 0.85, y + height * 0.4);
  await expect(page.locator(".statistics-mark i")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".statistics-mark")).toHaveAttribute("hidden", "");
});

test("while practice is shown every kind counts, and says so", async ({ page }) => {
  await open(page);
  await button(page, "quote medium").click();
  await button(page, /^practised/).click();
  await expect(button(page, "quote medium")).toHaveAttribute("aria-pressed", "false");
  await page.locator(".statistics-list tr", { hasText: "drill" }).first().hover();
  await expect(lead(page)).toContainText("drill");
  await expect(lead(page)).not.toContainText("not counted");
  await button(page, "quote medium").click();
  await expect(lead(page)).toContainText("of quote medium and");
});

test("the way back is named after where it leads", async ({ page }) => {
  const runs = [
    made(NOW - 5e6),
    made(NOW - 4e6),
    made(NOW - 3e6, "drill"),
    made(NOW - 2e6, "drill"),
  ];
  await open(page, runs);
  await page.locator(".statistics-kind", { hasText: "drill" }).click();
  await expect(button(page, "back to plain runs")).toHaveCount(0);
  await button(page, "all kinds").click();
  await expect(page.locator(".statistics-list h2")).toHaveText("4 runs");
});

test("what is missing for a comparison is true early on and late", async ({ page }) => {
  const days = [270, 269, 268, 267, 266, 265, 2, 1];
  await open(
    page,
    days.map((d) => made(NOW - d * DAY)),
  );
  await expect(page.locator(".statistics-note").first()).toContainText("comes with more runs");
});

test("no comparison is promised that can not come", async ({ page }) => {
  const early = [270, 269].map((d) => made(NOW - d * DAY));
  await open(page, [...early, ...Array.from({ length: 20 }, (_, i) => made(NOW - (20 - i) * DAY))]);
  await expect(page.locator(".statistics-note").first()).toHaveText(
    /^The average of your latest runs of [^.]+\.$/,
  );
});

test("without a value there is no average to draw", async ({ page }) => {
  await open(
    page,
    Array.from({ length: 14 }, (_, i) => made(NOW - (14 - i) * DAY)),
  );
  const rule = () =>
    page
      .locator("td.statistics-strip div")
      .first()
      .evaluate((el) => getComputedStyle(el, "::before").display);
  expect(await rule()).not.toBe("none");
  await button(page, /^word starts/).click();
  expect(await rule()).toBe("none");
});

/** Clicks statistics on a slow line, does something else meanwhile, and lets the page arrive. */
async function late(page: Page, meanwhile: () => Promise<void>) {
  let letIn = () => {};
  await page.route(/ui\/statistics\/statistics\.ts/, async (route) => {
    await new Promise<void>((done) => {
      letIn = done;
    });
    await route.continue();
  });
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  await button(page, "statistics").click();
  await meanwhile();
  letIn();
  await page.waitForTimeout(700);
}

test("a page that loads late does not take a run away", async ({ page }) => {
  let typed = 0;
  await late(page, async () => {
    const text = (await page.locator("#stage-text").textContent()) ?? "";
    await page.keyboard.type(text.slice(0, 8), { delay: 10 });
    await page.mouse.move(300, 300);
    await page.mouse.move(340, 330, { steps: 3 });
    typed = await page.locator(".stage-ok").count();
    expect(typed).toBeGreaterThan(4);
  });
  await expect(page.locator("#app")).toHaveAttribute("data-screen", "test");
  await expect(page.locator(".stage-ok")).toHaveCount(typed);
  // Asked for again, it is there.
  await button(page, "statistics").click();
  await expect(page.locator("#app")).toHaveAttribute("data-screen", "statistics");
});

const ELSEWHERE: Readonly<Record<string, readonly string[]>> = {
  "with the menu open": ["Escape"],
  "after a look at the menu": ["Escape", "Escape"],
  "after starting over": ["Shift+Enter"],
  "after new words": ["Tab"],
};
for (const [name, keys] of Object.entries(ELSEWHERE)) {
  test(`a page that loads late stays away ${name}`, async ({ page }) => {
    await late(page, async () => {
      for (const key of keys) await page.keyboard.press(key);
    });
    await expect(page.locator("#app")).toHaveAttribute("data-screen", "test");
  });
}

// The page is light on a phone: nothing spills, whatever is shown.
for (const width of [360, 768, 1057, 1440]) {
  test(`nothing spills sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const spill = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await spill()).toBe(0);
    for (const name of [/^practised/, /^word starts/]) {
      await button(page, name).click();
      expect(await spill()).toBe(0);
    }
  });
}

test("the page is only loaded when it is asked for, and says so when it cannot", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("ui/statistics/") && asked.push(r.url()));
  await page.route(/ui\/statistics\/statistics\.ts/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  expect(asked).toEqual([]);
  await button(page, "statistics").click();
  await expect(page.locator(".app-notice")).toContainText("could not be loaded");
  await expect(page.locator("#app")).toHaveAttribute("data-screen", "test");
});
