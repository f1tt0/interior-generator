import { FurnitureDrawing } from './FurnitureDrawing';
import { blockedFront } from '../editor/access';
import { RotateCw, LockKeyhole } from 'lucide-react';
import { product } from '../editor/catalog';
import {
  placementError,
  type Furniture,
  type Scene,
} from '../editor/furniture';
import s from '../App.module.scss';

export function FurnitureControls({
  item,
  turn,
}: {
  item: Furniture;
  turn: () => void;
}) {
  const p = product(item);
  return (
    <div className={s.dimensions}>
      <span>
        {p?.name} · {item.width} × {item.depth} см · {item.rotation}°
      </span>
      <button className={s.control} onClick={turn} title="Повернути на 90° (R)">
        <RotateCw size={16} />
        Повернути <kbd>R</kbd>
      </button>
      <span>
        Пунктир — місце для доступу{p ? ' (' + p.clearance + ' см)' : ''}.
      </span>
    </div>
  );
}
function SymbolItem({
  f,
  scale,
  active,
  blocked = false,
  invalid = false,
  preview = false,
}: {
  f: Furniture;
  scale: number;
  active: boolean;
  blocked?: boolean;
  invalid?: boolean;
  preview?: boolean;
}) {
  const entry = product(f);
  const accent = invalid ? '#cd3d34' : 'var(--highlight)';
  const band = blocked && !invalid ? '#d28339' : accent;
  const w = f.width,
    d = f.depth;
  return (
    <g
      data-id={f.id}
      data-furniture={f.catalogId}
      transform={
        'translate(' +
        f.x * scale +
        ' ' +
        f.y * scale +
        ') rotate(' +
        f.rotation +
        ') scale(' +
        scale +
        ')'
      }
      pointerEvents={preview ? 'none' : undefined}
      opacity={preview ? 0.82 : 1}
    >
      <title>
        {entry?.name} · {w} × {d} см
      </title>
      {active && entry && (
        <rect
          x={-w / 2}
          data-access=""
          y={d / 2}
          width={w}
          height={entry.clearance}
          stroke={band}
          strokeWidth={1.4 / scale}
          strokeDasharray={5 / scale + ' ' + 4 / scale}
          fill={band}
          fillOpacity=".065"
          pointerEvents="none"
        />
      )}
      <g
        stroke={
          f.color &&
          ['#222329', '#535966', '#41659e', '#833d51', '#79513e'].includes(
            f.color,
          )
            ? '#10141c'
            : '#283445'
        }
        strokeWidth={Math.min(2.4, Math.max(1.1, 1.32 / scale))}
      >
        {entry ? (
          <FurnitureDrawing entry={entry} color={f.color} />
        ) : (
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="#eee" />
        )}
      </g>
      <rect
        data-contour=""
        x={-w / 2}
        y={-d / 2}
        width={w}
        height={d}
        fill={invalid ? accent : 'transparent'}
        fillOpacity=".17"
        stroke={active ? accent : 'none'}
        strokeWidth={2 / scale}
      />
      {f.locked && (
        <LockKeyhole
          data-lock=""
          x={-8 / scale}
          y={-8 / scale}
          width={16 / scale}
          height={16 / scale}
          stroke="#263245"
          fill="#fff"
          pointerEvents="none"
        />
      )}
    </g>
  );
}
export function FurnitureLayer({
  scene,
  scale,
  selected,
  draft,
}: {
  scene: Scene;
  scale: number;
  selected: string | null;
  draft: Furniture | null;
}) {
  return (
    <>
      {scene.items
        .filter((f) => f.id !== draft?.id)
        .map((f) => (
          <SymbolItem
            key={f.id}
            f={f}
            scale={scale}
            active={f.id === selected}
            blocked={
              f.id === selected && blockedFront(f, scene.items, scene.walls)
            }
          />
        ))}
      {draft && (
        <SymbolItem
          f={draft}
          scale={scale}
          active
          preview
          invalid={!!placementError(draft, scene)}
          blocked={blockedFront(draft, scene.items, scene.walls)}
        />
      )}
    </>
  );
}
