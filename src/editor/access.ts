import {
  corners,
  accessFaces,
  footprint,
  front,
  localPoint,
  overlaps,
  wallBox,
  type Furniture,
  type Rect,
} from './furniture';
import { isRug, product } from './catalog';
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
export const connected = 'Усі кімнати та проходи сполучені.';
// Місце перед столом може займати робоче або обіднє сидіння.
// Тоді підхід перевіряємо з вільного боку сидіння.
function companion(f: Furniture, other: Furniture) {
  const a = product(f),
    b = product(other);
  if (!a || !b || a.category !== 'tables' || b.category !== 'chairs')
    return false;
  return (
    (a.zones.includes('dining') && b.zones.includes('dining')) ||
    (a.zones.includes('work') &&
      ['office', 'chair', 'chair-small'].includes(b.icon))
  );
}
function accessSide(f: Furniture, items: Furniture[]) {
  const p = product(f);
  if (!p || p.category !== 'chairs') return f;
  return items.some(
    (t) => companion(t, f) && overlaps(front(f, p.clearance), t),
  )
    ? { ...f, rotation: f.rotation + 180 }
    : f;
}
export function blockedFront(
  f: Furniture,
  items: Furniture[],
  walls: Segment[],
) {
  const entry = product(f);
  if (!entry?.clearance) return false;
  return accessFaces(accessSide(f, items)).some((face) => {
    const space = front(face, entry.clearance);
    return (
      items.some(
        (other) =>
          other.id !== f.id &&
          !isRug(other) &&
          overlaps(space, other) &&
          !companion(f, other),
      ) || walls.some((w) => overlaps(space, wallBox(w)))
    );
  });
}
export function frontWarning(items: Furniture[], walls: Segment[]) {
  for (const f of items) {
    if (blockedFront(f, items, walls))
      return 'Перекрито доступ до меблів: ' + product(f)?.name + '.';
  }
  return '';
}

export type WalkRoute = {
  kind: 'door' | 'item' | 'room';
  target: Point;
  path: Point[];
};
export function walkingRoutes(
  walls: Segment[],
  openings: Opening[],
  width: number,
  items: Furniture[],
) {
  const routes: WalkRoute[] = [];
  const message = checkAccess(walls, openings, width, items, routes);
  return { message, routes };
}

export function checkAccess(
  walls: Segment[],
  openings: Opening[],
  width: number,
  allItems: Furniture[] = [],
  routes?: WalkRoute[],
) {
  const items = allItems.filter((f) => !isRug(f));
  const portals = openings.filter((o) => o.type !== 'window');
  if (!portals.length) return 'Додайте двері або проріз.';
  const narrow = portals.filter((o) => o.width < width);
  if (narrow.length) {
    if (routes)
      for (const o of narrow) {
        const wall = walls.find((w) => w.id === o.wallId);
        if (wall)
          routes.push({
            kind: 'door',
            target: at(wall, o.offset + o.width / 2),
            path: [],
          });
      }
    return 'Ширина отвору менша за потрібний прохід.';
  }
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
    let start = -(w.capA ?? r);
    for (const o of portals
      .filter((o) => o.wallId === w.id)
      .sort((a, b) => a.offset - b.offset)) {
      solid.push(section(start, o.offset));
      start = o.offset + o.width;
      floor.push(section(o.offset, start));
      targets.push(at(w, o.offset + o.width / 2));
    }
    solid.push(section(start, along(w, w.b) + (w.capB ?? r)));
  }
  const radius = width / 2;
  // Для меблів під довільним кутом перевіряємо всю смугу руху між вузлами.
  const angled: Rect[] = [];
  for (const f of items.flatMap(footprint)) {
    if (f.rotation % 90 !== 0) {
      angled.push(f);
      continue;
    }
    const [a, , b] = corners(f);
    solid.push(box(a, b));
  }
  const destinations = items.filter(
    (f) =>
      !items.some(
        (other) =>
          companion(f, other) &&
          overlaps(front(f, product(f)!.clearance), other),
      ),
  );
  const approaches = destinations.flatMap((item) =>
    accessFaces(accessSide(item, items)).map((face) => ({ item, face })),
  );
  const approach = approaches.map(({ face: f }) => {
    const r = (f.rotation * Math.PI) / 180;
    const distance =
      f.rotation % 90 === 0
        ? radius
        : radius * (Math.abs(Math.cos(r)) + Math.abs(Math.sin(r)));
    return localPoint(f, 0, f.depth / 2 + distance);
  });
  const extra = angled.flatMap((f) =>
    corners(f).flatMap((p) => [
      { x: p.x - radius, y: p.y - radius },
      { x: p.x + radius, y: p.y + radius },
    ]),
  );
  const crosses = (a: Point, b: Point) =>
    angled.some((f) =>
      overlaps(f, {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        width: width + Math.abs(a.x - b.x),
        depth: width + Math.abs(a.y - b.y),
        rotation: 0,
      }),
    );
  const blocked = solid.map((b) => ({
    left: b.left - radius,
    right: b.right + radius,
    top: b.top - radius,
    bottom: b.bottom + radius,
  }));
  const axis = (key: 'x' | 'y') =>
    [
      ...new Set([
        ...[...targets, ...approach, ...extra].map((p) => p[key]),
        ...(routes && targets.length === 1 && !approach.length
          ? faces.map((f) => f.label[key])
          : []),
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
  const parents = routes ? new Map<number, number>() : undefined;
  const visited = new Set<number>(),
    queue: number[] = [];
  if (free(targets[0]) && !crosses(targets[0], targets[0])) {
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
      if (
        crosses(a, b) ||
        !free(b) ||
        !free({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      )
        continue;
      parents?.set(next, current);
      visited.add(next);
      queue.push(next);
    }
  }
  if (routes && parents) {
    const trace = (target: Point, kind: WalkRoute['kind']) => {
      const path: Point[] = [];
      let k: number | undefined = index(target);
      if (visited.has(k))
        while (k !== undefined) {
          const p = point(k);
          const a = path.at(-2),
            b = path.at(-1);
          if (
            a &&
            b &&
            ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))
          )
            path.pop();
          path.push(p);
          k = parents.get(k);
        }
      routes.push({ target, kind, path: path.reverse() });
    };
    for (const door of targets) trace(door, 'door');
    for (const p of approach) trace(p, 'item');
    // Для порожньої кімнати з одним входом ведемо до доступної точки біля центру.
    if (targets.length === 1 && !approach.length && queue.length) {
      const label =
        faces.find((f) => f.wallIds.includes(portals[0].wallId))?.label ??
        faces[0].label;
      const distance = (p: Point) => Math.hypot(p.x - label.x, p.y - label.y);
      trace(
        queue.map(point).reduce((a, b) => (distance(a) < distance(b) ? a : b)),
        'room',
      );
    }
  }
  if (targets.some((p) => !visited.has(index(p))))
    return 'Між отворами немає проходу потрібної ширини.';
  if (reached.size < faces.length)
    return 'Недоступних кімнат: ' + (faces.length - reached.size) + '.';
  const inaccessible = approach.findIndex((p) => !visited.has(index(p)));
  if (inaccessible >= 0)
    return (
      'Немає проходу до меблів: ' +
      (product(approaches[inaccessible].item)?.name ?? 'предмет') +
      '.'
    );
  return frontWarning(items, walls) || connected;
}
