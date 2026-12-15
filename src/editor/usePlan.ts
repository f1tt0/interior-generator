import { useMemo, useState } from 'react';
import type { Project, Change } from './model';
import { createEditor, editorReducer } from './history';
import type { Segment } from './rooms';
import {
  segments,
  geometryChanges,
  horizontal,
  lengthOf,
  shift,
  type WallStyle,
} from './walls';

export function usePlan(initial: Project) {
  const [state, setState] = useState(() => createEditor(initial));
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const project = state.project;
  const walls = useMemo(() => segments(project), [project]);
  const rooms = project.objects.filter((o) => o.kind === 'room');
  const item = project.objects.find((o) => o.id === selected);
  const wall = walls.find((w) => w.id === selected);
  function commit(changes: Change[]) {
    if (!changes.length) {
      setError('');
      return true;
    }
    const next = editorReducer(state, { type: 'commit', changes });
    if (next === state) {
      setError('Перевірте розміри та блокування суміжних об’єктів.');
      return false;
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
    return commit(geometryChanges(project, lines));
  }
  function resize(p: Project) {
    if (!p.site) return update(segments(p));
    const { width, depth } = p.site;
    if (walls.some((w) => [w.a, w.b].some((n) => n.x > width || n.y > depth))) {
      setError('Стіни виходять за межі ділянки.');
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
