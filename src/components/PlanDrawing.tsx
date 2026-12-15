import { useMemo } from 'react';
import type { PlanObject, Point } from '../types';
import { regions, usages, type Segment } from '../editor/rooms';
import { lengthOf, horizontal } from '../editor/walls';
import { formatNumber } from './RoomForm/roomDraft';
import s from '../App.module.scss';

type Room = Extract<PlanObject, { kind: 'room' }>;
function Measure({
  line,
  scale,
  outside = false,
}: {
  line: Segment;
  scale: number;
  outside?: boolean;
}) {
  const { a, b } = line,
    len = lengthOf(line) * scale;
  if (len < 48) return null;
  const offset = ((line.thickness * scale) / 2 + 14) * (outside ? -1 : 1);
  return (
    <g
      className={s.measure}
      transform={
        'translate(' +
        ((a.x + b.x) * scale) / 2 +
        ' ' +
        ((a.y + b.y) * scale) / 2 +
        ') rotate(' +
        (horizontal(line) ? 0 : -90) +
        ')'
      }
    >
      <path
        d={'M' + -len / 2 + ' ' + (-offset - 4) + 'v8v-4h' + len + 'v-4v8'}
        fill="none"
        stroke="currentColor"
        opacity=".6"
      />
      <text y={-offset + (outside ? 14 : -5)}>
        {formatNumber(lengthOf(line) / 100)} м
      </text>
    </g>
  );
}

export function PlanDrawing({
  walls,
  rooms,
  selected,
  scale,
  preview,
  guide,
}: {
  walls: Segment[];
  rooms: Room[];
  selected: string | null;
  scale: number;
  preview: Segment[];
  guide: Point | null;
}) {
  const active = rooms.find((r) => r.id === selected);
  const right = Math.max(...walls.flatMap((w) => [w.a.x, w.b.x]));
  const bottom = Math.max(...walls.flatMap((w) => [w.a.y, w.b.y]));
  const faces = useMemo(() => regions(walls), [walls]);
  return (
    <>
      {faces.map(({ cells, wallIds, area, label }) => {
        const room = rooms.find(
          (r) =>
            r.wallIds.length === wallIds.length &&
            wallIds.every((id) => r.wallIds.includes(id)),
        );
        if (!room) return null;
        const [name, color] = usages[room.usage];
        const path = cells
          .map(
            (c) =>
              'M' + c.x + ' ' + c.y + 'h' + c.w + 'v' + c.h + 'h' + -c.w + 'Z',
          )
          .join('');
        return (
          <g key={room.id} data-id={room.id}>
            <path
              d={path}
              transform={'scale(' + scale + ')'}
              fill={color}
              data-contour=""
              className={s.room}
            />
            {Math.sqrt(area) * 100 * scale > 84 && (
              <g
                className={s.label}
                transform={
                  'translate(' + label.x * scale + ' ' + label.y * scale + ')'
                }
              >
                <text y={-4}>
                  {room.locked ? '▣ ' : ''}
                  {(room.name || name).slice(0, 22)}
                </text>
                <text y={15}>{formatNumber(area)} м²</text>
              </g>
            )}
          </g>
        );
      })}
      {walls.map((line) => {
        const { a, b, id } = line;
        const width = Math.max(2, line.thickness * scale);
        return (
          <g data-id={id} key={id} className={s.wall}>
            <line
              x1={a.x * scale}
              y1={a.y * scale}
              x2={b.x * scale}
              y2={b.y * scale}
              stroke={
                id === selected || active?.wallIds.includes(id)
                  ? 'var(--highlight)'
                  : 'var(--wall)'
              }
              strokeWidth={width}
              strokeLinecap="square"
            />
            <line
              data-contour=""
              x1={a.x * scale}
              y1={a.y * scale}
              x2={b.x * scale}
              y2={b.y * scale}
              stroke="transparent"
              strokeWidth={Math.max(12, width)}
            />
          </g>
        );
      })}
      {walls.map((l) => (
        <Measure
          key={l.id}
          line={l}
          scale={scale}
          outside={horizontal(l) ? l.a.y === bottom : l.a.x === right}
        />
      ))}
      {walls
        .filter((w) => w.id === selected)
        .map((w) => (
          <g key={w.id} data-id={w.id}>
            {(['a', 'b'] as const).map((end) => (
              <circle
                key={end}
                data-end={end}
                cx={w[end].x * scale}
                cy={w[end].y * scale}
                r={6}
                fill="var(--panel)"
                stroke="var(--highlight)"
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
      <g pointerEvents="none">
        {preview.map((l, i) => (
          <g key={i}>
            <line
              x1={l.a.x * scale}
              y1={l.a.y * scale}
              x2={l.b.x * scale}
              y2={l.b.y * scale}
              stroke="var(--highlight)"
              strokeWidth={Math.max(3, l.thickness * scale)}
              strokeDasharray="7 3"
            />
            <Measure line={l} scale={scale} />
          </g>
        ))}
        {guide && (
          <circle
            cx={guide.x * scale}
            cy={guide.y * scale}
            r={5}
            fill="var(--panel)"
            stroke="var(--highlight)"
            strokeWidth={2}
          />
        )}
      </g>
    </>
  );
}
