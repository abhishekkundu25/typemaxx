import { expect, test } from "vitest";
import { settingsFromLink } from "./link.ts";

test("a link can choose a mode and a sound that exist, and nothing else", () => {
  expect(settingsFromLink("?mode=ahead")).toEqual({ mode: "ahead" });
  expect(settingsFromLink("?sound=creamy&mode=adapt")).toEqual({ mode: "adapt", sound: "creamy" });
  expect(settingsFromLink("?mode=zen&sound=1&theme=nord&utm_source=x")).toEqual({});
  expect(settingsFromLink("")).toEqual({});
});
