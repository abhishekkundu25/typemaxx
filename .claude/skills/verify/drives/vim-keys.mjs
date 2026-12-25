import { readFileSync } from "node:fs";
import { sampleRuns } from "../../../../src/core/statistics.fixture.ts";

/** What real typing left behind, so that there are grams to move between. */
const saved = new URL("../../../../tests/saved/v0.8.1.json", import.meta.url);
const model = JSON.parse(JSON.parse(readFileSync(saved, "utf8")).storage["fettle:model"]);

export default {
  about:
    "switch vim keys on, then change a theme, pick a weak spot and read the statistics by them",
  units: ["src/ui/vim", "src/settings"],
  async drive({ open, words, shot, expect }) {
    const storage = {
      settings: { mode: "words", count: 10 },
      model,
      history: sampleRuns(Date.now() - 60_000),
    };
    const page = await open("/", { storage });
    const app = page.locator("#app");
    const menu = page.getByRole("dialog", { name: "menu" });
    const hint = page.locator(".menu-hint");
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("fettle:settings")));

    await expect(page.locator(".stage-line").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.type("vim");
    await page.keyboard.press("Enter");
    await expect(hint).toContainText("j k move");
    expect((await stored()).vim).toBe(true);
    await page.keyboard.type("gg");
    await page.keyboard.press("l");
    expect((await stored()).theme).toBe("blueprint");
    await page.waitForTimeout(200); // The menu fades in.
    await shot(page, "menu-moving");
    await page.keyboard.type("/nord");
    await shot(page, "menu-finding");
    await page.keyboard.press("Enter");
    expect((await stored()).theme).toBe("nord");
    await page.keyboard.press("q");
    await expect(menu).toBeHidden();

    // The typing is what it was.
    await page.keyboard.type(await words(page), { delay: 50 });
    await expect(app).toHaveAttribute("data-screen", "results");
    await page.waitForTimeout(450); // The results ignore the tail of the run.
    await page.keyboard.press("l");
    await expect(page.locator(".results-when")).toContainText("at ");

    await page.keyboard.press("w");
    await expect(app).toHaveAttribute("data-screen", "weak spots");
    await page.keyboard.type("/th");
    await expect(page.locator(".insights-gram-hero")).toHaveText("th");
    await shot(page, "weak-spots-finding");
    await page.keyboard.press("Space");
    await page.keyboard.type("jl");
    const gram = await page.locator(".insights-gram-hero").textContent();
    await page.keyboard.type("/th");
    await page.keyboard.press("Escape");
    await expect(page.locator(".insights-gram-hero")).toHaveText(gram);
    await expect(page.locator(".insights-gram-hero")).not.toHaveText("th");
    await expect(page.locator(".insights-picks")).toHaveText("th");
    await shot(page, "weak-spots-moving");
    await page.keyboard.press("q");
    await expect(app).toHaveAttribute("data-screen", "test");
    await page.locator(".app-weak").click();
    await expect(page.locator(".insights-picks")).toHaveText("th");

    await page.getByRole("button", { name: "statistics", exact: true }).click();
    await expect(app).toHaveAttribute("data-screen", "statistics");
    const title = page.locator(".statistics-when h2");
    const latest = await title.textContent();
    await page.keyboard.press("h");
    await expect(title).not.toHaveText(latest);
    await page.waitForTimeout(1000); // The line draws itself in.
    await shot(page, "statistics");

    const small = await open("/", {
      storage: { ...storage, settings: { ...storage.settings, vim: true } },
      viewport: { width: 390, height: 844 },
    });
    await small.keyboard.press("Escape");
    await expect(small.locator(".menu-hint")).toBeVisible();
    await small.waitForTimeout(200);
    await shot(small, "menu-narrow");
    await small.keyboard.press("q");
    await small.locator(".app-weak").click();
    await small.keyboard.type("/th");
    await expect(small.locator(".insights-keys")).toContainText("th");
    await shot(small, "weak-spots-narrow");
  },
};
