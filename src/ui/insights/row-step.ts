export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const middle = (b: Box): number => (b.left + b.right) / 2;

/**
 * Index of the box one visual row up or down from `boxes[from]`, as near as possible to straight
 * below or above. Works across rows of any size, so one set of arrows covers keys and lists.
 */
export function rowStep(boxes: readonly Box[], from: number, direction: -1 | 1): number {
  const start = boxes[from];
  if (!start) return from;
  const distance = (b: Box): number =>
    direction === 1 ? b.top - start.bottom : start.top - b.bottom;
  const ahead = boxes.flatMap((box, i) =>
    distance(box) >= -1 ? [{ box, i, gap: distance(box) }] : [],
  );
  const closest = ahead.reduce<(typeof ahead)[number] | undefined>(
    (best, b) => (best === undefined || b.gap < best.gap ? b : best),
    undefined,
  );
  if (!closest) return from;
  const row = ahead.filter(
    ({ box }) => box.top < closest.box.bottom && box.bottom > closest.box.top,
  );
  const off = (b: Box): number => Math.abs(middle(b) - middle(start));
  return row.reduce((best, b) => (off(b.box) < off(best.box) ? b : best)).i;
}
