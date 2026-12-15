import type { Point, PlanObject } from './model';

export type Segment = {
  id: string;
  a: Point;
  b: Point;
  thickness: number;
  loadBearing: boolean;
};
type Cell = { x: number; y: number; w: number; h: number };
export type Region = {
  wallIds: string[];
  cells: Cell[];
  area: number;
  label: Point;
};

function sorted(values: number[]) {
  return Array.from(new Set(values)).sort((a, b) => a - b);
}

// Розбиваємо площину лише по гранях стін. Розмір сітки не залежить від масштабу чи довжини стін.
export function regions(walls: Segment[]): Region[] {
  if (walls.length < 4) return [];
  const boxes = walls.map(({ id, a, b, thickness }) => {
    const r = thickness / 2;
    return {
      id,
      left: Math.min(a.x, b.x) - r,
      right: Math.max(a.x, b.x) + r,
      top: Math.min(a.y, b.y) - r,
      bottom: Math.max(a.y, b.y) + r,
    };
  });
  const xs = sorted(boxes.flatMap((b) => [b.left, b.right]));
  const ys = sorted(boxes.flatMap((b) => [b.top, b.bottom]));
  const cols = xs.length - 1,
    rows = ys.length - 1;
  const blocked = new Map<number, string>();
  for (const box of boxes) {
    const endX = xs.indexOf(box.right),
      endY = ys.indexOf(box.bottom);
    for (let y = ys.indexOf(box.top); y < endY; y++)
      for (let x = xs.indexOf(box.left); x < endX; x++)
        blocked.set(y * cols + x, box.id);
  }
  const seen = new Set<number>();
  const result: Region[] = [];
  for (let start = 0; start < cols * rows; start++) {
    if (seen.has(start) || blocked.has(start)) continue;
    const stack = [start],
      ids = new Set<string>(),
      cells: Cell[] = [];
    seen.add(start);
    let open = false,
      area = 0,
      cx = 0,
      cy = 0;
    while (stack.length) {
      const i = stack.pop()!,
        x = i % cols,
        y = Math.floor(i / cols);
      const w = xs[x + 1] - xs[x],
        h = ys[y + 1] - ys[y];
      cells.push({ x: xs[x], y: ys[y], w, h });
      area += w * h;
      cx += (xs[x] + w / 2) * w * h;
      cy += (ys[y] + h / 2) * w * h;
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
          open = true;
          continue;
        }
        const j = ny * cols + nx;
        const id = blocked.get(j);
        if (id) ids.add(id);
        else if (!seen.has(j)) {
          seen.add(j);
          stack.push(j);
        }
      }
    }
    if (open || ids.size < 4) continue;
    const center = { x: cx / area, y: cy / area };
    const largest = cells.reduce((p, c) => (p.w * p.h > c.w * c.h ? p : c));
    const inside = cells.some(
      (c) =>
        center.x >= c.x &&
        center.x <= c.x + c.w &&
        center.y >= c.y &&
        center.y <= c.y + c.h,
    );
    result.push({
      wallIds: [...ids].sort(),
      cells,
      area: area / 10000,
      label: inside
        ? center
        : { x: largest.x + largest.w / 2, y: largest.y + largest.h / 2 },
    });
  }
  return result;
}
export const usages: Record<
  Extract<PlanObject, { kind: 'room' }>['usage'],
  [string, string]
> = {
  other: ['Кімната', '#e3e6eb'],
  living: ['Вітальня', '#f3c99f'],
  bedroom: ['Спальня', '#c9c0eb'],
  kitchen: ['Кухня', '#f3b3ae'],
  hall: ['Коридор', '#e6d7bb'],
  bathroom: ['Ванна', '#b9d8ef'],
};
