import type { Room, RoomType } from '../../types';

export type Mode = 'room' | 'apartment';
export type DraftField = 'width' | 'length' | 'area';
export type DraftErrors = Partial<Record<DraftField, string>>;

/** Кімната у формі: значення полів зберігаються рядками, щоб не губити введене. */
export interface RoomDraft {
  key: string; // 'room-1', стає id кімнати
  type: RoomType;
  width: string; // м
  length: string; // м
  area: string; // м²
  lastEdited?: DraftField; // поле, від якого перераховуються інші
}

export const MIN_SIDE_M = 1.5;
export const MAX_SIDE_M = 15;
export const MAX_ROOMS = 6;

export const ROOM_TYPES: RoomType[] = ['living', 'kitchen', 'bedroom'];

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  living: 'Вітальня',
  kitchen: 'Кухня',
  bedroom: 'Спальня',
};

const DEFAULT_SIZES: Record<RoomType, { width: number; length: number }> = {
  living: { width: 4, length: 5 },
  kitchen: { width: 3, length: 3.5 },
  bedroom: { width: 3.5, length: 4 },
};

const NUMBER_PATTERN = /^(\d+(\.\d*)?|\.\d+)$/;

/** '3,5' → 3.5, '' → null, 'abc' → NaN. */
export function parseNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized === '') {
    return null;
  }
  return NUMBER_PATTERN.test(normalized) ? Number(normalized) : Number.NaN;
}

/** 3.456 → '3,46': округлення до 0,01 і десяткова кома. */
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

function positiveOrNull(value: string): number | null {
  const parsed = parseNumber(value);
  return parsed !== null && Number.isFinite(parsed) && parsed > 0
    ? parsed
    : null;
}

export function createDraft(type: RoomType, number: number): RoomDraft {
  const { width, length } = DEFAULT_SIZES[type];
  return {
    key: `room-${number}`,
    type,
    width: formatNumber(width),
    length: formatNumber(length),
    area: formatNumber(width * length),
  };
}

/** Тип для нової кімнати квартири: перший, якого ще немає, інакше спальня. */
export function nextRoomType(drafts: RoomDraft[]): RoomType {
  return (
    ROOM_TYPES.find((type) => drafts.every((draft) => draft.type !== type)) ??
    'bedroom'
  );
}

/**
 * Нове значення поля. Змінили ширину або довжину, і обидві правильні:
 * площа = ширина × довжина одразу. Змінили площу: сторони дораховує
 * recalculate(), коли користувач виходить з поля.
 */
export function applyChange(
  draft: RoomDraft,
  field: DraftField,
  value: string,
): RoomDraft {
  if (field === 'area') {
    return { ...draft, area: value, lastEdited: 'area' };
  }
  const next: RoomDraft = { ...draft, [field]: value, lastEdited: field };
  const width = positiveOrNull(next.width);
  const length = positiveOrNull(next.length);
  return width !== null && length !== null
    ? { ...next, area: formatNumber(width * length) }
    : next;
}

/**
 * Дораховує сторони після зміни площі: довжина = площа / ширина,
 * або ширина = площа / довжина, або обидві = √площі, якщо сторони порожні.
 */
export function recalculate(draft: RoomDraft): RoomDraft {
  const { lastEdited, ...rest } = draft;
  if (lastEdited !== 'area') {
    return rest;
  }
  const width = positiveOrNull(rest.width);
  const length = positiveOrNull(rest.length);
  const area = positiveOrNull(rest.area);

  if (area === null) {
    return rest;
  }
  if (width !== null) {
    return { ...rest, length: formatNumber(area / width) };
  }
  if (length !== null) {
    return { ...rest, width: formatNumber(area / length) };
  }
  const side = formatNumber(Math.sqrt(area));
  return { ...rest, width: side, length: side };
}

const SIDE_NAMES: Record<'width' | 'length', string> = {
  width: 'ширину',
  length: 'довжину',
};

export function validateDraft(draft: RoomDraft): DraftErrors {
  const errors: DraftErrors = {};
  for (const field of ['width', 'length'] as const) {
    const value = parseNumber(draft[field]);
    if (value === null) {
      errors[field] = `Вкажіть ${SIDE_NAMES[field]} в метрах`;
    } else if (Number.isNaN(value)) {
      errors[field] = 'Введіть число, наприклад 3,5';
    } else if (value < MIN_SIDE_M || value > MAX_SIDE_M) {
      errors[field] =
        `Вкажіть від ${formatNumber(MIN_SIDE_M)} до ${MAX_SIDE_M} м`;
    }
  }
  const area = parseNumber(draft.area);
  if (area !== null && Number.isNaN(area)) {
    errors.area = 'Введіть число, наприклад 20';
  }
  return errors;
}

/** Площа кімнати в м², якщо обидві сторони правильні. */
export function draftArea(draft: RoomDraft): number | null {
  const width = positiveOrNull(draft.width);
  const length = positiveOrNull(draft.length);
  return width !== null && length !== null ? width * length : null;
}

/** Метри з форми → цілі сантиметри для логіки. */
export function toRoom(draft: RoomDraft): Room {
  return {
    id: draft.key,
    type: draft.type,
    width: Math.round((parseNumber(draft.width) ?? 0) * 100),
    length: Math.round((parseNumber(draft.length) ?? 0) * 100),
  };
}
