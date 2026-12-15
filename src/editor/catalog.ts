import type { FurnitureItem, Point } from '../types';
import type { Furniture } from './furniture';

// Тимчасовий набір до підключення повного каталогу з #27.
export type Product = Pick<
  FurnitureItem,
  'id' | 'width' | 'depth' | 'clearance' | 'icon'
> & { name: string };
export const catalog: Product[] = [
  {
    id: 'chair',
    name: 'Стілець',
    width: 50,
    depth: 50,
    clearance: 50,
    icon: 'chair',
  },
  {
    id: 'sofa-3',
    name: 'Диван',
    width: 210,
    depth: 90,
    clearance: 60,
    icon: 'sofa',
  },
  {
    id: 'wardrobe',
    name: 'Шафа',
    width: 200,
    depth: 60,
    clearance: 80,
    icon: 'wardrobe',
  },
];
export const product = (f: Furniture) =>
  catalog.find((p) => p.id === f.catalogId);
export function createFurniture(
  p: Product,
  floorId: string,
  center: Point,
  rotation = 0,
): Furniture {
  return {
    kind: 'furniture',
    floorId,
    id: '',
    locked: false,
    catalogId: p.id,
    width: p.width,
    depth: p.depth,
    rotation,
    ...center,
  };
}
