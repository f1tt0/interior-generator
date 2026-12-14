import type { Point, Project, PlanObject } from './model';
export const presets = {
  house: {
    name: 'Будинок',
    description: 'Ділянка для планування будинку',
    width: 2000,
    depth: 3000,
  },
  apartment: {
    name: 'Квартира',
    description: 'Зовнішні стіни без перегородок',
    width: 800,
    depth: 600,
  },
  empty: {
    name: 'Порожній проєкт',
    description: 'Вільне полотно без заданих меж',
    width: 0,
    depth: 0,
  },
};
export type Kind = keyof typeof presets;
export function startProject(
  kind: Kind,
  width = presets[kind].width,
  depth = presets[kind].depth,
): Project {
  const floorId = 'floor-1';
  const project: Project = {
    id:
      crypto.randomUUID?.() ??
      crypto.getRandomValues(new Uint32Array(4)).join('-'),
    name: presets[kind].name,
    kind,
    floors: [{ id: floorId, name: 'Поверх 1' }],
    objects: [],
  };
  if (kind === 'empty') return project;
  if (![width, depth].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new RangeError('Некоректні розміри');
  if (kind === 'house') return { ...project, site: { width, depth } };
  const corners = [
    [0, 0],
    [width, 0],
    [width, depth],
    [0, depth],
  ];
  const nodes = corners.map(([x, y], i) => ({
    kind: 'node' as const,
    x,
    y,
    id: 'corner-' + i,
    floorId,
    locked: false,
  }));
  const walls: PlanObject[] = nodes.map((node, i) => ({
    kind: 'wall',
    id: 'wall-' + i,
    startId: node.id,
    endId: nodes[(i + 1) % 4].id,
    thickness: 20,
    loadBearing: true,
    floorId,
    locked: false,
  }));
  return {
    ...project,
    objects: [
      ...nodes,
      ...walls,
      {
        kind: 'room',
        id: 'room-1',
        floorId,
        usage: 'other',
        locked: false,
        wallIds: walls.map((w) => w.id),
      },
    ],
  };
}
export type Camera = { x: number; y: number; zoom: number };
export const defaultCamera: Camera = { x: 0, y: 0, zoom: 1 };
export function zoomAt(camera: Camera, anchor: Point, factor: number): Camera {
  const zoom = Math.min(12, Math.max(0.2, camera.zoom * factor));
  const ratio = zoom / camera.zoom;
  return {
    zoom,
    x: anchor.x - (anchor.x - camera.x) * ratio,
    y: anchor.y - (anchor.y - camera.y) * ratio,
  };
}
export function toPlan(
  point: Point,
  origin: Point,
  scale: number,
  snap: boolean,
): Point {
  const step = snap ? 10 : 1;
  return {
    x: Math.round((point.x - origin.x) / scale / step) * step,
    y: Math.round((point.y - origin.y) / scale / step) * step,
  };
}
