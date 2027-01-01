export default {
  about:
    "type a text with mistakes, read the results, look at the weak spots, go back; a best throws sparks",
  units: ["src/core/session", "src/core/metrics", "src/ui/stage", "src/ui/results"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { storage: { settings: { mode: "words", count: 25 } } });
    const app = page.locator("#app");
    await expect(page.locator(".stage-line").first()).toBeVisible();
    const text = await words(page);

    const begun = Date.now();
    await page.keyboard.type("~");
    await expect(page.locator(".stage-bad")).toHaveCount(1);
    await page.keyboard.press("Backspace");
    await expect(page.locator(".stage-bad")).toHaveCount(0);
    await page.keyboard.type(text.slice(0, 12), { delay: 20 });
    await expect(app).toHaveClass(/app--typing/);
    await shot(page, "typing");
    await page.keyboard.type(text.slice(12), { delay: 20 });

    await expect(app).toHaveAttribute("data-screen", "results");
    await expect(page.locator(".results-standing")).toContainText("Your first run of this kind");
    await expect(page.locator(".results-chart")).toBeVisible();
    await shot(page, "results");
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("fettle:history")));
    expect(kept).toHaveLength(1);
    // Five characters are a word, and every one was right in the end.
    const [{ wpm, duration }] = kept;
    expect(wpm).toBeCloseTo(text.length / 5 / (duration / 60_000), 5);
    expect(duration).toBeGreaterThan(text.length * 20);
    expect(duration).toBeLessThan(Date.now() - begun);
    await expect(page.locator(".results-wpm")).toHaveText(String(Math.round(wpm)));

    await page.waitForTimeout(450);
    await page.keyboard.press("w");
    await expect(app).toHaveAttribute("data-screen", "weak spots");
    await page.keyboard.press("Escape");
    await expect(app).toHaveAttribute("data-screen", "test");
    expect(await words(page)).not.toBe(text);

    // Three slow runs of the kind, then a best.
    const slow = (when) => ({
      when,
      label: "words 25, english",
      wpm: 20,
      raw: 20,
      accuracy: 1,
      consistency: 0.8,
      duration: 30_000,
    });
    const better = await open("/", {
      storage: { settings: { mode: "words", count: 25 }, history: [1, 2, 3].map(slow) },
    });
    await expect(better.locator(".stage-line").first()).toBeVisible();
    await better.keyboard.type(await words(better), { delay: 20 });
    await expect(better.locator(".results-sparks")).toBeAttached();
    await expect(better.locator(".results-standing")).toContainText("Your best yet");
    await better.waitForTimeout(500);
    await shot(better, "sparks");
    await expect(better.locator(".results-sparks")).toHaveCount(0, { timeout: 8000 });
  },
};
