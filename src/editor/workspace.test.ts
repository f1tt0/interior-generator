import { expect, it } from 'vitest';
import { validPlan } from './validate';
import { startProject, zoomAt, toPlan } from './workspace';

it('creates a site without walls and a blank floor without a site', () => {
  expect(startProject('house').site).toEqual({ width: 2000, depth: 3000 });
  expect(startProject('house').objects).toHaveLength(0);
  const empty = startProject('empty');
  expect(empty.site).toBeUndefined();
  expect(empty.objects).toHaveLength(0);
});
it('creates a valid apartment perimeter with shared corners', () => {
  const plan = startProject('apartment', 3000, 2000);
  expect(validPlan(plan)).toBe(true);
  expect(plan.objects.filter((o) => o.kind === 'wall')).toHaveLength(4);
  expect(plan.objects).toContainEqual(
    expect.objectContaining({ kind: 'node', x: 3000, y: 2000 }),
  );
  expect(() => startProject('house', 0, 100)).toThrow();
});
it('keeps the cursor anchored across zoom limits', () => {
  const point = { x: 64, y: 33 };
  const camera = { x: -24, y: 8, zoom: 2 };
  for (const factor of [0.001, 1.5, 500]) {
    const next = zoomAt(camera, point, factor);
    expect(toPlan(point, next, next.zoom, false)).toEqual(
      toPlan(point, camera, camera.zoom, false),
    );
    expect(next.zoom).toBeGreaterThanOrEqual(0.2);
    expect(next.zoom).toBeLessThanOrEqual(12);
  }
});
it('snaps to the nearest 10 cm when enabled', () => {
  const p = { x: 26, y: -46 },
    origin = { x: 0, y: 0 };
  expect(toPlan(p, origin, 1, true)).toEqual({ x: 30, y: -50 });
  expect(toPlan(p, origin, 1, false)).toEqual(p);
});
