import type { Point, PlanObject } from './model';

export type Segment = {
  id: string;
  a: Point;
  b: Point;
  thickness: number;
  loadBearing: boolean;
  capA?: number;
  capB?: number;
};
// На Т-стику перегородка закінчується на осі наскрізної стіни.
// На куті продовжуємо її до зовнішньої грані суміжної стіни.
export function joinedWalls(walls: Segment[]): Segment[] {
  const junctions = new Map<string, Segment[]>();
  const key = (p: Point) => p.x + ',' + p.y;
  for (const w of walls)
    for (const p of [w.a, w.b]) {
      const k = key(p);
      const list = junctions.get(k);
      if (list) list.push(w);
      else junctions.set(k, [w]);
    }
  function cap(p: Point, w: Segment) {
    const joint = junctions.get(key(p))!;
    if (joint.length === 1) return w.thickness / 2;
    if (joint.length > 2) return 0;
    const other = joint[0] === w ? joint[1] : joint[0];
    return (other.a.x === other.b.x) === (w.a.x === w.b.x)
      ? 0
      : other.thickness / 2;
  }
  return walls.map((w) => ({ ...w, capA: cap(w.a, w), capB: cap(w.b, w) }));
}
export function wallBounds({
  a,
  b,
  thickness,
  capA = thickness / 2,
  capB = thickness / 2,
}: Segment) {
  const r = thickness / 2;
  return {
    left: a.x === b.x ? a.x - r : a.x < b.x ? a.x - capA : b.x - capB,
    right: a.x === b.x ? a.x + r : a.x < b.x ? b.x + capB : a.x + capA,
    top: a.y === b.y ? a.y - r : a.y < b.y ? a.y - capA : b.y - capB,
    bottom: a.y === b.y ? a.y + r : a.y < b.y ? b.y + capB : a.y + capA,
  };
}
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
  const boxes = walls.map((wall) => ({ wall, ...wallBounds(wall) }));
  const xs = sorted(boxes.flatMap((b) => [b.left, b.right]));
  const ys = sorted(boxes.flatMap((b) => [b.top, b.bottom]));
  const cols = xs.length - 1,
    rows = ys.length - 1;
  const blocked = new Map<number, Segment[]>();
  for (const box of boxes) {
    const endX = xs.indexOf(box.right),
      endY = ys.indexOf(box.bottom);
    for (let y = ys.indexOf(box.top); y < endY; y++)
      for (let x = xs.indexOf(box.left); x < endX; x++) {
        const key = y * cols + x;
        const occupants = blocked.get(key);
        if (occupants) occupants.push(box.wall);
        else blocked.set(key, [box.wall]);
      }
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
        const adjacent = blocked.get(j);
        if (adjacent) {
          // Торці перекриваються на стиках. До контуру належить тільки
          // відрізок, чия бічна грань межує з кімнатою вздовж своєї осі.
          for (const { id, a, b } of adjacent) {
            const horizontal = a.y === b.y;
            if (horizontal !== (nx === x)) continue;
            const axis = horizontal ? 'x' : 'y';
            const lo = horizontal ? xs[x] : ys[y];
            const hi = horizontal ? xs[x + 1] : ys[y + 1];
            if (
              lo < Math.max(a[axis], b[axis]) &&
              hi > Math.min(a[axis], b[axis])
            )
              ids.add(id);
          }
        } else if (!seen.has(j)) {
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
  hall: ['Передпокій', '#e6d7bb'],
  wc: ['Туалет', '#cecbef'],
  bathroom: ['Суміщений санвузол', '#b9d8ef'],
};
