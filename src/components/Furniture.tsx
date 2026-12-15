import { blockedFront } from '../editor/access';
import { RotateCw, LockKeyhole } from 'lucide-react';
import { catalog, product, type Product } from '../editor/catalog';
import {
  placementError,
  type Furniture,
  type Scene,
} from '../editor/furniture';
import s from '../App.module.scss';

// Рисунок і габарити мають спільний центр. Фасад у початковій орієнтації знизу.
function Drawing({ icon, color }: { icon: string; color?: string }) {
  const fill = color ?? '#f8f8f7';
  if (icon === 'chair')
    return (
      <>
        <rect
          x="-24"
          y="-22"
          width="48"
          height="45"
          rx="9"
          fill={color ?? '#bfc4cc'}
          fillOpacity={color ? 'var(--fabric,1)' : '.25'}
        />
        <rect
          x="-21"
          y="-19"
          width="42"
          height="39"
          rx="7"
          fill={fill}
          fillOpacity="var(--fabric,1)"
        />
        <path
          d="M-24 -13 Q-24 -25 -15 -24 H15 Q24 -25 24 -13 L21 -5 H17 Q17 -15 11 -15 H-11 Q-17 -15 -17 -5 H-21Z"
          fill={color ?? '#d9dce1'}
          fillOpacity="var(--fabric,1)"
        />
      </>
    );
  if (icon === 'sofa')
    return (
      <>
        <rect
          x="-104"
          y="-44"
          width="208"
          height="88"
          rx="9"
          fill={color ?? '#c9ced6'}
          fillOpacity={color ? 'var(--fabric,1)' : '.25'}
        />
        {[-90, -30, 30].map((x) => (
          <g key={x}>
            <rect
              x={x + 1}
              y="-24"
              width="58"
              height="65"
              rx="6"
              fill={fill}
              fillOpacity="var(--fabric,1)"
            />
            <rect
              x={x + 1}
              y="-39"
              width="58"
              height="22"
              rx="6"
              fill={fill}
              fillOpacity="var(--fabric,1)"
            />
            <path
              d={'M' + (x + 8) + ' -14h44'}
              fill="none"
              strokeOpacity=".25"
              strokeWidth="2"
            />
          </g>
        ))}
        {[-103, 90].map((x) => (
          <rect
            key={x}
            x={x}
            y="-37"
            width="13"
            height="79"
            rx="6"
            fill={color ?? '#e2e5ea'}
            fillOpacity="var(--fabric,1)"
          />
        ))}
      </>
    );
  return (
    <>
      <rect
        x="-99"
        y="-29"
        width="198"
        height="58"
        rx="2"
        fill={fill}
        fillOpacity="var(--fabric,1)"
      />
      <path d="M-99 22H99M0 -29V29M-50 22V29M50 22V29" fill="none" />
      <path d="M-20 25h11M9 25h11" strokeWidth="2.5" strokeLinecap="round" />
    </>
  );
}
export function Catalog({
  active,
  pick,
}: {
  active?: Product;
  pick: (p: Product) => void;
}) {
  return (
    <div className={s.catalog}>
      {catalog.map((p) => (
        <button
          key={p.id}
          aria-label={p.name}
          aria-pressed={active?.id === p.id}
          onClick={() => pick(p)}
        >
          <svg
            viewBox={[
              -p.width / 2 - 2,
              -p.depth / 2 - 2,
              p.width + 4,
              p.depth + 4,
            ].join(' ')}
            stroke="#374353"
            strokeWidth={p.width > 100 ? 3 : 1.4}
            aria-hidden="true"
          >
            <Drawing icon={p.icon} />
          </svg>
          <span>
            {p.name}
            <small>
              {p.width} × {p.depth} см
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}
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
            ? '#aeb6c2'
            : '#354150'
        }
        strokeWidth={Math.min(2, Math.max(1, 1.1 / scale))}
      >
        {entry ? (
          <Drawing icon={entry.icon} color={f.color} />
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
