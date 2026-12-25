/** Sparks off the tip of the line while it is drawn, and a burst where it lands. */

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

  const spray = (x: number, y: number, count: number, speed: number, from: number, to: number) => {
    for (let i = 0; i < count; i++) {
      const angle = between(from, to);
      const v = speed * between(0.25, 1);
      const [vx, vy] = [Math.cos(angle) * v, Math.sin(angle) * v];
      flying.push({ x, y, vx, vy, age: 0, life: between(0.4, 1.3), width: between(1, 2.5) });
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
      const x = box.left + (tip.x / 100) * box.width;
      const y = box.top + (tip.y / 100) * box.height;
      // Up and back, as off a wheel. The burst goes to all sides but down.
      spray(x, y, Math.round((drawn - before) * ALONG), 420, -2.95, -1.85);
      if (drawn === 1) spray(x, y, BURST, 900, -Math.PI, 0);
    }
    pen.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of flying) {
      s.age += seconds;
      s.vy += GRAVITY * seconds;
      s.x += s.vx * seconds;
      s.y += s.vy * seconds;
      pen.globalAlpha = Math.max(0, 1 - s.age / s.life);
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
