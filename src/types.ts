export type {
  Change,
  Floor,
  GenerationRequest,
  LayoutProposal,
  PlanObject,
  Point,
  Project,
} from './editor/model';
export type { EditorCommand, EditorState } from './editor/history';

export type RoomType = 'living' | 'kitchen' | 'bedroom';
export type ZoneType =
  'rest' | 'dining' | 'cooking' | 'sleep' | 'work' | 'storage';
export type StyleId = 'minimal' | 'scandi' | 'maximal';
export type Tier = 'basic' | 'extra' | 'decor';
export type Placement = 'wall' | 'corner' | 'center';
export type Rotation = 0 | 90 | 180 | 270;

/** Кімната: з форми в хук стану. Розміри в см. */
export interface Room {
  id: string; // 'room-1'
  type: RoomType;
  width: number; // см, по горизонталі плану (вісь X)
  length: number; // см, по вертикалі плану (вісь Y)
}

/** Предмет каталогу: елемент масиву в src/data/furniture.json. */
export interface FurnitureItem {
  id: string;
  rooms: RoomType[];
  zones: ZoneType[];
  tier: Tier;
  width: number;
  depth: number;
  placement: Placement;
  required: boolean;
  priority: number;
  clearance: number;
  maxCount: number;
  price: number;
  icon: string;
}

/** Правило зони: елемент масиву в src/data/zones.json для певного типу кімнати. */
export interface ZoneRule {
  id: ZoneType;
  weight: number; // частка площі кімнати відносно інших зон цієї кімнати
  minAreaM2: number; // зона з'являється, лише якщо площа кімнати не менша
}

export type ZonesConfig = Record<RoomType, ZoneRule[]>;

export interface Palette {
  floor: string;
  wall: string;
  furniture: string;
  accent: string;
  grid: string;
}

/** Стиль-пресет: елемент масиву в src/data/styles.json. */
export interface StylePreset {
  id: StyleId;
  tiers: Tier[]; // які рівні меблів ставить цей стиль
  palette: Palette;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Зона, розміщена в кімнаті. */
export interface PlacedZone extends Rect {
  id: ZoneType;
}

/** Предмет, поставлений на план. */
export interface PlacedItem extends Rect {
  uid: string; // 'sofa-3#1'
  furnitureId: string; // id з каталогу
  zone: ZoneType; // у якій зоні стоїть
  rotation: Rotation;
}

/** Розстановка однієї кімнати: результат логіки і вхід для плану. */
export interface Layout {
  roomId: string;
  styleId: StyleId;
  seed: number;
  zones: PlacedZone[];
  items: PlacedItem[];
  skipped: string[];
  fits: boolean;
}

/** Збережений варіант квартири (блок 13). */
export interface SavedVersion {
  id: string;
  name: string;
  createdAt: string; // ISO-дата
  rooms: Room[];
  layouts: Record<string, Layout>;
  styleId: StyleId;
}
