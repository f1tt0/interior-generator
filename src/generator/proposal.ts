import type { Change, LayoutProposal, Point } from '../editor/model';
import {
  corners,
  footprint,
  localPoint,
  overlaps,
  type Furniture,
  type Scene,
} from '../editor/furniture';
import { product } from '../editor/catalog';
import type { Region } from '../editor/rooms';
import { at } from '../editor/openings';
import type { Room, Zone } from '../editor/zones';
import { relative, viewingAxis } from './positions';
import type { LivingRequest } from './livingRoom';

export type Palette =
  | { mode: 'mono' | 'triad'; hue: number }
  | { mode: 'custom'; floor: string; main: string; accent: string };
type Group = { usage: Zone['usage']; ids: string[]; parts: Point[][] };
type Ranking = {
  priority: number;
  functions: number;
  count: number;
  score: number;
};
export function compareLayouts(a: Ranking, b: Ranking) {
  return (
    b.priority - a.priority ||
    b.functions - a.functions ||
    b.count - a.count ||
    b.score - a.score
  );
}
export type LivingLayout = LayoutProposal &
  Ranking & {
    items: Furniture[];
    groups: Group[];
    skipped: string[];
  };

function colors(p: Palette) {
  if (p.mode === 'custom') return p;
  const step = p.mode === 'triad' ? 120 : 0;
  return {
    floor: 'hsl(' + p.hue + ' 23% 82%)',
    main: 'hsl(' + (p.hue + step) + ' 35% 58%)',
    accent: 'hsl(' + (p.hue + 2 * step) + ' 53% 40%)',
  };
}
const sofa = (f: Furniture) => f.catalogId.startsWith('sofa-');
const storage = (f: Furniture) =>
  product(f)?.category === 'wardrobes' || f.catalogId === 'chest';
const work = (f: Furniture) =>
  f.catalogId.startsWith('desk') || f.catalogId === 'office';

// Частини групи обчислюються з поточних контурів. Ручні зони залишаються окремими.
export function livingGroups(items: Furniture[]) {
  const groups: Group[] = [];
  function add(usage: Group['usage'], members: Furniture[]) {
    if (!members.length) return;
    const parts = members.map(corners);
    groups.push({ usage, ids: members.map((f) => f.id), parts });
    if (usage !== 'rest') return;
    const table = members.find((f) => f.catalogId === 'coffee');
    const main =
      members.find(sofa) ?? members.find((f) => f.catalogId === 'lounge');
    if (!main) return;

    const tv = members.find((f) => f.catalogId === 'tv');
    if (tv) {
      const axis = viewingAxis(main);
      const { x, y } = relative(axis, tv);
      const top = axis.depth / 2,
        bottom = y - tv.depth / 2;
      if (
        Math.abs(x) <= 1 &&
        bottom > top &&
        bottom - top <= 321 &&
        (tv.rotation - axis.rotation + 360) % 360 === 180
      ) {
        const half = Math.min(axis.width, tv.width) / 2;
        parts.push([
          localPoint(axis, -half, top),
          localPoint(axis, half, top),
          localPoint(axis, half, bottom),
          localPoint(axis, -half, bottom),
        ]);
        return;
      }
    }
    const [a, b] = footprint(main);
    if (!a || !table || a.rotation % 90 || table.rotation % 90) return;
    const t = relative({ ...a, floorId: main.floorId }, table);
    const rotated = (a.rotation - table.rotation) % 180 !== 0;
    const w = (rotated ? table.depth : table.width) / 2,
      d = (rotated ? table.width : table.depth) / 2;
    const top = a.depth / 2;
    if (t.y - d < top || t.y - d - top > 150) return;
    let left = Math.max(-a.width / 2, t.x - w),
      right = Math.min(a.width / 2, t.x + w),
      bottom = t.y - d;
    if (left >= right) return;
    if (b && Math.abs(b.rotation - a.rotation) % 180 === 90) {
      const side = relative({ ...a, floorId: main.floorId }, b);
      const x = side.x - (Math.sign(side.x) * b.depth) / 2;
      if (
        Math.abs(x - t.x) - w <= 150 &&
        Math.abs(t.y - side.y) < b.width / 2
      ) {
        if (x <= left) left = x;
        if (x >= right) right = x;
        bottom = Math.min(t.y + d, side.y + b.width / 2);
      }
    }
    // Додаємо смуги навколо столика, його власний контур уже входить до групи.
    function strip(x1: number, y1: number, x2: number, y2: number) {
      if (x2 <= x1 || y2 <= y1) return;
      parts.push([
        localPoint(a, x1, y1),
        localPoint(a, x2, y1),
        localPoint(a, x2, y2),
        localPoint(a, x1, y2),
      ]);
    }
    strip(left, top, right, t.y - d);
    strip(left, t.y - d, t.x - w, bottom);
    strip(t.x + w, t.y - d, right, bottom);
  }
  for (const f of items.filter(storage)) add('storage', [f]);
  add('work', items.filter(work));
  const tables = new Set(items.filter((f) => f.catalogId === 'dining-4'));
  for (const table of tables) {
    tables.delete(table);
    const pair = [...tables].find((f) => {
      const p = relative(table, f);
      return (
        f.rotation === table.rotation &&
        p.y === 0 &&
        Math.abs(p.x) === table.width
      );
    });
    if (pair) tables.delete(pair);
    const members = pair ? [table, pair] : [table];
    const center = pair
      ? { ...table, x: (table.x + pair.x) / 2, y: (table.y + pair.y) / 2 }
      : table;
    const w = (table.width * members.length) / 2;
    const chairs = items.filter((f) => {
      const p = relative(center, f);
      return (
        f.catalogId === 'chair' &&
        Math.abs(p.x) <= w &&
        Math.abs(p.y) <= table.depth / 2 + 40
      );
    });
    add('dining', [...members, ...chairs]);
    if (chairs.length === 4 * members.length) {
      const d = table.depth / 2 + 55;
      groups[groups.length - 1].parts = [
        [
          localPoint(center, -w, -d),
          localPoint(center, w, -d),
          localPoint(center, w, d),
          localPoint(center, -w, d),
        ],
      ];
    }
  }
  add(
    'rest',
    items.filter(
      (f) =>
        sofa(f) || ['tv', 'lounge', 'coffee', 'pouf'].includes(f.catalogId),
    ),
  );
  return groups;
}

export function directRoutes(face: Region, scene: Scene, passage: number) {
  const doors = scene.openings
    .filter((o) => face.wallIds.includes(o.wallId))
    .map((o) => ({
      type: o.type,
      center: at(
        scene.walls.find((w) => w.id === o.wallId)!,
        o.offset + o.width / 2,
      ),
    }))
    .filter((o) => o.type !== 'window')
    .map((o) => o.center);
  // Оцінка прямих шляхів між входами доповнює обов’язкову перевірку доступності.
  const paths = [];
  for (const [i, a] of doors.entries())
    for (const b of doors.slice(i + 1)) {
      const length = Math.hypot(a.x - b.x, a.y - b.y);
      const path = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        width: length,
        depth: passage,
        rotation: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
      };
      paths.push(path);
    }
  return paths;
}
export function rank(
  items: Furniture[],
  face: Region,
  scene: Scene,
  completeRow: boolean,
  routes: ReturnType<typeof directRoutes>,
) {
  const seats = items.filter(sofa);
  const main = seats[0];
  const table = items.find((f) => f.catalogId === 'coffee');
  const tv = items.find((f) => f.catalogId === 'tv');
  const dining = items.some((f) => f.catalogId === 'dining-4');
  const features = [
    dining,
    items.filter((f) => f.catalogId === 'dining-4').length === 2,
    main || items.some((f) => f.catalogId === 'lounge'),
    table,
    tv,
    items.some((f) => storage(f) && f.catalogId !== 'bookcase'),
    items.some(work),
    items.some((f) => f.catalogId === 'bookcase'),
    main?.catalogId === 'sofa-sectional' ||
      (!!main && items.some((f) => f.catalogId === 'lounge')),
  ];
  const openings = scene.openings
    .filter((o) => face.wallIds.includes(o.wallId))
    .map((o) => ({
      type: o.type,
      center: at(
        scene.walls.find((w) => w.id === o.wallId)!,
        o.offset + o.width / 2,
      ),
    }));
  const windows = openings
    .filter((o) => o.type === 'window')
    .map((o) => o.center);
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const light = items.filter((f) => work(f) || f.catalogId === 'lounge');
  const nearWindow =
    !windows.length ||
    !light.length ||
    light.some((f) => windows.some((w) => distance(f, w) < 180));
  const centered = (f?: Furniture) =>
    !main || !f || Math.abs(relative(main, f).x) <= 10;
  const freeCenter = items.every(
    (f) => !overlaps(f, { ...face.label, width: 80, depth: 80, rotation: 0 }),
  );
  const viewing = main && tv ? relative(main, tv) : undefined;
  const sightline =
    !viewing ||
    (viewing.y > 0 && viewing.y <= 450 && Math.abs(viewing.x) <= 60);
  const clearPath = routes.length
    ? routes.filter((path) => !items.some((f) => overlaps(f, path))).length /
      routes.length
    : 1;
  const quality =
    (centered(tv) ? 15 : 0) +
    (centered(table) ? 10 : 0) +
    (freeCenter ? 20 : 0) +
    (nearWindow ? 15 : 0) +
    30 * clearPath +
    (sightline ? 10 : 0);
  const count = items.reduce(
    (sum, f) =>
      sum +
      (f.catalogId === 'sofa-sectional'
        ? 5
        : sofa(f)
          ? Number(f.catalogId.slice(-1))
          : 1),
    0,
  );
  return {
    priority:
      8 * Number(!!tv) +
      4 * Number(dining) +
      2 * Number(!!table) +
      Number(completeRow),
    functions: features.filter(Boolean).length,
    count,
    score: Math.round(quality),
  };
}

export function proposal(
  request: LivingRequest,
  room: Room,
  remove: Furniture[],
  added: Furniture[],
  kept: Furniture[],
  ranking: Ranking,
  skipped: string[],
): LivingLayout {
  const palette = request.palette && colors(request.palette);
  const changes: Change[] = remove.map((f) => ({ type: 'remove', id: f.id }));
  const floorColor = palette?.floor ?? room.floorColor;
  if (
    !request.selection &&
    !room.locked &&
    (room.usage !== 'living' || room.floorColor !== floorColor)
  ) {
    changes.push({
      type: 'replace',
      object: { ...room, usage: 'living', floorColor },
    });
  }
  const painted = added.map((f) =>
    palette
      ? {
          ...f,
          color: ['pouf', 'lounge', 'coffee'].includes(f.catalogId)
            ? palette.accent
            : palette.main,
        }
      : f,
  );
  for (const object of painted)
    changes.push({ type: 'add', object: { ...object, generated: 'living' } });
  const items = [...kept, ...painted];
  return {
    revision: request.revision,
    changes,
    items,
    groups: livingGroups(items),
    ...ranking,
    skipped,
  };
}
