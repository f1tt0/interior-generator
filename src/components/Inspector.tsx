import { useState } from 'react';
import type { PlanObject } from '../types';
import { bearing, partition, lengthOf, type WallStyle } from '../editor/walls';
import type { Segment } from '../editor/rooms';
import { formatNumber, parseNumber } from './RoomForm/roomDraft';
import { usages } from '../editor/rooms';
import s from '../App.module.scss';

export function WallOptions({
  value,
  onChange,
}: {
  value: WallStyle;
  onChange: (style: WallStyle) => void;
}) {
  return (
    <>
      <label>
        Тип стіни
        <select
          value={value.loadBearing ? 'bearing' : 'partition'}
          onChange={(e) =>
            onChange(e.target.value === 'bearing' ? bearing : partition)
          }
        >
          <option value="partition">Перегородка</option>
          <option value="bearing">Несуча</option>
        </select>
      </label>
      <label>
        Товщина, см
        <input
          type="number"
          min="1"
          required
          value={value.thickness || ''}
          onChange={(e) =>
            onChange({ ...value, thickness: Number(e.target.value) })
          }
        />
      </label>
    </>
  );
}

export function WallInspector({
  line,
  apply,
}: {
  line: Segment;
  apply: (length: number, fixStart: boolean, style: WallStyle) => void;
}) {
  const [style, setStyle] = useState<WallStyle>({
    thickness: line.thickness,
    loadBearing: line.loadBearing,
  });
  return (
    <form
      className={s.dimensions}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        apply(
          Math.round((parseNumber(String(data.get('length'))) ?? 0) * 100),
          data.get('fixed') === 'a',
          style,
        );
      }}
    >
      <WallOptions value={style} onChange={setStyle} />
      <label>
        Довжина по осі, м
        <input
          required
          name="length"
          inputMode="decimal"
          defaultValue={formatNumber(lengthOf(line) / 100)}
        />
      </label>
      <label>
        Фіксований край
        <select name="fixed">
          <option value="a">Початок</option>
          <option value="b">Кінець</option>
        </select>
      </label>
      <button className={s.control}>Застосувати</button>
    </form>
  );
}
type Room = Extract<PlanObject, { kind: 'room' }>;
export function RoomInspector({
  room,
  apply,
}: {
  room: Room;
  apply: (room: Room) => void;
}) {
  return (
    <form
      className={s.dimensions}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        apply({
          ...room,
          name: String(data.get('name')).trim(),
          usage: data.get('usage') as Room['usage'],
        });
      }}
    >
      <label>
        Назва
        <input
          name="name"
          maxLength={30}
          placeholder={usages[room.usage][0]}
          defaultValue={room.name}
        />
      </label>
      <label>
        Призначення
        <select name="usage" defaultValue={room.usage}>
          {Object.entries(usages).map(([key, [title]]) => (
            <option value={key} key={key}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <button className={s.control}>Застосувати</button>
    </form>
  );
}
