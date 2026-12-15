import { wallBounds } from './rooms';
import type { PlanObject, Point, Project } from './model';
import { isRug, product } from './catalog';
import { doorLeaves, swing, type Opening } from './openings';
import type { Segment, Region } from './rooms';

export type Furniture = Extract<PlanObject, { kind: 'furniture' }>;
export type Rect = Point & {
  catalogId?: string;
  mirrored?: boolean;
  width: number;
  depth: number;
  rotation: number;
};
const eps = 1e-7;
export function rotate(f: Furniture): Furniture {
  return { ...f, rotation: (f.rotation + 90) % 360 };
}
function axes(angle: number) {
  if (angle % 90 === 0) {
    const i = (((angle / 90) % 4) + 4) % 4;
    const directions = [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
      { x: 0, y: -1 },
    ];
    return [directions[i], directions[(i + 1) % 4]];
  }
  const r = (angle * Math.PI) / 180,
    x = Math.cos(r),
    y = Math.sin(r);
  return [
    { x, y },
    { x: -y, y: x },
  ];
}
function dot(a: Point, b: Point) {
  return a.x * b.x + a.y * b.y;
}
export function localPoint(
  r: Point & { rotation: number },
  x: number,
  y: number,
) {
  const [u, v] = axes(r.rotation);
  return { x: r.x + u.x * x + v.x * y, y: r.y + u.y * x + v.y * y };
}
function sectionDepth(r: Rect) {
  return r.catalogId
    ? product({ catalogId: r.catalogId })?.sectionDepth
    : undefined;
}

// Дві прямокутні частини одного предмета. Кут належить основній секції.
export function footprint(r: Rect): Rect[] {
  const t = sectionDepth(r);
  if (!t) return [r];
  const side = r.mirrored ? 1 : -1;
  return [
    {
      ...localPoint(r, 0, (t - r.depth) / 2),
      width: r.width,
      depth: t,
      rotation: r.rotation,
    },
    {
      ...localPoint(r, (side * (r.width - t)) / 2, t / 2),
      width: r.depth - t,
      depth: t,
      rotation: (r.rotation + 360 + side * 90) % 360,
    },
  ];
}

// Перед внутрішнім кутом не потрібен окремий підхід крізь бічну секцію.
export function accessFaces(r: Rect): Rect[] {
  const [main, wing] = footprint(r);
  if (!wing) return [main];
  return [
    {
      ...main,
      ...localPoint(main, ((r.mirrored ? -1 : 1) * wing.depth) / 2, 0),
      width: main.width - wing.depth,
    },
    wing,
  ];
}

export function corners(r: Rect) {
  const w = r.width / 2,
    h = r.depth / 2;
  const t = sectionDepth(r);
  if (t) {
    const sign = r.mirrored ? -1 : 1;
    return [
      [-w, -h],
      [w, -h],
      [w, t - h],
      [t - w, t - h],
      [t - w, h],
      [-w, h],
    ].map(([x, y]) => localPoint(r, sign * x, y));
  }
  return [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ].map(([x, y]) => localPoint(r, x, y));
}
export function front(r: Rect, depth: number): Rect {
  return {
    ...localPoint(r, 0, (r.depth + depth) / 2),
    width: r.width,
    depth,
    rotation: r.rotation,
  };
}
// Теорема про роздільну вісь. Дотик країв дозволено.
export function overlaps(a: Rect, b: Rect): boolean {
  if (sectionDepth(a)) return footprint(a).some((r) => overlaps(r, b));
  if (sectionDepth(b)) return footprint(b).some((r) => overlaps(a, r));
  const ua = axes(a.rotation),
    ub = axes(b.rotation);
  const delta = { x: b.x - a.x, y: b.y - a.y };
  const span = (r: Rect, basis: Point[], axis: Point) =>
    r.width * Math.abs(dot(axis, basis[0])) +
    r.depth * Math.abs(dot(axis, basis[1]));
  return [...ua, ...ub].every(
    (axis) =>
      2 * Math.abs(dot(delta, axis)) <
      span(a, ua, axis) + span(b, ub, axis) - eps,
  );
}

export function wallBox(w: Segment): Rect {
  const { left, right, top, bottom } = wallBounds(w);
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: right - left,
    depth: bottom - top,
    rotation: 0,
  };
}

// Обрізаємо прямокутник двома променями сектора й перевіряємо відстань до петлі.
function inSwing(f: Rect, w: Segment, o: Opening) {
  const { pivot, closed, open } = swing(w, o);
  const sx = Math.sign(closed.x + open.x - 2 * pivot.x),
    sy = Math.sign(closed.y + open.y - 2 * pivot.y);
  let polygon = corners(f).map((p) => ({
    x: sx * (p.x - pivot.x),
    y: sy * (p.y - pivot.y),
  }));
  for (const axis of ['x', 'y'] as const) {
    const clipped: Point[] = [];
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      if (a[axis] > eps) clipped.push(a);
      if (Boolean(a[axis] > eps) !== Boolean(b[axis] > eps)) {
        const t = a[axis] / (a[axis] - b[axis]);
        clipped.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      }
    });
    polygon = clipped;
  }
  return polygon.some((a, i) => {
    const b = polygon[(i + 1) % polygon.length],
      d = { x: b.x - a.x, y: b.y - a.y };
    const t = Math.max(0, Math.min(1, -dot(a, d) / (dot(d, d) || 1)));
    return Math.hypot(a.x + t * d.x, a.y + t * d.y) < o.width - eps;
  });
}

export type Scene = {
  walls: Segment[];
  openings: Opening[];
  items: Furniture[];
  faces: Region[];
  site: Project['site'];
};
export function roomAt(p: Point, faces: Region[]) {
  return faces.find((face) =>
    face.cells.some(
      (c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h,
    ),
  );
}
export function placementError(f: Furniture, scene: Scene) {
  const { walls, openings, items, faces, site } = scene;
  if (
    site &&
    corners(f).some(
      (p) =>
        p.x < -eps ||
        p.y < -eps ||
        p.x > site.width + eps ||
        p.y > site.depth + eps,
    )
  )
    return 'Предмет виходить за межі ділянки.';
  if (walls.some((w) => overlaps(f, wallBox(w))))
    return 'Меблі перетинають стіну або отвір.';
  if (faces.length) {
    const room = roomAt(f, faces);
    if (!room) return 'Розмістіть предмет усередині кімнати.';
    const original = items.find((other) => other.id === f.id);
    if (original && roomAt(original, faces) !== room)
      return 'Не можна пересувати меблі крізь стіну.';
  }
  const rug = isRug(f);
  if (items.some((b) => b.id !== f.id && isRug(b) === rug && overlaps(f, b)))
    return 'Тут уже стоїть інший предмет.';
  if (rug) return '';
  for (const o of openings) {
    if (o.type !== 'door') continue;
    const wall = walls.find((w) => w.id === o.wallId);
    if (
      wall &&
      doorLeaves(o).some((leaf) =>
        footprint(f).some((part) => inSwing(part, wall, leaf)),
      )
    )
      return 'Предмет заважає відкриванню дверей.';
  }
  return '';
}
