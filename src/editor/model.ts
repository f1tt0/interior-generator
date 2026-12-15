import type { RoomType, ZoneType } from '../types';

// Координати та розміри плану — цілі сантиметри, незалежно від масштабу SVG.
export type Point = Readonly<{ x: number; y: number }>;
type Footprint = Point & { width: number; depth: number };

type Geometry =
  | (Point & { kind: 'node' })
  | {
      kind: 'wall';
      startId: string;
      endId: string;
      thickness: number;
      loadBearing: boolean;
    }
  | {
      kind: 'opening';
      wallId: string;
      offset: number;
      width: number;
      type: 'door' | 'window' | 'passage';
      hinge?: 'start' | 'end';
      side?: 1 | -1;
    }
  | {
      kind: 'room';
      name?: string;
      floorMaterial?: 'parquet' | 'tile' | 'laminate';
      floorColor?: string;
      usage: RoomType | 'wc' | 'bathroom' | 'hall' | 'other';
      wallIds: readonly string[];
    }
  | {
      kind: 'zone';
      roomId: string;
      usage: ZoneType;
      boundary: readonly Point[];
    }
  | (Footprint & {
      kind: 'furniture';
      // x і y задають центр. Кут у градусах за годинниковою стрілкою.
      rotation: number;
      catalogId: string;
      mirrored?: boolean;
      generated?: 'living' | 'interior';
      color?: string;
      roomId?: string;
      zoneId?: string;
    })
  | (Point & {
      kind: 'utility';
      network: 'power' | 'cold' | 'hot' | 'drain';
      end?: Point;
    });

export type PlanObject = Readonly<Geometry & { id: string; locked: boolean }>;
export type Project = Readonly<{
  id: string;
  name: string;
  kind: 'house' | 'apartment' | 'empty';
  site?: Readonly<{ width: number; depth: number }>;

  objects: readonly PlanObject[];
}>;

export type Change =
  | { type: 'add' | 'replace'; object: PlanObject }
  | { type: 'remove'; id: string }
  | { type: 'lock'; id: string; locked: boolean };

// Попередній перегляд не змінює проєкт. Застосування перевіряє ревізію плану.
export type GenerationRequest = {
  project: Project;
  revision: number;
  roomId: string;
  selection?: readonly Point[];
  seed: number;
};
export type LayoutProposal = {
  revision: number;
  changes: readonly Change[];
};
