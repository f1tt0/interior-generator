import { conflict } from './openings';
import type { Point, Project } from './model';

function positive(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

function validPoint({ x, y }: Point) {
  return Number.isSafeInteger(x) && Number.isSafeInteger(y);
}

// Перевіряємо кінцевий стан операції: порядок додавання пов’язаних об’єктів неважливий.
export function validPlan({ objects }: Project): boolean {
  const openings = objects.filter((o) => o.kind === 'opening');
  const index = new Map(objects.map((item) => [item.id, item]));
  if (index.size !== objects.length) return false;

  return objects.every((item) => {
    if (!item.id) return false;
    if (
      'depth' in item &&
      (!validPoint(item) || !positive(item.width) || !positive(item.depth))
    )
      return false;
    const local = (id: string) => index.get(id);
    switch (item.kind) {
      case 'utility':
        return validPoint(item) && (!item.end || validPoint(item.end));
      case 'node':
        return validPoint(item);
      case 'wall': {
        const start = local(item.startId),
          end = local(item.endId);
        return (
          start?.kind === 'node' &&
          end?.kind === 'node' &&
          positive(item.thickness) &&
          (start.x !== end.x || start.y !== end.y)
        );
      }
      case 'opening': {
        const wall = local(item.wallId);
        if (wall?.kind !== 'wall') return false;
        const a = local(wall.startId),
          b = local(wall.endId);
        return (
          a?.kind === 'node' &&
          b?.kind === 'node' &&
          !conflict(item, openings, Math.hypot(a.x - b.x, a.y - b.y))
        );
      }
      case 'room':
        return (
          item.wallIds.length >= 3 &&
          new Set(item.wallIds).size === item.wallIds.length &&
          item.wallIds.every((id) => local(id)?.kind === 'wall')
        );
      case 'zone':
        return (
          local(item.roomId)?.kind === 'room' &&
          item.boundary.length >= 3 &&
          item.boundary.every(validPoint)
        );
      case 'furniture': {
        if (!Number.isFinite(item.rotation) || !item.catalogId) return false;
        if (item.roomId !== undefined && local(item.roomId)?.kind !== 'room')
          return false;
        if (item.zoneId === undefined) return true;
        const zone = local(item.zoneId);
        return zone?.kind === 'zone' && zone.roomId === item.roomId;
      }
    }
  });
}
