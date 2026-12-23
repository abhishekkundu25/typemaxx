const PACE = 60;

export default {
  about: "race the marker: wait at the start, fall behind it, pass it, finish",
  units: ["src/ui/stage"],
  async drive({ open, shot, expect }) {
    for (const [name, theme] of [
      ["dark", "quench"],
      ["light", "porcelain"],
    ]) {
      const page = await open(`/harness/stage.html?text=targets&pace=${PACE}`);
      await page.evaluate(async (id) => {
        const { applyAppearance } = await import("/src/ui/theme/theme.ts");
        applyAppearance({ theme: id, font: "spline sans mono", size: "medium" });
        await document.fonts.ready;
      }, theme);
      const marker = page.locator(".stage-marker");
      const gap = () =>
        page.evaluate(() => {
          const left = (selector) => document.querySelector(selector).getBoundingClientRect().left;
          return left(".stage-marker") - left(".stage-caret");
        });
      await expect(marker).toBeInViewport();
      expect(Math.abs(await gap())).toBeLessThan(2);

      await page.keyboard.type("people");
      await expect.poll(gap).toBeLessThan(0);
      await expect.poll(gap).toBeGreaterThan(60);
      await shot(page, `${name}-marker-ahead`);
      await page.keyboard.type(" oftxn think about the small house");
      await expect.poll(gap).toBeLessThan(-60);
      await shot(page, `${name}-marker-behind`);

      const rest = await page.evaluate(() => window.harness.texts.targets.words.slice(7).join(" "));
      await page.keyboard.type(` ${rest}`);
      await expect.poll(() => page.evaluate(() => window.harness.finishes)).toBe(1);
      await expect(marker).toBeHidden();
    }
  },
};
