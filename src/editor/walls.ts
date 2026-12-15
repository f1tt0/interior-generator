import { corners } from './furniture';
import { along, at } from './openings';
import type { Project, Point, PlanObject, Change } from './model';
import { joinedWalls, regions, type Segment } from './rooms';

export type WallStyle = Pick<Segment, 'thickness' | 'loadBearing'>;
export const partition: WallStyle = { thickness: 10, loadBearing: false };
export const bearing: WallStyle = { thickness: 20, loadBearing: true };
const uid = () => crypto.getRandomValues(new Uint32Array(3)).join('-');
const key = (p: Point) => p.x + ',' + p.y;
export const horizontal = (s: Segment) => s.a.y === s.b.y;
export const lengthOf = (s: Segment) =>
  Math.abs(s.a.x - s.b.x) + Math.abs(s.a.y - s.b.y);
export function segments(project: Project): Segment[] {
  const nodes = new Map(
    project.objects.filter((o) => o.kind === 'node').map((n) => [n.id, n]),
  );
  return joinedWalls(
    project.objects
      .filter((o) => o.kind === 'wall')
      .map((w) => ({
        id: w.id,
        a: nodes.get(w.startId)!,
        b: nodes.get(w.endId)!,
        thickness: w.thickness,
        loadBearing: w.loadBearing,
      })),
  );
}
export function draw(
  a: Point,
  b: Point,
  style: WallStyle,
  room: boolean,
): Segment[] {
  const points = room
    ? [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a]
    : [a, b];
  return points
    .slice(1)
    .map((end, i) => ({ ...style, id: '', a: points[i], b: end }));
}
export function align(start: Point, end: Point): Point {
  return Math.abs(start.x - end.x) >= Math.abs(start.y - end.y)
    ? { x: end.x, y: start.y }
    : { x: start.x, y: end.y };
}
export function snapPoint(
  point: Point,
  walls: Segment[],
  tolerance: number,
): Point {
  let nearest = point,
    best = tolerance;
  for (const { a, b } of walls)
    for (const p of [a, b]) {
      const distance = Math.hypot(point.x - p.x, point.y - p.y);
      if (distance <= best) {
        nearest = p;
        best = distance;
      }
    }
  if (nearest !== point) return { x: nearest.x, y: nearest.y };
  for (const { a, b } of walls) {
    const project = (n: number, u: number, v: number) =>
      Math.max(Math.min(u, v), Math.min(Math.max(u, v), n));
    const p = { x: project(point.x, a.x, b.x), y: project(point.y, a.y, b.y) };
    const d = Math.hypot(point.x - p.x, point.y - p.y);
    if (d <= best) {
      nearest = p;
      best = d;
    }
  }
  return { x: nearest.x, y: nearest.y };
}

// Перенесення стіни обмежене вибраним відрізком. Ручки змінюють довжину.
export function shift(
  walls: Segment[],
  wall: Segment,
  handle: 'a' | 'b' | 'wall',
  delta: number,
): Segment[] {
  const axis = horizontal(wall) === (handle === 'wall') ? 'y' : 'x';
  if (!delta) return walls;
  if (handle === 'wall') {
    const moving = new Map<string, Point>();
    const links: Segment[] = [];
    const collapsed = new Set<Segment>();
    const selected = (w: Segment) =>
      w === wall || (!!wall.id && w.id === wall.id);
    function endpoint(p: Point, other: Point) {
      const neighbors = walls.filter(
        (w) => !selected(w) && (key(w.a) === key(p) || key(w.b) === key(p)),
      );
      const q = { x: p.x, y: p.y, [axis]: p[axis] + delta };
      // Коли відрізок повертають на попередню вісь, прибираємо лише перемичку.
      const link = neighbors.find(
        (w) => key(w.a) === key(q) || key(w.b) === key(q),
      );
      const alongAxis = axis === 'x' ? 'y' : 'x';
      if (
        link &&
        walls.some((w) => {
          const end =
            key(w.a) === key(q) ? w.b : key(w.b) === key(q) ? w.a : undefined;
          return (
            end &&
            (end[alongAxis] - q[alongAxis]) *
              (other[alongAxis] - p[alongAxis]) <
              0
          );
        }) &&
        !neighbors.some((w) => horizontal(w) === horizontal(wall))
      ) {
        collapsed.add(link);
        const joint = key(link.a) === key(q) ? link.a : link.b;
        moving.set(key(p), joint);
        return joint;
      }
      if (!neighbors.some((w) => horizontal(w) === horizontal(wall))) {
        const moved = { ...p, [axis]: p[axis] + delta };
        moving.set(key(p), moved);
        return moved;
      }
      // Спільний вузол лишається на місці. Новий вузол має власний ідентифікатор.
      if (!neighbors.some((w) => onLine(q, w))) {
        const style =
          neighbors.find((w) => horizontal(w) !== horizontal(wall)) ?? wall;
        links.push({
          id: '',
          a: p,
          b: q,
          thickness: style.thickness,
          loadBearing: style.loadBearing,
        });
      }
      return q;
    }
    const shifted = {
      ...wall,
      a: endpoint(wall.a, wall.b),
      b: endpoint(wall.b, wall.a),
    };
    const move = (p: Point) => moving.get(key(p)) ?? p;
    return [
      ...walls
        .filter((w) => !collapsed.has(w))
        .map((w) =>
          selected(w) ? shifted : { ...w, a: move(w.a), b: move(w.b) },
        ),
      ...links,
    ];
  }
  const moving = new Set([key(handle === 'b' ? wall.b : wall.a)]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const { a, b } of walls) {
      if (a[axis] !== b[axis] || moving.has(key(a)) === moving.has(key(b)))
        continue;
      moving.add(key(a));
      moving.add(key(b));
      changed = true;
    }
  }
  const move = (p: Point) =>
    moving.has(key(p)) ? { ...p, [axis]: p[axis] + delta } : p;
  return walls.map((w) => ({ ...w, a: move(w.a), b: move(w.b) }));
}

function onLine(p: Point, { a, b }: Segment) {
  return (
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y)
  );
}

// На перетинах та кінцях накладених відрізків утворюємо спільні вузли.
// Перший відрізок має пріоритет, тому суміжна кімната не змінює наявну стіну.
function split(walls: Segment[]) {
  const result: Segment[] = [],
    seen = new Set<string>();
  for (const w of walls) {
    const axis = horizontal(w) ? 'x' : 'y';
    const cuts = new Map<number, Point>();
    const cut = (p: Point) => {
      if (onLine(p, w)) cuts.set(p[axis], p);
    };
    for (const v of walls) {
      cut(v.a);
      cut(v.b);
      if (horizontal(w) === horizontal(v)) continue;
      const cross = horizontal(w)
        ? { x: v.a.x, y: w.a.y }
        : { x: w.a.x, y: v.a.y };
      if (onLine(cross, v)) cut(cross);
    }
    const points = [...cuts.values()].sort(
      (p, q) => (p[axis] - q[axis]) * Math.sign(w.b[axis] - w.a[axis]),
    );
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        k = [key(a), key(b)].sort().join(':');
      if (seen.has(k)) continue;
      seen.add(k);
      result.push({ ...w, id: i === 1 && w.id ? w.id : uid(), a, b });
    }
  }
  return result;
}

export function geometryChanges(project: Project, lines: Segment[]): Change[] {
  const previous = project.objects.filter((o) =>
    ['node', 'wall', 'room'].includes(o.kind),
  );
  const old = new Map(previous.map((o) => [o.id, o]));
  const nodes = new Map<string, string>();
  const next = new Map<string, PlanObject>();
  function node(p: Point) {
    const existing = nodes.get(key(p));
    if (existing) return existing;
    const id = 'id' in p && typeof p.id === 'string' ? p.id : uid();
    nodes.set(key(p), id);
    next.set(id, {
      kind: 'node',
      id,

      locked: old.get(id)?.locked ?? false,
      x: p.x,
      y: p.y,
    });
    return id;
  }
  for (const { a, b } of lines) for (const p of [a, b]) if ('id' in p) node(p);
  const walls = joinedWalls(split(lines));
  for (const w of walls) {
    const { id, thickness, loadBearing } = w;
    next.set(id, {
      kind: 'wall',
      id,

      locked: old.get(id)?.locked ?? false,
      startId: node(w.a),
      endId: node(w.b),
      thickness,
      loadBearing,
    });
  }
  const rooms = previous.filter((o) => o.kind === 'room');
  for (const { wallIds } of regions(walls)) {
    const score = (r: (typeof rooms)[number]) =>
      r.wallIds.filter((id) => wallIds.includes(id)).length;
    const match = rooms
      .filter((r) => score(r) >= 2)
      .sort((a, b) => score(b) - score(a))[0];
    if (match) rooms.splice(rooms.indexOf(match), 1);
    const id = match?.id ?? uid();
    next.set(
      id,
      match
        ? { ...match, wallIds }
        : { kind: 'room', id, locked: false, usage: 'other', wallIds },
    );
  }
  const changes: Change[] = [];
  // Після поділу стіни відлік відступу починається з нового вузла.
  for (const o of project.objects) {
    if (o.kind !== 'opening') continue;
    const source = lines.find((w) => w.id === o.wallId);
    if (!source || o.offset + o.width > lengthOf(source)) continue;
    const start = at(source, o.offset),
      end = at(source, o.offset + o.width);
    const piece = walls.find(
      (w) =>
        onLine(start, w) && onLine(end, w) && along(w, end) > along(w, start),
    );
    if (piece && piece.id !== o.wallId)
      changes.push({
        type: 'replace',
        object: { ...o, wallId: piece.id, offset: along(piece, start) },
      });
  }
  for (const o of previous)
    if (!next.has(o.id)) changes.push({ type: 'remove', id: o.id });
  for (const object of next.values()) {
    const before = old.get(object.id);
    if (!before) changes.push({ type: 'add', object });
    else if (
      Object.entries(object).some(
        ([k, v]) =>
          JSON.stringify(v) !== JSON.stringify(Reflect.get(before, k)),
      )
    )
      changes.push({ type: 'replace', object });
  }
  return changes;
}
export function frameOf(project: Project) {
  const nodes = project.objects.filter((o) => o.kind === 'node');
  const xs = nodes.map((n) => n.x),
    ys = nodes.map((n) => n.y);
  for (const f of project.objects) {
    if (f.kind !== 'furniture') continue;
    for (const p of corners(f)) {
      xs.push(p.x);
      ys.push(p.y);
    }
  }
  if (project.site) {
    xs.push(0, project.site.width);
    ys.push(0, project.site.depth);
  }
  if (!xs.length) return { x: 0, y: 0, width: 800, depth: 600 };
  const left = Math.min(...xs),
    top = Math.min(...ys),
    right = Math.max(...xs),
    bottom = Math.max(...ys);
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: Math.max(100, right - left),
    depth: Math.max(100, bottom - top),
  };
}
