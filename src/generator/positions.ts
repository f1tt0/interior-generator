import { catalog, createFurniture } from '../editor/catalog';
import {
  localPoint,
  footprint,
  type Furniture,
  type Scene,
} from '../editor/furniture';
import { at } from '../editor/openings';
import type { Point } from '../editor/model';
import type { Region } from '../editor/rooms';
import { horizontal } from '../editor/walls';

type Frame = Point & { rotation: number; floorId: string };
const products = new Map(catalog.map((p) => [p.id, p]));
export function make(
  id: string,
  model: string,
  base: Frame,
  x: number,
  y: number,
  angle = 0,
) {
  const pos = localPoint(base, x, y);
  return {
    ...createFurniture(
      products.get(model)!,
      base.floorId,
      { x: Math.round(pos.x), y: Math.round(pos.y) },
      (base.rotation + angle + 360) % 360,
    ),
    id,
  };
}

export function relative(base: Frame, point: Point) {
  const r = (-base.rotation * Math.PI) / 180;
  const x = point.x - base.x,
    y = point.y - base.y;
  return {
    x: Math.round(x * Math.cos(r) - y * Math.sin(r)),
    y: Math.round(x * Math.sin(r) + y * Math.cos(r)),
  };
}

type Interval = { lo: number; hi: number };
type Run = Interval & { base: Frame; gaps: Interval[] };

// Локальна вісь X йде вздовж стіни, Y спрямована в кімнату.
// Край виділення тільки обмежує довжину. Він не створює нової стіни.
export function wallRuns(
  scene: Scene,
  face: Region,
  area: readonly Point[],
  floorId: string,
) {
  const runs: Run[] = [];
  for (const w of scene.walls) {
    if (!face.wallIds.includes(w.id)) continue;
    for (const rotation of horizontal(w) ? [0, 180] : [90, 270]) {
      const origin = { ...w.a, rotation };
      const base = {
        ...localPoint(origin, 0, w.thickness / 2),
        floorId,
        rotation,
      };
      const end = relative(base, w.b).x;
      const edge = area.map((p) => relative(base, p).x);
      const lo = Math.max(Math.min(0, end), Math.min(...edge)),
        hi = Math.min(Math.max(0, end), Math.max(...edge));
      if (hi <= lo) continue;
      const spans = face.cells
        .flatMap((c) => {
          const a = relative(base, c),
            b = relative(base, { x: c.x + c.w, y: c.y + c.h });
          if (Math.min(a.y, b.y) !== 0) return [];
          const start = Math.max(lo, Math.min(a.x, b.x)),
            stop = Math.min(hi, Math.max(a.x, b.x));
          return stop > start ? [{ lo: start, hi: stop }] : [];
        })
        .sort((a, b) => a.lo - b.lo);
      const gaps: Interval[] = [];
      for (const o of scene.openings.filter((o) => o.wallId === w.id)) {
        const x = relative(base, at(w, o.offset)).x,
          y = relative(base, at(w, o.offset + o.width)).x;
        const span = { lo: Math.min(x, y), hi: Math.max(x, y) };
        gaps.push(span);
      }
      let last: Run | undefined;
      for (const span of spans) {
        if (last && span.lo === last.hi) last.hi = span.hi;
        else {
          last = { ...span, base, gaps };
          runs.push(last);
        }
      }
    }
  }
  return runs;
}

function against(r: Run, id: string, model: string, center: number) {
  const p = products.get(model)!;
  const lo = center - p.width / 2,
    hi = center + p.width / 2;
  if (lo < r.lo || hi > r.hi) return;
  if (r.gaps.some((g) => lo < g.hi && hi > g.lo)) return;
  return make(id, model, r.base, center, Math.ceil(p.depth / 2));
}

export function alongWalls(
  runs: Run[],
  id: string,
  models: string[],
  opposite?: Furniture,
) {
  const results: Furniture[] = [];
  for (const r of runs) {
    if (opposite && (opposite.rotation + 180) % 360 !== r.base.rotation)
      continue;
    const target = opposite ? relative(r.base, opposite) : null;
    if (target && target.y <= 0) continue;
    for (const model of models) {
      const half = products.get(model)!.width / 2;
      const start = Math.ceil(r.lo + half),
        end = Math.floor(r.hi - half);
      if (end < start) continue;
      const positions = new Set([
        target?.x ?? Math.round((start + end) / 2),
        start,
        end,
      ]);
      for (const gap of r.gaps) {
        positions.add(Math.floor(gap.lo - half));
        positions.add(Math.ceil(gap.hi + half));
      }
      for (const t of [0.25, 0.75, 0.5])
        positions.add(Math.round(start + (end - start) * t));
      for (const x of positions) {
        if (target && Math.abs(target.x - x) > 60) continue;
        const item = against(r, id, model, x);
        if (item) results.push(item);
      }
    }
  }
  return results;
}

export function sectionalPositions(runs: Run[], id: string) {
  const results: Furniture[] = [];
  const model = 'sofa-sectional';
  const { width, depth } = products.get(model)!;
  for (const a of runs)
    for (const b of runs) {
      const delta = (b.base.rotation - a.base.rotation + 360) % 360;
      if (delta !== 90 && delta !== 270) continue;
      const sign = delta === 270 ? 1 : -1;
      const x = relative(a.base, b.base).x,
        y = relative(b.base, a.base).x;
      const lo = Math.min(y, y - sign * depth),
        hi = Math.max(y, y - sign * depth);
      if (lo < b.lo || hi > b.hi || b.gaps.some((g) => lo < g.hi && hi > g.lo))
        continue;
      const f = against(a, id, model, x + (sign * width) / 2);
      if (f) results.push({ ...f, mirrored: sign === -1 });
    }
  return results;
}

export function workspace(desk: Furniture, chairId: string) {
  const chair = products.get('office')!;
  return [
    desk,
    make(
      chairId,
      chair.id,
      desk,
      0,
      Math.ceil(desk.depth / 2 + 5 + chair.depth / 2),
      180,
    ),
  ];
}
export function tables(sofa: Furniture, id: string, passage: number) {
  const [a, b] = footprint(sofa);
  const base = { ...a, floorId: sofa.floorId };
  const gap = Math.max(passage, products.get(sofa.catalogId)?.clearance ?? 0);
  return [0, 90].map((angle) => {
    const table = products.get('coffee')!;
    const w = angle ? table.depth : table.width,
      d = angle ? table.width : table.depth;
    let x = 0;
    if (b) {
      const side = relative(base, b).x;
      x = side - Math.sign(side) * Math.ceil(b.depth / 2 + gap + w / 2);
    }
    return make(
      id,
      'coffee',
      base,
      x,
      Math.ceil(a.depth / 2 + gap + d / 2),
      angle,
    );
  });
}
