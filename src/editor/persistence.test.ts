import { afterEach, expect, it, vi } from 'vitest';
import { autosave, parseProject, restore, serialize } from './persistence';
import { startProject } from './workspace';
import { catalog, createFurniture } from './catalog';
import { rectangle } from './zones';
import type { Project } from './model';

const apartment = startProject('apartment');
const floorId = apartment.floors[0].id;
const chair = catalog.find((p) => p.id === 'chair')!;
const project: Project = {
  ...apartment,
  objects: [
    ...apartment.objects.map((o) =>
      o.kind === 'room'
        ? { ...o, floorMaterial: 'tile' as const, floorColor: '#d6b281' }
        : o,
    ),
    {
      kind: 'opening',
      type: 'door',
      wallId: 'wall-1',
      offset: 90,
      width: 80,
      side: -1,
      hinge: 'end',
      floorId,
      id: 'door',
      locked: false,
    },
    {
      kind: 'zone',
      id: 'zone',
      usage: 'dining',
      roomId: 'room-1',
      floorId,
      locked: true,
      boundary: rectangle({ x: 50, y: 50 }, { x: 450, y: 300 }),
    },
    ...['#ffffff', '#222329'].map((color, i) => ({
      ...createFurniture(chair, floorId, { x: 120 + 120 * i, y: 140 }, 90),
      id: 'chair-' + i,
      color,
      roomId: 'room-1',
      zoneId: 'zone',
      locked: i === 1,
    })),
  ],
};
afterEach(() => vi.unstubAllGlobals());
it('preserves geometry, individual colors, zones and locks across reload and export', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  expect(restore().project).toBeNull();
  expect(autosave(project)).toBe(true);
  const restored = restore().project!;
  expect(restored).toEqual(project);
  expect(parseProject(serialize(restored))).toEqual(project);
  expect(autosave(startProject('house'))).toBe(true);
  expect(restore().project?.site).toEqual({ width: 2000, depth: 3000 });
});
it('handles corrupted or unavailable storage without overwriting it', () => {
  const setItem = vi.fn(() => {
    throw new Error();
  });
  vi.stubGlobal('localStorage', { getItem: () => '{', setItem });
  expect(restore()).toEqual({ project: null, warning: expect.any(String) });
  expect(setItem).not.toHaveBeenCalled();
  expect(autosave(project)).toBe(false);
});
it.each([
  '{',
  'null',
  serialize(project).replace('"version":1', '"version":2'),
  serialize(project).replace('"cm"', '"m"'),
  serialize(project).replace('"corner-0"', '"missing"'),
  serialize(project).replace('"zoneId":"zone"', '"zoneId":"missing"'),
  serialize(project).replace('"catalogId":"chair"', '"catalogId":"unknown"'),
  serialize(project).replace('#ffffff', 'invalid'),
  serialize({ ...project, objects: [...project.objects, project.objects[0]] }),
  serialize({ ...project, floors: [] }),
])('rejects invalid file %#', (text) =>
  expect(() => parseProject(text)).toThrow(),
);
