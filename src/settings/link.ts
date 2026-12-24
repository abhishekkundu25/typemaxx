import { SCHEMA, type Settings } from "./schema.ts";

/**
 * What a link asks for: `/?mode=ahead` or `/?sound=creamy`, as the pages in learn/ do. Only these
 * two, and only values that exist. Everything else in an address is ignored.
 */
export function settingsFromLink(search: string): Partial<Pick<Settings, "mode" | "sound">> {
  const query = new URLSearchParams(search);
  const mode = SCHEMA.mode.options.find((o) => o === query.get("mode"));
  const sound = SCHEMA.sound.options.find((o) => o === query.get("sound"));
  return { ...(mode && { mode }), ...(sound && { sound }) };
}
