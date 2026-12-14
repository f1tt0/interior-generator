import { useEffect, useRef, useState } from 'react';
import {
  Hand,
  MousePointer2,
  Grid2X2,
  Magnet,
  Minus,
  Plus,
  Scan,
} from 'lucide-react';
import type { Point, Project } from '../types';
import { defaultCamera, zoomAt, toPlan } from '../editor/workspace';
import { parseNumber, formatNumber } from './RoomForm/roomDraft';
import s from '../App.module.scss';

function Dimensions({
  project,
  onResize,
}: {
  project: Project;
  onResize: (p: Project) => void;
}) {
  const [error, setError] = useState(false);
  const corner = project.objects.find(
    (o) => o.kind === 'node' && o.id === 'corner-2',
  );
  const width = project.site?.width ?? (corner?.kind === 'node' ? corner.x : 0);
  const depth = project.site?.depth ?? (corner?.kind === 'node' ? corner.y : 0);
  return (
    <form
      className={s.dimensions}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const [w, h] = ['width', 'depth'].map((k) =>
          Math.round((parseNumber(String(form.get(k))) ?? 0) * 100),
        );
        if (![w, h].every((n) => Number.isSafeInteger(n) && n >= 1)) {
          setError(true);
          return;
        }
        setError(false);
        if (project.site) {
          onResize({ ...project, site: { width: w, depth: h } });
        } else {
          const objects = project.objects.map((item) => {
            if (item.kind !== 'node') return item;
            switch (item.id) {
              case 'corner-1':
                return { ...item, x: w };
              case 'corner-2':
                return { ...item, x: w, y: h };
              case 'corner-3':
                return { ...item, y: h };
              default:
                return item;
            }
          });
          onResize({ ...project, objects });
        }
      }}
    >
      <strong>{project.site ? 'Ділянка' : 'Контур'}</strong>
      <label>
        Ширина, м
        <input
          name="width"
          inputMode="decimal"
          defaultValue={formatNumber(width / 100)}
        />
      </label>
      <label>
        Довжина, м
        <input
          name="depth"
          inputMode="decimal"
          defaultValue={formatNumber(depth / 100)}
        />
      </label>
      {error && <span role="alert">Введіть розміри від 0,01 м.</span>}
      <button className={s.control}>Застосувати</button>
    </form>
  );
}

export default function Workspace({
  project,
  onResize,
}: {
  project: Project;
  onResize: (p: Project) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [camera, setCamera] = useState(defaultCamera);
  const [hand, setHand] = useState(true);
  const [select, setSelect] = useState(true);
  const [selected, setSelected] = useState(false);
  const [space, setSpace] = useState(false);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const [pointer, setPointer] = useState<Point | null>(null);
  const dotMode = select && hand;
  const drag = useRef<{
    id: number;
    start: Point;
    camera: Point;
    pan: boolean;
    pick: boolean;
    hit: boolean;
    moved: boolean;
  } | null>(null);
  const nodes = project.objects.filter((o) => o.kind === 'node');
  const width = project.site?.width ?? Math.max(0, ...nodes.map((o) => o.x));
  const depth = project.site?.depth ?? Math.max(0, ...nodes.map((o) => o.y));
  const scale =
    Math.max(
      0.000001,
      Math.min(size.w / (width || 800), size.h / (depth || 600)) * 0.73,
    ) * camera.zoom;
  const origin = {
    x: size.w / 2 + camera.x - (width * scale) / 2,
    y: size.h / 2 + camera.y - (depth * scale) / 2,
  };
  const w = width * scale,
    h = depth * scale;
  const point = pointer && toPlan(pointer, origin, scale, snap);
  function trackPointer(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    setPointer({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }
  const step =
    10 * scale * Math.pow(10, Math.ceil(Math.log10(9 / (10 * scale))));
  useEffect(() => {
    const canvas = svg.current!;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    observer.observe(canvas);
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      setCamera((c) =>
        zoomAt(
          c,
          {
            x: e.clientX - r.left - r.width / 2,
            y: e.clientY - r.top - r.height / 2,
          },
          Math.exp(-e.deltaY * 0.0015),
        ),
      );
    }
    function key(e: KeyboardEvent) {
      if (e.code === 'Escape') setSelected(false);
      if (
        e.code !== 'Space' ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,button,dialog'))
      )
        return;
      e.preventDefault();
      setSpace(true);
    }
    function up(e: KeyboardEvent) {
      if (e.code === 'Space') setSpace(false);
    }
    function reset() {
      setSpace(false);
      drag.current = null;
    }
    canvas.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', reset);
    return () => {
      observer.disconnect();
      canvas.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', reset);
    };
  }, []);
  function zoom(factor: number) {
    setCamera((c) => zoomAt(c, { x: 0, y: 0 }, factor));
  }
  return (
    <>
      <main className={s.workspace}>
        <aside className={s.tools}>
          <button
            className={s.control}
            aria-pressed={select}
            onClick={() => {
              setSelect(!select);
              setSelected(false);
            }}
          >
            <MousePointer2 size={17} />
            Вибір
          </button>
          <button
            className={s.control}
            aria-pressed={hand}
            onClick={() => setHand(!hand)}
          >
            <Hand size={17} />
            Рука
          </button>
          <button
            className={s.control}
            aria-pressed={grid}
            onClick={() => setGrid(!grid)}
          >
            <Grid2X2 size={17} />
            Сітка
          </button>
          <button
            className={s.control}
            aria-pressed={snap}
            onClick={() => setSnap(!snap)}
            title="Крок 10 см"
          >
            <Magnet size={17} />
            Прив’язка
          </button>
          {project.kind !== 'empty' && (
            <Dimensions
              project={project}
              onResize={(p) => {
                onResize(p);
                setCamera(defaultCamera);
              }}
            />
          )}
        </aside>
        <svg
          ref={svg}
          className={s.canvas}
          role="img"
          aria-label={project.name}
          data-pan={space || hand}
          data-select={select && !space}
          data-dot={dotMode && !!pointer}
          tabIndex={0}
          onPointerEnter={(event) => {
            trackPointer(event);
            if (
              document.activeElement instanceof HTMLButtonElement &&
              document.activeElement.matches(':focus:not(:focus-visible)')
            )
              event.currentTarget.focus();
          }}
          onPointerDown={(e) => {
            if (drag.current || !e.isPrimary || e.button > 1) return;
            const pan =
              e.button === 1 || space || hand || e.pointerType === 'touch';
            const pick = e.button === 0 && select && !space;
            if (!pan && !pick) return;
            e.currentTarget.focus();
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              id: e.pointerId,
              start: { x: e.clientX, y: e.clientY },
              camera,
              pan,
              pick,
              hit:
                e.target instanceof Element &&
                e.target.hasAttribute('data-contour'),
              moved: false,
            };
          }}
          onPointerUp={(e) => {
            const action = drag.current;
            if (!action || action.id !== e.pointerId) return;
            if (
              action.pick &&
              !action.moved &&
              Math.hypot(
                e.clientX - action.start.x,
                e.clientY - action.start.y,
              ) < 4
            ) {
              setSelected(action.hit);
            }
            drag.current = null;
          }}
          onLostPointerCapture={(e) => {
            if (drag.current?.id === e.pointerId) drag.current = null;
          }}
          onPointerLeave={() => setPointer(null)}
          onPointerMove={(e) => {
            trackPointer(e);
            const action = drag.current;
            if (action) {
              if (action.id !== e.pointerId) return;
              const dx = e.clientX - action.start.x,
                dy = e.clientY - action.start.y;
              if (!action.moved && Math.hypot(dx, dy) < 4) return;
              action.moved = true;
              if (!action.pan) return;
              setCamera({
                ...camera,
                x: action.camera.x + dx,
                y: action.camera.y + dy,
              });
            }
          }}
        >
          <defs>
            <pattern
              id="grid"
              patternUnits="userSpaceOnUse"
              x={origin.x}
              y={origin.y}
              width={step}
              height={step}
            >
              <path
                d={'M0 ' + step + 'V0H' + step}
                stroke="var(--grid)"
                fill="none"
              />
            </pattern>
          </defs>
          {grid && <rect width="100%" height="100%" fill="url(#grid)" />}
          <g transform={'translate(' + origin.x + ' ' + origin.y + ')'}>
            {width > 0 ? (
              <>
                <rect
                  data-contour=""
                  data-selected={selected}
                  width={w}
                  height={h}
                  fill="var(--ink)"
                  fillOpacity=".045"
                  stroke="currentColor"
                  strokeDasharray={project.site ? '7 5' : undefined}
                  strokeWidth={project.site ? 1.5 : 4}
                />
                {selected &&
                  [
                    [0, 0],
                    [w, 0],
                    [w, h],
                    [0, h],
                  ].map(([x, y]) => (
                    <rect
                      key={x + '-' + y}
                      x={x - 4}
                      y={y - 4}
                      width={8}
                      height={8}
                      fill="var(--panel)"
                      stroke="currentColor"
                      pointerEvents="none"
                    />
                  ))}
                <text x={w / 2} y={-12}>
                  {formatNumber(width / 100)} м
                </text>
                <text transform={'translate(-12 ' + h / 2 + ') rotate(-90)'}>
                  {formatNumber(depth / 100)} м
                </text>
                <text x={w / 2} y={h / 2} dy="0.4em">
                  {formatNumber((width * depth) / 10000)} м²
                </text>
              </>
            ) : (
              <path stroke="currentColor" d="M-8 0H8M0 -8V8" />
            )}
            {point && snap && select && !hand && !space && (
              <circle
                pointerEvents="none"
                cx={point.x * scale}
                cy={point.y * scale}
                r={3}
                fill="var(--panel)"
                stroke="currentColor"
              />
            )}
          </g>
          {dotMode && pointer && (
            <circle
              className={s.pointerDot}
              cx={pointer.x}
              cy={pointer.y}
              r={4}
            />
          )}
        </svg>
      </main>
      <footer className={s.footer}>
        <span>{project.name}</span>
        <output>
          {point ? 'X ' + point.x + '  Y ' + point.y + ' см' : 'X —  Y —'}
        </output>
        <div className={s.zoom}>
          <button
            className={s.control}
            aria-label="Віддалити"
            onClick={() => zoom(1 / 1.2)}
          >
            <Minus size={16} />
          </button>
          {Math.round(camera.zoom * 100)}%
          <button
            className={s.control}
            aria-label="Наблизити"
            onClick={() => zoom(1.2)}
          >
            <Plus size={16} />
          </button>
          <button
            className={s.control}
            aria-label="Вписати"
            title="Вписати"
            onClick={() => setCamera(defaultCamera)}
          >
            <Scan size={17} />
          </button>
        </div>
      </footer>
    </>
  );
}
