import { WORDS } from "../../../../src/core/text.fixture.ts";
import { seeded, typeAs } from "../../../../src/core/weakness.fixture.ts";
import { EMPTY_MODEL, learn } from "../../../../src/core/weakness.ts";

/** What typemaxx knows after a typist's first 20 runs of 50 words. */
function past(typist) {
  const random = seeded(4);
  let model = EMPTY_MODEL;
  for (let run = 0; run < 20; run++) {
    const words = Array.from({ length: 50 }, () => WORDS[Math.floor(random() * WORDS.length)]);
    model = learn(model, words, typeAs(typist, words, random));
  }
  return model;
}

const settings = { mode: "time", words: "english 1k", count: 25 };

export default {
  about:
    "adapt trains a pair that is really slow, then rests; a drill goes for it; an even typist gets ordinary text",
  units: ["src/core/weakness", "src/core/usage", "src/core/text", "src/ui/insights"],
  async drive({ open, words, shot, expect }) {
    /** A picture once the words have faded in. */
    const picture = async (page, name) => {
      await expect(page.locator(".stage-hint")).toHaveCSS("opacity", "0");
      await expect(page.locator(".stage-sheet")).toHaveCSS("opacity", "1");
      await shot(page, name);
    };
    const weak = await open("/", { storage: { settings, model: past({ slow: { th: 1.8 } }) } });
    const app = weak.locator("#app");
    await weak.getByRole("button", { name: "adapt", exact: true }).click();
    await expect(weak.locator(".app-target")).toHaveText(["th"]);
    const training = (await words(weak)).split(" ");
    expect(training.filter((word) => word.includes("th")).length).toBeGreaterThanOrEqual(18);
    await picture(weak, "weak");

    // Still slow at th, and only there.
    for (const part of training.join(" ").split(/(?<=t)(?=h)/)) {
      await weak.keyboard.type(part, { delay: 15 });
      await weak.waitForTimeout(40);
    }
    await expect(app).toHaveAttribute("data-screen", "results");
    await expect(weak.getByRole("button", { name: "next, ordinary text" })).toBeVisible();
    await weak.waitForTimeout(450);
    await weak.keyboard.press("w");
    await expect(weak.locator(".insights-gram-hero")).toHaveText("th");
    await expect(weak.locator(".insights-everyday")).toContainText("in every 1,000 characters");
    await shot(weak, "weak-spots");
    await weak.keyboard.press("Escape");
    await expect(weak.locator(".app-purpose")).toHaveText("ordinary text");

    await weak.locator(".app-weak").click();
    await weak.keyboard.press("5");
    await weak.keyboard.press("Enter");
    await expect(weak.locator(".app-about")).toContainText("drill");
    const [bare, ...held] = (await words(weak)).split(" ");
    expect(bare).toBe("th");
    for (const word of held.slice(0, 3)) expect(word).toMatch(/.th|th./);
    await picture(weak, "drill");

    const even = await open("/", { storage: { settings, model: past({}) } });
    await even.getByRole("button", { name: "adapt", exact: true }).click();
    await expect(even.locator(".stage-line").first()).toBeVisible();
    await expect(even.locator(".app-target")).toHaveCount(0);
    await expect(even.locator(".app-purpose")).toContainText("nothing stands out");
    const ordinary = (await words(even)).split(" ");
    expect(ordinary).toHaveLength(25);
    expect(new Set(ordinary).size).toBeGreaterThan(18);
    await picture(even, "even");
  },
};
