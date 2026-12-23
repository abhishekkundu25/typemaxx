/** The numbers above the words. Every one sits in a slot as wide as it can get. */
export interface Live {
  readonly el: HTMLElement;
  /** A fresh run: `count` out of `total` words, or `total` seconds left when `count` is absent. */
  reset(kind: "clock" | "text", total: number): void;
  update(count: number, wpm: number | undefined): void;
}

export function createLive(): Live {
  const el = document.createElement("div");
  el.className = "stage-live";
  const part = (className: string) => {
    const node = document.createElement("span");
    node.className = className;
    return node;
  };
  const count = part("stage-count");
  const pad = part("stage-pad");
  pad.setAttribute("aria-hidden", "true");
  const value = document.createElement("span");
  const of = part("stage-of");
  const speed = part("stage-speed");
  const wpm = part("stage-wpm");
  count.append(pad, value, of);
  speed.append(wpm, " wpm");
  el.append(count, speed);

  let digits = 1;
  const write = (node: HTMLElement, text: string) => {
    if (node.textContent !== text) node.textContent = text;
  };
  const update: Live["update"] = (n, rate) => {
    const text = String(n);
    write(value, text);
    write(pad, "0".repeat(Math.max(0, digits - text.length)));
    if (rate !== undefined) write(wpm, String(Math.round(rate)));
    speed.classList.toggle("stage-speed--on", rate !== undefined);
  };
  return {
    el,
    reset(kind, total) {
      digits = String(total).length;
      write(of, kind === "text" ? `/${total}` : "");
      update(kind === "text" ? 0 : total, undefined);
    },
    update,
  };
}
