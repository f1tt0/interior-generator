import type { FurnitureItem, Point } from '../types';
import type { Furniture } from './furniture';

import data from '../data/furniture.json';
export const categories = {
  tables: 'Столи',
  chairs: 'Стільці',
  cabinets: 'Тумби',
  wardrobes: 'Шафи',
  sofas: 'Дивани',
  beds: 'Ліжка',
  kitchen: 'Кухня',
  bath: 'Ванна',
  rugs: 'Килимки',
};
export type Product = FurnitureItem & { category: keyof typeof categories };
export const catalog = data as Product[];
const byId = new Map(catalog.map((p) => [p.id, p]));
export const product = (f: Pick<Furniture, 'catalogId'>) =>
  byId.get(f.catalogId);
export const isRug = (f: Pick<Furniture, 'catalogId'>) =>
  product(f)?.category === 'rugs';
export function createFurniture(
  p: Product,

  center: Point,
  rotation = 0,
): Furniture {
  return {
    kind: 'furniture',

    id: '',
    locked: false,
    catalogId: p.id,
    width: p.width,
    depth: p.depth,
    rotation,
    ...center,
  };
}
