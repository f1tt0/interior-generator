import type { RoomType, Rotation, ZoneType } from '../types';

// Координати та розміри плану — цілі сантиметри, незалежно від масштабу SVG.
export type Point = Readonly<{ x: number; y: number }>;
export type Floor = Readonly<{ id: string; name: string }>;
type OnFloor = { floorId: string };
type Footprint = Point & { width: number; depth: number };

type Geometry =
  | (OnFloor & Point & { kind: 'node' })
  | (OnFloor & {
      kind: 'wall';
      startId: string;
      endId: string;
      thickness: number;
      loadBearing: boolean;
    })
  | (OnFloor & {
      kind: 'opening';
      wallId: string;
      offset: number;
      width: number;
      type: 'door' | 'window' | 'passage';
      hinge?: 'start' | 'end';
      side?: 1 | -1;
    })
  | (OnFloor & {
      kind: 'room';
      name?: string;
      floorMaterial?: 'parquet' | 'tile' | 'laminate';
      floorColor?: string;
      usage: RoomType | 'bathroom' | 'hall' | 'other';
      wallIds: readonly string[];
    })
  | (OnFloor & {
      kind: 'zone';
      roomId: string;
      usage: ZoneType;
      boundary: readonly Point[];
    })
  | (OnFloor &
      Footprint & {
        kind: 'furniture';
        // x і y задають центр. Кут у градусах за годинниковою стрілкою.
        rotation: number;
        catalogId: string;
        mirrored?: boolean;
        generated?: 'living';
        color?: string;
        roomId?: string;
        zoneId?: string;
      })
  | (Footprint & {
      kind: 'stairs';
      rotation: Rotation;
      lowerFloorId: string;
      upperFloorId: string;
    });

export type PlanObject = Readonly<Geometry & { id: string; locked: boolean }>;
export type Project = Readonly<{
  id: string;
  name: string;
  kind: 'house' | 'apartment' | 'empty';
  site?: Readonly<{ width: number; depth: number }>;
  floors: readonly Floor[];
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
