import { expect, it } from 'vitest';
import { startProject } from './workspace';
import { createEditor, editorReducer } from './history';
import {
  lengthOf,
  geometryChanges,
  segments,
  partition,
  draw,
  shift,
} from './walls';
import { checkAccess } from './access';
import {
  conflict,
  doorLeaves,
  doorGaps,
  at,
  along,
  swing,
  type Opening,
} from './openings';
import { validPlan } from './validate';
import { regions } from './rooms';

const base = startProject('apartment');
const entry: Opening = {
  kind: 'opening',
  id: 'entry',
  floorId: 'floor-1',
  wallId: 'wall-0',
  type: 'door',
  width: 90,
  offset: 100,
  locked: false,
};
const initial = createEditor({ ...base, objects: [...base.objects, entry] });
const perimeter = segments(base);
it('orders door gaps from left to right or top to bottom, excluding the door', () => {
  const a = { x: 0, y: 0 };
  for (const b of [
    { x: 800, y: 0 },
    { x: 0, y: 800 },
  ]) {
    const wall = { ...perimeter[0], a, b };
    expect(doorGaps(wall, entry)?.map(lengthOf)).toEqual([100, 610]);
    expect(doorGaps({ ...wall, a: b, b: a }, entry)?.map(lengthOf)).toEqual([
      610, 100,
    ]);
    expect(doorGaps(wall, { ...entry, offset: 0 })?.map(lengthOf)).toEqual([
      0, 710,
    ]);
    expect(doorGaps(wall, { ...entry, offset: 711 })).toBeNull();
  }
});
it('splits wide doors into equal leaves and limits only doors', () => {
  expect(doorLeaves({ ...entry, width: 100 })).toHaveLength(1);
  expect(doorLeaves({ ...entry, width: 101 })).toMatchObject([
    { width: 50.5, offset: 100, hinge: 'start' },
    { width: 50.5, offset: 150.5, hinge: 'end' },
  ]);
  expect(conflict({ ...entry, width: 200 }, [], 800)).toBe('');
  expect(conflict({ ...entry, width: 201 }, [], 800)).toContain('200');
  for (const type of ['window', 'passage'] as const)
    expect(conflict({ ...entry, type, width: 300 }, [], 800)).toBe('');
});
function divide(x: number) {
  return editorReducer(initial, {
    type: 'commit',
    changes: geometryChanges(initial.project, [
      ...perimeter,
      ...draw({ x, y: 0 }, { x, y: 600 }, partition, false),
    ]),
  });
}
const divided = divide(400);
const walls = segments(divided.project);
const middle = walls.find((w) => w.a.x === 400 && w.b.x === 400)!;
const door: Opening = { ...entry, id: 'door', wallId: middle.id, offset: 240 };
it('permits a clear door or passage but not a window without changing the rooms', () => {
  const connected = 'Усі кімнати та проходи сполучені.';
  expect(checkAccess(walls, [entry, door], 90)).toBe(connected);
  expect(checkAccess(walls, [entry, { ...door, type: 'passage' }], 80)).toBe(
    connected,
  );
  expect(
    checkAccess(walls, [entry, { ...door, type: 'window' }], 80),
  ).toContain('Недоступних');
  expect(checkAccess(walls, [entry, door], 91)).toContain('менша');
  expect(regions(walls)).toHaveLength(2);
});
it('does not route around the outside or through a narrow gap', () => {
  const plan = startProject('apartment', 800, 600);
  const barrier = draw({ x: 400, y: 0 }, { x: 400, y: 515 }, partition, false);
  const w = segments(
    editorReducer(createEditor(plan), {
      type: 'commit',
      changes: geometryChanges(plan, [...segments(plan), ...barrier]),
    }).project,
  );
  const right = w.find((l) => l.a.x === 400 && l.a.y === 0 && l.b.x === 800)!;
  const exits = [entry, { ...entry, id: 'right', wallId: right.id }];
  expect(checkAccess(w, exits, 80)).toContain('немає');
  expect(checkAccess(w, exits, 60)).toContain('сполучені');
});
it('rejects out-of-range, overlapping and intersected openings atomically', () => {
  for (const offset of [-1, 155, 711])
    expect(
      validPlan({
        ...initial.project,
        objects: [
          ...initial.project.objects,
          { ...entry, id: 'other', offset },
        ],
      }),
    ).toBe(false);
  expect(divide(140)).toBe(initial);
  expect(
    editorReducer(initial, {
      type: 'commit',
      changes: geometryChanges(
        initial.project,
        shift(perimeter, perimeter[0], 'b', -650),
      ),
    }),
  ).toBe(initial);
});
it('rebinds to the correct wall piece and undoes as one operation', () => {
  const split = divide(50);
  const o = split.project.objects.find((o) => o.kind === 'opening')!;
  expect(o.offset).toBe(50);
  expect(
    at(
      segments(split.project).find((w) => w.id === o.wallId)!,
      o.offset,
    ),
  ).toEqual({ x: 100, y: 0 });
  expect(editorReducer(split, { type: 'undo' }).project).toEqual(
    initial.project,
  );
});
it('keeps local coordinates on reversed walls and supports four door swings', () => {
  const w = perimeter[2];
  expect(along(w, at(w, 140))).toBe(140);
  const ends = ['start', 'end'] as const;
  const points = ends.flatMap((hinge) =>
    ([1, -1] as const).map((side) => swing(w, { ...entry, hinge, side }).open),
  );
  expect(new Set(points.map((p) => JSON.stringify(p))).size).toBe(4);
});
