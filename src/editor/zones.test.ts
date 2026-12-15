import { handles, reshape, isRectangle, zoneSnap } from './zones';
import { it, expect } from 'vitest';
import {
  area,
  containsZone,
  rectangle,
  simplePolygon,
  painted,
  type Room,
} from './zones';
import { startProject } from './workspace';
import { createFurniture, catalog } from './catalog';
import { createEditor, editorReducer } from './history';
import { regions } from './rooms';
import { draw, partition, segments } from './walls';

const project = startProject('apartment');
const points = rectangle({ x: 10, y: 10 }, { x: 210, y: 70 });
it('uses actual dimensions with no service strip and accepts the inner wall edge', () => {
  expect(area(points)).toBe(12000);
  expect(containsZone(regions(segments(project))[0], points)).toBe(true);
});
it('rejects a wall crossing a zone even with every vertex inside', () => {
  const face = regions([
    ...segments(project),
    ...draw({ x: 100, y: 0 }, { x: 100, y: 60 }, partition, false).map((w) => ({
      ...w,
      id: 'divider',
    })),
  ])[0];
  expect(containsZone(face, points)).toBe(false);
});
it('allows concave boundaries and rejects self-intersections', () => {
  const [a, b, c, d] = points;
  expect(simplePolygon([a, b, c, { x: 110, y: 40 }, d])).toBe(true);
  expect(simplePolygon([a, c, b, d])).toBe(false);
  expect(simplePolygon([a, b, b, c, d])).toBe(false);
});
it('colors only the chosen instance, respects locks and restores the original', () => {
  const first = {
    ...createFurniture(catalog[0], 'floor-1', { x: 100, y: 100 }),
    id: 'one',
  };
  const second = { ...first, id: 'two', locked: true };
  const original = createEditor({
    ...project,
    objects: [...project.objects, first, second],
  });
  const color = '#c66c50';
  const next = editorReducer(original, {
    type: 'commit',
    changes: [{ type: 'replace', object: painted(first, color) }],
  });
  expect(next.project.objects.at(-2)).toEqual({ ...first, color });
  expect(next.project.objects.at(-1)).toEqual(second);
  expect(
    editorReducer(next, {
      type: 'commit',
      changes: [{ type: 'replace', object: painted(second, color) }],
    }),
  ).toBe(next);
  expect(editorReducer(next, { type: 'undo' }).project).toEqual(
    original.project,
  );
});
it('removes a floor tint without losing the pattern', () => {
  const room = project.objects.find((o) => o.kind === 'room') as Room;
  const tile = painted(room, '#ffffff', 'tile');
  expect(painted(tile, undefined, 'tile')).toMatchObject({
    floorColor: undefined,
    floorMaterial: 'tile',
  });
});
it('keeps corners square and the opposite side fixed when dragging a handle', () => {
  const free = (p: { x: number; y: number }) => p;
  expect(handles(points)).toHaveLength(8);
  const resized = reshape(points, 2, { x: 20, y: 30 }, free);
  expect(resized).toEqual(rectangle(points[0], { x: 230, y: 100 }));
  expect(reshape(points, 5, { x: 30, y: 10 }, free)).toEqual(
    rectangle(points[0], { x: 240, y: 70 }),
  );
  expect(isRectangle(reshape(points, 0, { x: 10, y: 5 }, free))).toBe(true);
});
it('snaps to the room side of a wall, then the grid, and can disable snapping', () => {
  const walls = segments(project);
  const face = regions(walls)[0];
  expect(zoneSnap({ x: 800, y: 153 }, walls, 12, face)).toEqual({
    x: 790,
    y: 150,
  });
  expect(zoneSnap({ x: 799, y: 598 }, walls, 12, face)).toEqual({
    x: 790,
    y: 590,
  });
  expect(zoneSnap({ x: 799, y: 598 }, walls, 0, face)).toEqual({
    x: 799,
    y: 598,
  });
  const moved = reshape(points, -1, { x: 94, y: 34 }, (p) =>
    zoneSnap(p, walls, 10, face),
  );
  expect(moved).toEqual(rectangle({ x: 100, y: 40 }, { x: 300, y: 100 }));
});
