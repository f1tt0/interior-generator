import { parseProject, serialize } from '../editor/persistence';
import { relative, viewingAxis } from './positions';
import { exclude, previewLayout } from './preview';
import { it, expect } from 'vitest';
import { livingGroups } from './proposal';
import { generateLivingRoom, type LivingRequest } from './livingRoom';
import { checkAccess, connected } from '../editor/access';
import { corners, placementError } from '../editor/furniture';
import { createEditor, editorReducer } from '../editor/history';
import { startProject } from '../editor/workspace';
import { sceneFor } from '../editor/scene';
import { catalog, createFurniture } from '../editor/catalog';
import { area, rectangle } from '../editor/zones';
import { draw, geometryChanges, partition, segments } from '../editor/walls';
import type { PlanObject } from '../editor/model';

const door = {
  kind: 'opening',
  type: 'door',
  wallId: 'wall-1',
  offset: 280,
  width: 90,
  id: 'door',
  floorId: 'floor-1',
  locked: false,
} as const;
const windowOpening = {
  ...door,
  id: 'window',
  type: 'window',
  offset: 40,
  width: 120,
} as const;
function request(...extra: PlanObject[]): LivingRequest {
  const project = startProject('apartment', 500, 400);
  return {
    project: {
      ...project,
      objects: [...project.objects, door, windowOpening, ...extra],
    },
    revision: 0,
    roomId: 'room-1',
    seed: 42,
  };
}
const basic = {
  dining: 0,
  coffee: 1,
  tv: 1,
  lounge: 0,
  books: 0,
  chest: 0,
  storage: 0,
  work: 0,
  pouf: 0,
};
const sofa = {
  ...createFurniture(
    catalog.find((p) => p.id === 'sofa-3')!,
    'floor-1',
    { x: 210, y: 55 },
  ),
  id: 'fixed',
  locked: true,
  color: '#41659e',
};

it('generates reproducible alternatives and applies each in one reversible revision', () => {
  const req = request(),
    snapshot = structuredClone(req);
  const result = generateLivingRoom(req);
  expect(result.layouts.length).toBeGreaterThan(0);
  expect(result.layouts.length).toBeLessThanOrEqual(3);
  expect(result).toEqual(generateLivingRoom(req));
  expect(req).toEqual(snapshot);
  for (const layout of result.layouts) {
    const editor = createEditor(req.project);
    const action = { type: 'commit' as const, ...layout };
    const next = editorReducer(editor, action);
    expect(next.revision).toBe(1);
    const scene = sceneFor(next.project);
    for (const item of scene.items)
      expect(placementError(item, scene)).toBe('');
    expect(checkAccess(scene.walls, scene.openings, 80, scene.items)).toBe(
      connected,
    );
    expect(editorReducer(next, action)).toBe(next);
    expect(editorReducer(next, { type: 'undo' }).project).toEqual(req.project);
  }
});
it('uses a single left or right sectional with one shared table and media unit', () => {
  const req = request();
  const { layouts } = generateLivingRoom({
    ...req,
    counts: basic,
    sofaModel: 'sofa-sectional',
  });
  expect(new Set(layouts.map((l) => l.items[0].mirrored))).toEqual(
    new Set([false, true]),
  );
  for (const l of layouts) {
    expect(l.items.map((f) => f.catalogId).sort()).toEqual([
      'coffee',
      'sofa-sectional',
      'tv',
    ]);
    expect(l.groups[0].ids).toHaveLength(3);
    expect(
      livingGroups(l.items.filter((f) => f.catalogId !== 'tv'))[0].parts.reduce(
        (n, p) => n + area(p),
        0,
      ),
    ).toBe(60800);
    expect(
      checkAccess(
        sceneFor(req.project).walls,
        [door, windowOpening],
        80,
        l.items,
      ),
    ).toBe(connected);
    const withoutTable = l.items.filter((f) => f.catalogId !== 'coffee');
    expect(livingGroups(withoutTable)[0].parts).toHaveLength(3);
  }
});
it('preserves a fixed sofa without placing a second one', () => {
  const req = request(sofa);
  const result = generateLivingRoom({
    ...req,
    counts: basic,
    mode: 'regenerate',
  });
  expect(result.layouts.length).toBeGreaterThan(0);
  for (const l of result.layouts) {
    expect(l.items).toContainEqual(sofa);
    expect(l.changes.filter((c) => c.type === 'add')).toHaveLength(2);
  }
  expect(generateLivingRoom({ ...req, counts: { sofa: 0 } }).error).toContain(
    'Збережені',
  );
  expect(
    generateLivingRoom({ ...req, sofaModel: 'sofa-sectional' }).layouts,
  ).toHaveLength(0);
});
it('does not remove an existing object unless regeneration is requested', () => {
  const existing = { ...sofa, locked: false };
  const req = request(existing);
  const counts = { ...basic, sofa: 1 };
  expect(
    generateLivingRoom({ ...req, counts }).layouts[0].items,
  ).toContainEqual(existing);
  const replaced = generateLivingRoom({ ...req, counts, mode: 'regenerate' })
    .layouts[0];
  expect(replaced.changes).toContainEqual({ type: 'remove', id: existing.id });
  expect(replaced.items).not.toContainEqual(existing);
});
it('keeps a zero count and uses an armchair if sofas are excluded', () => {
  const req = {
    ...request(),
    counts: { ...basic, sofa: 0, lounge: 1, coffee: 0, tv: 0 },
  };
  const first = generateLivingRoom(req).layouts[0];
  expect(first.items.map((f) => f.catalogId)).toEqual(['lounge']);
  expect(
    generateLivingRoom({ ...req, counts: { sofa: 0, lounge: 0 } }).layouts,
  ).toEqual([]);
});
it('restricts a large hall to the selected area and requires a real wall', () => {
  const req = { ...request(), project: startProject('apartment', 2020, 3020) };
  expect(generateLivingRoom(req).error).toContain('60 м²');
  const selection = rectangle({ x: 10, y: 10 }, { x: 510, y: 410 });
  const result = generateLivingRoom({ ...req, selection });
  expect(result.warnings[0]).toContain('входу');
  expect(result.layouts.length).toBeGreaterThan(0);
  for (const l of result.layouts) {
    expect(l.changes.every((c) => c.type === 'add')).toBe(true);
    expect(
      l.items
        .flatMap(corners)
        .every((p) => p.x >= 10 && p.x <= 510 && p.y >= 10 && p.y <= 410),
    ).toBe(true);
  }
  expect(
    generateLivingRoom({
      ...req,
      selection: rectangle({ x: 500, y: 500 }, { x: 1000, y: 900 }),
    }).layouts,
  ).toEqual([]);
});
it('rejects a narrow entry or a room too small for a sectional', () => {
  expect(generateLivingRoom({ ...request(), passage: 100 }).error).toContain(
    'отвору',
  );
  expect(
    generateLivingRoom({
      ...request(),
      sofaModel: 'sofa-sectional',
      project: startProject('apartment', 300, 300),
    }).layouts,
  ).toEqual([]);
});
it('keeps the geometry across palettes and respects the exact storage footprint', () => {
  const req = { ...request(), counts: { ...basic, sofa: 1, storage: 1 } };
  const plain = generateLivingRoom(req).layouts[0];
  const colored = generateLivingRoom({
    ...req,
    palette: { mode: 'triad', hue: 30 },
  }).layouts[0];
  const applied = editorReducer(createEditor(req.project), {
    type: 'commit',
    changes: colored.changes,
  }).project;
  expect(applied.objects.some((o) => o.kind === 'furniture')).toBe(true);
  expect(parseProject(serialize(applied))).toEqual(applied);
  expect(colored.items.map((f) => ({ ...f, color: undefined }))).toEqual(
    plain.items,
  );
  expect(new Set(colored.items.map((f) => f.color)).size).toBe(2);
  const group = colored.groups.find((g) => g.usage === 'storage')!;
  const cabinet = colored.items.find((f) => f.id === group.ids[0])!;
  expect(area(group.parts[0])).toBe(cabinet.width * cabinet.depth);
});
it('respects manual zones and does not touch the neighbouring room', () => {
  const p = startProject('apartment', 1000, 400);
  const split = geometryChanges(p, [
    ...segments(p),
    ...draw({ x: 500, y: 0 }, { x: 500, y: 400 }, partition, false),
  ]);
  const plan = editorReducer(createEditor(p), {
    type: 'commit',
    changes: split,
  }).project;
  const room = plan.objects.find(
    (o) => o.kind === 'room' && o.wallIds.includes('wall-3'),
  )!;
  const other = { ...sofa, x: 750, locked: false };
  const zone = {
    kind: 'zone',
    usage: 'work',
    id: 'manual',
    floorId: 'floor-1',
    roomId: room.id,
    locked: false,
    boundary: rectangle({ x: 10, y: 10 }, { x: 490, y: 120 }),
  } as const;
  const project = { ...plan, objects: [...plan.objects, zone, other] };
  const result = generateLivingRoom({
    ...request(),
    roomId: room.id,
    project,
    mode: 'regenerate',
    counts: { ...basic, sofa: 1, tv: 0 },
  });
  expect(result.layouts.length).toBeGreaterThan(0);
  for (const l of result.layouts) {
    expect(l.items.flatMap(corners).every((p) => p.x < 500 && p.y >= 120)).toBe(
      true,
    );
    const next = editorReducer(createEditor(project), { type: 'commit', ...l });
    expect(next.project.objects).toContainEqual(other);
    expect(next.project.objects).toContainEqual(zone);
  }
});

it('keeps both door leaves clear when filling a large living room', () => {
  const p = startProject('apartment', 820, 520);
  const wide = { ...door, width: 160, offset: 320 };
  const project = { ...p, objects: [...p.objects, wide] };
  const result = generateLivingRoom({
    ...request(),
    project,
    counts: { sofa: 1, work: 1, storage: 1 },
  });
  expect(result.layouts.length).toBeGreaterThan(0);
  for (const l of result.layouts) {
    const next = editorReducer(createEditor(project), { type: 'commit', ...l });
    const scene = sceneFor(next.project);
    expect(scene.items.every((item) => !placementError(item, scene))).toBe(
      true,
    );
    expect(checkAccess(scene.walls, scene.openings, 80, scene.items)).toBe(
      connected,
    );
    expect(l.groups.filter((g) => g.usage === 'work')[0].ids).toHaveLength(2);
    expect(l.items.filter((f) => f.catalogId.startsWith('sofa-'))).toHaveLength(
      1,
    );
  }
});

it('previews edited furniture without touching history and rejects obsolete results', () => {
  const req = request(sofa);
  const state = createEditor(req.project);
  const layout = generateLivingRoom({ ...req, counts: basic }).layouts[0];
  expect(exclude(layout, sofa)).toBeUndefined();
  const coffee = layout.items.find((f) => f.catalogId === 'coffee')!;
  const preview = previewLayout(
    state,
    layout,
    exclude(layout, coffee)!.removed,
  )!;
  expect(preview.scene.items.map((f) => f.catalogId)).toEqual(['sofa-3', 'tv']);
  expect(previewLayout(state, layout, [])!.scene.items).toHaveLength(3);
  expect(state.past).toHaveLength(0);
  const applied = editorReducer(state, {
    type: 'commit',
    changes: preview.changes,
    revision: preview.revision,
  });
  expect(sceneFor(applied.project).items).toEqual(preview.scene.items);
  expect(previewLayout(applied, layout, [])).toBeUndefined();
  expect(editorReducer(applied, { type: 'undo' }).project).toEqual(req.project);
});
it('removes a new workstation together when its office chair is excluded', () => {
  const req = { ...request(), project: startProject('apartment') };
  const layout = generateLivingRoom({ ...req, counts: { ...basic, work: 1 } })
    .layouts[0];
  const office = layout.items.find((f) => f.catalogId === 'office')!;
  const removed = exclude(layout, office)!.removed;
  expect(removed).toHaveLength(2);
  expect(removed.some((f) => f.catalogId.startsWith('desk'))).toBe(true);
  const preview = previewLayout(createEditor(req.project), layout, removed)!;
  expect(
    preview.scene.items.every((f) => !removed.some((o) => o.id === f.id)),
  ).toBe(true);
});

it('групує ТВ, обідній стіл та суцільний ряд у вітальні з чотирма входами', () => {
  const project = startProject('apartment', 800, 600);
  const doors = [90, 60, 620, 450].map((offset, i) => ({
    ...door,
    offset,
    id: 'entry-' + i,
    wallId: 'wall-' + i,
  }));
  const result = generateLivingRoom({
    ...request(),
    project: { ...project, objects: [...project.objects, ...doors] },
    seed: 1,
  });
  const layout = result.layouts[0];
  expect(layout.groups.some((g) => g.usage === 'work')).toBe(false);
  expect(layout.items.some((f) => f.catalogId === 'lounge')).toBe(true);
  const main = layout.items.find((f) => f.catalogId.startsWith('sofa-'))!;
  const tv = layout.items.find((f) => f.catalogId === 'tv')!;
  const axis = viewingAxis(main),
    p = relative(axis, tv);
  expect(Math.abs(p.x)).toBe(0);
  expect(tv.rotation).toBe((axis.rotation + 180) % 360);
  expect(p.y - (axis.depth + tv.depth) / 2).toBeLessThanOrEqual(320);
  expect(layout.groups.find((g) => g.usage === 'rest')?.ids).toEqual(
    expect.arrayContaining([main.id, tv.id]),
  );
  const dining = layout.groups.filter((g) => g.usage === 'dining');
  expect(dining).toHaveLength(1);
  expect(dining[0].ids).toHaveLength(10);
  const [first, second] = layout.items.filter(
    (f) => f.catalogId === 'dining-4',
  );
  expect(Math.abs(relative(first, second).x)).toBe(first.width);
  expect(Math.abs(relative(first, second).y)).toBe(0);
  expect(layout.items.filter((f) => f.catalogId === 'chair')).toHaveLength(8);
  expect(
    exclude(
      layout,
      layout.items.find((f) => f.catalogId === 'chair')!,
    )?.removed,
  ).toHaveLength(10);
  const row = layout.items
    .filter(
      (f) =>
        f.rotation === main.rotation &&
        Math.abs(relative(main, f).y - (f.depth - main.depth) / 2) <= 1,
    )
    .sort((a, b) => relative(main, a).x - relative(main, b).x);
  expect(row.length).toBeGreaterThan(1);
  for (const [i, f] of row.entries())
    if (i)
      expect(relative(row[i - 1], f).x).toBe((row[i - 1].width + f.width) / 2);
});
