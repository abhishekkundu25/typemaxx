import { expect, type Page, test } from "@playwright/test";
import pkg from "../../package.json" with { type: "json" };
import { PAGES } from "../../src/learn/shell.ts";

const about = (page: Page) => page.locator("#about");
const app = (page: Page) => page.locator("#app");
async function home(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.locator(".stage-line").first()).toBeVisible();
}

test("typing comes first: the explanation is below the first screen", async ({ page }) => {
  await home(page);
  const { height = 0 } = page.viewportSize() ?? {};
  expect((await about(page).boundingBox())?.y).toBeGreaterThanOrEqual(height);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.keyboard.type("a");
  await expect(app(page)).toHaveClass(/app--typing/);
  await expect(about(page)).toHaveCSS("opacity", "0");
});

test("the bottom line says which version this is, and leads to what is new", async ({ page }) => {
  await home(page);
  const link = page.locator(".app-foot").getByRole("link", { name: /^v\d/ });
  // As the tags are written: v0.9, v0.8.1.
  await expect(link).toHaveText(/^v\d+\.\d+(\.[1-9]\d*)?$/);
  expect([pkg.version, pkg.version.replace(/\.0$/, "")]).toContain(
    (await link.textContent())?.slice(1),
  );
  await expect(link).toHaveAttribute("href", /\/typemaxx\/releases$/);
});

test("whoever read on and types has the words back in view, with nothing lost", async ({
  page,
}) => {
  await home(page);
  await page.getByRole("link", { name: "about", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  const text = (await page.locator("#stage-text").textContent()) ?? "";
  await page.keyboard.type(text.slice(0, 3), { delay: 20 });
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator(".stage-view")).toBeInViewport();
  await expect(page.locator(".stage-ok")).toHaveCount(text.slice(0, 3).replaceAll(" ", "").length);
});

test("the other screens keep their own words", async ({ page }) => {
  await home(page);
  for (const name of ["weak spots", "statistics"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(app(page)).toHaveAttribute("data-screen", name);
    await expect(about(page)).toBeHidden();
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await page.keyboard.press("Backspace");
    await expect(about(page)).toBeAttached();
  }
});

test("a link into a mode opens it once, and is not asked again", async ({ page }) => {
  await home(page, "/?mode=words&sound=creamy&theme=nord");
  await expect(page.locator(".app-mode[aria-current=true]")).toHaveText("words");
  await expect(page.locator(".app-sound")).toHaveText("sound creamy");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(15, 43, 47)");
  expect(new URL(page.url()).search).toBe("");
  await page.getByRole("button", { name: "quote", exact: true }).click();
  await page.reload();
  await expect(page.locator(".app-mode[aria-current=true]")).toHaveText("quote");
});

for (const { path, name } of PAGES) {
  test(`${path} opens, fits a phone and leads on`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("response", (r) => r.status() >= 400 && problems.push(r.url()));
    await page.addInitScript(() =>
      localStorage.setItem("fettle:settings", JSON.stringify({ theme: "porcelain" })),
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    await page.getByRole("link", { name }).click();
    await expect(page.locator("h1")).toBeVisible();
    // The theme the visitor types in.
    await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 248, 251)");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    for (const table of await page.locator(".learn-scroll").all()) {
      expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    }
    await page.locator(".learn-go").first().click();
    await expect(page.locator(".stage-line").first()).toBeVisible();
    expect(problems).toEqual([]);
  });
}

test("the creamy page sounds while somebody types on it", async ({ page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    Object.assign(window, { sounds: 0 });
    AudioBufferSourceNode.prototype.start = function (...a) {
      (window as unknown as { sounds: number }).sounds++;
      start.apply(this, a);
    };
  });
  const loaded = page.waitForResponse(/creamy\.flac$/);
  await page.goto("/learn/creamy-keyboard-sounds/");
  await page.getByLabel("Type anything").focus();
  await loaded;
  const sounds = () => page.evaluate(() => (window as unknown as { sounds: number }).sounds);
  await page.keyboard.press("a");
  await expect.poll(sounds).toBeGreaterThan(0);
  await page.waitForTimeout(200);
  const before = await sounds();
  await page.keyboard.type("bc", { delay: 60 });
  await page.keyboard.press("Backspace");
  await expect.poll(sounds).toBe(before + 6);
  await expect(page.getByLabel("Type anything")).toHaveValue("ab");
});
