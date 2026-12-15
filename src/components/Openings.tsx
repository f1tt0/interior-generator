import { useState } from 'react';
import {
  at,
  swing,
  doorLeaves,
  maxLeafWidth,
  maxDoorWidth,
  openingNames,
  type Opening,
  type OpeningType,
} from '../editor/openings';
import type { Segment } from '../editor/rooms';
import type { WalkRoute } from '../editor/access';
import s from '../App.module.scss';

export function OpeningSymbol({
  wall,
  value,
  scale,
  active,
  preview = false,
  invalid = false,
}: {
  wall: Segment;
  value: Opening;
  scale: number;
  active: boolean;
  preview?: boolean;
  invalid?: boolean;
}) {
  const { offset, width, type } = value;

  const coords = (d: number, n = 0) => {
    const p = at(wall, d, n);
    return p.x + ' ' + p.y;
  };
  const r = wall.thickness / 2;
  const edge = (d: number) => 'M' + coords(d, -r) + 'L' + coords(d, r);
  const bar = (n: number) =>
    'M' + coords(offset, n) + 'L' + coords(offset + width, n);
  return (
    <g
      data-id={value.id}
      data-opening={type}
      transform={'scale(' + scale + ')'}
      pointerEvents={preview ? 'none' : undefined}
      opacity={preview ? 0.72 : 1}
      stroke={
        invalid
          ? '#df5146'
          : active
            ? 'var(--highlight)'
            : type === 'window'
              ? '#146fa8'
              : 'currentColor'
      }
      fill="none"
      strokeWidth={(active ? 2.4 : 1.5) / scale}
    >
      <title>{`${openingNames[type]} · ${width} см`}</title>
      <path
        d={bar(0)}
        stroke={type === 'window' ? '#a3defe' : 'var(--field)'}
        strokeWidth={
          Math.max(wall.thickness, (type === 'window' ? 8 : 2) / scale) +
          1 / scale
        }
      />
      <path d={edge(offset) + edge(offset + width)} />
      {type === 'window' && (
        <path
          d={
            bar(-Math.max(3 / scale, r * 0.72)) +
            bar(Math.max(3 / scale, r * 0.72)) +
            edge(offset + width / 2)
          }
        />
      )}
      {type === 'passage' && <path d={bar(0)} strokeDasharray={4 / scale} />}
      {type === 'door' &&
        doorLeaves(value).map((leaf) => {
          const { pivot, closed, open, sweep } = swing(wall, leaf);
          return (
            <g
              key={leaf.hinge ?? 'start'}
              stroke={invalid ? '#df5146' : active ? '#196ecf' : '#354250'}
              className={s.leaf}
            >
              <path
                d={'M' + pivot.x + ' ' + pivot.y + 'L' + open.x + ' ' + open.y}
                strokeWidth={3 / scale}
              />
              <path
                d={
                  'M' +
                  closed.x +
                  ' ' +
                  closed.y +
                  'A' +
                  leaf.width +
                  ' ' +
                  leaf.width +
                  ' 0 0 ' +
                  sweep +
                  ' ' +
                  open.x +
                  ' ' +
                  open.y
                }
                strokeDasharray={4 / scale}
              />
            </g>
          );
        })}
      <path
        data-contour=""
        d={bar(0)}
        stroke="transparent"
        strokeWidth={Math.max(14 / scale, wall.thickness)}
      />
    </g>
  );
}

export function DoorWidthHint({ width }: { width: number }) {
  if (width > maxDoorWidth)
    return (
      <span role="alert">Максимальна ширина дверей — {maxDoorWidth} см.</span>
    );
  return (
    <span>
      {width > maxLeafWidth ? 'Двостулкові' : 'Одностулкові'} · до{' '}
      {width > maxLeafWidth ? maxDoorWidth : maxLeafWidth} см
      {width <= maxLeafWidth ? ' на стулку' : ''}
    </span>
  );
}

export function OpeningInspector({
  value,
  save,
}: {
  value: Opening;
  save: (o: Opening) => void;
}) {
  const [width, setWidth] = useState(value.width);
  const [type, setType] = useState(value.type);
  return (
    <form
      className={s.dimensions}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        save({
          ...value,
          type,
          width: Number(data.get('width')),
          offset: Number(data.get('offset')),
          hinge: data.get('hinge') === 'end' ? 'end' : 'start',
          side: data.get('side') === '-1' ? -1 : 1,
        });
      }}
    >
      <label>
        Тип отвору
        <select
          value={type}
          onChange={(e) => setType(e.target.value as OpeningType)}
        >
          {Object.entries(openingNames).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Ширина, см
        <input
          name="width"
          type="number"
          required
          min={1}
          max={type === 'door' ? maxDoorWidth : undefined}
          defaultValue={value.width}
          onChange={(e) => setWidth(Number(e.target.value))}
        />
      </label>
      <label>
        Відступ від початку, см
        <input
          name="offset"
          type="number"
          required
          min={0}
          defaultValue={value.offset}
        />
      </label>
      {type === 'door' && (
        <>
          <DoorWidthHint width={width} />
          {width <= maxLeafWidth && (
            <label>
              Петлі
              <select name="hinge" defaultValue={value.hinge ?? 'start'}>
                <option value="start">На початку</option>
                <option value="end">У кінці</option>
              </select>
            </label>
          )}
          <label>
            Відкривання
            <select name="side" defaultValue={value.side ?? 1}>
              <option value="1">Праворуч від осі</option>
              <option value="-1">Ліворуч від осі</option>
            </select>
          </label>
        </>
      )}
      <button className={s.control}>Застосувати</button>
    </form>
  );
}

export function AccessPanel({
  message,
  clearance,
  setClearance,
}: {
  message: string;
  clearance: number;
  setClearance: (n: number) => void;
}) {
  return (
    <form
      className={s.dimensions}
      onSubmit={(e) => {
        e.preventDefault();
        setClearance(Number(new FormData(e.currentTarget).get('clearance')));
      }}
    >
      <label>
        Ширина проходу, см
        <input
          type="number"
          name="clearance"
          min={1}
          required
          defaultValue={clearance}
        />
      </label>
      <button className={s.control}>Перевірити прохід</button>
      <span role="status">{message}</span>
      <small>
        Суцільні лінії — між входами, пунктир — до меблів або центру кімнати.
      </small>
    </form>
  );
}
export function WalkPaths({
  routes,
  scale,
  width,
}: {
  routes: WalkRoute[];
  scale: number;
  width: number;
}) {
  const path = (kind: 'door' | 'item') =>
    routes
      .filter(
        (r) => (r.kind === 'door') === (kind === 'door') && r.path.length > 1,
      )
      .map(
        (r) =>
          'M' + r.path.map((p) => p.x * scale + ',' + p.y * scale).join('L'),
      )
      .join(' ');
  const doors = path('door'),
    items = path('item');
  return (
    <g
      pointerEvents="none"
      aria-label="Маршрути руху"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={doors}
        stroke="#1763cd"
        opacity={0.16}
        strokeWidth={width * scale}
      />
      <path d={items + ' ' + doors} stroke="white" strokeWidth={5} />
      <path
        d={items}
        stroke="#5343ad"
        strokeWidth={2.5}
        strokeDasharray="6 6"
      />
      <path d={doors} stroke="#1763cd" strokeWidth={3} />
      {routes.map(({ kind, target, path }, i) => (
        <g
          key={i}
          transform={
            'translate(' + target.x * scale + ' ' + target.y * scale + ')'
          }
        >
          <circle
            r={kind === 'door' ? 6 : 4}
            fill={
              !path.length ? '#bc3232' : kind === 'door' ? '#1763cd' : '#5343ad'
            }
            stroke="white"
            strokeWidth={2}
          />
          {!path.length && (
            <path d="M-6 -6L6 6M6 -6L-6 6" stroke="#bc3232" strokeWidth={3} />
          )}
        </g>
      ))}
    </g>
  );
}
