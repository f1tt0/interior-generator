import { FurnitureDrawing } from './FurnitureDrawing';
import { blockedFront } from '../editor/access';
import { RotateCw, LockKeyhole, FlipHorizontal2 } from 'lucide-react';
import { isRug, product } from '../editor/catalog';
import {
  placementError,
  accessFaces,
  front,
  corners,
  type Furniture,
  type Scene,
} from '../editor/furniture';
import s from '../App.module.scss';

export function FurnitureControls({
  item,
  turn,
  mirror,
  save,
}: {
  item: Furniture;
  turn: () => void;
  mirror: () => void;
  save: (f: Furniture) => boolean;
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
      {p?.sectionDepth && (
        <button
          className={s.control}
          onClick={mirror}
          aria-pressed={!!item.mirrored}
          title="Змінити бік секції"
        >
          <FlipHorizontal2 size={16} />
          Віддзеркалити
        </button>
      )}
      {isRug(item) ? (
        !item.locked && (
          <form
            className={s.dimensions}
            key={[item.id, item.width, item.depth].join(':')}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              save({
                ...item,
                width: Number(data.get('width')),
                depth: Number(data.get('depth')),
              });
            }}
          >
            <label>
              Ширина, см
              <input
                name="width"
                type="number"
                min={1}
                required
                defaultValue={item.width}
              />
            </label>
            <label>
              Довжина, см
              <input
                name="depth"
                type="number"
                min={1}
                required
                defaultValue={item.depth}
              />
            </label>
            <button className={s.control}>Змінити розмір</button>
          </form>
        )
      ) : (
        <span>
          Пунктир — місце для доступу{p ? ' (' + p.clearance + ' см)' : ''}.
        </span>
      )}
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
  const local = { ...f, x: 0, y: 0, rotation: 0 };
  const points = (r: Parameters<typeof corners>[0]) =>
    corners(r)
      .map((p) => p.x + ',' + p.y)
      .join(' ');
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
      <title>{`${entry?.name ?? 'Меблі'} · ${w} × ${d} см`}</title>
      {active &&
        entry &&
        entry.clearance > 0 &&
        accessFaces(local).map((face, i) => (
          <polygon
            key={i}
            data-access=""
            points={points(front(face, entry.clearance))}
            stroke={band}
            strokeWidth={1.4 / scale}
            strokeDasharray={5 / scale + ' ' + 4 / scale}
            fill={band}
            fillOpacity=".065"
            pointerEvents="none"
          />
        ))}
      <g
        transform={f.mirrored ? 'scale(-1 1)' : undefined}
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
          <FurnitureDrawing
            entry={{ ...entry, width: w, depth: d }}
            color={f.color}
          />
        ) : (
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="#eee" />
        )}
      </g>
      <polygon
        data-contour=""
        points={points(local)}
        fill={invalid ? accent : 'transparent'}
        fillOpacity=".17"
        stroke={active ? accent : 'none'}
        strokeWidth={2 / scale}
      />
      {f.locked && (
        <LockKeyhole
          data-lock=""
          x={-8 / scale}
          y={
            (entry?.sectionDepth ? (entry.sectionDepth - d) / 2 : 0) - 8 / scale
          }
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
  rugs = false,
  scene,
  scale,
  selected,
  draft,
}: {
  rugs?: boolean;
  scene: Scene;
  scale: number;
  selected: string | null;
  draft: Furniture | null;
}) {
  return (
    <>
      {scene.items
        .filter((f) => isRug(f) === rugs && f.id !== draft?.id)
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
      {draft && isRug(draft) === rugs && (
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
