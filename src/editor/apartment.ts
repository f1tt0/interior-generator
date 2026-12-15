import type { PlanObject, Project } from './model';
import type { Opening } from './openings';
import { regions, joinedWalls, type Segment } from './rooms';
import { roomAt } from './furniture';
import { bearing, partition } from './walls';
import { projectId } from './workspace';

// Адаптація серії 1-464 за експлікацією приміщень, у сантиметрах.
// https://malometrov.ru/seriya/1-464/1464-2k-smezh-01/
const walls: Segment[] = [];
const openings: Opening[] = [];
function wall(x: number, y: number, x2: number, y2: number, outer = false) {
  const id = 'wall-' + walls.length;
  walls.push({
    id,
    a: { x, y },
    b: { x: x2, y: y2 },
    ...(outer ? bearing : partition),
  });
  return (
    type: Opening['type'],
    offset: number,
    width: number,
    side: 1 | -1 = 1,
    hinge: Opening['hinge'] = 'start',
  ) => {
    openings.push({
      kind: 'opening',
      id: 'opening-' + openings.length,
      locked: false,
      wallId: id,
      type,
      offset,
      width,
      ...(type === 'door' ? { side, hinge } : {}),
    });
  };
}

// Зовнішній контур розділено у вузлах примикання перегородок.
wall(0, 0, 263, 0, true)('window', 72, 120);
wall(263, 0, 578, 0, true)('window', 69, 180);
wall(578, 0, 841, 0, true)('window', 60, 140);
wall(841, 0, 841, 479, true);
wall(841, 479, 841, 584, true);
wall(0, 584, 263, 584, true)('door', 155, 90, -1, 'end');
wall(263, 584, 578, 584, true);
wall(578, 584, 841, 584, true);
wall(0, 0, 0, 249, true);
wall(0, 249, 0, 449, true);
wall(0, 449, 0, 584, true);

// Ліворуч кухня, суміщений санвузол та передпокій.
wall(263, 0, 263, 249);
wall(0, 249, 167, 249);
wall(167, 249, 263, 249)('door', 8, 80, -1, 'end');
wall(167, 249, 167, 449);
wall(0, 449, 167, 449)('door', 28, 80, 1);
wall(167, 449, 263, 449)('passage', 8, 80);
wall(263, 449, 263, 584);
// Праворуч спальня з коморою.
wall(578, 0, 578, 479)('door', 372, 90, -1, 'end');
wall(578, 479, 578, 584);
wall(578, 479, 841, 479)('door', 9, 80, 1);

export const apartmentPlan = { walls: joinedWalls(walls), openings };
const faces = regions(apartmentPlan.walls);

export function apartmentTemplate(): Project {
  const nodes = new Map<string, PlanObject>();
  function node({ x, y }: Segment['a']) {
    const id = 'node-' + x + '-' + y;
    nodes.set(id, { kind: 'node', id, locked: false, x, y });
    return id;
  }
  const partitions = walls.map(({ id, a, b, thickness, loadBearing }) => ({
    kind: 'wall' as const,
    id,
    locked: false,
    startId: node(a),
    endId: node(b),
    thickness,
    loadBearing,
  }));
  function room(
    x: number,
    y: number,
    usage: Extract<PlanObject, { kind: 'room' }>['usage'],
    name?: string,
  ): PlanObject {
    const { wallIds } = roomAt({ x, y }, faces)!;
    return {
      kind: 'room',
      id: 'room-' + usage,
      locked: false,
      usage,
      wallIds,
      ...(name ? { name } : {}),
    };
  }
  return {
    id: projectId(),
    kind: 'apartment',
    name: 'Хрущовка · 1-464',
    objects: [
      ...nodes.values(),
      ...partitions,
      ...openings,
      room(120, 120, 'kitchen'),
      room(80, 340, 'bathroom', 'Санвузол'),
      room(120, 510, 'hall'),
      room(420, 280, 'living'),
      room(710, 230, 'bedroom'),
      room(710, 530, 'other', 'Комора'),
    ],
  };
}
