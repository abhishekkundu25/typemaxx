/** Reads a results case once its keys are live. */
async function results(open, name, options) {
  const page = await open(`/harness/results.html?case=${name}`, options);
  await page.locator(".results").waitFor();
  await page.waitForTimeout(450);
  return page;
}
const calls = (page) => page.evaluate(() => window.calls);
const spill = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

export default {
  about: "finish a push, reached and missed, see the outcome and what the next key brings",
  units: ["src/core/push", "src/ui/results", "src/ui/insights"],
  async drive({ open, shot, expect }) {
    const reached = await results(open, "push-reached");
    await expect(reached.locator("h1")).toContainText(
      "Goal reached. 1.2 s ahead of the 76 wpm marker.",
    );
    await shot(reached, "reached");
    await reached.keyboard.press("Tab");
    expect(await calls(reached)).toEqual(["next"]);

    const missed = await results(open, "push-missed");
    await expect(missed.locator("h1")).toContainText("1.4 s behind the 76 wpm marker.");
    await expect(missed.locator(".results-follows")).toContainText("try 2 of 3");
    await expect(missed.getByRole("button", { name: "same words again" })).toBeVisible();
    await shot(missed, "missed");

    const narrow = await results(open, "push-loose", { viewport: { width: 360, height: 740 } });
    expect(await spill(narrow)).toBeLessThanOrEqual(0);
    await shot(narrow, "narrow");

    const steady = await results(open, "steady");
    await expect(steady.locator("h2")).toHaveText("nothing stands out");
    await shot(steady, "steady");

    const spots = await open("/harness/insights.html?case=rich");
    await expect(spots.locator(".insights-everyday")).toContainText("in every 1,000 characters");
    await shot(spots, "weak-spots");
    const none = await open("/harness/insights.html?case=uncertain");
    await expect(none.locator(".insights-verdict")).toContainText("Nothing stands out");
    await expect(none.getByRole("button", { name: /worst/ })).toHaveCount(0);
    await shot(none, "nothing-stands-out");
  },
};
