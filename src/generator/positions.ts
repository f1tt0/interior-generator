import { catalog, createFurniture } from '../editor/catalog';
import {
  accessFaces,
  localPoint,
  footprint,
  type Furniture,
  type Scene,
} from '../editor/furniture';
import { at } from '../editor/openings';
import type { Point } from '../editor/model';
import type { Region } from '../editor/rooms';
import { horizontal } from '../editor/walls';

type Frame = Point & { rotation: number };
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

type Interval = { lo: number; hi: number; window?: boolean };
type Run = Interval & { base: Frame; gaps: Interval[] };

export function rugPositions(
  runs: Run[],
  id: string,
  model: string,
  items: Furniture[],
  center: Point,
) {
  const { depth } = products.get(model)!;
  const result: Furniture[] = [];
  if (model === 'rug-entry') {
    for (const run of runs)
      for (const gap of run.gaps) {
        const x = (gap.lo + gap.hi) / 2;
        if (!gap.window && x >= run.lo && x <= run.hi)
          result.push(make(id, model, run.base, x, depth / 2 + 2));
      }
  }
  for (const f of items) {
    const bed = f.catalogId.startsWith('bed-');
    if (model === 'rug-toilet' && f.catalogId !== 'toilet') continue;
    if (
      model === 'rug-feet' &&
      !bed &&
      !f.catalogId.startsWith('sofa-') &&
      !['lounge', 'desk', 'desk-xl', 'basin', 'shower', 'bath'].includes(
        f.catalogId,
      )
    )
      continue;
    if (model === 'rug-entry') continue;
    if (bed)
      for (const side of [-1, 1])
        result.push(make(id, model, f, (side * (f.width + depth)) / 2, 0, 90));
    result.push(
      make(
        id,
        model,
        f,
        0,
        (f.depth + depth) / 2 - (model === 'rug-toilet' ? 10 : 0),
      ),
    );
  }
  if (model === 'rug-feet')
    result.push(make(id, model, { ...center, rotation: 0 }, 0, 0));
  return result.map((f) => [f]);
}

// Локальна вісь X йде вздовж стіни, Y спрямована в кімнату.
// Край виділення тільки обмежує довжину. Він не створює нової стіни.
export function wallRuns(scene: Scene, face: Region, area: readonly Point[]) {
  const runs: Run[] = [];
  for (const w of scene.walls) {
    if (!face.wallIds.includes(w.id)) continue;
    for (const rotation of horizontal(w) ? [0, 180] : [90, 270]) {
      const origin = { ...w.a, rotation };
      const base = {
        ...localPoint(origin, 0, w.thickness / 2),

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
        gaps.push({ ...span, window: o.type === 'window' });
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
  neighbors: Furniture[] = [],
  anchors: Point[] = [],
  passage = 0,
) {
  const results: Furniture[] = [];
  for (const r of runs) {
    for (const model of models) {
      const { width, depth } = products.get(model)!;
      const half = width / 2;
      const start = Math.ceil(r.lo + half),
        end = Math.floor(r.hi - half);
      if (end < start) continue;
      const positions = new Set([Math.round((start + end) / 2), start, end]);
      // Коли предмет вужчий за прохід, центр підходу має відступати від кута на пів ширини проходу.
      if (passage > 2 * half) {
        positions.add(Math.ceil(r.lo + passage / 2));
        positions.add(Math.floor(r.hi - passage / 2));
      }
      for (const point of anchors)
        positions.add(
          Math.max(start, Math.min(end, relative(r.base, point).x)),
        );
      for (const f of neighbors) {
        if (f.rotation !== r.base.rotation) continue;
        const p = relative(r.base, f);
        if (Math.abs(p.y - f.depth / 2) > 1) continue;
        // Глибший сусід може перекрити підхід до менш глибокого предмета.
        if (passage > 0 && f.depth !== depth) {
          const spacing = passage / 2 + (f.depth > depth ? f.width / 2 : half);
          positions.add(Math.ceil(p.x + spacing));
          positions.add(Math.floor(p.x - spacing));
        }
        positions.add(Math.ceil(p.x + f.width / 2 + half));
        positions.add(Math.floor(p.x - f.width / 2 - half));
      }
      for (const gap of r.gaps) {
        positions.add(Math.floor(gap.lo - half));
        positions.add(Math.ceil(gap.hi + half));
      }
      for (const t of [0.25, 0.75, 0.5])
        positions.add(Math.round(start + (end - start) * t));
      for (const x of positions) {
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
  const base = { ...a };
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

export function viewingAxis(main: Furniture) {
  return { ...accessFaces(main)[0] };
}

export function televisions(main: Furniture, id: string, runs: Run[]) {
  const axis = viewingAxis(main);
  const depth = products.get('tv')!.depth;
  const gaps = new Set<number>();
  for (const r of runs) {
    if (r.base.rotation !== (axis.rotation + 180) % 360) continue;
    const { x, y } = relative(r.base, axis);
    const gap = y - axis.depth / 2 - depth;
    if (gap >= 200 && gap <= 320 && against(r, id, 'tv', x)) gaps.add(gap);
  }
  for (const gap of [250, 220, 280, 310, 190]) gaps.add(gap);
  return [...gaps].map((g) =>
    make(id, 'tv', axis, 0, axis.depth / 2 + g + depth / 2, 180),
  );
}

export function diningGroups(
  points: readonly Point[],

  id: (index: number) => string,
  passage: number,
  allowPair: boolean,
) {
  const centers = (values: number[], margin: number) => {
    const lo = Math.min(...values) + margin,
      hi = Math.max(...values) - margin;
    if (hi < lo) return [];
    return [
      ...new Set(
        [0, 1, 0.5, 0.25, 0.75].map((t) => Math.round(lo + (hi - lo) * t)),
      ),
    ];
  };
  const groups: Furniture[][] = [];
  for (const half of allowPair ? [120, 60] : [60])
    for (const rotation of [0, 90]) {
      const xs = centers(
        points.map((p) => p.x),
        (rotation ? 95 : half) + passage,
      );
      const ys = centers(
        points.map((p) => p.y),
        (rotation ? half : 95) + passage,
      );
      for (const x of xs)
        for (const y of ys) {
          const group: Furniture[] = [];
          for (const dx of half === 120 ? [-60, 60] : [0]) {
            const table = make(
              id(group.length),
              'dining-4',
              { x, y, rotation },
              dx,
              0,
            );
            group.push(table);
            for (const side of [-1, 1])
              for (const offset of [-30, 30])
                group.push(
                  make(
                    id(group.length),
                    'chair',
                    table,
                    offset,
                    side * 70,
                    side === 1 ? 180 : 0,
                  ),
                );
          }
          groups.push(group);
        }
    }
  return groups;
}

// Ряд займає простінок від кута до отвору або між двома отворами.
// Залишаємо монтажний зазор тільки на краю, без проміжків між предметами.
export function wallRows(
  runs: Run[],
  anchor: Furniture,
  groups: { models: string[]; limit: number }[],
  id: (index: number) => string,
) {
  const rows: Furniture[][] = [];
  for (const run of runs) {
    if (anchor.rotation !== run.base.rotation) continue;
    const { x, y } = relative(run.base, anchor);
    if (Math.abs(y - anchor.depth / 2) > 1 || x < run.lo || x > run.hi)
      continue;
    let lo = run.lo,
      hi = run.hi;
    for (const g of run.gaps) {
      if (g.hi <= x) lo = Math.max(lo, g.hi);
      if (g.lo >= x) hi = Math.min(hi, g.lo);
    }
    const left = x - anchor.width / 2 - lo,
      right = hi - x - anchor.width / 2;
    const tolerance = Math.min(30, (hi - lo) * 0.05);
    function fill(a: number, b: number, row: Furniture[]) {
      if (a + b <= tolerance) {
        rows.push(row);
        return;
      }
      const sign = a > tolerance ? -1 : 1;
      const space = sign === -1 ? a : b;
      for (const { models, limit } of groups) {
        if (row.filter((f) => models.includes(f.catalogId)).length >= limit)
          continue;
        for (const model of models) {
          const width = products.get(model)!.width;
          if (width > space) continue;
          const center =
            x +
            sign *
              (anchor.width / 2 +
                (sign === -1 ? left : right) -
                space +
                width / 2);
          const f = against(run, id(row.length), model, center);
          if (!f) continue;

          fill(sign === -1 ? a - width : a, sign === 1 ? b - width : b, [
            ...row,
            f,
          ]);
        }
      }
    }
    if (left >= 0 && right >= 0) fill(left, right, []);
  }
  const cabinets = (row: Furniture[]) =>
    row.filter((f) => ['wardrobe', 'slide', 'closet'].includes(f.catalogId))
      .length;
  return rows.sort((a, b) => cabinets(b) - cabinets(a) || b.length - a.length);
}
