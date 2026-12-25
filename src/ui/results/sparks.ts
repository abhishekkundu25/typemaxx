/** Sparks off the tip of the line while it is drawn, and a burst where it lands. They fall on the chart. */

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  readonly life: number;
  readonly width: number;
}

/** Pixels per second, twice. */
const GRAVITY = 1500;
/** For the whole length of the line, and where it lands. */
const ALONG = 260;
const BURST = 170;
/** Seconds a spark has the colour of the line before it takes the accent. */
const HOT = 0.12;

const between = (a: number, b: number): number => a + Math.random() * (b - a);

/** For results about to go on the page: it starts with the next frame, and leaves when they do. */
export function throwSparks(results: HTMLElement): void {
  const chart = results.querySelector(".results-lines");
  const line = results.querySelector<SVGPathElement>(".results-line-net");
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!chart || !line || !pen) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  canvas.className = "results-sparks";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  pen.scale(devicePixelRatio, devicePixelRatio);
  pen.lineCap = "round";
  results.append(canvas);

  const theme = getComputedStyle(document.documentElement);
  const hot = theme.getPropertyValue("--text");
  const warm = theme.getPropertyValue("--accent");
  const length = line.getTotalLength();
  let flying: Spark[] = [];
  let drawn = 0;
  let last = performance.now();

  const spray = (
    { x, y }: { x: number; y: number },
    count: number,
    { speed, from, to, life }: { speed: number; from: number; to: number; life: number },
  ) => {
    for (let i = 0; i < count; i++) {
      const angle = between(from, to);
      const v = speed * between(0.25, 1) ** 1.4;
      const [vx, vy] = [Math.cos(angle) * v, Math.sin(angle) * v];
      flying.push({ x, y, vx, vy, age: 0, life: between(0.45, life), width: between(1, 2.5) });
    }
  };

  const frame = (now: number): void => {
    const seconds = Math.min(0.03, (now - last) / 1000);
    last = now;
    const before = drawn;
    drawn = shareDrawn(chart);
    const box = chart.getBoundingClientRect();
    if (drawn > before) {
      const tip = line.getPointAtLength(length * drawn);
      const at = {
        x: box.left + (tip.x / 100) * box.width,
        y: box.top + (tip.y / 100) * box.height,
      };
      // Up and back, as off a wheel. The burst goes to all sides but down.
      const off = { speed: 420, from: -2.95, to: -1.85, life: 0.8 };
      spray(at, Math.round((drawn - before) * ALONG), off);
      if (drawn === 1) spray(at, BURST, { speed: 900, from: -Math.PI, to: 0, life: 1.5 });
    }
    pen.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of flying) {
      s.age += seconds;
      // The air slows them, or the burst would leave the page.
      s.vx *= 1 - 1.5 * seconds;
      s.vy = s.vy * (1 - 0.7 * seconds) + GRAVITY * seconds;
      s.x += s.vx * seconds;
      s.y += s.vy * seconds;
      // They hop on the axis. Beside the chart there is nothing to land on.
      if (s.y > box.bottom && s.x > box.left && s.x < box.right) {
        s.y = box.bottom;
        s.vy *= -between(0.25, 0.45);
        s.vx *= 0.7;
      }
      // Bright until they have landed, and then gone quickly.
      pen.globalAlpha = Math.min(1, Math.max(0, 1 - s.age / s.life) * 2.2);
      pen.strokeStyle = s.age < HOT ? hot : warm;
      pen.lineWidth = s.width;
      pen.beginPath();
      pen.moveTo(s.x, s.y);
      pen.lineTo(s.x - s.vx * 0.02, s.y - s.vy * 0.02);
      pen.stroke();
    }
    flying = flying.filter((s) => s.age < s.life);
    if (canvas.isConnected && (drawn < 1 || flying.length > 0)) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/**
 * How much of the line can be seen, 0..1, from the animation that uncovers it (`results-draw`):
 * `inset(-4px calc(40% - 2px) -4px -4px)` still hides 40 percent. Without one all of it is there.
 */
function shareDrawn(chart: Element): number {
  const hidden = /([\d.]+)%/.exec(getComputedStyle(chart).clipPath)?.[1] ?? "0";
  return 1 - Number(hidden) / 100;
}
