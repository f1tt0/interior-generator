import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Hand,
  Sofa,
  Route,
  Undo2,
  Redo2,
  PencilRuler,
  Square,
  Lock,
  Unlock,
  Trash2,
  MousePointer2,
  Grid2X2,
  Magnet,
  Minus,
  Plus,
  Scan,
} from 'lucide-react';
import type { Point, Project } from '../types';
import { defaultCamera, zoomAt, toPlan } from '../editor/workspace';
import { parseNumber, formatNumber } from '../utils/numbers';
import s from '../App.module.scss';

import { PlanDrawing } from './PlanDrawing';
import { RoomInspector, WallInspector, WallOptions } from './Inspector';
import { usePlan } from '../editor/usePlan';
import {
  align,
  draw,
  shift,
  partition,
  horizontal,
  lengthOf,
  snapPoint,
  frameOf,
} from '../editor/walls';
import type { Segment } from '../editor/rooms';

import { AccessPanel, OpeningInspector, OpeningSymbol } from './Openings';
import {
  along,
  conflict,
  locate,
  openingNames,
  widths,
  type Opening,
  type OpeningType,
} from '../editor/openings';

import { Catalog, FurnitureControls, FurnitureLayer } from './Furniture';
import { createFurniture, type Product } from '../editor/catalog';
import { rotate, type Furniture } from '../editor/furniture';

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

type Tool = OpeningType | 'furniture' | 'wall' | 'room' | null;
type Gesture = {
  id: number;
  start: Point;
  camera: Point;
  hit: string | null;
  mode: 'pan' | 'pick' | 'draw' | 'move';
  handle: 'a' | 'b' | 'wall';
  pick: boolean;
};

export default function Workspace({ project: initial }: { project: Project }) {
  const {
    project,
    state,
    walls,
    rooms,
    openings,
    saveOpening,
    scene,
    saveFurniture,
    warning,
    clearance,
    setClearance,
    wall,
    item,
    selected,
    setSelected,
    error,
    setError,
    commit,
    update,
    resize,
    edit,
    remove,
    history,
  } = usePlan(initial);
  const [tool, setTool] = useState<Tool>(null);
  const [product, setProduct] = useState<Product>();
  const [angle, setAngle] = useState(0);
  const [dragged, setDragged] = useState<Furniture | null>(null);
  const furnishing = tool === 'furniture';
  const current = item?.kind === 'furniture' ? item : null;
  const opening = item?.kind === 'opening' ? item : null;
  const deleteLabel = current
    ? 'Видалити предмет'
    : opening
      ? 'Видалити отвір'
      : 'Видалити стіну';
  const [sizes, setSizes] = useState(widths);
  const [access, setAccess] = useState(false);
  const [sliding, setSliding] = useState<Opening | null>(null);
  const openingTool =
    tool && tool !== 'furniture' && tool !== 'wall' && tool !== 'room'
      ? tool
      : null;
  const [frame, setFrame] = useState(() => frameOf(initial));
  const [style, setStyle] = useState(partition);
  const [start, setStart] = useState<Point | null>(null);
  const [moving, setMoving] = useState<Segment[]>([]);
  const drag = useRef<Gesture | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [camera, setCamera] = useState(defaultCamera);
  const [hand, setHand] = useState(true);
  const [select, setSelect] = useState(true);

  const [space, setSpace] = useState(false);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const [pointer, setPointer] = useState<Point | null>(null);

  const dotMode = !tool && select && hand;
  const { width, depth } = frame;
  const scale =
    Math.max(0.000001, Math.min(size.w / width, size.h / depth) * 0.73) *
    camera.zoom;
  const origin = {
    x: size.w / 2 + camera.x - frame.x * scale,
    y: size.h / 2 + camera.y - frame.y * scale,
  };
  function planPoint(p: Point) {
    const raw = toPlan(p, origin, scale, snap);
    return snap ? snapPoint(raw, walls, Math.min(30, 10 / scale)) : raw;
  }
  function propose(pos: Point) {
    if (!openingTool) return null;
    const raw = toPlan(pos, origin, scale, false);
    const host = locate(walls, raw, 8 / scale);
    if (!host) return null;
    const width = sizes[openingTool];
    const step = snap ? 10 : 1;
    const offset = Math.round((along(host, raw) - width / 2) / step) * step;
    return {
      id: '',
      kind: 'opening' as const,
      locked: false,
      type: openingTool,
      width,
      offset,
      wallId: host.id,
      floorId: project.floors[0].id,
    };
  }
  function place(p: Point) {
    return furnishing && product
      ? createFurniture(
          product,
          project.floors[0].id,
          toPlan(p, origin, scale, snap),
          angle,
        )
      : null;
  }
  const draft = dragged ?? (pointer && !space ? place(pointer) : null);
  const controls =
    current ??
    (furnishing && product
      ? createFurniture(product, project.floors[0].id, { x: 0, y: 0 }, angle)
      : null);
  function turn() {
    if (drag.current) return;
    if (furnishing && product) {
      setAngle((angle + 90) % 360);
      setError('');
    } else if (current && !current.locked) saveFurniture(rotate(current));
  }
  const candidate = sliding ?? (pointer && !space ? propose(pointer) : null);
  const host = walls.find((w) => w.id === candidate?.wallId);
  const point = pointer && planPoint(pointer);
  const guide = tool === 'wall' && start && point ? align(start, point) : point;
  const preview =
    tool && start && guide
      ? draw(start, guide, style, tool === 'room')
      : moving;
  function local(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function trackPointer(e: React.PointerEvent<SVGSVGElement>) {
    if (e.isPrimary) setPointer(local(e));
  }
  function cancel() {
    drag.current = null;
    setMoving([]);
    setDragged(null);
    setSliding(null);
    setStart(null);
    setError('');
  }
  function choose(next: Tool) {
    cancel();
    setTool(next);
    setProduct(undefined);
    setAngle(0);
    setAccess(false);
    setSelected(null);
  }
  function travel(type: 'undo' | 'redo') {
    cancel();
    history(type);
  }
  function begin(e: React.PointerEvent<SVGSVGElement>) {
    if (drag.current || !e.isPrimary || e.button > 1) return;
    const target = e.target as Element;
    const hit = target.closest('[data-id]')?.getAttribute('data-id') ?? null;
    const end = target.getAttribute('data-end');
    const forcePan = space || e.button === 1;
    const pick = !forcePan && !tool && select;
    const mode = forcePan
      ? 'pan'
      : tool
        ? 'draw'
        : pick &&
            (wall || opening || current) &&
            hit === selected &&
            !item?.locked
          ? 'move'
          : hand || e.pointerType === 'touch'
            ? 'pan'
            : 'pick';
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = local(e);
    setPointer(pos);
    setError('');
    drag.current = {
      id: e.pointerId,
      start: pos,
      camera,
      hit,
      mode,
      pick,
      handle: end === 'a' || end === 'b' ? end : 'wall',
    };
    if (mode === 'draw' && tool === 'room') setStart(planPoint(pos));
  }
  function motion(action: Gesture, p: Point, finish: boolean) {
    const dx = p.x - action.start.x,
      dy = p.y - action.start.y;
    if (action.mode === 'draw') {
      if (!finish) return;
      if (furnishing) {
        const proposed = place(p);
        if (!proposed) setError('Виберіть предмет ліворуч.');
        else if (saveFurniture(proposed)) {
          setTool(null);
          setSelect(true);
        }
        return;
      }
      if (openingTool) {
        const proposal = propose(p);
        if (!proposal) setError('Клацніть на стіні.');
        else if (saveOpening(proposal)) {
          setTool(null);
          setSelect(true);
        }
        return;
      }
      const end = planPoint(p);
      if (!start) {
        setStart(end);
        return;
      }
      const last = tool === 'wall' ? align(start, end) : end;
      const ok = update([
        ...walls,
        ...draw(start, last, style, tool === 'room'),
      ]);
      if (tool === 'room') setStart(null);
      else if (ok) setStart(last);
      return;
    }
    if (Math.hypot(dx, dy) < 4) {
      if (finish && action.pick) {
        setSelected(action.hit);
        setAccess(false);
      }
      setSliding(null);
      setDragged(null);
      setMoving([]);
      return;
    }
    if (action.mode === 'pan')
      setCamera({
        ...camera,
        x: action.camera.x + dx,
        y: action.camera.y + dy,
      });
    if (action.mode === 'move' && current) {
      const step = snap ? 10 : 1;
      const moved = {
        ...current,
        x: current.x + Math.round(dx / scale / step) * step,
        y: current.y + Math.round(dy / scale / step) * step,
      };
      if (finish) {
        setDragged(null);
        saveFurniture(moved);
      } else setDragged(moved);
      return;
    }
    if (action.mode === 'move' && opening) {
      const parent = walls.find((w) => w.id === opening.wallId)!;
      const step = snap ? 10 : 1;
      const shiftBy = along(parent, {
        x: parent.a.x + dx / scale,
        y: parent.a.y + dy / scale,
      });
      const moved = {
        ...opening,
        offset: opening.offset + Math.round(shiftBy / step) * step,
      };
      if (finish) {
        setSliding(null);
        saveOpening(moved);
      } else setSliding(moved);
      return;
    }
    if (action.mode !== 'move' || !wall) return;
    const axis = horizontal(wall) === (action.handle === 'wall') ? 'y' : 'x';
    const base = action.handle === 'b' ? wall.b : wall.a;
    const offset = (axis === 'x' ? dx : dy) / scale;
    const target = {
      ...base,
      [axis]:
        base[axis] + Math.round(offset / (snap ? 10 : 1)) * (snap ? 10 : 1),
    };
    const dest = snap
      ? snapPoint(
          target,
          walls.filter((w) => w.id !== wall.id),
          Math.min(30, 9 / scale),
        )
      : target;
    const lines = shift(walls, wall, action.handle, dest[axis] - base[axis]);
    if (finish) {
      setMoving([]);
      update(lines);
    } else
      setMoving(
        lines.filter((l, i) => l.a !== walls[i].a || l.b !== walls[i].b),
      );
  }
  const shortcut = useEffectEvent((e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      choose(null);
      return;
    }
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('input,select,textarea,dialog')
    )
      return;
    if (
      e.code === 'KeyR' &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      !e.repeat &&
      controls
    ) {
      e.preventDefault();
      turn();
      return;
    }
    if (e.code === 'Delete' || e.code === 'Backspace') {
      if (wall || opening || current) {
        e.preventDefault();
        remove();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && ['KeyZ', 'KeyY'].includes(e.code)) {
      e.preventDefault();
      travel(e.code === 'KeyY' || e.shiftKey ? 'redo' : 'undo');
    }
  });
  const simple =
    walls.length === 4 &&
    walls.every((w) => w.id.startsWith('wall-')) &&
    project.objects.some(
      (o) => o.kind === 'node' && o.id === 'corner-0' && o.x === 0 && o.y === 0,
    );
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
      if (drag.current) return;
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
      shortcut(e);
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
      setMoving([]);
      setDragged(null);
      setSliding(null);
      setStart(null);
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
            aria-pressed={select && !tool}
            onClick={() => {
              choose(null);
              setSelect(tool ? true : !select);
            }}
          >
            <MousePointer2 size={17} />
            Вибір
          </button>
          <button
            className={s.control}
            aria-pressed={hand && !tool}
            onClick={() => {
              if (tool) choose(null);
              setHand(tool ? true : !hand);
            }}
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

          <button
            className={s.control}
            aria-pressed={tool === 'wall'}
            onClick={() => choose(tool === 'wall' ? null : 'wall')}
          >
            <PencilRuler size={17} />
            Стіна
          </button>
          <button
            className={s.control}
            aria-pressed={tool === 'room'}
            onClick={() => choose(tool === 'room' ? null : 'room')}
          >
            <Square size={17} />
            Кімната
          </button>
          <div className={s.openingTools}>
            {(['door', 'window', 'passage'] as const).map((kind) => (
              <button
                key={kind}
                className={s.control}
                aria-pressed={tool === kind}
                onClick={() => choose(tool === kind ? null : kind)}
              >
                {openingNames[kind]}
              </button>
            ))}
          </div>
          <button
            className={s.control}
            aria-pressed={access}
            onClick={() => {
              choose(null);
              setAccess(!access);
            }}
          >
            <Route size={17} />
            Проходи
          </button>
          <button
            className={s.control}
            aria-pressed={furnishing}
            onClick={() => choose(furnishing ? null : 'furniture')}
          >
            <Sofa size={17} />
            Меблі
          </button>
          <div className={s.actions}>
            <button
              className={s.control}
              title="Скасувати (Ctrl+Z)"
              aria-label="Скасувати"
              disabled={!state.past.length}
              onClick={() => travel('undo')}
            >
              <Undo2 size={17} />
            </button>
            <button
              className={s.control}
              title="Повторити (Ctrl+Y)"
              aria-label="Повторити"
              disabled={!state.future.length}
              onClick={() => travel('redo')}
            >
              <Redo2 size={17} />
            </button>
            {item && (
              <button
                className={s.control}
                title={item.locked ? 'Розблокувати' : 'Заблокувати'}
                aria-label={item.locked ? 'Розблокувати' : 'Заблокувати'}
                onClick={() =>
                  commit([{ type: 'lock', id: item.id, locked: !item.locked }])
                }
              >
                {item.locked ? <Lock size={17} /> : <Unlock size={17} />}
              </button>
            )}
            {(wall || opening || current) && (
              <button
                className={s.control}
                title={deleteLabel}
                aria-label={deleteLabel}
                disabled={item?.locked}
                onClick={remove}
              >
                <Trash2 size={17} />
              </button>
            )}
          </div>
          {error && <span role="alert">{error}</span>}
          {!error && warning && !access && (
            <span className={s.warning} role="status">
              {warning}
            </span>
          )}
          {furnishing ? (
            <Catalog
              active={product}
              pick={(p) => {
                setProduct(p);
                setAngle(0);
                setError('');
              }}
            />
          ) : openingTool ? (
            <div className={s.dimensions}>
              <label>
                Ширина, см
                <input
                  type="number"
                  required
                  min={1}
                  value={sizes[openingTool] || ''}
                  onChange={(e) =>
                    setSizes({
                      ...sizes,
                      [openingTool]: Number(e.target.value),
                    })
                  }
                />
              </label>
              <span>Клацніть на стіні. Esc — вийти.</span>
            </div>
          ) : (
            tool && (
              <div className={s.dimensions}>
                <WallOptions value={style} onChange={setStyle} />
                <span>
                  {tool === 'room'
                    ? 'Потягніть від кута до кута.'
                    : 'Клацайте по кутах плану.'}{' '}
                  Esc — завершити.
                </span>
              </div>
            )
          )}
          {access ? (
            <AccessPanel
              key={state.revision}
              items={scene.items}
              clearance={clearance}
              setClearance={setClearance}
              walls={walls}
              openings={openings}
            />
          ) : item?.locked ? (
            <span>Об’єкт заблоковано</span>
          ) : controls ? (
            <FurnitureControls item={controls} turn={turn} />
          ) : opening ? (
            <OpeningInspector
              key={opening.id + state.revision}
              value={opening}
              save={saveOpening}
            />
          ) : wall ? (
            <WallInspector
              key={state.revision + wall.id}
              line={wall}
              apply={edit}
            />
          ) : item?.kind === 'room' ? (
            <RoomInspector
              key={item.id}
              room={item}
              apply={(object) => commit([{ type: 'replace', object }])}
            />
          ) : !tool && (project.site || simple) ? (
            <Dimensions
              key={state.revision}
              project={project}
              onResize={(p) => {
                if (resize(p)) {
                  setFrame(frameOf(p));
                  setCamera(defaultCamera);
                }
              }}
            />
          ) : null}
        </aside>
        <svg
          ref={svg}
          className={s.canvas}
          role="img"
          aria-label={project.name}
          data-pan={space || (!tool && hand)}
          data-select={!tool && select && !space}
          data-draw={!!tool && !space}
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

          onPointerDown={begin}
          onPointerUp={(e) => {
            const action = drag.current;
            if (action?.id !== e.pointerId) return;
            drag.current = null;
            motion(action, local(e), true);
            if (e.pointerType === 'touch') setPointer(null);
          }}
          onLostPointerCapture={(e) => {
            if (drag.current?.id === e.pointerId) cancel();
          }}
          onPointerLeave={() => setPointer(null)}
          onPointerMove={(e) => {
            trackPointer(e);
            const action = drag.current;
            if (action?.id === e.pointerId) motion(action, local(e), false);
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
            {project.site ? (
              <g>
                <rect
                  width={project.site.width * scale}
                  height={project.site.depth * scale}
                  fill="var(--ink)"
                  fillOpacity=".045"
                  stroke="currentColor"
                  strokeDasharray="7 5"
                />
                <text x={(project.site.width * scale) / 2} y={-12}>
                  {formatNumber(project.site.width / 100)} м
                </text>
                <text
                  transform={
                    'translate(-12 ' +
                    (project.site.depth * scale) / 2 +
                    ') rotate(-90)'
                  }
                >
                  {formatNumber(project.site.depth / 100)} м
                </text>
                {!walls.length && !scene.items.length && (
                  <text
                    x={(project.site.width * scale) / 2}
                    y={(project.site.depth * scale) / 2}
                  >
                    {formatNumber(
                      (project.site.width * project.site.depth) / 10000,
                    )}{' '}
                    м²
                  </text>
                )}
              </g>
            ) : (
              !walls.length && <path stroke="currentColor" d="M-8 0H8M0 -8V8" />
            )}
            <PlanDrawing
              scene={scene}
              rooms={rooms}
              selected={selected}
              scale={scale}
              preview={preview}
              guide={
                !furnishing &&
                !openingTool &&
                !space &&
                (tool || (snap && select && !hand))
                  ? guide
                  : null
              }
            />
            {openings.map((o) => (
              <OpeningSymbol
                key={o.id}
                value={o}
                wall={walls.find((w) => w.id === o.wallId)!}
                scale={scale}
                active={o.id === selected}
              />
            ))}
            <FurnitureLayer
              scene={scene}
              scale={scale}
              selected={selected}
              draft={draft}
            />
            {candidate && host && (
              <OpeningSymbol
                value={candidate}
                wall={host}
                scale={scale}
                active
                preview
                invalid={!!conflict(candidate, openings, lengthOf(host))}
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
            onClick={() => {
              setFrame(frameOf(project));
              setCamera(defaultCamera);
            }}
          >
            <Scan size={17} />
          </button>
        </div>
      </footer>
    </>
  );
}
