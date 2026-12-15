import type { Point, PlanObject } from './model';
import type { Region, Segment } from './rooms';

export type Zone = Extract<PlanObject, { kind: 'zone' }>;
export type Room = Extract<PlanObject, { kind: 'room' }>;
export const zoneNames = {
  rest: 'Відпочинок',
  dining: 'Їдальня',
  cooking: 'Готування',
  sleep: 'Сон',
  work: 'Робота',
  storage: 'Зберігання',
  washing: 'Гігієна',
};
export const views = {
  rooms: 'Кімнати',
  zones: 'Зони',
  finish: 'Чистовий',
  utilities: 'Мережі',
};
export type View = keyof typeof views;
export const materials = {
  parquet: 'Паркет',
  tile: 'Плитка',
  laminate: 'Ламінат',
};
export const colors: Record<string, string> = {
  '#ffffff': 'Білий',
  '#d8dbe1': 'Світло-сірий',
  '#535966': 'Графітовий',
  '#222329': 'Чорний',
  '#e5d6c1': 'Бежевий',
  '#d6b281': 'Пісочний',
  '#b98854': 'Дубовий',
  '#79513e': 'Горіховий',
  '#a5cae7': 'Блакитний',
  '#41659e': 'Синій',
  '#b5a5dd': 'Лавандовий',
  '#7289a2': 'Сіро-синій',
  '#c66c50': 'Теракотовий',
  '#833d51': 'Бордовий',
  '#e1b4b7': 'Пудровий',
  '#c79a39': 'Гірчичний',
};
export function rectangle(a: Point, b: Point) {
  return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
}
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export function area(poly: readonly Point[]) {
  return (
    Math.abs(
      poly.reduce((sum, a, i) => {
        const b = poly[(i + 1) % poly.length];
        return sum + a.x * b.y - b.x * a.y;
      }, 0),
    ) / 2
  );
}
function intersects(a: Point, b: Point, c: Point, d: Point) {
  for (const k of ['x', 'y'] as const)
    if (
      Math.max(a[k], b[k]) < Math.min(c[k], d[k]) ||
      Math.max(c[k], d[k]) < Math.min(a[k], b[k])
    )
      return false;
  return (
    cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0
  );
}
export function simplePolygon(p: readonly Point[]) {
  if (p.length < 3 || !area(p)) return false;
  return p.every((a, i) => {
    const b = p[(i + 1) % p.length];
    if (a.x === b.x && a.y === b.y) return false;
    return !p.some(
      (c, j) =>
        j > i + 1 &&
        !(i === 0 && j === p.length - 1) &&
        intersects(a, b, c, p[(j + 1) % p.length]),
    );
  });
}
// Сума площ після відсікання по клітинках кімнати враховує ніші та внутрішні стіни.
function clip(
  points: readonly Point[],
  k: 'x' | 'y',
  edge: number,
  sign: number,
) {
  const result: Point[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length],
      inside = (p: Point) => (p[k] - edge) * sign >= 0;
    if (inside(a)) result.push(a);
    if (inside(a) !== inside(b)) {
      const t = (edge - a[k]) / (b[k] - a[k]);
      result.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    }
  });
  return result;
}
export function clippedArea(
  points: readonly Point[],
  x: number,
  y: number,
  width: number,
  depth: number,
) {
  const strip = clip(clip(points, 'x', x, 1), 'x', x + width, -1);
  return area(clip(clip(strip, 'y', y, 1), 'y', y + depth, -1));
}
export function containsZone(face: Region, p: readonly Point[]) {
  const total = area(p);
  const covered = face.cells.reduce((sum, c) => {
    return sum + clippedArea(p, c.x, c.y, c.w, c.h);
  }, 0);
  return total > 0 && Math.abs(total - covered) < 1e-5;
}
export function roomFor(face: Region, rooms: Room[]) {
  return rooms.find(
    (r) =>
      r.wallIds.length === face.wallIds.length &&
      face.wallIds.every((id) => r.wallIds.includes(id)),
  );
}
export function painted(
  item: Room | Extract<PlanObject, { kind: 'furniture' }>,
  color?: string,
  material?: Room['floorMaterial'],
) {
  return item.kind === 'room'
    ? { ...item, floorMaterial: material, floorColor: color }
    : { ...item, color };
}
export function isRectangle(points: readonly Point[]) {
  return (
    points.length === 4 &&
    points.every((p, i) =>
      i % 2 === 0
        ? p.y === points[(i + 1) % 4].y
        : p.x === points[(i + 1) % 4].x,
    )
  );
}
export function handles(points: readonly Point[]) {
  if (!isRectangle(points)) return points;
  return [
    ...points,
    ...points.map((p, i) => {
      const q = points[(i + 1) % 4];
      return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    }),
  ];
}
// Шукаємо грань стіни на відстані кількох пікселів, незалежно від масштабу.
export function zoneSnap(
  p: Point,
  walls: Segment[],
  tolerance: number,
  face?: Region,
) {
  if (!tolerance) return p;
  function axis(k: 'x' | 'y') {
    const other = k === 'x' ? 'y' : 'x';
    let value = Math.round(p[k] / 10) * 10,
      best = tolerance;
    for (const w of walls) {
      if (
        w.a[k] !== w.b[k] ||
        p[other] <
          Math.min(w.a[other], w.b[other]) - tolerance - w.thickness / 2 ||
        p[other] >
          Math.max(w.a[other], w.b[other]) + tolerance + w.thickness / 2
      )
        continue;
      for (const sign of [-1, 1]) {
        const edge = w.a[k] + sign * Math.ceil(w.thickness / 2),
          distance = Math.abs(edge - p[k]);
        if (distance > best) continue;
        if (
          face &&
          !face.cells.some(
            (c) =>
              edge >= c[k] &&
              edge <= c[k] + (k === 'x' ? c.w : c.h) &&
              p[other] >= c[other] - tolerance &&
              p[other] <= c[other] + (k === 'x' ? c.h : c.w) + tolerance,
          )
        )
          continue;
        value = edge;
        best = distance;
      }
    }
    return value;
  }
  return { x: axis('x'), y: axis('y') };
}
export function reshape(
  points: readonly Point[],
  index: number,
  delta: Point,
  snap: (p: Point) => Point,
) {
  const handle = handles(points)[Math.max(index, 0)];
  const target = snap({ x: handle.x + delta.x, y: handle.y + delta.y });
  if (index < 0) {
    const shift = { ...delta };
    for (const key of ['x', 'y'] as const) {
      let best = Infinity;
      let wallFound = false;
      for (const p of points) {
        const raw = { x: p.x + delta.x, y: p.y + delta.y };
        const n = snap(raw)[key];
        const diff = Math.abs(n - raw[key]);
        const wall = n !== Math.round(raw[key] / 10) * 10;
        if ((wall && !wallFound) || (wall === wallFound && diff < best)) {
          wallFound = wall;
          shift[key] = n - p[key];
          best = diff;
        }
      }
    }
    return points.map((p) => ({ x: p.x + shift.x, y: p.y + shift.y }));
  }
  if (!isRectangle(points))
    return points.map((p, i) => (i === index ? target : p));
  return points.map((p) => ({
    x: p.x === handle.x ? target.x : p.x,
    y: p.y === handle.y ? target.y : p.y,
  }));
}
