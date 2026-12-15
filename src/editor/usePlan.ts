import { containsZone, roomFor, simplePolygon } from './zones';
import { conflict, type Opening } from './openings';
import { useMemo, useState } from 'react';
import type { Project, Change } from './model';
import { createEditor, editorReducer } from './history';
import { placementError, type Furniture, type Scene } from './furniture';
import { checkAccess, connected, frontWarning } from './access';
import { regions } from './rooms';
import type { Segment } from './rooms';
import {
  segments,
  geometryChanges,
  horizontal,
  lengthOf,
  shift,
  type WallStyle,
} from './walls';

function sceneFor(project: Project): Scene {
  const walls = segments(project);
  const floor = project.objects.filter(
    (o) => 'floorId' in o && o.floorId === project.floors[0].id,
  );
  return {
    walls,
    openings: floor.filter((o) => o.kind === 'opening'),
    items: floor.filter((o) => o.kind === 'furniture'),
    site: project.site,
    faces: regions(walls),
  };
}

export function usePlan(initial: Project) {
  const [state, setState] = useState(() => createEditor(initial));
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const project = state.project;
  const scene = useMemo(() => sceneFor(project), [project]);
  const { walls, openings, items } = scene;
  const [clearance, setClearance] = useState(80);
  const warning = useMemo(() => {
    if (!items.length) return '';
    const reason = frontWarning(items, walls);
    if (reason || !openings.some((o) => o.type !== 'window')) return reason;
    const result = checkAccess(walls, openings, clearance, items);
    return result === connected ? '' : result;
  }, [clearance, items, walls, openings]);
  function saveFurniture(f: Furniture) {
    if (f.locked) return false;
    const reason = placementError(f, scene);
    if (reason) {
      setError(reason);
      return false;
    }
    const old = items.find((o) => o.id === f.id);
    if (old && old.x === f.x && old.y === f.y && old.rotation === f.rotation)
      return true;
    const object = f.id
      ? f
      : { ...f, id: crypto.getRandomValues(new Uint32Array(3)).join('-') };
    if (!commit([{ type: f.id ? 'replace' : 'add', object }])) return false;
    setSelected(object.id);
    return true;
  }
  function saveOpening(o: Opening) {
    const host = walls.find((w) => w.id === o.wallId);
    if (!host) return false;
    const reason = conflict(o, openings, lengthOf(host));
    if (reason) {
      setError(reason);
      return false;
    }
    const added = !o.id;
    const object = added
      ? { ...o, id: crypto.getRandomValues(new Uint32Array(3)).join('-') }
      : o;
    if (!commit([{ type: added ? 'add' : 'replace', object }])) return false;
    setSelected(object.id);
    return true;
  }
  const rooms = project.objects.filter((o) => o.kind === 'room');
  const item = project.objects.find((o) => o.id === selected);
  const wall = walls.find((w) => w.id === selected);
  function commit(
    changes: Change[],
    failure = 'Перевірте розміри та блокування суміжних об’єктів.',
  ) {
    if (!changes.length) {
      setError('');
      return true;
    }
    const next = editorReducer(state, { type: 'commit', changes });
    if (next === state) {
      setError(failure);
      return false;
    }
    const zones = next.project.objects.filter((o) => o.kind === 'zone');
    if (
      zones.length &&
      changes.some(
        (c) =>
          c.type !== 'lock' &&
          ('id' in c ||
            ['zone', 'wall', 'node', 'room'].includes(c.object.kind)),
      )
    ) {
      const faces = regions(segments(next.project));
      const updated = next.project.objects.filter((o) => o.kind === 'room');
      for (const z of zones) {
        if (z.floorId !== project.floors[0].id) continue;
        const face = faces.find((f) => roomFor(f, updated)?.id === z.roomId);
        if (
          !face ||
          !simplePolygon(z.boundary) ||
          !containsZone(face, z.boundary)
        ) {
          setError(
            'Зона повинна залишатися в межах однієї кімнати без самоперетинів.',
          );
          return false;
        }
      }
    }
    if (
      items.length &&
      changes.some(
        (c) =>
          c.type !== 'lock' && ('id' in c || c.object.kind !== 'furniture'),
      )
    ) {
      const result = sceneFor(next.project);
      for (const f of result.items) {
        const issue = placementError(f, result);
        if (issue) {
          setError(issue);
          return false;
        }
      }
    }
    setState(next);
    setError('');
    return true;
  }
  function update(lines: Segment[]) {
    const site = project.site;
    const wallById = new Map(walls.map((w) => [w.id, w]));
    for (const line of lines) {
      const { a, b, thickness } = line;
      const old = wallById.get(line.id);
      if (
        !Number.isSafeInteger(thickness) ||
        thickness < 1 ||
        !lengthOf(line) ||
        (old &&
          (b.x - a.x) * (old.b.x - old.a.x) +
            (b.y - a.y) * (old.b.y - old.a.y) <=
            0)
      ) {
        setError('Перевірте довжину та товщину стін.');
        return false;
      }
      if (
        site &&
        [a, b].some(
          (p) => p.x < 0 || p.y < 0 || p.x > site.width || p.y > site.depth,
        )
      ) {
        setError('Вісь стіни виходить за межі ділянки.');
        return false;
      }
    }
    const changes = geometryChanges(project, lines);
    for (const o of openings) {
      if (changes.some((c) => c.type === 'replace' && c.object.id === o.id))
        continue;
      const host = lines.find((w) => w.id === o.wallId);
      if (!host) {
        setError('Спочатку видаліть отвори зі стіни.');
        return false;
      }
      if (o.offset + o.width > lengthOf(host)) {
        setError('Стіна закоротка для отвору.');
        return false;
      }
    }
    return commit(
      changes,
      openings.length
        ? 'Перевірте блокування. Стіна не може перетинати отвір.'
        : undefined,
    );
  }
  function resize(p: Project) {
    if (!p.site) return update(segments(p));
    const { width, depth } = p.site;
    if (walls.some((w) => [w.a, w.b].some((n) => n.x > width || n.y > depth))) {
      setError('Стіни виходять за межі ділянки.');
      return false;
    }
    if (items.some((f) => placementError(f, { ...scene, site: p.site }))) {
      setError('Меблі виходять за межі ділянки.');
      return false;
    }
    setState(editorReducer(state, { type: 'resize', site: p.site }));
    setError('');
    return true;
  }
  function edit(length: number, fixStart: boolean, style: WallStyle) {
    if (!wall) return;
    if (!Number.isSafeInteger(length) || length < 1) {
      setError('Введіть довжину від 0,01 м.');
      return;
    }
    const axis = horizontal(wall) ? 'x' : 'y';
    const delta =
      (length - lengthOf(wall)) *
      Math.sign(wall.b[axis] - wall.a[axis]) *
      (fixStart ? 1 : -1);
    update(
      shift(walls, wall, fixStart ? 'b' : 'a', delta).map((w) =>
        w.id === wall.id ? { ...w, ...style } : w,
      ),
    );
  }
  function remove() {
    if (
      (item?.kind === 'opening' ||
        item?.kind === 'furniture' ||
        item?.kind === 'zone') &&
      commit([{ type: 'remove', id: item.id }])
    )
      setSelected(null);
    if (wall && update(walls.filter((w) => w.id !== wall.id)))
      setSelected(null);
  }
  function history(type: 'undo' | 'redo') {
    setSelected(null);
    setError('');
    setState((prev) => editorReducer(prev, { type }));
  }
  return {
    state,
    project,
    walls,
    rooms,
    openings,
    saveOpening,
    scene,
    saveFurniture,
    clearance,
    setClearance,
    warning,
    item,
    wall,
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
  };
}
