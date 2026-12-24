import { playKey, prepareSound } from "../ui/sound/sound.ts";
import "./theme.ts";

/** The field on the page about creamy sounds plays what the typing test plays. */
const field = document.querySelector<HTMLTextAreaElement>("#try-creamy");
field?.addEventListener("focus", () => prepareSound("creamy"), { once: true });
field?.addEventListener("beforeinput", (event) => {
  if (event.inputType === "deleteContentBackward") playKey("creamy", "Backspace", true);
  else if (event.data?.length === 1) playKey("creamy", event.data, true);
  else if (event.inputType === "insertLineBreak") playKey("creamy", " ", true);
});
