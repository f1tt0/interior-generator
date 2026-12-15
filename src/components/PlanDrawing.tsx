import { Flooring } from './Finishes';
import { roomFor, type View } from '../editor/zones';
import { overlaps, roomAt, wallBox, type Scene } from '../editor/furniture';
import type { PlanObject, Point } from '../types';
import { wallBounds, usages, type Segment, type Region } from '../editor/rooms';
import { lengthOf, horizontal } from '../editor/walls';
import { formatNumber } from '../utils/numbers';
import s from '../App.module.scss';

type Room = Extract<PlanObject, { kind: 'room' }>;
function Measure({
  line,
  scale,
  outside = false,
  gapWall,
}: {
  line: Segment;
  scale: number;
  outside?: boolean;
  gapWall?: Segment;
}) {
  const { a, b } = line,
    len = lengthOf(line) * scale;
  if (!gapWall && len < 48) return null;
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
        (horizontal(gapWall ?? line) ? 0 : -90) +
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
        {gapWall
          ? lengthOf(line) + ' см'
          : formatNumber(lengthOf(line) / 100) + ' м'}
      </text>
    </g>
  );
}

function labelPosition(
  face: Region,
  scene: Scene,
  name: string,
  scale: number,
) {
  const width = Math.max(86, name.length * 9 + 10) / scale,
    depth = 46 / scale;
  const { x, y } = face.label;
  for (const [dx, dy] of [
    [0, 0],
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [0, -2],
    [0, 2],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const label = {
      x: x + dx * width * 0.75,
      y: y + dy * depth,
      width,
      depth,
      rotation: 0,
    };
    if (roomAt(label, scene.faces) !== face) continue;
    if (scene.items.some((f) => overlaps(label, f))) continue;
    if (scene.walls.some((w) => overlaps(label, wallBox(w)))) continue;
    return label;
  }
  return null;
}
export function PlanDrawing({
  gaps,
  scene,
  view,
  rooms,
  selected,
  scale,
  preview,
  guide,
}: {
  gaps: Segment[] | null;
  scene: Scene;
  view: View;
  rooms: Room[];
  selected: string | null;
  scale: number;
  preview: Segment[];
  guide: Point | null;
}) {
  const { walls, faces } = scene;
  const active = rooms.find((r) => r.id === selected);
  const highlighted = new Set(active?.wallIds ?? (selected ? [selected] : []));
  // Сусідні стіни не повинні перекривати виділення у вузлах.
  const orderedWalls = highlighted.size
    ? [...walls].sort(
        (a, b) => Number(highlighted.has(a.id)) - Number(highlighted.has(b.id)),
      )
    : walls;
  const right = Math.max(...walls.flatMap((w) => [w.a.x, w.b.x]));
  const bottom = Math.max(...walls.flatMap((w) => [w.a.y, w.b.y]));

  return (
    <>
      {faces.map((face) => {
        const { cells, area } = face;
        const room = roomFor(face, rooms);
        if (!room) return null;
        const [name, color] = usages[room.usage];
        const title =
          (room.locked ? '▣ ' : '') + (room.name || name).slice(0, 22);
        const label = labelPosition(face, scene, title, scale);
        const path = cells
          .map(
            (c) =>
              'M' + c.x + ' ' + c.y + 'h' + c.w + 'v' + c.h + 'h' + -c.w + 'Z',
          )
          .join('');
        return (
          <g key={room.id} data-id={room.id}>
            {view === 'finish' && (
              <defs>
                <Flooring room={room} />
              </defs>
            )}
            <path
              d={path}
              transform={'scale(' + scale + ')'}
              fill={
                view === 'finish'
                  ? 'url(#floor-' + room.id + ')'
                  : view === 'zones'
                    ? 'color-mix(in srgb, ' + color + ', white 65%)'
                    : color
              }
              data-contour=""
              className={s.room}
            />
            {view === 'rooms' && label && (
              <g
                className={s.label}
                transform={
                  'translate(' + label.x * scale + ' ' + label.y * scale + ')'
                }
              >
                <text y={-4}>{title}</text>
                <text y={15}>{formatNumber(area)} м²</text>
              </g>
            )}
          </g>
        );
      })}
      {orderedWalls.map((line) => {
        const { a, b, id } = line;
        const width = Math.max(2, line.thickness * scale);
        const { left, right, top, bottom } = wallBounds(line);
        return (
          <g data-id={id} key={id} className={s.wall}>
            <rect
              x={left * scale}
              y={top * scale}
              width={(right - left) * scale}
              height={(bottom - top) * scale}
              fill={highlighted.has(id) ? 'var(--highlight)' : 'var(--wall)'}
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
      {walls.map((l) => {
        const outside = horizontal(l) ? l.a.y === bottom : l.a.x === right;
        if (gaps && gaps[0].id === l.id)
          return gaps.map((part, i) => (
            <Measure
              key={l.id + '-' + i}
              line={part}
              scale={scale}
              outside={outside}
              gapWall={l}
            />
          ));
        return (
          view !== 'finish' && (
            <Measure key={l.id} line={l} scale={scale} outside={outside} />
          )
        );
      })}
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
