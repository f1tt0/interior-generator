import { walkingRoutes } from '../editor/access';
import { Utilities } from './Utilities';
import { networks, type Network, type Utility } from '../editor/utilities';
import { useMemo, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  WandSparkles,
  Hand,
  DoorOpen,
  PanelTop,
  Columns2,
  PaintBucket,
  Shapes,
  List,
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

import {
  AccessPanel,
  WalkPaths,
  DoorWidthHint,
  OpeningInspector,
  OpeningSymbol,
} from './Openings';
import {
  along,
  conflict,
  locate,
  doorGaps,
  maxDoorWidth,
  openingNames,
  widths,
  type Opening,
  type OpeningType,
} from '../editor/openings';

import { useGenerator } from '../generator/useGenerator';
import { GeneratorPanel } from './GeneratorPanel';
import { LivingZones } from './LivingZones';
import { Catalog } from './Catalog';
import { FurnitureControls, FurnitureLayer } from './Furniture';
import { createFurniture, type Product } from '../editor/catalog';
import { rotate, type Furniture } from '../editor/furniture';

import {
  Palette,
  ZoneLayer,
  ZoneOptions,
  Vertices,
  Inventory,
} from './Finishes';
import {
  views,
  painted,
  zoneNames,
  roomFor,
  rectangle,
  containsZone,
  type Room,
  type View,
} from '../editor/zones';
import { useZones } from '../editor/useZones';
import { roomAt } from '../editor/furniture';
import { zoneSnap } from '../editor/zones';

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

type Tool =
  | OpeningType
  | 'utility'
  | 'generate'
  | 'zone'
  | 'paint'
  | 'furniture'
  | 'wall'
  | 'room'
  | null;
type Gesture = {
  id: number;
  start: Point;
  camera: Point;
  hit: string | null;
  vertex: number;
  mode: 'pan' | 'pick' | 'draw' | 'move';
  handle: 'a' | 'b' | 'wall';
  pick: boolean;
};

export default function Workspace({
  project: initial,
  onProject,
}: {
  project: Project;
  onProject: (project: Project) => void;
}) {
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
  useEffect(() => onProject(project), [onProject, project]);
  const [tool, setTool] = useState<Tool>(null);
  const generator = useGenerator(state, clearance);
  const generating = tool === 'generate';
  const [bounds, setBounds] = useState<readonly Point[]>();
  const visible = generating ? generator.preview : undefined;
  const shown = visible?.scene ?? scene;
  const shownRooms = visible?.rooms ?? rooms;
  const selection = bounds ?? generator.target.selection;
  const [catalogFolded, setCatalogFolded] = useState(false);
  const [product, setProduct] = useState<Product>();
  const [mirrored, setMirrored] = useState(false);
  const [angle, setAngle] = useState(0);
  const [dragged, setDragged] = useState<Furniture | null>(null);
  const furnishing = tool === 'furniture';
  const current = item?.kind === 'furniture' ? item : null;
  const opening = item?.kind === 'opening' ? item : null;
  const [select, setSelect] = useState(true);
  const [view, setView] = useState<View>('rooms');
  const clean = view === 'finish';
  const [listing, setListing] = useState(false);
  const [floor, setFloor] = useState(false);
  const [tint, setTint] = useState<string>();
  const [material, setMaterial] = useState<Room['floorMaterial']>('parquet');
  const painting = tool === 'paint',
    zoning = tool === 'zone';
  const [network, setNetwork] = useState<Network>('power');
  const [hidden, setHidden] = useState<Network[]>([]);
  const [trace, setTrace] = useState<Utility>();
  const utility = item?.kind === 'utility' ? item : null;
  const zone = item?.kind === 'zone' ? item : null;
  const zones = project.objects.filter((o) => o.kind === 'zone');
  const zoneEdit = useZones(scene.faces, rooms, commit, setError, (id) => {
    setSelected(id);
    setTool(null);
    setSelect(true);
  });
  function paint(
    target: typeof item,
    color?: string,
    cover?: Room['floorMaterial'],
  ) {
    if (!target || (target.kind !== 'room' && target.kind !== 'furniture')) {
      setError(
        floor ? 'Виберіть підлогу кімнати.' : 'Клацніть на предметі меблів.',
      );
      return;
    }
    if (target.locked) {
      setError('Об’єкт заблоковано.');
      return;
    }
    const object = painted(target, color, cover);
    if (JSON.stringify(target) !== JSON.stringify(object))
      commit([{ type: 'replace', object }]);
  }
  const deleteLabel = utility
    ? 'Видалити підключення'
    : zone
      ? 'Видалити зону'
      : current
        ? 'Видалити предмет'
        : opening
          ? 'Видалити отвір'
          : 'Видалити стіну';
  const [sizes, setSizes] = useState(widths);
  const [access, setAccess] = useState(false);
  const paths = useMemo(
    () =>
      access
        ? walkingRoutes(scene.walls, scene.openings, clearance, scene.items)
        : null,
    [access, scene, clearance],
  );
  const [sliding, setSliding] = useState<Opening | null>(null);
  const openingTool =
    tool === 'door' || tool === 'window' || tool === 'passage' ? tool : null;
  const [frame, setFrame] = useState(() => frameOf(initial));
  const [style, setStyle] = useState(partition);
  const [start, setStart] = useState<Point | null>(null);
  const [moving, setMoving] = useState<Segment[]>([]);
  const drag = useRef<Gesture | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [camera, setCamera] = useState(defaultCamera);
  const [hand, setHand] = useState(true);

  const [space, setSpace] = useState(false);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const [pointer, setPointer] = useState<Point | null>(null);

  const panCanvas =
    space || (generating && !generator.drawing) || (furnishing && !product);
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
  const oversizedDoor = openingTool === 'door' && sizes.door > maxDoorWidth;
  function propose(pos: Point) {
    if (!openingTool || oversizedDoor) return null;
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
    };
  }
  function place(p: Point) {
    if (!furnishing || !product) return null;
    const f = createFurniture(
      product,

      toPlan(p, origin, scale, snap),
      angle,
    );
    return mirrored && product.sectionDepth ? { ...f, mirrored: true } : f;
  }
  const draft = dragged ?? (pointer && !space ? place(pointer) : null);
  function mirror() {
    if (drag.current) return;
    if (furnishing) {
      setError('');
      setMirrored(!mirrored);
    } else if (current && !current.locked)
      saveFurniture({ ...current, mirrored: !current.mirrored });
  }
  function turn() {
    if (drag.current) return;
    if (furnishing && product) {
      setAngle((angle + 90) % 360);
      setError('');
    } else if (current && !current.locked) saveFurniture(rotate(current));
  }
  const candidate = sliding ?? (pointer && !space ? propose(pointer) : null);
  const measured = candidate ?? (tool || access ? null : opening);
  const host = walls.find((w) => w.id === measured?.wallId);
  const gaps =
    host && measured?.type === 'door' ? doorGaps(host, measured) : null;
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
    setTrace(undefined);
    setBounds(undefined);
    drag.current = null;
    zoneEdit.reset();
    setMoving([]);
    setDragged(null);
    setSliding(null);
    setStart(null);
    setError('');
  }
  function choose(next: Tool) {
    cancel();
    setTool(next);
    if (next === 'utility') setView('utilities');
    if (next === 'generate') {
      const roomId =
        item?.kind === 'room'
          ? item.id
          : (zone?.roomId ?? (rooms.length === 1 ? rooms[0].id : ''));
      generator.start({ roomId, selection: zone?.boundary });
    } else if (generating) generator.reset();
    setListing(false);
    if (next === 'zone') {
      if (zoneEdit.polygon) zoneEdit.toggleShape();
      setView('zones');
    }
    if (next === 'paint' && floor) setView('finish');
    if (clean && (next === 'wall' || next === 'room')) setView('rooms');
    setProduct(undefined);
    setCatalogFolded(false);
    setAngle(0);
    setMirrored(false);
    setAccess(false);
    setSelected(null);
  }
  function travel(type: 'undo' | 'redo') {
    if (generating) choose(null);
    cancel();
    history(type);
  }
  function begin(e: React.PointerEvent<SVGSVGElement>) {
    if (drag.current || !e.isPrimary || e.button > 1) return;
    const target = e.target as Element;
    const hit = target.closest('[data-id]')?.getAttribute('data-id') ?? null;
    const end = target.getAttribute('data-end');
    const forcePan = panCanvas || e.button === 1;
    const pick = !forcePan && !tool && !access && select;
    const mode = forcePan
      ? 'pan'
      : tool
        ? 'draw'
        : pick &&
            (wall || opening || current || zone || utility) &&
            hit === selected &&
            !item?.locked
          ? 'move'
          : hand || e.pointerType === 'touch'
            ? 'pan'
            : 'pick';
    e.preventDefault();
    e.currentTarget.dataset.pointerFocus = 'true';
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
      vertex: Number(target.getAttribute('data-vertex') ?? -1),
      mode,
      pick,
      handle: end === 'a' || end === 'b' ? end : 'wall',
    };
    if (mode === 'draw' && tool === 'room') setStart(planPoint(pos));
  }
  const tolerance = snap ? Math.min(24, 10 / scale) : 0;
  function zonePoint(p: Point, toward?: Point) {
    const raw = toPlan(p, origin, scale, false);
    const face =
      roomAt(raw, scene.faces) ??
      (toward &&
        roomAt(
          toPlan(
            { x: (p.x + toward.x) / 2, y: (p.y + toward.y) / 2 },
            origin,
            scale,
            false,
          ),
          scene.faces,
        ));
    return zoneSnap(raw, walls, tolerance, face);
  }
  function motion(action: Gesture, p: Point, finish: boolean) {
    const dx = p.x - action.start.x,
      dy = p.y - action.start.y;
    if (action.mode === 'draw' && tool === 'utility') {
      const a = planPoint(action.start),
        b = planPoint(p);
      const line: Utility = {
        ...a,
        kind: 'utility',
        network,
        locked: false,
        id: 'draft',
        end:
          Math.hypot(dx, dy) > 4 && (a.x !== b.x || a.y !== b.y)
            ? b
            : undefined,
      };
      if (!finish) setTrace(line);
      else {
        setTrace(undefined);
        setHidden(hidden.filter((n) => n !== network));
        commit([
          {
            type: 'add',
            object: {
              ...line,
              id: crypto.getRandomValues(new Uint32Array(3)).join('-'),
            },
          },
        ]);
      }
      return;
    }
    if (action.mode === 'move' && utility) {
      const step = snap ? 10 : 1;
      const move = (v: Point) => ({
        x: v.x + Math.round(dx / scale / step) * step,
        y: v.y + Math.round(dy / scale / step) * step,
      });
      const next = {
        ...utility,
        ...move(utility),
        end: utility.end && move(utility.end),
      };
      if (!finish) setTrace(next);
      else {
        setTrace(undefined);
        if (dx || dy) commit([{ type: 'replace', object: next }]);
      }
      return;
    }
    if (generating) {
      const drawing = action.mode === 'draw';
      if (drawing) {
        const points = rectangle(
          zonePoint(action.start, p),
          zonePoint(p, action.start),
        );
        if (!finish) {
          setBounds(points);
          return;
        }
        setBounds(undefined);
        const face = scene.faces.find((f) => containsZone(f, points));
        const room = face && roomFor(face, rooms);
        if (room) generator.select({ roomId: room.id, selection: points });
        else setError('Виділіть ділянку в межах однієї кімнати.');
        return;
      }
      if (finish && !generator.layout && Math.hypot(dx, dy) < 4) {
        const face = roomAt(toPlan(p, origin, scale, false), scene.faces);
        const room = face && roomFor(face, rooms);
        if (room) generator.select({ roomId: room.id });
        return;
      }
    }
    if (action.mode === 'draw' && zoning) {
      if (finish && !zoneEdit.polygon && Math.hypot(dx, dy) < 4) {
        choose(null);
        return;
      }
      zoneEdit.draw(
        zonePoint(action.start, p),
        zonePoint(p, action.start),
        Math.hypot(dx, dy) >= 4,
        finish,
        scale,
      );
      return;
    }
    if (action.mode === 'move' && zone) {
      const face = scene.faces.find(
        (f) => roomFor(f, rooms)?.id === zone.roomId,
      );
      zoneEdit.move(
        zone,
        action.vertex,
        {
          x: Math.round(dx / scale),
          y: Math.round(dy / scale),
        },
        finish,
        (point) => zoneSnap(point, walls, tolerance, face),
      );
      return;
    }
    if (action.mode === 'draw') {
      if (painting && finish) {
        const face = roomAt(toPlan(p, origin, scale, false), scene.faces);
        const target = floor
          ? face
            ? roomFor(face, rooms)
            : undefined
          : scene.items.find((f) => f.id === action.hit);
        if (target) paint(target, tint, material);
        return;
      }
      if (!finish) return;
      if (furnishing) {
        const proposed = place(p);
        if (proposed && saveFurniture(proposed)) {
          setSelected(null);
          setSelect(true);
        }
        return;
      }
      if (openingTool) {
        if (oversizedDoor) return;
        const proposal = propose(p);
        if (!proposal) choose(null);
        else if (saveOpening(proposal)) {
          setTool(null);
          setSelect(true);
        }
        return;
      }
      if (tool === 'room' && Math.hypot(dx, dy) < 4) {
        choose(null);
        return;
      }
      const end = planPoint(p);
      if (!start) {
        setStart(end);
        return;
      }
      const last = tool === 'wall' ? align(start, end) : end;
      if (start.x === last.x && start.y === last.y) {
        choose(null);
        return;
      }
      const ok = update([
        ...walls,
        ...draw(start, last, style, tool === 'room'),
      ]);
      if (ok) choose(null);
      else if (tool === 'room') setStart(null);
      return;
    }
    if (Math.hypot(dx, dy) < 4) {
      if (finish && !action.hit && action.pick) {
        choose(null);
        return;
      }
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
    } else {
      const previous = new Map(walls.map((w) => [w.id, w]));
      setMoving(
        lines.filter((l) => {
          const old = previous.get(l.id);
          return !old || l.a !== old.a || l.b !== old.b;
        }),
      );
    }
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
      (current || (furnishing && product))
    ) {
      e.preventDefault();
      turn();
      return;
    }
    if (zoning && e.code === 'Enter' && zoneEdit.vertices.length) {
      e.preventDefault();
      zoneEdit.close();
      return;
    }
    if (e.code === 'Delete' || e.code === 'Backspace') {
      if (wall || opening || current || zone || utility) {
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
      if (e.target instanceof HTMLElement && e.target.closest('dialog')) return;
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
      setBounds(undefined);
      setTrace(undefined);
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
        {generating && (
          <aside className={s.tools + ' ' + s.generator}>
            <GeneratorPanel
              clearError={() => setError('')}
              g={generator}
              rooms={rooms}
              close={() => choose(null)}
              error={error}
              apply={() => {
                if (
                  visible &&
                  commit(
                    visible.changes,
                    'План змінився або варіант недоступний. Повторіть пошук.',
                    visible.revision,
                  )
                ) {
                  setClearance(generator.options.passage ?? clearance);
                  choose(null);
                  setSelect(true);
                }
              }}
            />
          </aside>
        )}
        <aside className={s.tools} hidden={generating}>
          <div className={s.group} role="group" aria-label="Навігація">
            <button
              className={s.control}
              aria-pressed={select && !tool && !access}
              onClick={() => {
                choose(null);
                setSelect(tool || access ? true : !select);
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
          </div>
          <div className={s.group} role="group" aria-label="Побудова">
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

            {(['door', 'window', 'access', 'passage'] as const).map((kind) =>
              kind === 'access' ? (
                <button
                  key={kind}
                  className={s.control}
                  aria-pressed={access}
                  title="Перевірити доступність кімнат і меблів"
                  onClick={() => {
                    choose(null);
                    setAccess(!access);
                  }}
                >
                  <Route size={17} />
                  Маршрути
                </button>
              ) : (
                <button
                  key={kind}
                  className={s.control}
                  aria-pressed={tool === kind}
                  title={
                    kind === 'passage'
                      ? 'Створити проріз без дверей у стіні'
                      : openingNames[kind]
                  }
                  onClick={() => choose(tool === kind ? null : kind)}
                >
                  {kind === 'door' ? (
                    <DoorOpen size={17} />
                  ) : kind === 'window' ? (
                    <PanelTop size={17} />
                  ) : (
                    <Columns2 size={17} />
                  )}
                  {openingNames[kind]}
                </button>
              ),
            )}
          </div>
          <div className={s.group} role="group" aria-label="Інтер’єр">
            <button
              className={s.control}
              aria-pressed={furnishing}
              onClick={() => choose(furnishing ? null : 'furniture')}
            >
              <Sofa size={17} />
              Меблі
            </button>
            <button
              className={s.control}
              aria-pressed={zoning}
              onClick={() => choose(zoning ? null : 'zone')}
            >
              <Shapes size={17} />
              Зона
            </button>
            <button
              className={s.control}
              aria-pressed={painting}
              onClick={() => choose(painting ? null : 'paint')}
            >
              <PaintBucket size={17} />
              Заливка
            </button>
            <button
              className={s.control}
              aria-pressed={listing}
              onClick={() => {
                choose(null);
                setListing(!listing);
              }}
            >
              <List size={17} />
              Список
            </button>
          </div>
          <button
            className={s.control + ' ' + s.generate}
            aria-pressed={tool === 'utility'}
            onClick={() => choose(tool === 'utility' ? null : 'utility')}
          >
            Комунікації
          </button>
          <button
            className={s.control + ' ' + s.generate}
            onClick={() => choose('generate')}
          >
            <WandSparkles size={17} />
            Генерація інтер’єру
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
            {(wall || opening || current || zone || utility) && (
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
          {listing && (
            <Inventory
              items={scene.items}
              selected={selected}
              pick={(id) => {
                choose(null);
                setListing(true);
                setSelect(true);
                setSelected(id);
              }}
            />
          )}
          {view === 'utilities' && (
            <div className={s.dimensions}>
              {(Object.keys(networks) as Network[]).map((n) => (
                <label key={n}>
                  <input
                    type="checkbox"
                    checked={!hidden.includes(n)}
                    onChange={() => {
                      if (utility?.network === n) setSelected(null);
                      setHidden(
                        hidden.includes(n)
                          ? hidden.filter((k) => k !== n)
                          : [...hidden, n],
                      );
                    }}
                  />
                  <span style={{ color: networks[n][2] }}>━ </span>
                  {networks[n][1]} · {networks[n][0]}
                </label>
              ))}
              <small>
                Пунктир — умовна траса до запропонованого вводу. Суцільна лінія
                — мережа або підключення до неї.
              </small>
            </div>
          )}
          {tool === 'utility' || utility ? (
            <div className={s.dimensions}>
              <label>
                Мережа
                <select
                  disabled={utility?.locked}
                  value={utility?.network ?? network}
                  onChange={(e) => {
                    const n = e.target.value as Network;
                    if (utility)
                      commit([
                        { type: 'replace', object: { ...utility, network: n } },
                      ]);
                    else setNetwork(n);
                    setHidden(hidden.filter((k) => k !== n));
                  }}
                >
                  {(Object.keys(networks) as Network[]).map((n) => (
                    <option key={n} value={n}>
                      {networks[n][0]}
                    </option>
                  ))}
                </select>
              </label>
              <span>
                Клацніть для точки або потягніть для лінії. Esc — завершити.
              </span>
            </div>
          ) : zoning ? (
            <>
              <div className={s.dimensions}>
                <label>
                  Форма
                  <select
                    value={zoneEdit.polygon ? 'polygon' : 'rect'}
                    onChange={zoneEdit.toggleShape}
                  >
                    <option value="rect">Прямокутник</option>
                    <option value="polygon">Багатокутник</option>
                  </select>
                </label>
              </div>
              <ZoneOptions
                polygon={zoneEdit.polygon}
                usage={zoneEdit.usage}
                change={zoneEdit.setUsage}
              />
              {zones.length > 0 && (
                <div className={s.inventory}>
                  {zones.map((z, i) => (
                    <button
                      key={z.id}
                      className={s.control}
                      onClick={() => {
                        choose(null);
                        setSelect(true);
                        setSelected(z.id);
                      }}
                    >
                      {i + 1}. {zoneNames[z.usage]}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : painting ? (
            <div className={s.paint}>
              <div>
                <button
                  className={s.control}
                  aria-pressed={!floor}
                  onClick={() => {
                    setFloor(false);
                    setError('');
                  }}
                >
                  Меблі
                </button>
                <button
                  className={s.control}
                  aria-pressed={floor}
                  onClick={() => {
                    setFloor(true);
                    setView('finish');
                    setError('');
                  }}
                >
                  Підлога
                </button>
              </div>
              <Palette
                floor={floor}
                color={tint}
                material={material}
                apply={(c, m) => {
                  setTint(c);
                  setMaterial(m);
                }}
              />
            </div>
          ) : openingTool ? (
            <div className={s.dimensions}>
              <label>
                Ширина, см
                <input
                  type="number"
                  required
                  min={1}
                  max={openingTool === 'door' ? maxDoorWidth : undefined}
                  value={sizes[openingTool] || ''}
                  onChange={(e) =>
                    setSizes({
                      ...sizes,
                      [openingTool]: Number(e.target.value),
                    })
                  }
                />
              </label>
              {openingTool === 'door' && <DoorWidthHint width={sizes.door} />}
              <span>Клацніть на стіні. Esc — вийти.</span>
            </div>
          ) : (
            tool &&
            !furnishing && (
              <div className={s.dimensions}>
                <WallOptions value={style} onChange={setStyle} />
                <span>
                  {tool === 'room'
                    ? 'Потягніть від кута до кута.'
                    : 'Вкажіть початок і кінець стіни.'}{' '}
                  Esc — завершити.
                </span>
              </div>
            )
          )}
          {gaps && host && (
            <span data-door-gaps="">
              {horizontal(host) ? 'Зліва' : 'Зверху'} {lengthOf(gaps[0])} см ·{' '}
              {horizontal(host) ? 'Справа' : 'Знизу'} {lengthOf(gaps[1])} см
            </span>
          )}
          {paths ? (
            <AccessPanel
              key={'access-' + state.revision}
              message={paths.message}
              clearance={clearance}
              setClearance={setClearance}
            />
          ) : item?.locked ? (
            <span>Об’єкт заблоковано</span>
          ) : zone ? (
            <ZoneOptions
              usage={zone.usage}
              boundary={zone.boundary}
              change={(usage) =>
                commit([{ type: 'replace', object: { ...zone, usage } }])
              }
            />
          ) : current ? (
            <FurnitureControls
              item={current}
              turn={turn}
              mirror={mirror}
              save={saveFurniture}
            />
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
              key={'room-' + item.id + '-' + state.revision}
              room={item}
              apply={(object) => commit([{ type: 'replace', object }])}
            />
          ) : !listing && !tool && (project.site || simple) ? (
            <Dimensions
              key={'dimensions-' + state.revision}
              project={project}
              onResize={(p) => {
                if (resize(p)) {
                  setFrame(frameOf(p));
                  setCamera(defaultCamera);
                }
              }}
            />
          ) : null}
          {item &&
            !item.locked &&
            (item.kind === 'room' || item.kind === 'furniture') && (
              <details key={'materials-' + item.id} className={s.properties}>
                <summary>
                  {item.kind === 'room' ? 'Матеріал підлоги' : 'Колір меблів'}
                </summary>
                <Palette
                  floor={item.kind === 'room'}
                  color={item.kind === 'room' ? item.floorColor : item.color}
                  material={
                    item.kind === 'room' ? item.floorMaterial : undefined
                  }
                  apply={(c, m) => {
                    paint(item, c, m);
                    if (item.kind === 'room') setView('finish');
                  }}
                />
              </details>
            )}
        </aside>
        <section className={s.stage} data-view={view}>
          <nav className={s.views} aria-label="Вигляд плану">
            {(Object.keys(views) as View[]).map((key) => (
              <button
                className={s.control}
                key={key}
                aria-pressed={key === view}
                onClick={() => {
                  if (zoning || zone || tool === 'utility' || utility)
                    choose(null);
                  setView(key);
                }}
              >
                {views[key]}
              </button>
            ))}
          </nav>
          <svg
            ref={svg}
            className={s.canvas}
            role="img"
            aria-label={project.name}
            data-pan={panCanvas || (!tool && hand)}
            data-select={!tool && !access && select && !space}
            data-draw={!!tool && !panCanvas}
            data-dot={dotMode && !!pointer}
            tabIndex={0}
            onBlur={(e) => delete e.currentTarget.dataset.pointerFocus}
            onPointerEnter={(event) => {
              trackPointer(event);
              if (
                document.activeElement instanceof HTMLButtonElement &&
                document.activeElement.matches(':focus:not(:focus-visible)')
              )
                document.activeElement.blur();
            }}

            onContextMenu={(e) => {
              if (tool || access) {
                e.preventDefault();
                choose(null);
              }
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
            {grid && !clean && (
              <rect width="100%" height="100%" fill="url(#grid)" />
            )}
            <g transform={'translate(' + origin.x + ' ' + origin.y + ')'}>
              {project.site && !clean ? (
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
                !clean &&
                !walls.length && (
                  <path stroke="currentColor" d="M-8 0H8M0 -8V8" />
                )
              )}
              <PlanDrawing
                gaps={gaps}
                view={view}
                scene={shown}
                rooms={shownRooms}
                selected={
                  generating && !generator.layout
                    ? generator.target.roomId
                    : selected
                }
                scale={scale}
                preview={preview}
                guide={
                  !generating &&
                  !zoning &&
                  !painting &&
                  !clean &&
                  !furnishing &&
                  !openingTool &&
                  !space &&
                  (tool || (snap && select && !hand))
                    ? guide
                    : null
                }
              />
              {view === 'zones' && <LivingZones scene={shown} scale={scale} />}
              {view === 'zones' && (
                <ZoneLayer
                  furniture={shown.items}
                  zones={zones}
                  rooms={shownRooms}
                  scale={scale}
                  selected={selected}
                  draft={
                    zoneEdit.draft ??
                    (zoning && pointer && zoneEdit.vertices.length
                      ? [...zoneEdit.vertices, zonePoint(pointer)]
                      : null)
                  }
                />
              )}
              <FurnitureLayer
                rugs
                scene={shown}
                scale={scale}
                selected={selected}
                draft={draft}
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
                scene={shown}
                scale={scale}
                selected={selected}
                draft={draft}
              />
              {paths && (
                <WalkPaths
                  routes={paths.routes}
                  scale={scale}
                  width={clearance}
                />
              )}
              {generating && !generator.layout && selection && (
                <polygon
                  points={selection
                    .map((p) => p.x * scale + ',' + p.y * scale)
                    .join(' ')}
                  stroke="var(--highlight)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  fill="var(--highlight)"
                  fillOpacity={0.1}
                  pointerEvents="none"
                />
              )}
              {zoning && <Vertices points={zoneEdit.vertices} scale={scale} />}
              {zone && !zone.locked && (
                <Vertices
                  points={zoneEdit.draft ?? zone.boundary}
                  id={zone.id}
                  scale={scale}
                />
              )}
              {view === 'utilities' && (
                <Utilities
                  scene={shown}
                  hidden={hidden}
                  scale={scale}
                  selected={selected}
                  lines={[
                    ...project.objects
                      .filter((o) => o.kind === 'utility')
                      .filter(
                        (o) =>
                          !hidden.includes(o.network) && o.id !== trace?.id,
                      ),
                    ...(trace ? [trace] : []),
                  ]}
                />
              )}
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
          <Catalog
            visible={furnishing}
            folded={catalogFolded}
            toggleFold={() => setCatalogFolded(!catalogFolded)}
            selected={product}
            angle={angle}
            mirrored={mirrored}
            mirror={mirror}
            turn={turn}
            close={() => choose(null)}
            pick={(p) => {
              setProduct(p);
              setAngle(0);
              setMirrored(false);
              setError('');
              svg.current?.focus();
            }}
          />
        </section>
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
