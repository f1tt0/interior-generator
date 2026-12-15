import { parseProject, serialize } from './persistence';
import { roomFor } from './zones';
import { expect, it } from 'vitest';
import { startProject } from './workspace';
import { createEditor, editorReducer } from './history';
import {
  bearing,
  draw,
  geometryChanges,
  segments,
  shift,
  partition,
  snapPoint,
} from './walls';
import { wallBounds, joinedWalls, regions } from './rooms';
import type { Project } from './model';

const blank = startProject('empty');
const rect = draw({ x: 0, y: 0 }, { x: 410, y: 510 }, partition, true);
it.each([70, -70])(
  'moves only the selected part at a T junction by %i cm',
  (delta) => {
    const plan = build(blank, [
      ...draw({ x: 0, y: 0 }, { x: 920, y: 420 }, partition, true),
      ...draw({ x: 470, y: 420 }, { x: 920, y: 610 }, partition, true),
    ]);
    const walls = segments(plan);
    const selected = walls.find(
      (w) => w.a.y === 420 && w.b.y === 420 && Math.min(w.a.x, w.b.x) === 0,
    )!;
    const fixed = walls.find(
      (w) => w.a.y === 420 && w.b.y === 420 && Math.min(w.a.x, w.b.x) === 470,
    )!;
    const moved = shift(walls, selected, 'wall', delta);
    const changed = build(plan, moved);
    const updated = segments(changed);
    expect(updated.find((w) => w.id === selected.id)?.a.y).toBe(420 + delta);
    expect(updated.find((w) => w.id === fixed.id)).toMatchObject({
      a: fixed.a,
      b: fixed.b,
    });
    const faces = regions(updated);
    expect(faces).toHaveLength(2);
    expect(faces.map((f) => f.area)).toContain(7.92);
    const restored = build(
      changed,
      shift(
        updated,
        updated.find((w) => w.id === selected.id)!,
        'wall',
        -delta,
      ),
    );
    expect(segments(restored)).toEqual(walls);
  },
);
function build(project: Project, lines: typeof rect) {
  return editorReducer(createEditor(project), {
    type: 'commit',
    changes: geometryChanges(project, lines),
  }).project;
}
it('measures clear floor area and ignores open contours', () => {
  expect(regions(rect.slice(1))).toHaveLength(0);
  expect(regions(segments(build(blank, rect)))[0].area).toBe(20);
});
it('shares one wall and leaves the original room intact on redraw', () => {
  const left = build(blank, rect);
  expect(geometryChanges(left, [...segments(left), ...rect])).toEqual([]);
  const both = build(left, [
    ...segments(left),
    ...draw({ x: 410, y: 510 }, { x: 820, y: 0 }, partition, true),
  ]);
  const walls = segments(both),
    [a, b] = regions(walls);
  expect(walls).toHaveLength(7);
  const common = a.wallIds.filter((id) => b.wallIds.includes(id));
  expect(common).toHaveLength(1);
  const moved = shift(
    walls,
    walls.find((w) => w.id === common[0])!,
    'wall',
    100,
  );
  expect(regions(segments(build(both, moved))).map((r) => r.area)).toEqual([
    25, 15,
  ]);
  expect(regions(walls.filter((w) => w.id !== common[0]))).toHaveLength(1);
});
it('splits intersections and rejects edits to a locked partition', () => {
  const p = startProject('apartment');
  const plan = build(p, [
    ...segments(p),
    ...draw({ x: 0, y: 300 }, { x: 800, y: 300 }, partition, false),
    ...draw({ x: 400, y: 0 }, { x: 400, y: 600 }, partition, false),
  ]);
  const walls = segments(plan);
  expect(walls).toHaveLength(12);
  expect(regions(walls)).toHaveLength(4);
  const state = editorReducer(createEditor(plan), {
    type: 'commit',
    changes: [{ type: 'lock', id: walls[0].id, locked: true }],
  });
  expect(
    editorReducer(state, {
      type: 'commit',
      changes: geometryChanges(
        state.project,
        shift(walls, walls[0], 'wall', 20),
      ),
    }),
  ).toBe(state);
});
it('snaps to walls even when endpoints are off grid', () => {
  expect(snapPoint({ x: 408, y: 200 }, rect, 5)).toEqual({ x: 410, y: 200 });
});
it('keeps a named room when moving a corner and changing thickness', () => {
  const base = build(blank, rect);
  const named = {
    ...base,
    objects: base.objects.map((o) =>
      o.kind === 'room' ? { ...o, name: 'Студія' } : o,
    ),
  };
  const walls = segments(named);
  const changed = shift(walls, walls[0], 'b', 50);
  const next = build(
    named,
    changed.map((w, i) => (i === 0 ? { ...w, thickness: 20 } : w)),
  );
  expect(next.objects.find((o) => o.kind === 'room')?.name).toBe('Студія');
  expect(regions(segments(next))[0].area).toBe(22.275);
});
it('keeps shared nodes for partial overlaps and corners outside the initial frame', () => {
  const p = build(blank, [
    ...rect,
    ...draw({ x: -200, y: 100 }, { x: 0, y: 400 }, partition, true),
  ]);
  const lines = segments(p);
  expect(lines).toHaveLength(9);
  expect(
    regions(lines)
      .map((r) => r.area)
      .sort((a, b) => a - b),
  ).toEqual([5.51, 20]);
  expect(snapPoint({ x: 2, y: 105 }, lines, 10)).toEqual({ x: 0, y: 100 });
});
it('undoes a site resize independently of subsequent edits', () => {
  const start = createEditor(startProject('house'));
  const resized = editorReducer(start, {
    type: 'resize',
    site: { width: 3000, depth: 4000 },
  });
  const built = editorReducer(resized, {
    type: 'commit',
    changes: geometryChanges(resized.project, rect),
  });
  const step = editorReducer(built, { type: 'undo' });
  expect(step.project).toEqual(resized.project);
  expect(editorReducer(step, { type: 'undo' }).project).toEqual(start.project);
});

it('selects only the actual sides of split walls at mixed-thickness junctions', () => {
  const shell = build(
    blank,
    draw({ x: 0, y: 0 }, { x: 800, y: 600 }, bearing, true),
  );
  const split = build(shell, [
    ...segments(shell),
    ...draw({ x: 270, y: 0 }, { x: 270, y: 600 }, partition, false),
  ]);
  const plan = build(split, [
    ...segments(split),
    ...draw({ x: 0, y: 280 }, { x: 270, y: 280 }, partition, false),
  ]);
  const walls = segments(plan);
  const right = walls
    .filter((w) => w.a.x >= 270 && w.b.x >= 270)
    .map((w) => w.id)
    .sort();
  const rooms = plan.objects.filter((o) => o.kind === 'room');
  expect(right).toHaveLength(5);
  const faces = regions(walls);
  const face = faces.find((f) => f.label.x > 270)!;
  expect(face.wallIds).toEqual(right);
  expect(faces.map((f) => f.wallIds.length)).toEqual([4, 5, 4]);
  expect(regions([...walls].reverse())).toEqual(faces);
  const room = roomFor(face, rooms)!;
  expect(room.wallIds).toEqual(right);
  const extra = walls.find((w) => w.a.y === 600 && w.b.x === 0)!;
  const stale = {
    ...room,
    name: 'Вітальня',
    wallIds: [...right.slice(1), extra.id],
  };
  const restored = parseProject(
    serialize({
      ...plan,
      objects: plan.objects.map((o) => (o.id === room.id ? stale : o)),
    }),
  );
  expect(restored.objects.find((o) => o.id === room.id)).toEqual({
    ...stale,
    wallIds: right,
  });
});

it('trims thick branches to a continuous thin wall and closes unequal corners', () => {
  const [a, b, c] = joinedWalls([
    ...draw({ x: 0, y: -100 }, { x: 0, y: 0 }, partition, false),
    ...draw({ x: 0, y: 0 }, { x: 0, y: 100 }, partition, false),
    ...draw({ x: 150, y: 0 }, { x: 0, y: 0 }, bearing, false),
  ]);
  expect(wallBounds(c).left).toBe(0);
  expect(wallBounds(a).bottom).toBe(0);
  expect(wallBounds(b).top).toBe(0);
  const [vertical, horizontal] = joinedWalls([a, c]);
  expect(wallBounds(vertical).bottom).toBe(10);
  expect(wallBounds(horizontal).left).toBe(-5);
});
