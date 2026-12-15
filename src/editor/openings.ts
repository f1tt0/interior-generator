import type { PlanObject, Point } from './model';
import type { Segment } from './rooms';

export type Opening = Extract<PlanObject, { kind: 'opening' }>;
export type OpeningType = Opening['type'];
export const openingNames = {
  door: 'Двері',
  window: 'Вікно',
  passage: 'Проріз',
};
export const widths = { door: 90, window: 120, passage: 100 };

export function along(w: Segment, p: Point) {
  return (
    (p.x - w.a.x) * Math.sign(w.b.x - w.a.x) +
    (p.y - w.a.y) * Math.sign(w.b.y - w.a.y)
  );
}
export function at(w: Segment, distance: number, normal = 0): Point {
  const x = Math.sign(w.b.x - w.a.x),
    y = Math.sign(w.b.y - w.a.y);
  return {
    x: w.a.x + distance * x - normal * y,
    y: w.a.y + distance * y + normal * x,
  };
}
export function locate(walls: Segment[], point: Point, tolerance: number) {
  let result: Segment | undefined,
    best = Infinity;
  for (const w of walls) {
    const d = along(w, point);
    if (d < 0 || d > along(w, w.b)) continue;
    const p = at(w, d);
    const distance = Math.hypot(point.x - p.x, point.y - p.y);
    if (distance <= w.thickness / 2 + tolerance && distance < best) {
      result = w;
      best = distance;
    }
  }
  return result;
}
export function conflict(
  o: Opening,
  others: readonly Opening[],
  length: number,
) {
  if (!Number.isSafeInteger(o.width) || o.width <= 0)
    return 'Введіть цілу ширину від 1 см.';
  if (
    !Number.isSafeInteger(o.offset) ||
    o.offset < 0 ||
    o.offset + o.width > length
  )
    return 'Отвір виходить за межі стіни. Змініть ширину або відступ.';
  if (
    others.some(
      (b) =>
        b.wallId === o.wallId &&
        b.id !== o.id &&
        o.offset < b.offset + b.width &&
        b.offset < o.offset + o.width,
    )
  )
    return 'Отвори на стіні не можуть перекриватися.';
  return '';
}

// Координати полотна для дуги відкривання та перевірок майбутнього меблювання.
export function swing(w: Segment, o: Opening) {
  const end = o.hinge === 'end';
  const distance = o.offset + (end ? o.width : 0);
  return {
    pivot: at(w, distance),
    closed: at(w, o.offset + (end ? 0 : o.width)),
    open: at(w, distance, (o.side ?? 1) * o.width),
    sweep: (o.side ?? 1) * (end ? -1 : 1) > 0 ? 1 : 0,
  };
}
