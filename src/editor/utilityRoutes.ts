import { localPoint, roomAt, type Scene } from './furniture';
import type { Point } from './model';
import type { Region } from './rooms';
import {
  deviceNetworks,
  projectPoint,
  type Network,
  type Utility,
} from './utilities';

const key = (p: Point) => p.x + ',' + p.y;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Спільні ребра клітинок зникають, зовнішні утворюють контур кімнати.
function perimeter(face: Region) {
  const sides = new Map<string, [Point, Point]>();
  for (const { x, y, w, h } of face.cells) {
    const corners = [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4];
      if (!sides.delete(key(b) + '/' + key(a)))
        sides.set(key(a) + '/' + key(b), [a, b]);
    });
  }
  const start = face.cells.reduce((p, c) =>
    c.y < p.y || (c.y === p.y && c.x < p.x) ? c : p,
  );
  const byStart = new Map(Array.from(sides.values(), ([a, b]) => [key(a), b]));
  let a: Point = { x: start.x, y: start.y },
    length = 0;
  const edges: { a: Point; b: Point; at: number }[] = [];
  while (byStart.has(key(a))) {
    const b = byStart.get(key(a))!;
    byStart.delete(key(a));
    edges.push({ a, b, at: length });
    length += distance(a, b);
    a = b;
  }
  function nearest(p: Point) {
    let best = { point: start as Point, at: 0, gap: Infinity };
    for (const { a, b, at } of edges) {
      const point = projectPoint(p, a, b);
      const gap = distance(p, point);
      if (gap < best.gap) best = { point, at: at + distance(a, point), gap };
    }
    return best;
  }
  function path(from: Point, to: Point) {
    const a = nearest(from),
      b = nearest(to);
    const forward = (b.at - a.at + length) % length;
    const sign = forward <= length / 2 ? 1 : -1;
    const limit = Math.min(forward, length - forward);
    const turns = edges
      .map((e) => ({
        point: e.a,
        step: ((e.at - a.at) * sign + length) % length,
      }))
      .filter((e) => e.step > 0 && e.step < limit)
      .sort((x, y) => x.step - y.step);
    return [a.point, ...turns.map((e) => e.point), b.point];
  }
  return { start: { x: start.x, y: start.y }, nearest, path };
}

export type UtilityRoute = {
  id: string;
  network: Network;
  points: Point[];
  estimated: boolean;
};

export function utilityRoutes(scene: Scene, lines: Utility[]) {
  const routes: UtilityRoute[] = [];
  const outlines = new Map<Region, ReturnType<typeof perimeter>>();
  for (const f of scene.items) {
    const networks = deviceNetworks(f);
    if (!networks.length) continue;
    const face = roomAt(f, scene.faces);
    if (!face) continue;
    const outline = outlines.get(face) ?? perimeter(face);
    outlines.set(face, outline);
    const back = localPoint(f, 0, -f.depth / 2);
    for (const network of networks) {
      let source: Point | undefined;
      for (const line of lines) {
        if (line.network !== network) continue;
        const p = projectPoint(back, line, line.end);
        const owner = roomAt(p, scene.faces);
        if (
          owner
            ? owner !== face
            : outline.nearest(p).gap >
              Math.max(
                ...scene.walls
                  .filter((w) => face.wallIds.includes(w.id))
                  .map((w) => w.thickness / 2),
              )
        )
          continue;
        if (!source || distance(back, p) < distance(back, source)) source = p;
      }
      const target = source ?? outline.start;
      const points = [
        { x: f.x, y: f.y },
        back,
        ...outline.path(back, target),
        target,
      ];
      routes.push({
        id: f.id + '-' + network,
        network,
        estimated: !source,
        points: points.filter(
          (p, i) => !i || distance(p, points[i - 1]) > 0.01,
        ),
      });
    }
  }
  return routes;
}
