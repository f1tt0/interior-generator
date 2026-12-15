import { expect, it } from 'vitest';
import { startProject } from './workspace';
import { createEditor, editorReducer } from './history';
import {
  draw,
  geometryChanges,
  segments,
  shift,
  partition,
  snapPoint,
} from './walls';
import { regions } from './rooms';
import type { Project } from './model';

const blank = startProject('empty');
const rect = draw({ x: 0, y: 0 }, { x: 410, y: 510 }, partition, true);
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
