import { parseSettings } from "../settings/schema.ts";
import { applyAppearance } from "../ui/theme/theme.ts";

/** The pages wear the theme the visitor types in. */
try {
  const settings = parseSettings(JSON.parse(localStorage.getItem("fettle:settings") ?? "null"));
  applyAppearance({ ...settings, font: "spline sans mono" });
} catch {}
