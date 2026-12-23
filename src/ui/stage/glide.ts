/** Movement that keeps its speed when the target moves on, so steady typing is one steady glide. */

export interface Motion {
  readonly at: number;
  /** Per millisecond. */
  readonly speed: number;
}

/** Stiffness, per millisecond. Higher arrives sooner; lower flows more. */
export const CARET = 0.035;
export const SCROLL = 0.024;

/** A critically damped spring, solved exactly: any frame rate gives the same path. */
export function follow(from: Motion, target: number, ms: number, stiffness: number): Motion {
  const gap = from.at - target;
  const pull = from.speed + stiffness * gap;
  const fade = Math.exp(-stiffness * ms);
  return {
    at: target + (gap + pull * ms) * fade,
    speed: (from.speed - stiffness * pull * ms) * fade,
  };
}

export interface Glide {
  to(target: number): void;
  /** Goes there at once. */
  jump(target: number): void;
  stop(): void;
}

/** The first frame after a key already moves, or every key would show a frame late. */
const FIRST = 8;
/** In pixels, and pixels per millisecond: less than anyone can see. */
const NEAR = 0.1;
const SLOW = 0.005;

/** Moves one number through `draw`, once a frame and only while there is a way to go. */
export function createGlide(stiffness: number, draw: (at: number) => void): Glide {
  let motion: Motion = { at: 0, speed: 0 };
  let target = 0;
  let frame = 0;
  let last = 0;

  const move = (now: number) => {
    motion = follow(motion, target, last === 0 ? FIRST : now - last, stiffness);
    last = now;
    if (Math.abs(motion.at - target) < NEAR && Math.abs(motion.speed) < SLOW) glide.jump(target);
    else {
      draw(motion.at);
      frame = requestAnimationFrame(move);
    }
  };

  const glide: Glide = {
    to(next) {
      target = next;
      if (frame !== 0) return;
      last = 0;
      frame = requestAnimationFrame(move);
    },
    jump(next) {
      glide.stop();
      target = next;
      motion = { at: next, speed: 0 };
      draw(next);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
  return glide;
}
