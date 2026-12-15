import { checkAccess, connected } from '../editor/access';
import { expect, it } from 'vitest';
import { defaults, generateInterior, programs, type Program } from './interior';
import { startProject } from '../editor/workspace';
import { createEditor, editorReducer } from '../editor/history';
import { parseProject, serialize } from '../editor/persistence';
import { previewLayout } from './preview';
import { rectangle } from '../editor/zones';
import { connectionCost, type Utility } from '../editor/utilities';
import { placementError } from '../editor/furniture';
import { utilityRoutes } from '../editor/utilityRoutes';
const base = startProject('apartment', 600, 480);
const door = {
  kind: 'opening',
  type: 'door',
  width: 100,
  wallId: 'wall-1',
  offset: 180,
  id: 'door',
  locked: false,
} as const;
const project = { ...base, objects: [...base.objects, door] };
const request = { project, roomId: 'room-1', revision: 0, seed: 42 };
it.each([
  ['living', 156, 166, 'sofa-2'],
  ['living', 240, 270, 'sofa-3'],
  ['bedroom', 161, 281, 'bed-2'],
  ['bedroom', 260, 300, 'bed-2'],
  ['bedroom', 749, 800, 'bed-2'],
  ['living', 749, 800, 'sofa-4'],
] as const)(
  'generates accessible %s at %i × %i cm with a foot rug',
  (program, w, h, main) => {
    const base = startProject('apartment', w + 20, h + 20);
    const project = {
      ...base,
      objects: [
        ...base.objects,
        {
          ...door,
          wallId: 'wall-2',
          offset: Math.round(w / 2 - 30),
          width: 80,
        },
      ],
    };
    const result = generateInterior({
      ...request,
      seed: 1,
      project,
      program,
      additional: ['rug-feet'],
    });
    expect(result.layouts.length).toBeGreaterThan(0);
    expect(result.layouts[0].items.map((f) => f.catalogId)).toEqual(
      expect.arrayContaining([main, 'rug-feet']),
    );
    for (const layout of result.layouts) {
      const scene = previewLayout(createEditor(project), layout, [])!.scene;
      expect(scene.items.every((f) => !placementError(f, scene))).toBe(true);
      expect(checkAccess(scene.walls, scene.openings, 80, scene.items)).toBe(
        connected,
      );
    }
  },
);
it('places mats at the door and the toilet without blocking access', () => {
  const best = generateInterior({
    ...request,
    program: 'wc',
    additional: ['rug-entry', 'rug-toilet'],
  }).layouts[0];
  expect(best.skipped).toEqual([]);
  const scene = previewLayout(createEditor(project), best, [])!.scene;
  expect(scene.items.find((f) => f.catalogId === 'rug-entry')).toMatchObject({
    x: 563,
    y: 230,
  });
  expect(scene.items.some((f) => f.catalogId === 'rug-toilet')).toBe(true);
  expect(checkAccess(scene.walls, scene.openings, 80, scene.items)).toBe(
    connected,
  );
});
it.each([
  ['shower', 200],
  ['bath', 240],
] as const)(
  'fits a combined bathroom with %s and shows water and drain connections',
  (fixture, width) => {
    const base = startProject('apartment', width, 240);
    const lines: Utility[] = (['cold', 'hot', 'drain'] as const).map(
      (network) => ({
        kind: 'utility',
        network,
        id: network,
        x: 50,
        y: 0,
        locked: false,
      }),
    );
    const project = {
      ...base,
      objects: [
        ...base.objects,
        ...lines,
        { ...door, wallId: 'wall-2', offset: 20, width: 80 },
      ],
    };
    const best = generateInterior({
      ...request,
      seed: 1,
      project,
      program: 'bathroom',
      models: ['basin', fixture, 'toilet'],
    }).layouts[0];
    expect(best.skipped).toEqual([]);
    const scene = previewLayout(createEditor(project), best, [])!.scene;
    expect(checkAccess(scene.walls, scene.openings, 80, scene.items)).toBe(
      connected,
    );
    const routes = utilityRoutes(scene, lines);
    expect(routes).toHaveLength(8);
    expect(
      routes.every(
        (r) =>
          !r.estimated && r.points.at(-1)?.x === 50 && r.points.at(-1)?.y === 0,
      ),
    ).toBe(true);
  },
);
it('shows suggested wiring and pipes without adding objects to the plan', () => {
  const best = generateInterior({ ...request, program: 'kitchen' }).layouts[0];
  const scene = previewLayout(createEditor(project), best, [])!.scene;
  const routes = utilityRoutes(scene, []);
  expect(routes.map((r) => r.network).sort()).toEqual([
    'cold',
    'drain',
    'hot',
    'power',
    'power',
  ]);
  expect(routes.every((r) => r.estimated && r.points.length >= 2)).toBe(true);
  expect(utilityRoutes({ ...scene, items: [] }, [])).toEqual([]);
});
it.each((Object.keys(programs) as Program[]).filter((k) => k !== 'living'))(
  'previews, applies and restores %s',
  (program) => {
    const state = createEditor(project);
    const result = generateInterior({ ...request, program });
    expect(result.error).toBeUndefined();
    expect(result.layouts.length).toBeGreaterThan(0);
    expect(result.layouts.length).toBeLessThanOrEqual(3);
    expect(result.layouts[0].items.map((f) => f.catalogId)).toEqual(
      expect.arrayContaining(defaults(program)),
    );
    for (const layout of result.layouts) {
      const preview = previewLayout(state, layout, [])!;
      expect(
        preview.scene.items.every((f) => !placementError(f, preview.scene)),
      ).toBe(true);
      const applied = editorReducer(state, {
        type: 'commit',
        changes: preview.changes,
      });
      expect(parseProject(serialize(applied.project))).toEqual(applied.project);
      expect(editorReducer(applied, { type: 'undo' }).project).toEqual(project);
    }
    expect(state.project).toEqual(project);
  },
);
it('prefers the nearest water line and preserves connections', () => {
  const line: Utility = {
    kind: 'utility',
    network: 'cold',
    x: 250,
    y: 0,
    end: { x: 350, y: 0 },
    locked: true,
    id: 'cold',
  };
  const plan = { ...project, objects: [...project.objects, line] };
  const sink = generateInterior({
    ...request,
    project: plan,
    program: 'kitchen',
    models: ['sink'],
  }).layouts[0].items[0];
  expect(sink.x).toBe(300);
  expect(connectionCost(sink, [line])).toBe(sink.y);
  expect(connectionCost({ ...sink, catalogId: 'sofa-3' }, [line])).toBe(0);
  expect(parseProject(serialize(plan))).toEqual(plan);
});
it('constrains work furniture to the selection and keeps locked furniture', () => {
  const selection = rectangle({ x: 10, y: 10 }, { x: 300, y: 220 });
  const layout = generateInterior({ ...request, program: 'work', selection })
    .layouts[0];
  expect(layout.items).toHaveLength(2);
  expect(layout.items.every((f) => f.x < 300 && f.y < 220)).toBe(true);
  const locked = { ...layout.items[0], locked: true };
  const plan = { ...project, objects: [...project.objects, locked] };
  const next = generateInterior({
    ...request,
    project: plan,
    program: 'bedroom',
    mode: 'regenerate',
  }).layouts[0];
  expect(next.items).toContainEqual(locked);
  expect(next.changes).not.toContainEqual({ type: 'remove', id: locked.id });
});
it('imports PR10 files only when all objects belong to one plan', () => {
  const old = {
    version: 1,
    units: 'cm',
    project: {
      ...project,
      floors: [{ id: 'f', name: '1' }],
      objects: project.objects.map((o) => ({ ...o, floorId: 'f' })),
    },
  };
  expect(parseProject(JSON.stringify(old))).toEqual(project);
  old.project.objects[0].floorId = 'wrong';
  expect(() => parseProject(JSON.stringify(old))).toThrow();
});

it('aligns a sink with a single drain point and leaves unrelated furniture unchanged', () => {
  const point: Utility = {
    kind: 'utility',
    network: 'drain',
    x: 213,
    y: 0,
    id: 'drain',
    locked: false,
  };
  const plan = { ...project, objects: [...project.objects, point] };
  const result = generateInterior({
    ...request,
    project: plan,
    program: 'kitchen',
    models: ['sink'],
  });
  expect(result.layouts[0].items[0].x).toEqual(213);
  expect(
    generateInterior({ ...request, project: plan, program: 'sleep' }),
  ).toEqual(generateInterior({ ...request, program: 'sleep' }));
});
it('keeps the whole dining group together in previews', () => {
  const layout = generateInterior({ ...request, program: 'dining' }).layouts[0];
  expect(layout.groups[0].ids).toEqual(layout.items.map((f) => f.id));
  expect(
    previewLayout(createEditor(project), layout, layout.items)?.scene.items,
  ).toHaveLength(0);
});

it.each([1, 7, 42])(
  'fits both fixtures in a compact WC with an 80 cm approach (seed %i)',
  (seed) => {
    const plan = startProject('apartment', 180, 220);
    const project = {
      ...plan,
      objects: [
        ...plan.objects,
        { ...door, wallId: 'wall-2', offset: 50, width: 80 },
      ],
    };
    const result = generateInterior({
      ...request,
      project,
      program: 'wc',
      seed,
      passage: 80,
    });
    const best = result.layouts[0];
    expect(best.skipped).toEqual([]);
    expect(best.items.map((f) => f.catalogId)).toEqual(['toilet', 'basin']);
    const scene = previewLayout(createEditor(project), best, [])!.scene;
    expect(scene.items.every((f) => !placementError(f, scene))).toBe(true);
    expect(checkAccess(scene.walls, scene.openings, 80, scene.items)).toBe(
      connected,
    );
  },
);

it('preserves a full layout in a 240 cm square bathroom', () => {
  const base = startProject('apartment', 240, 240);
  const project = {
    ...base,
    objects: [
      ...base.objects,
      { ...door, wallId: 'wall-2', offset: 80, width: 80 },
    ],
  };
  const best = generateInterior({
    ...request,
    project,
    program: 'bathroom',
    seed: 7,
  }).layouts[0];
  expect(best.items.map((f) => f.catalogId)).toEqual([
    'basin',
    'shower',
    'toilet',
  ]);
});

it.each(['living', 'bedroom', 'kitchen'] as const)(
  'adds catalog items to %s without modifying the original plan',
  (program) => {
    const state = createEditor(project);
    const result = generateInterior({
      ...request,
      program,
      additional: ['bedside', 'bedside'],
      counts: { dining: 0, storage: 0, coffee: 0, work: 0 },
    });
    const best = result.layouts[0];
    expect(best.groups.filter((g) => g.extra === 'bedside')).toHaveLength(2);
    const preview = previewLayout(state, best, [])!;
    expect(
      preview.scene.items.filter((f) => f.catalogId === 'bedside'),
    ).toHaveLength(program === 'bedroom' ? 3 : 2);
    expect(
      preview.scene.items.every((f) => !placementError(f, preview.scene)),
    ).toBe(true);
    expect(state.project).toEqual(project);
  },
);
