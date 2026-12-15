import type { PlanObject, Point } from './model';
import type { Furniture } from './furniture';
export type Utility = Extract<PlanObject, { kind: 'utility' }>;
export type Network = Utility['network'];
export const networks = {
  power: ['Електрика', 'Е', '#efad19'],
  cold: ['Холодна вода', 'Х', '#3471da'],
  hot: ['Гаряча вода', 'Г', '#db4949'],
  drain: ['Каналізація', 'К', '#965534'],
} as const;
const wet: Network[] = ['cold', 'hot', 'drain'];
const needs: Record<string, Network[]> = {
  sink: wet,
  basin: wet,
  shower: wet,
  bath: wet,
  toilet: ['cold', 'drain'],
  washer: ['cold', 'drain', 'power'],
  dishwasher: ['cold', 'drain', 'power'],
  hob: ['power'],
  fridge: ['power'],
  tv: ['power'],
  desk: ['power'],
  'desk-xl': ['power'],
};
export function connections(model: string, lines: Utility[]) {
  return lines.filter((line) => needs[model]?.includes(line.network));
}
export function projectPoint(p: Point, a: Point, b: Point = a) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const t = Math.min(
    1,
    Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)),
  );
  return { x: a.x + t * x, y: a.y + t * y };
}
function distance(p: Point, a: Utility) {
  const q = projectPoint(p, a, a.end);
  return Math.hypot(p.x - q.x, p.y - q.y);
}
export function deviceNetworks(f: Furniture): Network[] {
  if (f.catalogId === 'bedside' || f.catalogId === 'bedside-wide')
    return ['power'];
  return needs[f.catalogId] ?? [];
}
export function connectionCost(f: Furniture, lines: Utility[]) {
  return (needs[f.catalogId] ?? []).reduce((sum, n) => {
    let best = Infinity;
    for (const line of lines)
      if (line.network === n) best = Math.min(best, distance(f, line));
    return sum + (Number.isFinite(best) ? best : 0);
  }, 0);
}
