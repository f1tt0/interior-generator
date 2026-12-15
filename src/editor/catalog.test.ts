import { expect, it } from 'vitest';
import { catalog, categories, createFurniture, product } from './catalog';
import { frontWarning, checkAccess, connected } from './access';
import { startProject } from './workspace';
import { segments } from './walls';
import { zoneNames } from './zones';
it('has unique, usable catalog entries in every category', () => {
  expect(new Set(catalog.map((p) => p.id)).size).toBe(catalog.length);
  expect(new Set(catalog.map((p) => p.category))).toEqual(
    new Set(Object.keys(categories)),
  );
  for (const p of catalog) {
    expect([p.width, p.depth].every((n) => Number.isInteger(n) && n > 0)).toBe(
      true,
    );
    if (p.category === 'rugs') expect(p.clearance).toBe(0);
    else expect(Number.isInteger(p.clearance) && p.clearance > 0).toBe(true);
    expect(p.rotations).toEqual([0, 90, 180, 270]);
    expect(p.zones.every((z) => z in zoneNames)).toBe(true);
    expect(p.rooms.length).toBeGreaterThan(0);
    expect(product(createFurniture(p, { x: 0, y: 0 }))).toBe(p);
  }
});
it('keeps desk seating accessible while still checking unrelated obstacles', () => {
  const item = (id: string, y: number, rotation = 0) => ({
    ...createFurniture(
      catalog.find((p) => p.id === id)!,

      { x: 400, y },
      rotation,
    ),
    id,
  });
  const desk = item('desk', 60);
  const walls = segments(startProject('apartment'));
  for (const angle of [0, 180]) {
    const items = [desk, item('office', 145, angle)];
    expect(frontWarning(items, walls)).toBe('');
    expect(
      checkAccess(
        walls,
        [
          {
            kind: 'opening',
            id: 'd',
            type: 'passage',

            locked: false,
            wallId: 'wall-0',
            offset: 100,
            width: 90,
          },
        ],
        80,
        items,
      ),
    ).toBe(connected);
    expect(frontWarning([...items, item('bedside', 210)], walls)).not.toBe('');
  }
  expect(frontWarning([desk, item('bedside', 140)], walls)).not.toBe('');
});
