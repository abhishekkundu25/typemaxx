export default {
  about: "type a text with mistakes, read the results, look at the weak spots, go back",
  units: ["src/core/session", "src/core/metrics", "src/ui/stage", "src/ui/results"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { storage: { settings: { mode: "words", count: 10 } } });
    const app = page.locator("#app");
    await expect(page.locator(".stage-line").first()).toBeVisible();
    const text = await words(page);

    await page.keyboard.type("~");
    await expect(page.locator(".stage-bad")).toHaveCount(1);
    await page.keyboard.press("Backspace");
    await expect(page.locator(".stage-bad")).toHaveCount(0);
    await page.keyboard.type(text.slice(0, 12), { delay: 30 });
    await expect(app).toHaveClass(/app--typing/);
    await shot(page, "typing");
    await page.keyboard.type(text.slice(12), { delay: 30 });

    await expect(app).toHaveAttribute("data-screen", "results");
    await expect(page.locator(".results-standing")).toContainText("Your first run of this kind");
    await shot(page, "results");
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("fettle:history")));
    expect(kept).toHaveLength(1);

    await page.waitForTimeout(450);
    await page.keyboard.press("w");
    await expect(app).toHaveAttribute("data-screen", "weak spots");
    await page.keyboard.press("Backspace");
    await expect(app).toHaveAttribute("data-screen", "test");
    expect(await words(page)).not.toBe(text);
  },
};
