import { sampleRuns } from "../../../../src/core/statistics.fixture.ts";

export default {
  about:
    "type a run, find it at the end of nine months of history, look at a stretch of the line and save a copy",
  units: ["src/core/statistics", "src/core/weeks", "src/ui/statistics", "src/profile", "src/saved"],
  async drive({ open, words, shot, expect }) {
    const past = sampleRuns(Date.now() - 60_000);
    const page = await open("/", {
      storage: { settings: { mode: "words", count: 10 }, history: past },
    });
    const app = page.locator("#app");
    const lead = page.locator(".statistics-when p");
    const title = page.locator(".statistics-when h2");

    await page.keyboard.type(await words(page), { delay: 20 });
    await expect(app).toHaveAttribute("data-screen", "results");
    await page.waitForTimeout(450); // The results ignore the tail of the run.
    await page.getByRole("button", { name: "statistics", exact: true }).click();
    await expect(app).toHaveAttribute("data-screen", "statistics");

    // The run just typed is stored, and is the last dot of the line.
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("fettle:history")));
    expect(stored).toHaveLength(past.length + 1);
    const line = page.getByRole("slider", { name: "speed over time" });
    await line.focus();
    await page.keyboard.press("End");
    await expect(lead).toContainText(`${Math.round(stored.at(-1).wpm)} wpm`);
    await expect(lead).toContainText("words 10, english");
    await page.locator(".statistics h1").click();
    await page.waitForTimeout(1000); // The line draws itself in.
    await shot(page, "three-months");

    // A stretch from the middle of the line, and the figures answer to it.
    const speed = page.locator(".statistics-value").first();
    await page.getByRole("button", { name: "all", exact: true }).click();
    const all = [await title.textContent(), await speed.textContent()];
    const { x, y, width, height } = await line.boundingBox();
    await page.mouse.move(x + width * 0.2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.4, y + height / 2, { steps: 5 });
    await page.mouse.up();
    await page.mouse.move(x + 10, y - 100);
    await expect(lead).toContainText("plain run");
    await expect(title).toContainText(" to ");
    expect(await title.textContent()).not.toBe(all[0]);
    expect(await speed.textContent()).not.toBe(all[1]);
    await shot(page, "stretch");

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "save a copy" }).click();
    expect((await downloading).suggestedFilename()).toMatch(/^typemaxx-\d{4}-\d\d-\d\d\.json$/);

    await page.keyboard.press("Escape");
    await expect(app).toHaveAttribute("data-screen", "test");

    const phone = await open("/", {
      storage: { history: past },
      viewport: { width: 390, height: 844 },
    });
    await phone.getByRole("button", { name: "statistics", exact: true }).click();
    await expect(phone.locator(".statistics-value").first()).toBeVisible();
    await phone.waitForTimeout(1000);
    await shot(phone, "phone");
  },
};
