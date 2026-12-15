import { expect, it } from 'vitest';
import { apartmentTemplate } from './apartment';
import { sceneFor } from './scene';
import { parseProject, serialize } from './persistence';
import { roomFor } from './zones';
import { checkAccess, connected } from './access';
import { generateInterior } from '../generator/interior';

it('opens a connected, editable six-room shell and round-trips JSON', () => {
  const project = apartmentTemplate();
  expect(apartmentTemplate().id).not.toBe(project.id);
  const scene = sceneFor(project);
  const rooms = project.objects.filter((o) => o.kind === 'room');
  expect(scene.items).toHaveLength(0);
  expect(scene.faces).toHaveLength(6);
  expect(scene.faces.map((face) => roomFor(face, rooms)?.usage).sort()).toEqual(
    ['bathroom', 'bedroom', 'hall', 'kitchen', 'living', 'other'],
  );
  expect(scene.faces.reduce((sum, f) => sum + f.area, 0)).toBeCloseTo(44.42, 1);
  expect(scene.openings.filter((o) => o.type === 'window')).toHaveLength(3);
  expect(checkAccess(scene.walls, scene.openings, 80)).toBe(connected);
  expect(project.objects.every((o) => !o.locked)).toBe(true);
  expect(parseProject(serialize(project))).toEqual(project);
});
it.each(['living', 'bedroom', 'kitchen', 'bathroom', 'hall'] as const)(
  'can furnish the %s in the template',
  (program) => {
    const result = generateInterior({
      project: apartmentTemplate(),
      roomId: 'room-' + program,
      program,
      revision: 0,
      seed: 1,
    });
    expect(result.layouts[0]?.items.length, result.error).toBeGreaterThan(0);
  },
);
