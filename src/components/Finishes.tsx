import { handles, isRectangle } from '../editor/zones';
import { Ban, LockKeyhole } from 'lucide-react';
import type { Point } from '../types';
import { overlaps, type Furniture } from '../editor/furniture';
import { product } from '../editor/catalog';
import {
  area,
  colors,
  materials,
  zoneNames,
  type Room,
  type Zone,
} from '../editor/zones';
import { usages } from '../editor/rooms';
import { formatNumber } from '../utils/numbers';
import s from '../App.module.scss';

export function Palette({
  floor,
  color,
  material,
  apply,
}: {
  floor: boolean;
  color?: string;
  material?: Room['floorMaterial'];
  apply: (color?: string, material?: Room['floorMaterial']) => void;
}) {
  return (
    <div className={s.palette}>
      {floor && (
        <label>
          Покриття
          <select
            value={material ?? ''}
            onChange={(e) =>
              apply(
                color,
                (e.target.value as Room['floorMaterial']) || undefined,
              )
            }
          >
            <option value="">Без покриття</option>
            {Object.entries(materials).map(([id, text]) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={s.swatches}>
        {Object.entries(colors).map(([hex, title]) => (
          <button
            key={hex}
            title={title}
            aria-label={title}
            aria-pressed={color === hex}
            onClick={() => apply(hex, material)}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
      <button
        className={s.control}
        aria-pressed={!color}
        onClick={() => apply(undefined, material)}
      >
        <Ban size={14} />
        Без кольору
      </button>
    </div>
  );
}

export function Flooring({ room }: { room: Room }) {
  const material = room.floorMaterial;
  const tile = material === 'tile',
    parquet = material === 'parquet';
  const color =
    room.floorColor ??
    (tile ? '#dedbd5' : parquet ? '#d6b892' : material ? '#e0c8a8' : '#f3f1ee');
  const size = tile ? 50 : parquet ? 60 : 160;
  return (
    <pattern
      id={'floor-' + room.id}
      width={size}
      height={tile ? 50 : 60}
      patternUnits="userSpaceOnUse"
      patternTransform={parquet ? 'rotate(45)' : undefined}
    >
      <rect width="100%" height="100%" fill={color} />
      {material && (
        <>
          <path
            d={
              tile
                ? 'M0 50V0H50'
                : parquet
                  ? 'M0 60V0H60M0 30H60M30 0V60M0 15H30M30 45H60M45 0V30M15 30V60'
                  : 'M0 60V0H160M0 20H160M0 40H160M20 0V20M80 20V40M135 40V60'
            }
            stroke="#151619"
            opacity=".24"
            strokeWidth={tile ? 1.7 : 0.8}
            fill="none"
          />
          <path
            d={
              tile
                ? 'M1 49V1H49'
                : parquet
                  ? 'M0 7H30M37 0V30M22 30V60M30 52H60'
                  : 'M0 10H160M0 50H160'
            }
            stroke="#fff"
            opacity=".12"
            strokeWidth={tile ? 1 : parquet ? 14 : 19}
            fill="none"
          />
        </>
      )}
    </pattern>
  );
}

export function Inventory({
  items,
  selected,
  pick,
}: {
  items: Furniture[];
  selected: string | null;
  pick: (id: string) => void;
}) {
  return (
    <div className={s.inventory}>
      {items.length === 0 && <span>На поверсі ще немає меблів.</span>}
      {items.map((f, i) => (
        <button
          key={f.id}
          className={s.control}
          aria-pressed={selected === f.id}
          onClick={() => pick(f.id)}
        >
          <span style={{ background: f.color ?? '#f8f8f7' }} />
          {i + 1}. {product(f)?.name ?? f.catalogId}
          {f.locked && <LockKeyhole size={14} />}
        </button>
      ))}
    </div>
  );
}

export function ZoneOptions({
  usage,
  change,
  boundary,
  polygon,
}: {
  usage: Zone['usage'];
  change: (key: Zone['usage']) => void;
  boundary?: readonly Point[];
  polygon?: boolean;
}) {
  return (
    <div className={s.dimensions}>
      <label>
        Функція зони
        <select
          value={usage}
          onChange={(e) => change(e.target.value as Zone['usage'])}
        >
          {Object.entries(zoneNames).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <span>
        {boundary
          ? formatNumber(area(boundary) / 10000) +
            (isRectangle(boundary)
              ? ' м² · Тягніть за кут, бік або всю зону.'
              : ' м² · Тягніть за вершини або всю зону.')
          : polygon
            ? 'Клацайте по вершинах. Замкніть першою точкою чи Enter.'
            : 'Потягніть від кута до кута. Клік без перетягування — вихід.'}
      </span>
    </div>
  );
}

// Підпис розміщуємо на вільному від меблів відрізку всередині багатокутника.
function zoneLabel(
  points: readonly Point[],
  scale: number,
  items: Furniture[],
) {
  const ys = points.map((p) => p.y);
  for (
    let y = Math.min(...ys) + 16 / scale;
    y < Math.max(...ys) - 10 / scale;
    y += 26 / scale
  ) {
    const ends: number[] = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y))
        ends.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    });
    ends.sort((a, b) => a - b);
    for (let i = 1; i < ends.length; i += 2) {
      if ((ends[i] - ends[i - 1]) * scale < 98) continue;
      const x = (ends[i] + ends[i - 1]) / 2;
      if (
        !items.some((f) =>
          overlaps(f, {
            x,
            y,
            width: 98 / scale,
            depth: 26 / scale,
            rotation: 0,
          }),
        )
      )
        return { x: x * scale, y: y * scale + 4 };
    }
  }
}
export function ZoneLayer({
  furniture,
  zones,
  rooms,
  scale,
  selected,
  draft,
}: {
  furniture: Furniture[];
  zones: Zone[];
  rooms: Room[];
  scale: number;
  selected: string | null;
  draft: readonly Point[] | null;
}) {
  const path = (points: readonly Point[]) =>
    points.map((p) => p.x * scale + ',' + p.y * scale).join(' ');
  return (
    <>
      {zones.map((z) => {
        const room = rooms.find((r) => r.id === z.roomId);
        if (!room) return null;
        const color = usages[room.usage][1];
        const tone = {
          rest: 24,
          dining: -9,
          cooking: 43,
          sleep: 10,
          work: -18,
          storage: -27,
          washing: 32,
        }[z.usage];
        const fill =
          'color-mix(in srgb, ' +
          color +
          ', ' +
          (tone > 0 ? 'white' : '#40394d') +
          ' ' +
          Math.abs(tone) +
          '%)';
        const active = selected === z.id;
        const points = active && draft ? draft : z.boundary;
        const label = zoneLabel(points, scale, furniture);
        return (
          <g key={z.id} data-id={z.id}>
            <polygon
              data-contour=""
              data-zone={z.usage}
              points={path(points)}
              fill={fill}
              stroke={active ? 'var(--highlight)' : '#565362'}
              strokeWidth={active ? 2 : 1}
              strokeDasharray={active ? undefined : '5 3'}
            />
            {label && (
              <text className={s.zoneTitle} x={label.x} y={label.y}>
                {zoneNames[z.usage]}
              </text>
            )}
          </g>
        );
      })}
      {draft && !selected && (
        <polygon
          pointerEvents="none"
          points={path(draft)}
          fill="var(--highlight)"
          fillOpacity=".16"
          stroke="var(--highlight)"
          strokeDasharray="5 3"
        />
      )}
    </>
  );
}
export function Vertices({
  points,
  scale,
  id,
}: {
  points: readonly Point[];
  scale: number;
  id?: string;
}) {
  return (
    <g data-id={id} pointerEvents={id ? undefined : 'none'}>
      {(id ? handles(points) : points).map((p, i) => (
        <circle
          key={i}
          data-vertex={i}
          cx={p.x * scale}
          cy={p.y * scale}
          r={i >= points.length ? 4 : 5}
          style={
            id && isRectangle(points)
              ? {
                  cursor: [
                    'nwse-resize',
                    'nesw-resize',
                    'nwse-resize',
                    'nesw-resize',
                    'ns-resize',
                    'ew-resize',
                    'ns-resize',
                    'ew-resize',
                  ][i],
                }
              : undefined
          }
          fill="var(--panel)"
          stroke="var(--highlight)"
          strokeWidth={2}
        />
      ))}
    </g>
  );
}
