/** Five ordinary runs, fast enough that a marker just above them ends a short text in seconds. */
const run = { label: "words 10, english", wpm: 300, raw: 300, accuracy: 1, consistency: 0.9 };
const history = Array.from({ length: 5 }, (_, i) => ({ ...run, when: i + 1, duration: 2000 }));
const settings = { mode: "words", count: 10 };

export default {
  about: "fall behind the marker, get the same words again, beat it, then an easy run",
  units: ["src/core/push", "src/ui/stage", "src/ui/results"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { storage: { settings, history } });
    const app = page.locator("#app");
    const about = page.locator(".app-about");
    const marker = page.locator(".stage-marker");
    const finish = async (delay) => {
      const text = await words(page);
      await page.keyboard.type(text, { delay });
      await expect(app).toHaveAttribute("data-screen", "results");
      await page.waitForTimeout(450);
      return text;
    };
    await page.getByRole("button", { name: "push", exact: true }).click();
    await expect(about).toContainText("stay ahead of 302 wpm");
    await expect(marker).toBeInViewport();

    const first = await words(page);
    const place = async () => (await marker.boundingBox())?.x ?? 0;
    const start = await place();
    await page.keyboard.type(first.slice(0, 4), { delay: 60 });
    await page.waitForTimeout(250);
    // At 302 wpm it passes 25 letters a second.
    expect(await place()).toBeGreaterThan(start + 40);
    await shot(page, "marker-ahead");
    await page.keyboard.type(first.slice(4), { delay: 60 });
    await expect(page.locator(".results-standing")).toContainText(
      /goal 302\. You finished .* behind/,
    );
    await expect(page.locator(".results-follows")).toContainText("try 2 of 3");
    await page.waitForTimeout(450);
    await shot(page, "missed");

    await page.keyboard.press("Tab");
    await expect(about).toContainText("try 2 of 3");
    expect(await words(page)).toBe(first);
    await finish(5);
    await expect(page.locator(".results-standing")).toContainText("Goal reached: ");
    await shot(page, "reached");
    const kept = await page.evaluate(() => ({
      pushes: JSON.parse(localStorage.getItem("fettle:history")).flatMap((r) => r.push ?? []),
      model: localStorage.getItem("fettle:model"),
    }));
    expect(kept.pushes).toEqual([
      { goal: 302, reached: false },
      { goal: 302, reached: true },
    ]);
    expect(kept.model).toBeNull();

    await page.keyboard.press("Tab");
    await expect(about).toContainText("easy run");
    await expect(marker).toHaveCount(0);
    await finish(20);
    await expect(page.locator(".results-label")).toHaveText("words 10, english");
    await expect(page.getByRole("button", { name: /next, push to 304 wpm/ })).toBeVisible();
  },
};
