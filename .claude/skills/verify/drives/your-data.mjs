import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export default {
  about:
    "save everything to a file, erase it after a second ask, refuse a wrong file, bring it back",
  units: ["src/profile", "src/saved", "src/core/custom", "src/core/weeks"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", {
      storage: {
        settings: { mode: "words", count: 10, theme: "nord" },
        custom: { text: "a text of my own", at: 0 },
        weeks: [{ when: 1_700_000_000_000, over: { th: 142 } }],
      },
    });
    const app = page.locator("#app");
    const notice = page.locator(".app-notice");
    const wish = async (name) => {
      await page.keyboard.press("Escape");
      await page.keyboard.type(name);
      await page.keyboard.press("Enter");
    };
    const stored = () =>
      page.evaluate(() =>
        Object.fromEntries(
          ["settings", "history", "model", "custom", "weeks"].map((key) => [
            key,
            JSON.parse(localStorage.getItem(`fettle:${key}`) ?? "null"),
          ]),
        ),
      );
    /** A picture once the menu and the colours have stopped fading. */
    const picture = async (name) => {
      await page.waitForTimeout(500);
      await shot(page, name);
    };
    await expect(page.locator(".stage-line").first()).toBeVisible();
    await page.keyboard.type(await words(page), { delay: 20 });
    await expect(app).toHaveAttribute("data-screen", "results");
    await page.waitForTimeout(450);
    const before = await stored();
    expect(before.history).toHaveLength(1);

    const downloading = page.waitForEvent("download");
    await wish("export");
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^typemaxx.*\.json$/);
    const file = await download.path();
    const saved = JSON.parse(await readFile(file, "utf8"));
    expect(saved.history).toEqual(before.history);
    expect(saved.model).toEqual(before.model);
    expect(saved.custom).toEqual(before.custom);
    expect(saved.weeks).toEqual(before.weeks);
    expect(saved.settings.theme).toBe("nord");

    // While there is still something to lose.
    const bring = async (path) => {
      const choosing = page.waitForEvent("filechooser");
      await wish("import");
      await (await choosing).setFiles(path);
    };
    const wrong = join(dirname(file), "not-an-export.json");
    await writeFile(wrong, '{"shopping":["milk"]}');
    await bring(wrong);
    await expect(notice).toContainText("not a typemaxx export");
    expect(await stored()).toEqual(before);

    // Once only asks.
    await wish("erase");
    expect((await stored()).history).toHaveLength(1);
    await picture("asked-first");
    await page.keyboard.press("Enter");
    await expect(notice).toContainText("Everything is erased");
    const erased = await stored();
    expect(erased.history).toEqual([]);
    expect(erased.model.grams).toEqual({});
    expect(erased.custom.text).toBe("");
    expect(erased.weeks).toEqual([]);
    expect(erased.settings.theme).toBe("quench");
    await picture("erased");

    await bring(file);
    await expect(notice).toContainText("Imported 1 run");
    const allBack = async () => {
      const { settings, ...rest } = await stored();
      const { settings: chosen, ...others } = before;
      expect(rest).toEqual(others);
      // The file holds every setting, also those the typist never touched.
      expect(settings).toMatchObject(chosen);
    };
    await allBack();
    await picture("back-again");
    await page.reload();
    await allBack();
    await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
    await page.locator(".app-statistics").click();
    await expect(page.locator(".statistics-list td.statistics-label")).toHaveText([
      "words 10, english",
    ]);
  },
};
