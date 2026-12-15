import { regions, type Segment } from './rooms';
import { at, along, type Opening } from './openings';
import type { Point } from './model';

type Box = { left: number; right: number; top: number; bottom: number };
function box(a: Point, b: Point): Box {
  return {
    left: Math.min(a.x, b.x),
    right: Math.max(a.x, b.x),
    top: Math.min(a.y, b.y),
    bottom: Math.max(a.y, b.y),
  };
}
function inside(p: Point, b: Box) {
  return p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
}

// Перевіряємо шлях центра квадрата заданої ширини. Вікна залишаються перешкодами.
// Сітка проходить через краї розширених перешкод і центри отворів.
export function checkAccess(
  walls: Segment[],
  openings: Opening[],
  width: number,
) {
  const portals = openings.filter((o) => o.type !== 'window');
  if (!portals.length) return 'Додайте двері або проріз.';
  if (portals.some((o) => o.width < width))
    return 'Ширина отвору менша за потрібний прохід.';
  const faces = regions(walls);
  if (!faces.length) return 'Спочатку замкніть контур кімнати.';
  const floor = faces.flatMap((f) =>
    f.cells.map((c) => box(c, { x: c.x + c.w, y: c.y + c.h })),
  );
  const solid: Box[] = [],
    targets: Point[] = [];
  for (const w of walls) {
    const r = w.thickness / 2;
    const section = (a: number, b: number) => box(at(w, a, -r), at(w, b, r));
    let start = -r;
    for (const o of portals
      .filter((o) => o.wallId === w.id)
      .sort((a, b) => a.offset - b.offset)) {
      solid.push(section(start, o.offset));
      start = o.offset + o.width;
      floor.push(section(o.offset, start));
      targets.push(at(w, o.offset + o.width / 2));
    }
    solid.push(section(start, along(w, w.b) + r));
  }
  const radius = width / 2;
  const blocked = solid.map((b) => ({
    left: b.left - radius,
    right: b.right + radius,
    top: b.top - radius,
    bottom: b.bottom + radius,
  }));
  const axis = (key: 'x' | 'y') =>
    [
      ...new Set([
        ...targets.map((p) => p[key]),
        ...blocked.flatMap((b) =>
          key === 'x' ? [b.left, b.right] : [b.top, b.bottom],
        ),
        ...floor.flatMap((b) =>
          key === 'x' ? [b.left, b.right] : [b.top, b.bottom],
        ),
      ]),
    ].sort((a, b) => a - b);
  const xs = axis('x'),
    ys = axis('y');
  const free = (p: Point) =>
    !blocked.some(
      (b) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom,
    ) && floor.some((b) => inside(p, b));
  const point = (i: number) => ({
    x: xs[i % xs.length],
    y: ys[Math.floor(i / xs.length)],
  });
  const index = (p: Point) => ys.indexOf(p.y) * xs.length + xs.indexOf(p.x);
  const visited = new Set<number>(),
    queue: number[] = [];
  if (free(targets[0])) {
    queue.push(index(targets[0]));
    visited.add(queue[0]);
  }
  const reached = new Set<number>();
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i],
      a = point(current);
    faces.forEach((face, k) => {
      if (
        !reached.has(k) &&
        face.cells.some(
          (c) => a.x > c.x && a.x < c.x + c.w && a.y > c.y && a.y < c.y + c.h,
        )
      )
        reached.add(k);
    });
    for (const next of [
      current - 1,
      current + 1,
      current - xs.length,
      current + xs.length,
    ]) {
      if (next < 0 || next >= xs.length * ys.length || visited.has(next))
        continue;
      const b = point(next);
      if (a.x !== b.x && a.y !== b.y) continue;
      if (!free(b) || !free({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }))
        continue;
      visited.add(next);
      queue.push(next);
    }
  }
  if (targets.some((p) => !visited.has(index(p))))
    return 'Між отворами немає проходу потрібної ширини.';
  if (reached.size < faces.length)
    return 'Недоступних кімнат: ' + (faces.length - reached.size) + '.';
  return 'Усі кімнати та проходи сполучені.';
}
