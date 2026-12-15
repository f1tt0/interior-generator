import { it, expect } from 'vitest';
import { catalog, createFurniture } from './catalog';
import {
  corners,
  front,
  overlaps,
  placementError,
  rotate,
  type Scene,
} from './furniture';
import { checkAccess, frontWarning, connected } from './access';
import { startProject } from './workspace';
import { segments } from './walls';
import { regions } from './rooms';
import { createEditor, editorReducer } from './history';
import type { Opening } from './openings';

const project = startProject('apartment');
const walls = segments(project);
const scene: Scene = {
  walls,
  openings: [],
  faces: regions(walls),
  items: [],
  site: undefined,
};
const chair = catalog.find((p) => p.id === 'chair')!,
  wardrobe = catalog.find((p) => p.id === 'wardrobe')!;
const cabinet = {
  ...createFurniture(wardrobe, 'floor-1', { x: 300, y: 150 }),
  id: 'cabinet',
};
const seat = {
  ...createFurniture(chair, 'floor-1', { x: 460, y: 150 }),
  id: 'chair',
};
const door: Opening = {
  kind: 'opening',
  floorId: 'floor-1',
  type: 'door',
  id: 'door',
  wallId: 'wall-0',
  width: 100,
  offset: 200,
  locked: false,
};

it('preserves pivot and dimensions through four clockwise turns', () => {
  const turned = rotate(cabinet);
  expect(corners(turned)[0]).toEqual({ x: 330, y: 50 });
  expect(front(turned, 80)).toMatchObject({ x: 230, y: 150 });
  expect(rotate(rotate(rotate(turned)))).toEqual(cabinet);
  expect(turned.width * turned.depth).toBe(12000);
});
it('uses rotated edges, not just the bounding box, and permits edge contact', () => {
  const rotated = { ...cabinet, rotation: 45 };
  expect(overlaps(rotated, { ...seat, x: 360, y: 210 })).toBe(true);
  expect(overlaps(rotated, { ...seat, x: 360, y: 90 })).toBe(false);
  expect(overlaps(cabinet, { ...seat, x: 425 })).toBe(false);
  expect(overlaps(cabinet, { ...seat, x: 424 })).toBe(true);
});
it('checks the door sector on both sides and at both hinges', () => {
  const place = (x: number, y: number, o = door) =>
    placementError({ ...seat, x, y }, { ...scene, openings: [o] });
  const wide = { ...door, width: 160 };
  expect(place(220, 60, wide)).toContain('дверей');
  expect(place(340, 60, wide)).toContain('дверей');
  expect(place(220, 120, wide)).toBe('');
  expect(place(230, 60)).toContain('дверей');
  expect(place(300, 100)).toBe('');
  expect(place(300, 100, { ...door, hinge: 'end' })).toContain('дверей');
  expect(place(230, 60, { ...door, side: -1 })).toBe('');
  expect(place(230, 60, { ...door, type: 'window' })).toBe('');
});
it('rejects walls, outside positions, site boundaries and other items', () => {
  expect(placementError({ ...seat, y: 34 }, scene)).toContain('стіну');
  expect(placementError({ ...seat, x: -80 }, scene)).toContain('кімнати');
  expect(
    placementError({ ...seat, x: 300 }, { ...scene, items: [cabinet] }),
  ).toContain('інший');
  expect(
    placementError(
      { ...cabinet, rotation: 45 },
      { ...scene, site: { width: 380, depth: 600 } },
    ),
  ).toContain('ділянки');
  expect(placementError(seat, scene)).toBe('');
});
it('checks both fronts separately from physical collisions', () => {
  const blocker = { ...seat, x: 310, y: 220 };
  expect(placementError(blocker, { ...scene, items: [cabinet] })).toBe('');
  expect(frontWarning([blocker, cabinet], walls)).toContain('Шафа');
  expect(frontWarning([cabinet, blocker], walls)).toContain('Шафа');
  expect(frontWarning([cabinet, seat], walls)).toBe('');
});
it('checks routes around furniture and accepts a passage exactly as wide as requested', () => {
  const exits = [door, { ...door, id: 'exit', wallId: 'wall-2', offset: 160 }];
  const block = { ...cabinet, x: 400, y: 300, rotation: 90, width: 440 };
  expect(checkAccess(walls, exits, 80, [])).toBe(connected);
  expect(checkAccess(walls, exits, 80, [block])).toContain('немає');
  expect(checkAccess(walls, exits, 70, [block])).toBe(connected);
  for (const rotation of [0, 45, 90, 180, 270])
    expect(checkAccess(walls, exits, 80, [{ ...seat, rotation }])).toBe(
      connected,
    );
});
it('records one move, supports undo and redo, rejects a locked rotation', () => {
  const initial = createEditor({
    ...project,
    objects: [...project.objects, seat],
  });
  const moved = editorReducer(initial, {
    type: 'commit',
    changes: [{ type: 'replace', object: { ...seat, x: 550 } }],
  });
  const undone = editorReducer(moved, { type: 'undo' });
  expect(undone.project).toEqual(initial.project);
  expect(editorReducer(undone, { type: 'redo' }).project).toEqual(
    moved.project,
  );
  const locked = editorReducer(initial, {
    type: 'commit',
    changes: [{ type: 'lock', id: seat.id, locked: true }],
  });
  expect(
    editorReducer(locked, {
      type: 'commit',
      changes: [{ type: 'replace', object: { ...rotate(seat), locked: true } }],
    }),
  ).toBe(locked);
});
