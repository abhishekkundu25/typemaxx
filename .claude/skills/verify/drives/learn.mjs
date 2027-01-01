export default {
  about:
    "scroll below the words, open a page, hear the creamy sound there and go into a mode from it",
  units: ["src/learn", "src/settings"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { storage: { settings: { mode: "words", count: 10 } } });
    const heading = page.getByRole("heading", { level: 1 });
    await expect(page.locator(".stage-line").first()).toBeVisible();
    await expect(heading).not.toBeInViewport();
    await page.getByRole("link", { name: "about", exact: true }).click();
    await expect(heading).toBeInViewport();
    await shot(page, "about");

    // The rest of the bottom line leaves the page alone and opens elsewhere.
    for (const [name, to] of [
      ["feedback", /\/typemaxx\/issues\/new$/],
      ["credits", /\/typemaxx#credits$/],
      [/^v\d+\.\d+(\.[1-9]\d*)?$/, /\/typemaxx\/releases$/],
    ]) {
      const link = page.locator(".app-foot").getByRole("link", { name });
      await expect(link).toHaveAttribute("href", to);
      await expect(link).toHaveAttribute("target", "_blank");
    }

    // Typing from down there brings the words back.
    await page.keyboard.type((await words(page)).slice(0, 2), { delay: 20 });
    await expect(page.locator(".stage-view")).toBeInViewport();
    await expect(page.locator("#about")).toHaveCSS("opacity", "0");

    // On the results too, and the results stay.
    await page.keyboard.press("Tab");
    await page.keyboard.type(await words(page), { delay: 15 });
    await expect(page.locator("#app")).toHaveAttribute("data-screen", "results");
    await page.getByRole("link", { name: "about", exact: true }).click();
    await expect(page.locator("#about-title")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".results-wpm")).toBeAttached();
    await shot(page, "about-on-results");

    await page.goto(new URL("/learn/creamy-keyboard-sounds/", page.url()).href);
    const recording = page.waitForResponse(/creamy.*\.flac/);
    await page.getByLabel("Type anything").click();
    await recording;
    await page.keyboard.type("creamy", { delay: 40 });
    await expect(page.getByLabel("Type anything")).toHaveValue("creamy");
    await shot(page, "sounds");

    await page.getByRole("contentinfo").getByRole("link", { name: "Read ahead" }).click();
    await page.getByRole("link", { name: "Start ahead mode" }).click();
    await expect(page.locator(".app-mode[aria-current=true]")).toHaveText("ahead");
    await expect(page.locator("[data-veil]").first()).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
    await shot(page, "into-ahead");
  },
};
